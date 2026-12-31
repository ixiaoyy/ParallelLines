"""复用平台排他锁和恢复记录，保护单角色发布以及连接池联合换版。"""

import json
import os
import subprocess
import sys
import time
from pathlib import Path

from deploy_artifacts import (
    RELEASE_PATHS, content_digest, platform_release_state, read_release_state, record_release, revision,
    running_release_containers,
)
from release_preflight import (
    BRIDGE_LABEL, BRIDGE_VERSION, REMINDERS_OVERLAY, ROOT, candidate_image, catalog_mode, check_backend,
    compose_args, migration_chain, migration_status, run, verify_pool,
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
    """原域只核主 API 的非缓存健康页，独立目录不参与平台换版和回退。"""
    for attempt in range(5):
        try:
            raw, mime = origin("pingxingxian.space", "/healthz")
            if mime != b"application/json" or json.loads(raw).get("status") != "ok":
                raise ValueError("backend_pool_probe_health")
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
    previous = _base(prior)
    changes = set(run("git", "diff", "--no-renames", "--no-ext-diff", "--no-textconv",
                      "--name-only", previous, target, "--", *RELEASE_PATHS["backend"]).splitlines())
    if not changes or not changes <= ROLE_FILES:
        # 首次限池不能混入迁移或其他业务版本。其他批次仍走原增量发布。
        capacity = "apps/api/app/db/capacity.py"
        if capacity in changes and not run("git", "ls-tree", "--name-only", previous, "--", capacity):
            raise ValueError("backend_pool_mixed_release")
        return "standard"

    _arm(_snapshot(target, prior, SERVICES))
    return "protected"


def _base(entry):
    """旧回执只有共同版本；分角色发布后用累计覆盖点判断是否出现新发布。"""
    return revision(entry.get("covered", entry["revision"]))


def _image(role, sha):
    """不可变版本标签、角色别名和容器的镜像必须同时一致。"""
    identity = image_id("parallellines-backend:" + sha, sha)
    if image_id("parallellines-" + role + ":latest", sha) != identity:
        raise ValueError("backend_pool_original_image_drift")
    return identity


def _snapshot(target, prior, roles):
    """停机前固定两角色真实版本、未选实例身份、旧镜像、目标镜像和数据库迁移头。"""
    previous = _base(prior)
    live = running_release_containers()
    versions = prior.get("role_versions", dict.fromkeys(SERVICES, previous))
    originals = {}
    untouched = {}
    for role in SERVICES:
        originals[role] = _image(role, versions[role])
        if originals[role] != service_image(live[role]):
            raise ValueError("backend_pool_original_image_drift")
        if role not in roles:
            untouched[role] = live[role]
    if any(prior["containers"][r] != live[r] for r in SERVICES):
        raise ValueError("backend_pool_changed_instances")
    new = image_id("parallellines-backend:" + target, target)
    head = migration_status(live["api"])
    if migration_chain(target)[-1] != head or migration_chain(previous)[-1] != head:
        raise ValueError("backend_pool_requires_unchanged_schema")
    compose = compose_args()
    if check_backend(live, compose):
        raise ValueError("backend_pool_original_config_drift")
    if "api" in roles:
        independent_readiness()
    config = {name: run(*compose, "config", "--hash", name).split()[-1] for name in SERVICES}
    return dict(target=target, previous=previous, common=prior["revision"], versions=versions, config=config,
                old_images=originals, new_image=new, untouched=untouched, head=head, roles=list(roles))


def _arm(snapshot):
    """同一提交只能复用完全相同的恢复身份，不能覆盖旧的恢复记录。"""
    path = before_file(snapshot["target"])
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


def _pending(target, *, create=False, clear=False):
    """单角色切换未决期间阻止后来发布覆盖现场，恢复只能认领同一份已封存的前像。"""
    snapshot = before_file(target)
    marker = snapshot.with_name("backend-role-pending.json")
    if create:
        os.link(snapshot, marker, follow_symlinks=False)
    elif os.path.lexists(marker):
        if marker.is_symlink() or not marker.samefile(snapshot):
            raise ValueError("backend_pool_other_handoff_pending")
        if clear:
            marker.unlink()


def _up(compose, name, *, idle_worker=None):
    """只重建选中的角色；传入空闲前像时，停止前须再次核实 worker 身份。"""
    if name == "worker" and REMINDERS_OVERLAY in compose:
        # 托管 worker 捕获 TERM，在当前事务结束后自行退出；超时不能升级为强杀。
        cid = running_release_containers().get("worker")
        if idle_worker is not None and cid != idle_worker:
            raise ValueError("backend_pool_changed_instances")
        if cid:
            run("docker", "stop", "--timeout", "-1", cid, seconds=145)
    run(*compose, "up", "-d", "--no-deps", "--no-build", "--pull", "never", "--wait",
        "--wait-timeout", "240" if name == "api" else "90", name,
        seconds=270 if name == "api" else 120)


def _unchanged(saved):
    """选版、恢复和写回执时均校验未选中的角色，禁止替其他发布认领新实例。"""
    live = running_release_containers()
    if any(live.get(name) != cid for name, cid in saved.get("untouched", {}).items()):
        raise ValueError("backend_pool_untouched_role_changed")
    return live


def _confirm(saved, versions, compose):
    """核实两个实际镜像与配置，只对变更的角色检查启动结果。"""
    live = _unchanged(saved)
    for name in SERVICES:
        if service_image(live[name]) != _image(name, versions[name]):
            raise ValueError("backend_pool_role_mismatch")
    if check_backend(live, compose) or migration_status(live["api"]) != saved["head"]:
        raise ValueError("backend_pool_role_config_drift")
    for role in saved["roles"]:
        verify_pool(role, live[role])
        if role == "api":
            independent_readiness()
        elif REMINDERS_OVERLAY in compose:
            # 只有完成过一轮的通用任务才写出本代心跳，不以容器 running 代替。
            for attempt in range(20):
                try:
                    run("docker", "exec", live["worker"], "python", "-B", "-m",
                        "app.workers.worker_state", "ready", seconds=15)
                    break
                except subprocess.CalledProcessError:
                    if attempt == 19:
                        raise
                    time.sleep(2)


def _save_roles(saved, versions, covered):
    """保留旧共同基线，不把新提交写成未选进程的运行版本。"""
    if all(version == covered for version in versions.values()):
        record_release(ROOT, ["backend"], covered)
    else:
        record_release(ROOT, ["backend"], saved["common"], role_versions=versions, covered=covered)


def _idle_worker(*, managed=False):
    """受管单角色换版返回空闲容器 ID；恢复、密钥轮换等原入口仍只等维护窗口。"""
    if managed:
        return run("python3", "-B", "deploy/admin/idle.py", "--managed", seconds=135)
    run("python3", "-B", "deploy/admin/idle.py", seconds=135)


def release_one(target, baseline, role):
    """执行 Runner 绑定到指定两棵树的独占更新；锁内基线变化即停，不退化为联合换版。"""
    if role not in SERVICES or run("git", "rev-parse", "HEAD") != revision(target):
        raise ValueError("backend_pool_unapproved_selection")
    prior = read_release_state(ROOT)["backend"]
    if (not prior or _base(prior) != revision(baseline) or baseline == target
            or platform_release_state(ROOT)["revisions"]["backend"] != baseline):
        raise ValueError("backend_pool_changed_baseline")
    run("git", "merge-base", "--is-ancestor", baseline, target)
    saved = _snapshot(target, prior, (role,))
    compose = compose_args()
    idle_worker = None
    if role == "worker":
        # 不能将另一实例的心跳当作本次交接许可。
        idle_worker = _idle_worker(managed=REMINDERS_OVERLAY in compose)
        if idle_worker is not None and idle_worker != prior["containers"]["worker"]:
            raise ValueError("backend_pool_changed_instances")
    _arm(saved)
    _pending(target, create=True)
    try:
        record_release(ROOT, ["backend"], None)
        _unchanged(saved)
        run("docker", "tag", saved["new_image"], "parallellines-" + role + ":latest")
        _up(compose, role, idle_worker=idle_worker)
        versions = {**saved["versions"], role: target}
        _confirm(saved, versions, compose)
        _save_roles(saved, versions, target)
        if platform_release_state(ROOT)["revisions"]["backend"] != target:
            raise ValueError("backend_pool_receipt_mismatch")
    except Exception:
        recover(target)
        raise ValueError("backend_pool_single_role_restored") from None
    _pending(target, clear=True)
    print(f"backend_role_verified role={role} revision={target}")


def recover(target: str) -> None:
    """根据原始回执恢复本次选中的角色，同时兼容早期只保留一份旧镜像的池回执。"""
    path = before_file(target)
    if path.is_symlink() or not path.is_file() or path.stat().st_size > 4096:
        raise ValueError("backend_pool_missing_preimage")
    saved = json.loads(path.read_bytes())
    previous = revision(saved["previous"])
    if saved["target"] != target or run("git", "rev-parse", "HEAD") != target:
        raise ValueError("backend_pool_newer_checkout")
    current = read_release_state(ROOT)["backend"]
    if current and _base(current) not in {previous, target}:
        raise ValueError("backend_pool_newer_release")
    roles = tuple(saved.get("roles", SERVICES))
    if roles not in (SERVICES, ("api",), ("worker",)) or set(saved.get("untouched", {})) != set(SERVICES) - set(roles):
        raise ValueError("backend_pool_invalid_roles")
    legacy = "roles" not in saved
    if not legacy:
        _pending(target)
    versions = dict.fromkeys(SERVICES, previous) if legacy else saved["versions"]
    originals = dict.fromkeys(SERVICES, saved["old_image"]) if legacy else saved["old_images"]
    new = image_id("parallellines-backend:" + target, target)
    if new != saved["new_image"] or any(
        image_id("parallellines-backend:" + revision(versions[n]), versions[n]) != originals[n]
        for n in SERVICES
    ):
        raise ValueError("backend_pool_image_drift")
    if "api" in roles:
        # 仅已接管的目录或项目需要校验相应主站能力，不改变旧组合版恢复条件。
        catalog = catalog_mode() == "socket"
        if catalog or (ROOT / ".deployment/project-routes").exists():
            labels = candidate_image(versions["api"])["Config"].get("Labels") or {}
            if catalog and labels.get(BRIDGE_LABEL) != BRIDGE_VERSION:
                raise ValueError("backend_pool_requires_catalog_bridge")
    # 已交接的 worker 若退回不认识标记的镜像，会与独立进程同时调度和领取。
    if "worker" in roles and (ROOT / ".deployment/project-jobs").exists():
        candidate_image(versions["worker"])
    if "first_mount" in saved:
        # 仅带本次交接前像的恢复才撤回新增挂载，已分配独立名额后禁止回退旧平台。
        sys.path.insert(0, str(ROOT / "deploy/project-api"))
        try:
            from attach import restore_mount
            restore_mount(saved)
        finally:
            sys.path.pop(0)
    compose = compose_args()
    if not legacy and any(run(*compose, "config", "--hash", n).split()[-1] != saved["config"][n]
                          for n in SERVICES):
        raise ValueError("backend_pool_changed_recipe")
    live = _unchanged(saved)
    # 停止中的容器也必须对应已核准的版本，先完整验证再移动任何别名。
    for name in SERVICES:
        ids = run(*compose, "ps", "-a", "-q", name).splitlines()
        allowed = {originals[name], new} if name in roles else {originals[name]}
        if len(ids) > 1 or (ids and service_image(ids[0]) not in allowed):
            raise ValueError("backend_pool_container_drift")
        tag = "parallellines-" + name + ":latest"
        if run("docker", "image", "inspect", "--format", "{{.Id}}", tag) not in allowed:
            raise ValueError("backend_pool_tag_drift")
    if not legacy and current:
        # 手动退回成功的单角色版本也可能中断，持有与自动恢复相同的未决保护。
        marker = path.with_name("backend-role-pending.json")
        if len(roles) == 1 and not os.path.lexists(marker):
            _pending(target, create=True)
        record_release(ROOT, ["backend"], None)
    for name in roles:
        run("docker", "tag", originals[name], "parallellines-" + name + ":latest")
        if name not in live or service_image(live[name]) != originals[name]:
            if name == "worker" and name in live and (not legacy or (ROOT / ".deployment/admin-operations-enabled").is_file()):
                _idle_worker()
            _up(compose, name)
        if name == "api" and legacy:
            run(*compose, "exec", "-T", "nginx", "nginx", "-s", "reload")
            independent_readiness()
    if not legacy:
        _confirm(saved, versions, compose)
        _save_roles(saved, versions, previous)
        _pending(target, clear=True)
    else:
        live = running_release_containers()
        if any(service_image(live[name]) != originals[name] for name in SERVICES):
            raise ValueError("backend_pool_restore_image_mismatch")
        if check_backend(live, compose) or migration_status(live["api"]) != saved["head"]:
            raise ValueError("backend_pool_restore_config_mismatch")
        record_release(ROOT, ["backend"], previous)
    print("backend_pool_original_restored")


if __name__ == "__main__":
    try:
        command, sha, *args = sys.argv[1:]
        revision(sha)
        if Path.cwd() != ROOT or not (ROOT / ".git").exists():
            raise ValueError("backend_pool_wrong_project")
        if command == "single":
            release_one(sha, *args)
        elif args:
            raise ValueError("backend_pool_invalid_arguments")
        elif command == "prepare":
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
