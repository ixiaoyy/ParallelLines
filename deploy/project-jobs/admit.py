"""首次接入任务归属目录。需单独批准；不开户、不换业务镜像、不改变现有任务归属。"""

import argparse
import json
import os
from pathlib import Path
import runpy
import subprocess
import sys
import tempfile

HERE = Path(__file__).resolve().parent
ROOT = HERE.parents[1]
sys.path[:0] = [str(ROOT / ".github/scripts"), str(ROOT / "deploy/project-api")]
import backend_pool_release as pool
import release_preflight as pre
from deploy_artifacts import read_release_state, revision
from release import BASE, persist, private, require

HOME = BASE / "project-jobs"
PENDING = BASE / "job-mount-pending.json"
PROJECTS = ("admin", "desk", "afei")


def setup(version):
    """仅在真实主 API 上限已为 9 时准备空槽，初始调度全部归平台。"""
    require(not any(os.path.lexists(p) for p in (HOME, PENDING, BASE / "backend-role-pending.json")),
            "job_slot_taken")
    prior = read_release_state(ROOT)["backend"]
    require(prior and pool._base(prior) == version, "wrong_baseline")
    versions = prior.get("role_versions", dict.fromkeys(pool.SERVICES, prior["revision"]))
    saved = pool._snapshot(versions["worker"], prior, ("worker",))
    saved["control_revision"] = version
    saved["worker_id"] = prior["containers"]["worker"]
    api = prior["containers"]["api"]
    require(pre.verify_pool("api", api) == 9, "capacity_not_ready")
    for role in pool.SERVICES:
        labels = pre.candidate_image(versions[role])["Config"]["Labels"]
        require(labels.get(pre.ROUTING_LABEL) == "v1-pool9"
                and labels.get("io.parallellines.job-ownership") == "v1", "unsupported_generation")
    require(pre.REMINDERS_OVERLAY in pre.compose_args(), "drain_not_supported")
    # 完整配方只在内存中对照；挂载后只允许新增这处受控只读目录及其启用开关。
    original = json.loads(pre.run(*pre.compose_args(), "config", "--format", "json"))["services"]
    with tempfile.TemporaryDirectory(dir=BASE) as temp:
        root = Path(temp) / "jobs"
        root.mkdir(mode=0o700)
        persist(root / "capacity.json", json.dumps(dict(
            version=versions["api"], api=9, projects=6, jobs=3, reserve=4,
        )).encode())
        (root / "owners").mkdir()
        for name in PROJECTS:
            (root / name).mkdir(mode=0o700)
            owner = root / "owners" / name
            owner.mkdir()
            owner.chmod(0o755)
            persist(owner / "owner", b"platform\n")
            (owner / "owner").chmod(0o644)
        (root / "owners").chmod(0o755)
        saved["control_inode"] = root.stat().st_ino
        # 先落回执再移动；断电前若未移动，原 worker 未更换，恢复只需核对原实例。
        persist(PENDING, json.dumps(saved).encode())
        root.rename(HOME)
    return saved, original


def finish(saved, compose):
    """复核本次 worker 与原 API 身份、程序版本、数据库迁移头和任务心跳。"""
    pool._confirm(saved, saved["versions"], compose)
    pool._save_roles(saved, saved["versions"], saved["previous"])
    persist(PENDING, None)


def restore(version):
    """仅撤回未确认的空控制目录，后台已开始使用专户时绝不自动退回老执行链。"""
    saved = json.loads(private(PENDING))
    require(saved["control_revision"] == version and saved["roles"] == ["worker"], "stale_job_recovery")
    live = pool._unchanged(saved)
    if os.path.lexists(HOME):
        require(HOME.resolve(strict=True) == HOME and HOME.stat().st_ino == saved["control_inode"]
                and HOME.stat().st_uid == 0, "unexpected_job_mount")
        for name in PROJECTS:
            require(not any((HOME / name).iterdir()) and
                    (HOME / "owners" / name / "owner").read_bytes() == b"platform\n", "already_transferred")
        # 保留本次空挂载前像，不复用固定暂存名，允许在确认恢复后重新准备。
        archived = BASE / ("job-mount-restored-" + str(saved["control_inode"]))
        require(not os.path.lexists(archived), "unexpected_control")
        HOME.rename(archived)
    compose = pre.compose_args()
    require(pre.JOB_OVERLAY not in compose and all(
        pre.run(*compose, "config", "--hash", name).split()[-1] == saved["config"][name]
        for name in pool.SERVICES
    ), "changed_preimage")
    cid = live.get("worker")
    if cid:
        require(pool.service_image(cid) == saved["old_images"]["worker"], "newer_worker")
    # 原进程未退出时不为了恢复再停一次；其余情况只能用确认过的原镜像。
    if cid != saved["worker_id"]:
        require(pool._image("worker", saved["versions"]["worker"]) == saved["old_images"]["worker"],
                "wrong_worker_image")
        pool._up(compose, "worker")
    finish(saved, compose)


def attach(version):
    """只重建同版通用 worker 一次，原地挂载只读目录；超时保留未决状态。"""
    saved, original = setup(version)
    try:
        compose = pre.compose_args()
        require(pre.JOB_OVERLAY in compose, "overlay_missing")
        services = json.loads(pre.run(*compose, "config", "--format", "json"))["services"]
        pre.job_recipe(services, True, pre.candidate_image(saved["target"]))
        worker = services["worker"]
        worker["environment"].pop("PROJECT_JOB_OWNERS")
        worker["volumes"] = [v for v in worker["volumes"] if v["target"] != "/run/parallellines-job-owners"]
        for chain in (services, original):
            for service in chain.values():
                if "volumes" in service:
                    service["volumes"].sort(key=lambda v: v["target"])
        require(original == services, "unexpected_overlay_change")
        require(pool._unchanged(saved).get("worker") == saved["worker_id"], "worker_changed")
        require(pool._image("worker", saved["versions"]["worker"]) == saved["old_images"]["worker"],
                "wrong_worker_image")
        pool._up(compose, "worker")
        finish(saved, compose)
    except subprocess.TimeoutExpired:
        raise ValueError("job_mount_unconfirmed") from None
    except Exception:
        if os.path.lexists(PENDING):
            restore(version)
        raise


if __name__ == "__main__":
    parser = argparse.ArgumentParser()
    parser.add_argument("action", choices=("attach", "recover"))
    parser.add_argument("version", type=revision)
    args = parser.parse_args()
    try:
        require(os.geteuid() == 0 and sys.flags.isolated and sys.dont_write_bytecode
                and ROOT == pre.ROOT == Path.cwd() and pre.run("git", "rev-parse", "HEAD") == args.version,
                "wrong_checkout")
        os.umask(0o077)
        lock = runpy.run_path(str(ROOT / "deploy/nginx/run-deploy-with-tls-lock.py"))
        with lock["existing_tls_lock"](lock["LOCK_FILE"]):
            os.environ["DEPLOY_JOB"] = "project-jobs-attach"
            (attach if args.action == "attach" else restore)(args.version)
        print("job_control=" + args.action + " version=" + args.version)
    except Exception as exc:
        raise SystemExit("job_admission_failed:" + type(exc).__name__) from None
