"""提醒首切与恢复：只换通用任务，主站 API 与已交接的两个私有服务保持在用。"""

import json
import os
from pathlib import Path
import re
import signal
import subprocess
import sys

HERE = Path(__file__).resolve().parent
sys.path[:0] = [str(HERE.parent / "catalog-api"), str(HERE), str(HERE.parents[1] / ".github/scripts")]

import handoff
import handoff_host as host
import handoff_worker as worker
import owner_control
import release_preflight as pre
from deploy_artifacts import read_release_state, record_release, revision
from handoff_host import DEPLOYMENT, ROOT, WORKER_TAG, Refused, require, run

PENDING = DEPLOYMENT / "reminders-handoff-pending.json"
DONE = DEPLOYMENT / "reminders-handoff.json"
ROLLED = DEPLOYMENT / "reminders-handoff-restored.json"
ACCOUNT = DEPLOYMENT / "reminders-account.json"


def phase(name):
    """只输出阶段名，不包含生产环境、任务内容或渠道信息。"""
    print("reminders_stage=" + name, flush=True)


def invoke(program, action, sha, *args):
    """使用原有平台锁和各操作器的固定入口，禁止把原始异常和凭证带回运行器。"""
    phase(program + "_" + action)
    result = subprocess.run(
        [sys.executable, "-I", "-B", str(HERE / (program + ".py")), action, "--revision", sha, *args],
        stdout=subprocess.PIPE, stderr=subprocess.STDOUT, text=True, timeout=540,
    )
    if result.returncode:
        for line in result.stdout.splitlines():
            if re.fullmatch(r"reminders_(release|account)_failed:[a-zA-Z0-9_:-]{1,110}", line):
                print(line, flush=True)
        raise Refused(program + "_" + action + "_failed")
    if program == "release":
        expected = {"prepare": "platform", "pause": "paused", "resume": "reminders",
                    "return-platform": "platform", "unprepare": "platform"}
        marker = owner_control.owner()
        require(expected.get(action, marker) == marker and
                result.stdout.strip() == f"revision={sha} owner={marker} action={action}", "wrong_owner")
        return marker
    require(result.stdout.strip() == "reminders_account_verified action=" + action, "account_unconfirmed")


def save(state, *, new=False):
    """外部副作用之前原子写入本次交接意图。"""
    handoff.write(PENDING, handoff.host.encode(state), new=new)


def common(state):
    """允许原先登记的通用任务、显式待定，或本轮正在交接的容器。"""
    entry = read_release_state(ROOT)["backend"]
    if entry:
        require(entry["revision"] == state["previous"] and entry["containers"]["api"] == state["api"]
                and entry["containers"]["worker"] in (state["old"], state.get("worker"), state.get("restored")),
                "different_backend")
    return entry


def record(state, cid):
    """原版本仍是最后共同基线；工作台和提醒各自按实际容器记录其独立版本。"""
    common(state)
    record_release(ROOT, ["backend"], state["previous"])
    require(common(state)["containers"]["worker"] == cid, "worker_not_recorded")


def prepare(sha, previous, archive, digest):
    """必须在停机前验证原镜像可用、回执、容量、主站未迁移、候选只更改通用任务。"""
    phase("baseline")
    require(hasattr(os, "pidfd_open") and hasattr(signal, "pidfd_send_signal"), "no_process_guard")
    require(not any(os.path.lexists(p) for p in (PENDING, DONE, ACCOUNT, owner_control.ROOT)), "occupied")
    entry = read_release_state(ROOT)["backend"]
    require(entry and entry["revision"] == previous, "unexpected_worker_revision")
    api, old = (entry["containers"][key] for key in ("api", "worker"))
    desk = handoff.load(DEPLOYMENT / "desk-handoff.json", {"api": api, "worker": old})
    run("git", "merge-base", "--is-ancestor", desk["platform"], sha)
    run("git", "diff", "--quiet", desk["platform"], sha, "--", "apps/api/alembic", "apps/api/uv.lock")
    require(pre.desk_mode() == pre.catalog_mode() == "socket" and worker.worker_id() == old, "platform_changed")
    base = worker.compose_base()
    before = pre.candidate_image(previous)
    row = host.inspect(old)
    ref = row["Config"]["Image"]
    require(ref in ("parallellines-worker", WORKER_TAG) and host.inspect(api)["Image"] == desk["bridge"]["image"],
            "wrong_runtime")
    state = dict(platform=sha, previous=previous, old=old, api=api, reference=ref, others=worker.other_services(),
                 api_image=desk["bridge"]["image"], worker_before=dict(revision=previous, image=before["Id"],
                 config=worker.recipe(base, before, False)))
    worker.verify(state, base, old, False)
    if os.path.lexists(ROLLED):
        # 上次在预置时失败，未接触原任务。仅用完整撤回回执接续，无未决结果时才允许新版本。
        restored = handoff.load(ROLLED, {"previous": previous, "restored": old, "api": api})
        parent = revision(restored["platform"])
        require(parent != sha, "same_attempt")
        run("git", "merge-base", "--is-ancestor", parent, sha)
        require(not restored.get("draining") and not restored.get("transferring") and restored["old"] == old,
                "different_preimage")
        run("git", "diff", "--quiet", parent, sha, "--", ".", ":(exclude)deploy/desk-reminders/",
            ":(exclude)apps/api/desk_reminders/")
        history = DEPLOYMENT / ("reminders-handoff-" + parent + ".restored.json")
        if not os.path.lexists(history):
            handoff.write(history, handoff.host.encode(restored))
        require(handoff.load(history, {}) == restored, "archive_changed")
    phase("load_worker")
    image = host.load_bridge(sha, archive, digest)
    target = [*base, "-f", pre.REMINDERS_OVERLAY]
    state["candidate"] = dict(revision=sha, image=image["Id"], config=worker.recipe(target, image, True))
    require(state["candidate"]["config"] != state["worker_before"]["config"], "same_recipe")
    run("docker", "run", "--rm", "--pull", "never", "--network", "none", "--read-only",
        "--cap-drop", "ALL", "--security-opt", "no-new-privileges:true", "--entrypoint", "python",
        image["Id"], "-B", "-c", "from app.workers import background_jobs, worker_state", seconds=60)
    return state, target


def restore(state):
    """只在确认单一归属后恢复；恢复期间不能接管其他发布，也不能修改任务状态。"""
    phase("restore")
    sha = state["platform"]
    worker.retained(state)
    prior = common(state)
    base = worker.compose_base()
    original = state["worker_before"]
    require(worker.recipe(base, pre.candidate_image(state["previous"]), False) == original["config"],
            "old_config_changed")
    alias = run("docker", "image", "inspect", "--format", "{{.Id}}", WORKER_TAG)
    require(alias == original["image"] or (state.get("starting") and alias == state["candidate"]["image"]),
            "unknown_worker_tag")
    cid = worker.worker_id()
    new = False
    if cid:
        new = host.inspect(cid)["Image"] != original["image"]
        if new:
            require(state.get("starting") and cid == state.get("worker", cid), "different_worker")
        else:
            require(cid == state["old"] or (state.get("restoring") and cid == state.get("restored", cid)),
                    "different_original")
        worker.owned(state, cid, new)
    if state.get("transferring") and not state.get("returned"):
        require(new and cid == state["worker"], "cannot_confirm_owner")
        # 如已开始消费，先暂停并取得同一代心跳；结果未知时停在暂停，不手工补发。
        if owner_control.owner() == "reminders":
            invoke("release", "pause", sha)
        if owner_control.owner() == "paused":
            invoke("release", "return-platform", sha)
        require(owner_control.owner() == "platform", "ownership_unresolved")
        state["returned"] = True
        save(state)
    if new:
        worker.stop(state, cid, True)
    if not new and cid and host.inspect(cid)["State"]["Running"]:
        row = host.inspect(cid)
        if state.get("draining") and worker.status(row["State"]["Pid"])[0] == "T":
            fd = os.pidfd_open(row["State"]["Pid"])
            try:
                require(host.inspect(cid)["State"]["Pid"] == row["State"]["Pid"], "changed_pid")
                signal.pidfd_send_signal(fd, signal.SIGCONT)
            finally:
                os.close(fd)
        if row["HostConfig"]["RestartPolicy"]["Name"] == "no":
            run("docker", "update", "--restart=unless-stopped", cid)
    else:
        require(state.get("draining"), "original_missing")
        worker.idle(state)
        if prior:
            record_release(ROOT, ["backend"], None)
        state["restoring"] = True
        save(state)
        cid = worker.start(state, base, False)
    state["restored"] = cid
    save(state)
    if state.get("draining"):
        worker.verify(state, base, cid, False)
    if state.get("draining") or not prior:
        record(state, cid)
    if os.path.lexists(ACCOUNT):
        if state.get("provisioned") and not state.get("removed"):
            invoke("release", "unprepare", sha)
            state["removed"] = True
            save(state)
        invoke("account", "cleanup", sha)
    require(not os.path.lexists(ACCOUNT) and not os.path.lexists(owner_control.ROOT), "cleanup_unconfirmed")
    if pre.catalog_file(DONE, 0o600):
        handoff.load(DONE, {"platform": sha, "worker": state["worker"]})
        DONE.unlink()
    PENDING.replace(ROLLED)
    handoff.sync_parent(ROLLED)
    phase("restored")


def activate(sha, previous, service_file, service_digest, worker_file, worker_digest):
    """先开待命，换一次通用任务，再按暂停、确认、转交三个步骤启用。"""
    state, target = prepare(sha, previous, worker_file, worker_digest)
    save(state, new=True)
    try:
        invoke("account", "provision", sha)
        state["provisioned"] = True
        save(state)
        invoke("release", "prepare", sha, "--archive", service_file, "--digest", service_digest)
        worker.retained(state)
        require(common(state)["containers"]["worker"] == state["old"], "worker_changed")
        phase("drain")
        state["draining"] = True
        save(state)
        record_release(ROOT, ["backend"], None)
        worker.stop(state, state["old"], False)
        phase("switch")
        state["starting"] = True
        save(state)
        state["worker"] = worker.start(state, target, True)
        save(state)
        worker.verify(state, target, state["worker"], True)
        record(state, state["worker"])
        state["transferring"] = True
        save(state)
        invoke("release", "pause", sha)
        invoke("release", "resume", sha)
        worker.retained(state)
    except Exception:
        restore(handoff.load(PENDING, {"platform": sha, "previous": previous}))
        raise
    PENDING.replace(DONE)
    handoff.sync_parent(DONE)


def main():
    """首切按原 worker 授权；后续服务级操作只改变提醒容器或调度权。"""
    os.umask(0o077)
    action, sha, expected, *archives = sys.argv[1:]
    revision(sha)
    revision(expected)
    require(os.geteuid() == 0 and sys.flags.isolated and Path.cwd() == ROOT
            and DEPLOYMENT.resolve(strict=True) == DEPLOYMENT, "wrong_host")
    run("git", "diff", "--quiet", "HEAD", "--")
    current = run("git", "rev-parse", "HEAD")
    if action == "recover":
        restore(handoff.load(PENDING, {"platform": sha, "previous": expected}))
    elif action == "activate":
        require(current == sha, "wrong_checkout")
        activate(sha, expected, *archives)
    else:
        require(pre.reminders_mode() == "managed", "not_managed")
        if action == "rollback":
            state = handoff.load(DONE, {"platform": sha, "previous": expected})
            require(common(state)["containers"]["worker"] == state["worker"], "newer_worker")
            release = json.loads(handoff.stage.private(owner_control.ROOT / "state.json", 65536))
            require(release["current"]["revision"] == sha and not release["previous"]
                    and not release["pending"], "independent_update")
            save(state, new=True)
            restore(state)
        else:
            require(action in ("verify", "pause", "resume", "return-platform",
                               "publish", "recover-service", "rollback-service"), "unknown_operation")
            args = [] if action in ("verify", "pause", "resume", "return-platform") else ["--expected", expected]
            if action == "publish":
                require(current == sha and len(archives) == 2, "wrong_candidate")
                args.extend(("--archive", archives[0], "--digest", archives[1]))
            invoke("release", action.split("-")[0], sha, *args)
    print(f"reminders_handoff_verified action={action} revision={sha}")


if __name__ == "__main__":
    try:
        main()
    except Exception as exc:
        reason = str(exc) if isinstance(exc, Refused) else type(exc).__name__
        raise SystemExit("reminders_handoff_failed:" + reason) from None
