"""仅在 GitHub 托管的圈子手动测试作业里运行。只创建本轮的临时网络、测试库和候选。"""

import asyncio
import ipaddress
import os
import re
import secrets
import subprocess
import sys
import time
from contextlib import ExitStack
from datetime import timedelta
from pathlib import Path

from sqlalchemy.engine import URL
from sqlalchemy.exc import DBAPIError
from sqlalchemy.ext.asyncio import AsyncSession, create_async_engine

# -I 隔离启动，只从本次检出的应用和专属授权脚本加载依赖。
sys.path.insert(0, str(Path(__file__).resolve().parents[2] / "apps/api"))
sys.path.insert(0, str(Path(__file__).resolve().parent))

from app.db.base import utcnow
from app.models.social import UserRelationship
from app.models.upload import Upload
from app.models.user import User
from community_api.access import EXPECTED
from permissions import grant_statements

HERE = Path(__file__).resolve().parent
API = HERE.parents[1] / "apps/api"


def runner() -> str:
    """只接受托管 PR 的当前提交，不接受调用方提供的库地址、网络或现有容器。"""
    sha = os.environ.get("GITHUB_SHA", "")
    if not (
        os.environ.get("GITHUB_REPOSITORY") == "ixiaoyy/ParallelLines"
        and os.environ.get("GITHUB_EVENT_NAME") == "workflow_dispatch"
        and os.environ.get("DEVELOPMENT_SUITE") == "community"
        and os.environ.get("GITHUB_JOB") == "candidate"
        and os.environ.get("RUNNER_ENVIRONMENT") == "github-hosted"
        and re.fullmatch(r"[a-f0-9]{40}", sha)
    ):
        raise RuntimeError("not_community_test")
    return sha


def docker(*args, timeout=20, env=None, data=None):
    """固定连接 Runner 自身的 Docker，参数不含口令；不回显环境或原始异常。"""
    return subprocess.run(
        ["docker", "--host", "unix:///var/run/docker.sock", *args],
        check=True, timeout=timeout, env=env, input=data, capture_output=True,
    ).stdout.decode().strip()


def start(stack, network, *args, env):
    """按创建返回的完整 ID 登记清理；不能删除碰巧同名的其他实例。"""
    cid = docker("run", "--detach", "--network", network, *args, env=env, timeout=120)
    if not re.fullmatch("[0-9a-f]{64}", cid):
        raise RuntimeError("invalid_fixture_container")
    stack.callback(docker, "rm", "-f", "-v", cid, timeout=30)
    return cid


async def seed(url, network, password, fixture):
    """复制迁移后的空表结构；只在本轮新库创建合成用户、双向关注和无文件附件。"""
    admin = create_async_engine(url, hide_parameters=True, connect_args={"connect_timeout": 5})
    try:
        async with admin.begin() as db:
            await db.exec_driver_sql("CREATE DATABASE parallellines CHARACTER SET utf8mb4")
            for table in sorted(set().union(*EXPECTED.values())):
                if not re.fullmatch("[a-z_]+", table):
                    raise ValueError("invalid_table")
                await db.exec_driver_sql(
                    f"CREATE TABLE parallellines.{table} LIKE parallellines_ci.{table}"
                )
            await db.exec_driver_sql(
                "CREATE USER 'pl_space'@%s IDENTIFIED BY %s "
                "WITH MAX_USER_CONNECTIONS 1 ACCOUNT LOCK",
                (str(network), password),
            )
            for grant in grant_statements(network):
                await db.exec_driver_sql(grant)
            await db.exec_driver_sql("ALTER USER 'pl_space'@%s ACCOUNT UNLOCK", (str(network),))
    finally:
        await admin.dispose()

    await seed_members(url.set(database="parallellines"), fixture)


async def seed_members(url, fixture):
    """只给新建的空库写入两个合成身份、互关和一条临时图片索引。"""
    engine = create_async_engine(url, hide_parameters=True)
    try:
        async with AsyncSession(engine) as session:
            for uid, other in (("1", "2"), ("2", "1")):
                username = fixture if uid == "1" else "friend"
                session.add(User(id=uid, username=username, role="user", status="active",
                                 hashed_password="unused", email=f"u{uid}@example.invalid"))
                session.add(UserRelationship(actor_user_id=uid, target_user_id=other,
                                             relationship_type="follow"))
            session.add(Upload(
                id="3", user_id="1", kind="space_image", status="temporary", is_image=True,
                media_type="image/png", storage_backend="local", storage_key="fixture",
                original_filename="fixture.png", sha256="0" * 64, byte_size=1,
                expires_at=utcnow() + timedelta(hours=1),
            ))
            await session.commit()
    finally:
        await engine.dispose()


def migrate(cid, secret):
    """只连接新容器的回环映射。迁移成功后业务验证不再使用管理连接。"""
    for _ in range(50):
        state = docker("inspect", "--format", "{{.State.Health.Status}}", cid)
        if state == "healthy":
            break
        if state != "starting":
            raise RuntimeError("mysql_unhealthy")
        time.sleep(2)
    else:
        raise TimeoutError("mysql_readiness")
    address = docker("port", cid, "3306/tcp")
    if not re.fullmatch(r"127[.]0[.]0[.]1:[0-9]{1,5}", address):
        raise RuntimeError("unexpected_mysql_endpoint")
    url = URL.create("mysql+asyncmy", username="root", password=secret, host="127.0.0.1",
                     port=int(address.split(":")[1]), database="parallellines_ci",
                     query={"charset": "utf8mb4"})
    env = dict(os.environ, DATABASE_URL=url.render_as_string(hide_password=False),
               ENVIRONMENT="test", JWT_SECRET_KEY=secrets.token_hex(32))
    subprocess.run([sys.executable, "-B", "-m", "alembic", "upgrade", "head"], cwd=API,
                   check=True, env=env, capture_output=True, timeout=180)
    return url


def main():
    """在单次作业内用真实运行镜像完成权限核对和接口检查，清理只跟随本轮资源 ID。"""
    sha = runner()
    with ExitStack() as stack:
        net = docker("network", "create", "community-pr-" + secrets.token_hex(8))
        if not re.fullmatch("[0-9a-f]{64}", net):
            raise RuntimeError("invalid_fixture_network")
        stack.callback(docker, "network", "rm", net)
        subnet = ipaddress.IPv4Network(docker(
            "network", "inspect", "--format", "{{(index .IPAM.Config 0).Subnet}}", net,
        ))
        secret = secrets.token_hex(24)
        print("community_ci_step=mysql", flush=True)
        db = start(
            stack, net, "--network-alias", "db", "-p", "127.0.0.1::3306",
            "-e", "MYSQL_ROOT_PASSWORD", "-e", "MYSQL_DATABASE=parallellines_ci",
            "--health-cmd", "mysqladmin ping -h 127.0.0.1 --silent",
            "--health-interval", "2s", "--health-retries", "45", "--health-timeout", "3s",
            "mysql:8.4", env=dict(os.environ, MYSQL_ROOT_PASSWORD=secret),
        )
        print("community_ci_step=migration", flush=True)
        url = migrate(db, secret)
        print("community_ci_step=grants", flush=True)
        password = secrets.token_hex(24)
        fixture = "ci" + secrets.token_hex(12)
        asyncio.run(asyncio.wait_for(seed(url, subnet, password, fixture), timeout=45))
        print("community_ci_step=runtime", flush=True)
        api = start(
            stack, net, "--read-only", "--cap-drop", "ALL", "--security-opt", "no-new-privileges",
            "--tmpfs",
            "/run/parallellines-community-api:rw,nosuid,noexec,uid=10003,gid=10003,mode=0700",
            "-e", "COMMUNITY_DATABASE_URL", "-e", "COMMUNITY_API_REVISION=" + sha,
            "parallellines-community-api:" + sha,
            env=dict(os.environ, COMMUNITY_DATABASE_URL=(
                f"mysql+asyncmy://pl_space:{password}@db:3306/parallellines?charset=utf8mb4"
            )),
        )
        # 探针通过容器内的实际 Unix 套接字调用；既不映射 API 端口，也不把管理账号传入。
        result = docker("exec", "-i", "-e", "COMMUNITY_FIXTURE=" + fixture,
                        api, "python", "-I", "-B", "-",
                        data=(HERE / "ci_requests.py").read_bytes(), timeout=90)
        if result != "community_ci_verified=14":
            raise RuntimeError("unconfirmed_requests")
    print(result)


if __name__ == "__main__":
    try:
        main()
    except DBAPIError as exc:
        errno = exc.orig.args[0] if exc.orig.args else None
        code = errno if type(errno) is int and 1000 <= errno <= 9999 else 0
        raise SystemExit(f"community_ci_mysql_error={code}") from None
    except subprocess.CalledProcessError as exc:
        # 只允许探针输出固定检查点，不输出原始 SQL、响应正文、容器日志或凭据。
        match = re.fullmatch(rb"probe:([a-z_]+):([0-9]{3})", (exc.stderr or b"").strip())
        reason = match[0].decode() if match else "command_failed"
        raise SystemExit("community_ci_error=" + reason) from None
    except Exception as exc:
        raise SystemExit("community_ci_error=" + type(exc).__name__) from None
