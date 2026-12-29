"""同一 TLS 锁内保护仅调整连接池的 API/worker 发布。成功回执仍由主站原入口写入。"""

import json
import os
import subprocess
import sys
import time
from pathlib import Path

from deploy_artifacts import (
    RELEASE_PATHS, content_digest, read_release_state, record_release, revision,
    running_release_containers,
)
from release_preflight import (
    BRIDGE_LABEL, BRIDGE_VERSION, ROOT, candidate_image, catalog_mode, check_backend,
    compose_args, migration_chain, migration_status, run,
)
from static_slots import origin

ROLE_FILES = {
    "apps/api/app/db/capacity.py",
    "apps/api/app/db/session.py",
    "apps/api/app/workers/background_jobs.py",
}
SERVICES = ("api", "worker")


def image_id(tag: str, expected: str) -> str:
    """核对构建标签和本机不可变 ID；不按 latest 猜测旧版本。"""
    info = run("docker", "image", "inspect", "--format",
               '{{.Id}} {{index .Config.Labels "org.opencontainers.image.revision"}}', tag)
    identity, label = info.split()
    if label != expected:
        raise ValueError("backend_pool_image_revision_mismatch")
    return content_digest(identity)


def service_image(container: str) -> str:
    """只读取容器实际使用的镜像 ID。"""
    return content_digest(run("docker", "inspect", "--format", "{{.Image}}", container))


def before_file(target: str) -> Path:
    """只在主站的固定部署目录保存非秘密版本前像。"""
    parent = ROOT / ".deployment"
    if parent.resolve(strict=True) != parent:
        raise ValueError("backend_pool_registration_directory")
    return parent / ("backend-pool-" + revision(target) + ".json")


def independent_readiness() -> None:
    """从本机正式 HTTPS 入口检查非缓存健康页和真实目录读取，拒绝 HTML、重定向和错误页。"""
    for attempt in range(5):
        try:
            for url in ("/healthz", "/api/v1/catalog/overview"):
                raw, mime = origin("pingxingxian.space", url)
                if mime != b"application/json":
                    raise ValueError("backend_pool_probe_type")
                data = json.loads(raw)
                if url == "/healthz":
                    if data["status"] != "ok":
                        raise ValueError("backend_pool_probe_health")
                elif not isinstance(data["data"]["categories"], list):
                    raise ValueError("backend_pool_probe_catalog")
            return
        except (RuntimeError, OSError, subprocess.SubprocessError):
            # 仅重试 GET；旧网关进程的上游解析最长可保留十秒。
            if attempt == 4:
                raise
            time.sleep(3)


def prepare(target: str) -> str:
    """池配额独立变更才自动恢复；不得把跨迁移或其他业务发布纳入原镜像回退。"""
    prior = read_release_state(ROOT)["backend"]
    if prior is None:
        if before_file(target).exists():
            raise ValueError("backend_pool_recovery_pending")
        # 保留普通历史欠发的补发入口；首次装入池模块前必须有已成功的服务基线。
        live = running_release_containers()
        if "api" in live and run("docker", "exec", live["api"], "python", "-B", "-c",
                                 "import importlib.util; print(int(importlib.util.find_spec('app.db.capacity') is not None))") == "0":
            raise ValueError("backend_pool_missing_baseline")
        return "standard"
    previous = revision(prior["revision"])
    changes = set(run("git", "diff", "--no-renames", "--no-ext-diff", "--no-textconv",
                      "--name-only", previous, target, "--", *RELEASE_PATHS["backend"]).splitlines())
    if not changes or not changes <= ROLE_FILES:
        # 首次限池不能混入迁移或其他业务版本。其他批次仍走原增量发布。
        capacity = "apps/api/app/db/capacity.py"
        if capacity in changes and not run("git", "ls-tree", "--name-only", previous, "--", capacity):
            raise ValueError("backend_pool_mixed_release")
        return "standard"

    # 当前两实例、标签、已验收记录和恢复镜像必须一致；换版前先验证整条恢复路径。
    live = running_release_containers()
    old = image_id("parallellines-backend:" + previous, previous)
    new = image_id("parallellines-backend:" + target, target)
    for service in SERVICES:
        if (old != service_image(live[service])
                or old != image_id("parallellines-" + service + ":latest", previous)):
            raise ValueError("backend_pool_original_image_drift")
    head = migration_status(live["api"])
    if migration_chain(target)[-1] != head or migration_chain(previous)[-1] != head:
        raise ValueError("backend_pool_requires_unchanged_schema")
    if check_backend(live, compose_args()):
        raise ValueError("backend_pool_original_config_drift")
    independent_readiness()
    snapshot = dict(target=target, previous=previous, old_image=old, new_image=new, head=head)
    path = before_file(target)
    # 同一版本的重试只能重用完全一致的恢复前像。
    if path.is_symlink():
        raise ValueError("backend_pool_unsafe_receipt")
    if path.exists():
        if json.loads(path.read_bytes()) != snapshot:
            raise ValueError("backend_pool_preimage_changed")
    else:
        with os.fdopen(os.open(path, os.O_WRONLY | os.O_CREAT | os.O_EXCL, 0o600), "w") as stream:
            json.dump(snapshot, stream)
            stream.flush()
            os.fsync(stream.fileno())
    print("backend_pool_recovery_armed", file=sys.stderr)
    return "protected"


def recover(target: str) -> None:
    """按已登记的旧镜像恢复受影响的实例，健康及版本确认后才回写上个成功版本。"""
    path = before_file(target)
    if path.is_symlink() or not path.is_file() or path.stat().st_size > 1024:
        raise ValueError("backend_pool_missing_preimage")
    saved = json.loads(path.read_bytes())
    previous = revision(saved["previous"])
    if saved["target"] != target or run("git", "rev-parse", "HEAD") != target:
        raise ValueError("backend_pool_newer_checkout")
    current = read_release_state(ROOT)["backend"]
    if current and current["revision"] not in {previous, target}:
        raise ValueError("backend_pool_newer_release")
    old = image_id("parallellines-backend:" + previous, previous)
    new = image_id("parallellines-backend:" + target, target)
    if (old, new) != (saved["old_image"], saved["new_image"]):
        raise ValueError("backend_pool_image_drift")
    # 连接池恢复不能绕过已接管的目录服务。必须在移动任何镜像标签前证实旧版会转交。
    if catalog_mode() == "socket":
        labels = candidate_image(previous)["Config"].get("Labels") or {}
        if labels.get(BRIDGE_LABEL) != BRIDGE_VERSION:
            raise ValueError("backend_pool_requires_catalog_bridge")
    compose = compose_args()
    # 对停止中的容器也校验来源；不能覆盖另一位操作人已交接的服务。
    for name in SERVICES:
        ids = run(*compose, "ps", "-a", "-q", name).splitlines()
        if len(ids) > 1 or (ids and service_image(ids[0]) not in {old, new}):
            raise ValueError("backend_pool_container_drift")
        tag = "parallellines-" + name + ":latest"
        if run("docker", "image", "inspect", "--format", "{{.Id}}", tag) not in {old, new}:
            raise ValueError("backend_pool_tag_drift")
    for name in SERVICES:
        run("docker", "tag", old, "parallellines-" + name + ":latest")
    for name in SERVICES:
        live = running_release_containers()
        if name not in live or service_image(live[name]) != old:
            if name == "worker" and name in live and (ROOT / ".deployment/admin-operations-enabled").is_file():
                run("python3", "-B", "deploy/admin/idle.py", seconds=135)
            run(*compose, "up", "-d", "--no-deps", "--no-build", "--wait", "--wait-timeout",
                "240" if name == "api" else "90", name, seconds=270 if name == "api" else 120)
        if name == "api":
            run(*compose, "exec", "-T", "nginx", "nginx", "-s", "reload")
            independent_readiness()
    live = running_release_containers()
    if any(service_image(live[name]) != old for name in SERVICES):
        raise ValueError("backend_pool_restore_image_mismatch")
    if check_backend(live, compose) or migration_status(live["api"]) != saved["head"]:
        raise ValueError("backend_pool_restore_config_mismatch")
    record_release(ROOT, ["backend"], previous)
    print("backend_pool_original_restored")


if __name__ == "__main__":
    try:
        command, sha = sys.argv[1:]
        revision(sha)
        if Path.cwd() != ROOT or not (ROOT / ".git").exists():
            raise ValueError("backend_pool_wrong_project")
        if command == "prepare":
            print(prepare(sha))
        elif command == "ready":
            independent_readiness()
        elif command == "recover":
            recover(sha)
        else:
            raise ValueError("backend_pool_invalid_action")
    except Exception as exc:
        # 只向公共日志输出受控阶段，不显示任何命令行或驱动、凭据及运行配置。
        reason = str(exc) if type(exc) is ValueError and str(exc).startswith("backend_pool_") else type(exc).__name__
        print("backend_pool_release: " + reason, file=sys.stderr)
        raise SystemExit(1) from None
