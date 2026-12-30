"""首次挂载时沿用平台已核验的镜像、角色快照、排他锁和回退程序，不触碰 worker。"""

import json
import os
from pathlib import Path
import sys

HERE = Path(__file__).resolve().parent
sys.path[:0] = [str(HERE), str(HERE.parents[1] / ".github/scripts")]

import admit
import backend_pool_release as pool
from deploy_artifacts import read_release_state, record_release, revision, running_release_containers
from policy import PROJECTS
from release import BASE, ROUTES, Project, private, require
from release_preflight import ROOT, candidate_image, compose_args, guard_switch, run

PENDING = BASE / "project-apis/routes.pending"
CONFIG = "deploy/docker-compose.project-routes.yml"


def sync():
    """确认交接目录移动在两个父目录均持久化。"""
    for folder in (PENDING.parent, ROUTES.parent):
        fd = os.open(folder, os.O_RDONLY | os.O_DIRECTORY | os.O_NOFOLLOW)
        try:
            os.fsync(fd)
        finally:
            os.close(fd)


def restore_mount(saved):
    """普通后端恢复不改路由；只在尚未接管、未启动项目时撤回本次创建的挂载。"""
    require(saved["roles"] == ["api"], "unexpected_roles")
    if not os.path.lexists(ROUTES):
        require(PENDING.stat().st_ino == saved["first_mount"], "wrong_pending")
        return
    require(ROUTES.resolve(strict=True) == ROUTES and ROUTES.stat().st_ino == saved["first_mount"]
            and not os.path.lexists(PENDING) and not list(ROUTES.glob("*.active"))
            and not os.path.lexists(ROUTES / "capacity.json"), "project_already_admitted")
    ROUTES.rename(PENDING)
    sync()


def mount(saved):
    """只追加一个只读目录和一个开关，逐项比较其他主站、任务与网关的有效配方。"""
    previous = compose_args()
    before = json.loads(run(*previous, "config", "--format", "json"))["services"]
    require(CONFIG not in previous and not os.path.lexists(ROUTES), "already_mounted")
    require(PENDING.stat().st_ino == saved["first_mount"], "changed_pending")
    PENDING.rename(ROUTES)
    sync()
    compose = compose_args()
    require(compose.count(CONFIG) == 1, "missing_project_overlay")
    services = json.loads(run(*compose, "config", "--format", "json"))["services"]
    guard_switch(running_release_containers(), services, saved["target"])
    service = services["api"]
    require(service["environment"].pop("PROJECT_ROUTES") == "v1", "wrong_transport")
    matches = [m for m in service["volumes"] if m["target"] == "/run/parallellines-projects"]
    require(len(matches) == 1 and matches[0]["type"] == "bind" and matches[0]["source"] == str(ROUTES)
            and matches[0].get("read_only") is True, "unsafe_mount")
    service["volumes"].remove(matches[0])
    # Compose 不保证两次展开按相同的挂载顺序序列化。
    for specs in (before, services):
        for spec in specs.values():
            if "volumes" in spec:
                spec["volumes"].sort(key=lambda item: item["target"])
    require(services == before, "unrelated_recipe_change")
    return compose


def attach(target):
    """仅接纳已准备六份专户的路由交接，严格排除其他平台变更或迁移。"""
    os.umask(0o077)
    require(os.geteuid() == 0 and Path.cwd() == ROOT and run("git", "rev-parse", "HEAD") == target,
            "wrong_target")
    require(PENDING.resolve(strict=True) == PENDING and private(PENDING / "enabled") == b"v1\n"
            and not list(PENDING.glob("*.active")) and not os.path.lexists(ROUTES), "not_prepared")
    for name in PROJECTS:
        project = Project(name)
        require(private(project.env) and private(PENDING / name / "key") and not os.path.lexists(project.receipt),
                "not_empty_or_missing")
    prior = read_release_state(ROOT)["backend"]
    baseline = revision(json.loads(private(PENDING.parent / "enrollment.json"))["version"])
    require(prior and prior.get("role_versions", {}).get("api", prior["revision"]) == baseline,
            "baseline_changed")
    # 唯一允许的后端源码变化，是将原全站导出排除在业务接管之外。
    paths = run("git", "diff", "--no-renames", "--name-only", baseline, target, "--", "apps/api")
    require(paths == "apps/api/app/core/project_bridge.py", "mixed_backend_inputs")
    require(candidate_image(target)["Config"]["Labels"].get("io.parallellines.project-routing")
            in ("v1-pool12", "v1-pool9"), "incompatible_image")
    print("phase=api_preimage", flush=True)
    saved = pool._snapshot(target, prior, ("api",))
    saved["first_mount"] = PENDING.stat().st_ino
    pool._arm(saved)
    pool._pending(target, create=True)
    try:
        print("phase=readonly_mount", flush=True)
        compose = mount(saved)
        record_release(ROOT, ["backend"], None)
        pool._unchanged(saved)
        print("phase=api_switch", flush=True)
        run("docker", "tag", saved["new_image"], "parallellines-api:latest")
        pool._up(compose, "api")
        versions = {**saved["versions"], "api": target}
        pool._confirm(saved, versions, compose)
        pool._save_roles(saved, versions, target)
        print("phase=capacity_admission", flush=True)
        limit = admit.approve(target)
    except Exception:
        # 回执已持久化时不得再移走路由目录；其余失败由原角色快照精确恢复。
        if not os.path.lexists(ROUTES / "capacity.json"):
            pool.recover(target)
        raise
    pool._pending(target, clear=True)
    print(f"project_capacity_verified=6 api_limit={limit} worker_unchanged=true connected=0", flush=True)


if __name__ == "__main__":
    try:
        attach(revision(sys.argv[1]))
    except Exception as exc:
        reason = str(exc) if type(exc).__name__ in {"Refused", "ValueError"} else type(exc).__name__
        if not reason.replace("_", "").isalnum() or len(reason) > 80:
            reason = type(exc).__name__
        raise SystemExit("project_attach_failed:" + reason) from None
