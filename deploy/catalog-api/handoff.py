"""首次接管和精确恢复。外层必须持有生产 TLS 排他锁；不执行仓库同步或安装。"""

import argparse
import json
import os
from pathlib import Path
import signal
import sys
import tempfile

HERE = Path(__file__).resolve().parent
sys.path[:0] = [str(HERE), str(HERE.parents[1] / ".github/scripts")]

import catalog_host as host
import handoff_host as machine
import release_preflight as pre
import stage
from backend_pool_release import image_id
from deploy_artifacts import read_release_state, record_release, revision, running_release_containers
from handoff_host import API_TAG, CATALOG_OVERLAY, DEPLOYMENT, ROOT, Refused, require, run

PENDING = DEPLOYMENT / "catalog-handoff-pending.json"
RECEIPT = DEPLOYMENT / "catalog-handoff.json"
ENABLED = DEPLOYMENT / "catalog-handoff-enabled"
ACTIVE = stage.ROOT / "run/active"


def archived(state):
    """只保留该次平台交接的恢复记录，不复用另一版本的恢复权限。"""
    return DEPLOYMENT / ("catalog-handoff-" + revision(state["platform"]) + ".restored.json")


def sync_parent(path):
    """在下一步操作前持久化登记变更。"""
    fd = os.open(path.parent, os.O_RDONLY | os.O_DIRECTORY | os.O_NOFOLLOW)
    try:
        os.fsync(fd)
    finally:
        os.close(fd)


def write(path, data, *, new=True):
    """只在原文件系统内登记；新标记不能覆盖已有的交接或不明来源的文件。"""
    with tempfile.TemporaryDirectory(dir=DEPLOYMENT) as folder:
        temp = Path(folder) / "handoff"
        with temp.open("xb") as stream:
            if path == ENABLED:
                os.fchmod(stream.fileno(), 0o644)
            stream.write(data)
            stream.flush()
            os.fsync(stream.fileno())
        if new:
            os.link(temp, path, follow_symlinks=False)
            temp.unlink()
        else:
            require(pre.catalog_file(path, 0o600), "pending_disappeared")
            temp.replace(path)
        sync_parent(path)


def save(state, *, start=False):
    """先记录不可逆步骤所需的确切前像；进程中断后只恢复记录所属版本。"""
    write(PENDING, host.encode(state), new=start)


def load(path, versions):
    """拒绝不同交接、后续新版本或字段不完整的状态。"""
    require(pre.catalog_file(path, 0o600), "missing_receipt")
    state = json.loads(stage.private(path, 65536))
    require(all(state[key] == value for key, value in versions.items()), "revision_drift")
    return state


def remove_marker(path):
    """只能撤下被核实为 root 持有的原 v1 标记，不能删除其他程序写入的记录。"""
    if pre.catalog_file(path, 0o644 if path == ENABLED else 0o600, marker=True):
        path.unlink()
        sync_parent(path)


def backup_tag(state):
    """恢复镜像使用专有保留标签，与日常 latest 和原提交号同时核对。"""
    return "parallellines-api:catalog-before-" + state["platform"]


def restore_image(state):
    """不要求新实例健康，只确认旧镜像仍为原不可变内容。"""
    for name in (backup_tag(state), machine.BACKEND + state["previous"]):
        require(image_id(name, state["previous"]) == state["original"]["image"], "missing_old_image")
    # 原 API 可能已停；只信已经验过私有策略的旧镜像和前像，清理任务单独复核。
    require(state["covers"] == machine.cover_snapshot(state["previous"]), "fallback_storage_changed")
    machine.check_covers(state, state["worker"])
    return pre.candidate_image(state["previous"])


def common_receipt(state):
    """只允许原共同基线或本次先行置空的 backend，不更改其他交付单元。"""
    old = read_release_state(ROOT)["backend"]
    if old:
        require(old["revision"] == state["worker_before"]["revision"]
                and old["containers"]["worker"] == state["worker"]
                and old["containers"]["api"] in {state["original"]["cid"], state.get("api"),
                                                 state.get("restored")}, "later_backend_release")
    return old


def installed(state, compose, *, enabled, legacy=False):
    """按角色校验实际镜像、进程、挂载、环境、连接池及迁移头，不能用健康页代替。"""
    live = running_release_containers()
    cid = state["api"] if enabled else state.get("restored", state["original"]["cid"])
    require(live["api"] == cid == machine.api_id(), "api_replaced")
    machine.worker_unchanged(state)
    machine.check_covers(state, state["worker"])
    require(not legacy or (not enabled and not state.get("api") and not state.get("restored")),
            "invalid_legacy_check")
    machine.check_covers(state, cid, legacy=legacy)
    row = machine.api_owned(state, cid, enabled)
    require(row["HostConfig"]["RestartPolicy"]["Name"] == "unless-stopped"
            and row["State"]["Health"]["Status"] == "healthy", "api_health")
    version = state["platform"] if enabled else state["previous"]
    require(image_id(API_TAG, version) == row["Image"], "api_tag_drift")
    require(not pre.check_backend(live, compose), "backend_config")
    for name in ("api", "worker"):
        pre.verify_pool(name, live[name])
    require(pre.migration_status(cid) == state["head"], "schema_drift")


def record(state, cid):
    """共享回执始终登记两者原来的共同代码基线；新的主 API 提交号只记在独立回执。"""
    common_receipt(state)
    record_release(ROOT, ["backend"], state["worker_before"]["revision"])
    require(common_receipt(state)["containers"] == {"api": cid, "worker": state["worker"]},
            "backend_not_recorded")


def prepare(versions, archive, digest):
    """停机前确认完整旧配方可重建、两代单实例预算、目录预置回执和真实健康。"""
    require(hasattr(os, "pidfd_open") and hasattr(signal, "pidfd_send_signal"), "drain_unavailable")
    require(pre.catalog_mode() == "embedded" and not os.path.lexists(archived(versions)), "already_used")
    head = machine.sources(**versions)
    old = read_release_state(ROOT)["backend"]
    require(old and old["containers"].keys() == {"api", "worker"}, "wrong_backend")
    # 回执里的共同基线由仍在运行的 worker 证明；主 API 的实际版本另与审批输入核对。
    worker_before = machine.worker_preimage(versions["previous"], revision(old["revision"]))
    covers = machine.cover_snapshot(versions["previous"])
    catalog = versions["catalog"]
    approval = machine.catalog_ready(catalog, active=False)
    base = machine.compose_base()
    target = [*base, "-f", CATALOG_OVERLAY]
    before = pre.candidate_image(versions["previous"])
    same_image = versions["platform"] == versions["previous"]
    if same_image:
        # 升级后的同一镜像切换的是配方、挂载和容器，不重复构建或覆盖已有标签。
        import api_upgrade
        api_upgrade.require_upgraded(versions, old, before)
        after = before
    else:
        after = machine.load_bridge(versions["platform"], archive, digest)
    cid, worker = (old["containers"][key] for key in ("api", "worker"))
    ref = machine.inspect(cid)["Config"]["Image"]
    require(ref in ("parallellines-api", API_TAG)
            and (before["Id"] == after["Id"]) == same_image, "api_reference")
    state = {
        **versions, "head": head, "reference": ref, "others": machine.members(), "worker": worker,
        "covers": covers,
        "worker_before": worker_before,
        "worker_config": machine.inspect(worker)["Config"]["Labels"][machine.HASH],
        "catalog_id": host.container(), "catalog_receipt": approval,
        "original": {"cid": cid, "image": before["Id"],
                     "config": machine.recipe(base, before, enabled=False)},
        "bridge": {"image": after["Id"], "config": machine.recipe(target, after, enabled=True)},
    }
    require(state["bridge"]["config"] != state["original"]["config"], "bridge_recipe_not_distinct")
    installed(state, base, enabled=False)
    require(machine.catalog_identity(state) == "running", "catalog_not_running")
    state["catalog_image"] = machine.inspect(state["catalog_id"])["Image"]
    machine.check_covers(state, state["catalog_id"], catalog=True)
    machine.public_ready(None)
    # 保留原提交标签及独立备份，不替代同名但内容不同的恢复镜像。
    tag = backup_tag(state)
    prior = run("docker", "image", "ls", "--no-trunc", "-q", tag)
    require(not prior or prior == before["Id"], "backup_tag_conflict")
    if not prior:
        run("docker", "tag", before["Id"], tag)
    restore_image(state)
    return state, target


def check_active(state):
    """首切真实入口、私有入口和两组回执必须同时匹配。"""
    require(pre.catalog_file(ACTIVE, 0o600, marker=True)
            and pre.catalog_file(ENABLED, 0o644, marker=True), "marker_missing")
    require(machine.catalog_identity(state) == "running", "catalog_not_running")
    require(machine.catalog_ready(state["catalog"], active=True) == state["catalog_receipt"],
            "catalog_receipt_changed")
    machine.check_covers(state, state["catalog_id"], catalog=True)
    machine.public_ready(state["catalog"])


def activate(versions, archive, digest):
    """必须先终止旧写入方，核准新主 API 处于只转交模式后才打开目录入口。"""
    state, target = prepare(versions, archive, digest)
    save(state, start=True)
    try:
        record_release(ROOT, ["backend"], None)
        machine.graceful_api_stop(state, state["original"]["cid"], enabled=False)
        require(machine.catalog_identity(state) == "running", "catalog_unavailable")
        require(image_id(API_TAG, state["previous"]) == state["original"]["image"], "tag_changed")
        if state["bridge"]["image"] != state["original"]["image"]:
            run("docker", "tag", state["bridge"]["image"], API_TAG)
        state["starting_bridge"] = True
        save(state)
        state["api"] = machine.up(state, target, enabled=True)
        save(state)
        installed(state, target, enabled=True)
        # 此前候选转交请求只能失败，绝不回到本地写。先确认目录仍就绪再发布标记。
        machine.catalog_ready(state["catalog"], active=False)
        machine.check_covers(state, state["catalog_id"], catalog=True)
        write(ACTIVE, b"v1\n")
        state["catalog_exposed"] = True
        save(state)
        write(ENABLED, b"v1\n")
        check_active(state)
        record(state, state["api"])
        write(RECEIPT, host.encode(state))
    except Exception:
        restore(load(PENDING, versions))
        raise Refused("activation_failed_previous_restored") from None
    PENDING.unlink()
    sync_parent(PENDING)


def drain_catalog(state):
    """先撤标记再等待本次目录正常退出。已转交的写入可能比主站 HTTP 超时更晚结束。"""
    if os.path.lexists(ACTIVE) or os.path.lexists(ENABLED):
        state["catalog_exposed"] = True
        save(state)
    remove_marker(ACTIVE)
    remove_marker(ENABLED)
    if state.get("catalog_exposed"):
        # 首次打开之前失败，原私有服务仍是预置状态，不应随主站恢复而停止。
        machine.stop_catalog(state)


def restore(state):
    """中断与回退都沿用原镜像和原配方；不要求故障目录、新 API 或网关回源先恢复。"""
    prior = common_receipt(state)
    machine.worker_unchanged(state)
    old = restore_image(state)
    base = machine.compose_base(pending=True)
    require(machine.recipe(base, old, enabled=False) == state["original"]["config"], "base_changed")
    alias = run("docker", "image", "inspect", "--format", "{{.Id}}", API_TAG)
    require(alias in (state["bridge"]["image"], old["Id"]), "api_tag_changed")
    cid = machine.api_id()
    # 只接管旧实例、本次创建的桥接实例、或本次恢复已建立的旧镜像实例。
    old_instance = False
    if cid:
        # 同一镜像切换前后 ID 可相同，旧版身份还需核对配置摘要及实际容器号。
        row = machine.inspect(cid)
        old_instance = (row["Image"] == old["Id"]
                        and row["Config"]["Labels"][machine.HASH] == state["original"]["config"])
        if old_instance:
            require(cid == state["original"]["cid"] or state.get("restoring"), "unknown_previous")
            machine.api_owned(state, cid, False)
        else:
            require(state.get("starting_bridge") and state.get("api", cid) == cid, "unknown_bridge")
            machine.api_owned(state, cid, True)
    if prior:
        record_release(ROOT, ["backend"], None)
    if cid and not old_instance:
        machine.graceful_api_stop(state, cid, enabled=True)
    drain_catalog(state)
    if alias != old["Id"]:
        run("docker", "tag", old["Id"], API_TAG)
    if old_instance and machine.inspect(cid)["State"]["Running"]:
        if machine.inspect(cid)["HostConfig"]["RestartPolicy"]["Name"] == "no":
            run("docker", "update", "--restart=unless-stopped", cid)
    else:
        state["restoring"] = True
        save(state)
        cid = machine.up(state, base, enabled=False)
    state["restored"] = cid
    save(state)
    installed(state, base, enabled=False)
    machine.public_ready(None)
    record(state, cid)
    if pre.catalog_file(RECEIPT, 0o600):
        success = json.loads(stage.private(RECEIPT, 65536))
        require(all(state[k] == v for k, v in success.items()), "unrelated_receipt")
        RECEIPT.unlink()
    PENDING.replace(archived(state))
    sync_parent(PENDING)


def resume(state):
    """恢复私有待命能力，只启动本次正常停下的原目录容器；不能重新开放写入。"""
    require(pre.catalog_mode() == "embedded" and state.get("catalog_exposed")
            and common_receipt(state)["containers"]["api"] == state["restored"],
            "not_our_restoration")
    installed(state, machine.compose_base(), enabled=False)
    require(machine.catalog_identity(state) == "exited", "not_stopped")
    try:
        run("docker", "start", state["catalog_id"], seconds=90)
        require(machine.catalog_ready(state["catalog"], active=False) == state["catalog_receipt"],
                "catalog_restart_unverified")
        machine.check_covers(state, state["catalog_id"], catalog=True)
    except Exception:
        if machine.catalog_identity(state) == "running":
            run("docker", "stop", "--timeout", "-1", state["catalog_id"], seconds=155)
        raise
    machine.public_ready(None)


def main():
    """仅接受同一已复核交接的三个完整提交号，不接受外部命令或路径。"""
    parser = argparse.ArgumentParser()
    import api_upgrade

    parser.add_argument("operation", choices=(
        "reserve", "activate", "verify", "recover", "rollback", "resume", *api_upgrade.ACTIONS,
    ))
    for name in ("platform", "catalog", "previous"):
        parser.add_argument("--" + name, required=True, type=revision)
    parser.add_argument("--archive")
    parser.add_argument("--digest")
    args = vars(parser.parse_args())
    action = args.pop("operation")
    archive, digest = args.pop("archive"), args.pop("digest")
    if action in ("reserve", "upgrade") or (action == "activate" and args["platform"] != args["previous"]):
        require(archive and digest, "missing_transfer")
    else:
        require(archive is None and digest is None, "unexpected_transfer")
    os.umask(0o077)
    require(os.geteuid() == 0 and Path.cwd() == ROOT and DEPLOYMENT.resolve(strict=True) == DEPLOYMENT
            and run("git", "rev-parse", "HEAD") == args["platform"], "unapproved_checkout")
    run("git", "diff", "--quiet", "HEAD", "--")
    if action == "reserve":
        import reserve

        reserve.prepare(args, archive, digest)
    elif action in api_upgrade.ACTIONS:
        api_upgrade.execute(action, args, archive, digest)
    elif os.path.lexists(api_upgrade.PENDING):
        raise Refused("api_upgrade_pending")
    elif action == "activate":
        activate(args, archive, digest)
    elif action == "verify":
        state = load(RECEIPT, args)
        require(pre.catalog_mode() == "socket" and common_receipt(state)["containers"]["api"]
                == state["api"], "receipt_drift")
        installed(state, pre.compose_args(), enabled=True)
        check_active(state)
    elif action == "resume":
        resume(load(archived(args), args))
    else:
        if action == "rollback":
            state = load(RECEIPT, args)
            # 显式回退必须先确认仍是本轮交接；不因后续替换误写 pending 阻塞其他部署。
            require(common_receipt(state)["containers"]["api"] == state["api"], "later_release")
            machine.worker_unchanged(state)
            restore_image(state)
            cid = machine.api_id()
            if cid:
                require(cid == state["api"], "newer_api")
                machine.api_owned(state, cid, True)
            save(state, start=True)
        else:
            state = load(PENDING, args)
        restore(state)
    print(f"catalog_handoff_verified action={action} platform={args['platform']} catalog={args['catalog']}")


if __name__ == "__main__":
    try:
        main()
    except Exception as exc:
        reason = str(exc) if isinstance(exc, Refused) else type(exc).__name__
        print("catalog_handoff_failed:" + reason, file=sys.stderr)
        raise SystemExit(1) from None
