"""在生产主机上准备、轮换或续做平台签名配置，只允许沿已登记的两个角色执行。"""

import argparse
import hmac
import json
import os
from pathlib import Path
import re
import runpy
import secrets
import stat
import subprocess
import sys
import time

ROOT = Path("/opt/parallellines")
sys.path[:0] = [str(ROOT / ".github/scripts"), str(ROOT / "deploy/project-api")]

from backend_pool_release import _idle_worker, _image, _up, independent_readiness, service_image
from deploy_artifacts import read_release_state, record_release, revision, running_release_containers
from release import BASE, Refused, persist, private, require
from release_preflight import check_backend, compose_args, migration_chain, migration_status, run, verify_pool

HOME = BASE / "platform-auth"
KEYFILE = HOME / "runtime.env"
MARKER = BASE / "platform-auth-required"
PENDING = HOME / "pending.json"
DONE = HOME / "completed.json"
ENTRY = BASE / "project-entry"
PUBLIC_CONFIG = ENTRY / "runtime.env"
SHARED = ROOT / "apps/api/.env"
OVERLAY = "deploy/docker-compose.platform-auth.yml"
KEY = "JWT_SECRET_KEY"
ROLES = ("api", "worker")


def directory(path, *, create=False):
    """只允许固定路径的 root 私有目录，不修改原文件权限。"""
    if create and not os.path.lexists(path):
        require(path.parent.resolve(strict=True) == path.parent, "unsafe_auth_parent")
        path.mkdir(mode=0o700)
    info = path.lstat()
    require(path.resolve(strict=True) == path and stat.S_ISDIR(info.st_mode)
            and info.st_uid == info.st_gid == 0 and stat.S_IMODE(info.st_mode) == 0o700,
            "unsafe_auth_directory")


def secret():
    """已准备的文件只允许本次生成的 32 字节随机密钥，不读取共享配置作为候选。"""
    directory(HOME)
    match = re.fullmatch(rb"JWT_SECRET_KEY=([a-f0-9]{64})\n", private(KEYFILE))
    require(match, "invalid_platform_auth_file")
    return match[1]


def key_matches(container, key):
    """将新密钥送至本机进程读取其正式设置并比较，不输出任何凭据或摘要。"""
    check = """import hmac, sys
from app.core.config import get_settings
s = get_settings()
valid = (s.environment == 'production' and s.jwt_algorithm == 'HS256'
         and s.jwt_secret_key != type(s).model_fields['jwt_secret_key'].default
         and hmac.compare_digest(s.jwt_secret_key.encode(), sys.stdin.buffer.read()))
sys.exit(0 if valid else 3)
"""
    proc = subprocess.run(["docker", "exec", "-i", container, "python", "-B", "-c", check], input=key,
                          stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL, timeout=15)
    require(proc.returncode in (0, 3), "platform_auth_runtime_unavailable")
    return proc.returncode == 0


def running_roles():
    """只比较两个平台常驻角色；其他进程不作为轮换条件。"""
    live = running_release_containers()
    return {role: live[role] for role in ROLES if role in live}


def registered(expected):
    """前像和在用进程须与调用者指定的制品完全一致。"""
    live = running_roles()
    rec = read_release_state(ROOT)["backend"]
    require(rec and rec["containers"] == live and set(live) == set(ROLES), "platform_auth_receipt_changed")
    versions = rec.get("role_versions", dict.fromkeys(ROLES, rec["revision"]))
    require(versions == dict.fromkeys(ROLES, expected), "platform_auth_version_changed")
    bind_images(live, expected)
    return live


def bind_images(live, expected):
    """将固定角色名绑定到当前制品；在用、停止和恢复配置都不能改用其他镜像。"""
    for role in ROLES:
        identity = _image(role, expected)
        if role in live:
            require(service_image(live[role]) == identity, "platform_auth_image_changed")
        ids = run("docker", "ps", "-aq", "--no-trunc", "--filter", "label=com.docker.compose.project=parallellines",
                  "--filter", f"label=com.docker.compose.service={role}",
                  "--filter", "label=com.docker.compose.oneoff=False").splitlines()
        require(len(ids) <= 1 and all(service_image(cid) == identity for cid in ids), "platform_auth_role_ambiguous")


def prepare(expected):
    """只写入平台私有密钥和空入口的配置，不替换运行进程或装载路由。"""
    require(not os.path.lexists(MARKER), "platform_auth_already_active")
    live = registered(expected)
    directory(HOME, create=True)
    directory(ENTRY)
    require(private(BASE / "project-entry-mounted") == b"v1\n" and not os.path.lexists(ENTRY / "routes/active.map")
            and not os.path.lexists(ENTRY / "route-pending.json"), "project_entry_not_inactive")
    origins = json.loads(run("docker", "exec", live["api"], "python", "-B", "-c",
                             "import json; from app.core.config import get_settings; "
                             "s=get_settings(); assert s.environment=='production' and s.jwt_algorithm=='HS256'; "
                             "print(json.dumps(s.cors_origins))", seconds=15))
    require(isinstance(origins, list) and all(isinstance(i, str) and i.strip() for i in origins), "invalid_entry_origins")
    if os.path.lexists(KEYFILE):
        key = secret()
    else:
        require(not os.path.lexists(PUBLIC_CONFIG), "unexpected_entry_config")
        key = secrets.token_hex(32).encode("ascii")
        persist(KEYFILE, KEY.encode() + b"=" + key + b"\n")
    entry = (b"ENVIRONMENT=production\nJWT_ALGORITHM=HS256\nJWT_SECRET_KEY=" + key + b"\nCORS_ORIGINS="
             + json.dumps(origins, separators=(",", ":")).encode("ascii") + b"\n")
    if os.path.lexists(PUBLIC_CONFIG):
        require(hmac.compare_digest(private(PUBLIC_CONFIG), entry), "unexpected_entry_config")
    else:
        persist(PUBLIC_CONFIG, entry)
    print("platform_auth_prepared=1 project_entry_routes=unchanged", flush=True)


def validate_entry(key):
    """新入口与平台预置必须来自同一代；轮换不会顺手启用入口。"""
    directory(ENTRY)
    require(not os.path.lexists(ENTRY / "routes/active.map"), "project_entry_not_inactive")
    values = dict(line.split(b"=", 1) for line in private(PUBLIC_CONFIG).splitlines())
    require(hmac.compare_digest(values.get(KEY.encode(), b""), key), "project_entry_key_mismatch")


def arm(expected, key):
    """在替换实例之前核对迁移头、完整配方和唯一允许的环境差异。"""
    require(not os.path.lexists(MARKER) and not os.path.lexists(PENDING), "platform_auth_recover_first")
    for point in ("backend-role-pending.json", "job-mount-pending.json"):
        require(not os.path.lexists(BASE / point), "platform_other_operation_pending")
    live = registered(expected)
    base = compose_args()
    require(not check_backend(live, base), "platform_auth_baseline_drift")
    head = migration_status(live["api"])
    require(head == migration_chain(expected)[-1], "platform_auth_migration_pending")
    target = [*base, "-f", OVERLAY]
    old = json.loads(run(*base, "config", "--format", "json", seconds=40))
    desired = json.loads(run(*target, "config", "--format", "json", seconds=40))
    for role in ROLES:
        old["services"][role]["environment"][KEY] = key.decode("ascii")
    require(old == desired, "platform_auth_unrelated_config_change")
    _idle_worker()
    persist(PENDING, json.dumps(dict(revision=expected, head=head, recipe=target)).encode())
    persist(MARKER, b"v1\n")


def apply(expected, key):
    """让原镜像加载新密钥；再执行也只补未完成角色，绝不恢复默认密钥。"""
    saved = json.loads(private(PENDING))
    target = saved["recipe"]
    require(saved["revision"] == expected and target[:2] == ["docker", "compose"]
            and target[-2:] == ["-f", OVERLAY], "platform_auth_wrong_recovery")
    if not os.path.lexists(MARKER):
        # 中断点可能在记录落盘后、标记创建前，补上同一个已确认的激活标记。
        persist(MARKER, b"v1\n")
    require(private(MARKER) == b"v1\n", "invalid_platform_auth_marker")
    bind_images(running_roles(), expected)
    for role in ("worker", "api"):
        live = running_roles()
        if role not in live or not key_matches(live[role], key):
            _up(target, role)
            print(f"platform_auth_recreated={role}", flush=True)
    live = running_roles()
    require(set(live) == set(ROLES) and all(key_matches(live[r], key) for r in ROLES), "platform_auth_not_loaded")
    bind_images(live, expected)
    for role in ROLES:
        verify_pool(role, live[role])
    require(migration_status(live["api"]) == saved["head"], "platform_auth_migration_changed")
    for attempt in range(10):
        try:
            run("docker", "exec", live["worker"], "python", "-B", "-m", "app.workers.worker_state", "ready", seconds=10)
            break
        except subprocess.CalledProcessError:
            if attempt == 9:
                raise
            time.sleep(2)  # 复用既有一轮任务的心跳，不发任务来探活。
    independent_readiness()
    # 新密钥不进入共享环境文件。保留文件中的所有其他字节，包括项目专有密钥。
    raw = private(SHARED)
    cleaned, count = re.subn(rb"(?im)^[ \t]*(?:export[ \t]+)?JWT_SECRET_KEY[ \t]*=[^\r\n]*(?:\r?\n|$)", b"", raw)
    require(count <= 1, "platform_auth_shared_key_ambiguous")
    if count:
        persist(SHARED, cleaned)
    require(not check_backend(live, target), "platform_auth_final_config_drift")
    record_release(ROOT, ["backend"], expected)
    persist(DONE, json.dumps(dict(revision=expected, roles=list(ROLES), entry="prepared")).encode())
    persist(PENDING, None)
    print(f"platform_auth_rotated=1 revision={expected} roles=api,worker project_entry_routes=unchanged", flush=True)


def main():
    """普通发布只验挂载；写操作沿现有锁在真实生产检出执行。"""
    parser = argparse.ArgumentParser()
    parser.add_argument("action", choices=("guard", "prepare", "activate", "recover"))
    parser.add_argument("expected", type=revision, nargs="?")
    args = parser.parse_args()
    require(os.geteuid() == 0 and Path.cwd() == ROOT and sys.flags.isolated and sys.dont_write_bytecode,
            "unexpected_platform_auth_host")
    os.umask(0o077)
    if args.action == "guard":
        require(args.expected is None and not os.path.lexists(PENDING) and private(MARKER) == b"v1\n",
                "platform_auth_rotation_pending")
        secret()
        require((ROOT / OVERLAY).is_file() and not (ROOT / OVERLAY).is_symlink(), "platform_auth_overlay_missing")
        return
    require(args.expected and not run("git", "status", "--porcelain", "--untracked-files=no"),
            "unexpected_platform_auth_checkout")
    lock = runpy.run_path(str(ROOT / "deploy/nginx/run-deploy-with-tls-lock.py"))
    with lock["existing_tls_lock"](lock["LOCK_FILE"]):
        if args.action == "prepare":
            prepare(args.expected)
            return
        key = secret()
        validate_entry(key)
        if args.action == "activate":
            arm(args.expected, key)
        apply(args.expected, key)


if __name__ == "__main__":
    try:
        main()
    except Exception as exc:
        raise SystemExit("platform_auth_failed:" + (str(exc) if isinstance(exc, Refused)
                                                     else type(exc).__name__)) from None
