"""只在 PR 的一次性 MySQL 8.4 服务中检查实际工作台账号。不会接收部署主机或生产配置。"""

import asyncio
import ipaddress
import os
import re
import secrets
import sys
from pathlib import Path
from types import SimpleNamespace
from uuid import uuid4

from sqlalchemy.engine import make_url
from sqlalchemy.exc import DBAPIError
from sqlalchemy.ext.asyncio import AsyncSession, create_async_engine

# 仅从同一受信工作树导入应用和实际使用的授权器，脚本按 -I 模式启动。
sys.path.insert(0, str(Path(__file__).resolve().parents[2] / "apps/api"))
sys.path.insert(0, str(Path(__file__).resolve().parent))

import account_sql as sql
from app.db.base import utcnow
from app.models.user import User, UserSession
from app.schemas.workspace_mini_share import ChangeMiniShare, CreateMiniShare
from app.schemas.workspace_research import ChangeResearchSubscription, ResearchSubscriptionPlan
from desk_api.access import verify_access
from desk_api.identity import UserContext, lock_share_author, resolve_session
from desk_api.research import WorkspaceResearchService
from desk_api.shares import MiniShareService

FEATURES = {"mini_share_enabled": True, "research_enabled": True}


def runner():
    """限定 GitHub 托管的手动后端测试作业，不能改用开发库、生产连接或外部容器。"""
    cid = os.environ.get("DESK_CI_MYSQL", "")
    sql.require(os.environ.get("GITHUB_EVENT_NAME") == "workflow_dispatch"
                and os.environ.get("DEVELOPMENT_SUITE") == "backend"
                and os.environ.get("GITHUB_JOB") == "backend"
                and os.environ.get("RUNNER_ENVIRONMENT") == "github-hosted"
                and os.environ.get("ENVIRONMENT") == "test"
                and re.fullmatch("[0-9a-f]{64}", cid), "not_ci_runner")
    url = make_url(os.environ["DATABASE_URL"])
    endpoint = (url.drivername, url.host, url.port, url.database)
    sql.require(endpoint == ("mysql+asyncmy", "127.0.0.1", 3306, "parallellines_ci")
                and dict(url.query) == {"charset": "utf8mb4"}, "not_ci_mysql")
    return cid, url


async def create_sandbox(cid, url):
    """仅克隆空表结构；测试账号、库和合成行全部随本次 CI 服务销毁。"""
    host = sql.docker("inspect", "--type", "container", "--format",
                      "{{.Config.Image}} {{.Config.Hostname}}", cid)
    admin = create_async_engine(url, hide_parameters=True, connect_args={"connect_timeout": 5})
    try:
        async with admin.begin() as db:
            hostname, client = (await db.exec_driver_sql(
                "SELECT @@hostname, SUBSTRING_INDEX(USER(), '@', -1)"
            )).one()
            sql.require(host == "mysql:8.4 " + hostname, "wrong_mysql_container")
            ip = ipaddress.IPv4Address(client)
            sql.require(ip.is_private, "unexpected_runner_address")
            # 新库同名就失败，不删除或复用已有对象。表名仅来自服务授权清单。
            await db.exec_driver_sql("CREATE DATABASE parallellines CHARACTER SET utf8mb4")
            tables = set().union(*sql.expected_privileges(**FEATURES).values())
            for table in sorted(tables):
                sql.require(re.fullmatch("[a-z_]+", table), "invalid_table")
                await db.exec_driver_sql(
                    f"CREATE TABLE parallellines.{table} LIKE parallellines_ci.{table}"
                )
    finally:
        await admin.dispose()
    return str(ip) + "/32"


async def seed_users(url):
    """只在新建的隔离库里设置两个合成身份。随后所有工作台操作均使用受限账号。"""
    admin = create_async_engine(url.set(database="parallellines"), hide_parameters=True)
    try:
        async with AsyncSession(admin) as seed:
            for uid, role in (("1", "user"), ("2", "admin")):
                seed.add(User(id=uid, username="fixture" + uid, email=f"u{uid}@example.invalid",
                              hashed_password="fixture", status="active", role=role))
                seed.add(UserSession(id=uid, user_id=uid, refresh_token_hash="fixture" + uid,
                                     last_seen_at=utcnow()))
            await seed.commit()
    finally:
        await admin.dispose()


async def exercise_desk(url):
    """通过业务方法覆盖加锁、签发、复核、撤回、订阅修订和历史查询，不联系外部渠道。"""
    engine = create_async_engine(url, hide_parameters=True, pool_size=1, max_overflow=0)
    settings = SimpleNamespace(refresh_token_days=30)
    try:
        async with engine.connect() as db:
            await verify_access(db, **FEATURES)
        async with AsyncSession(engine, expire_on_commit=False) as session:
            async def login(uid):
                return await resolve_session(session, settings, UserContext(uid, uid), lock=True)

            shares = MiniShareService(session)
            author = await login("1")
            row = await shares.create(author.user, CreateMiniShare.model_validate({
                "request_id": str(uuid4()),
                "template": {"version": 1, "kind": "split", "byDay": True,
                             "chart": False, "budget": True},
            }))
            for actor, action in (("1", "submit"), ("2", "approve"), ("1", "revoke")):
                request = ChangeMiniShare(code=row.code, action=action)
                account = await login(actor)
                await shares.change(account.user, request, lock_author=lock_share_author)
                if action == "approve":
                    await shares.read(row.code, copying=True)
            research = WorkspaceResearchService(session, settings, await login("1"))
            plan = ResearchSubscriptionPlan(repository="fixture/tool")
            saved = (await research.create(plan)).items[0]
            await session.rollback()
            research = WorkspaceResearchService(session, settings, await login("1"))
            change = ChangeResearchSubscription(expected_revision=saved.revision, action="enable")
            await research.change(saved.id, change)
            history = await research.history(saved.id, None)
            sql.require(not history.items, "unexpected_receipts")
    finally:
        await engine.dispose()


async def main():
    """使用生产同一授权生成器和驱动，拒绝以管理账号代替服务专户验收。"""
    cid, url = runner()
    network = await create_sandbox(cid, url)
    sql.vacant(cid)
    marker = "ci-" + secrets.token_hex(16)
    password = sql.create(cid, network, marker, **FEATURES)
    sql.verify(cid, network, marker, locked=True, **FEATURES)
    await seed_users(url)
    sql.mysql(cid, "ALTER USER " + sql.user(network) + " ACCOUNT UNLOCK")
    await exercise_desk(url.set(database="parallellines", username="pl_desk", password=password))
    print("desk_ci_role_verified")


if __name__ == "__main__":
    try:
        asyncio.run(asyncio.wait_for(main(), timeout=110))
    except sql.Stop as exc:
        raise SystemExit("desk_ci_refused:" + str(exc)) from None
    except DBAPIError as exc:
        code = exc.orig.args[0] if exc.orig.args else 0
        safe = code if type(code) is int and 1000 <= code <= 9999 else 0
        raise SystemExit(f"desk_ci_mysql_error_{safe}") from None
    except Exception as exc:
        raise SystemExit("desk_ci_failed:" + type(exc).__name__) from None
