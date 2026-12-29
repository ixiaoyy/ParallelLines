"""只升级主站的组合版 API。故障时只允许恢复已核准的私有写入备用版。"""

import os
import signal

import catalog_host as host
import handoff
import handoff_host as machine
import release_preflight as pre
from backend_pool_release import image_id
from deploy_artifacts import read_release_state, record_release, revision
from handoff_host import API_TAG, BACKEND, DEPLOYMENT, ROOT, Refused, require, run

ACTIONS = ("upgrade", "verify-api", "recover-api", "rollback-api")
PENDING = DEPLOYMENT / "catalog-api-upgrade-pending.json"
RECEIPT = DEPLOYMENT / "catalog-api-upgrade.json"


def archived(versions):
    """不同升级各自保留恢复结果，不能把历史失败当作本次成功。"""
    return DEPLOYMENT / ("catalog-api-upgrade-" + revision(versions["platform"]) + ".restored.json")


def save(state, *, start=False):
    """在中断可能导致线上状态未知的步骤前保留当前操作意图与目标。"""
    handoff.write(PENDING, host.encode(state), new=start)


def embedded(*, pending=False):
    """与历史切流互斥；只有自己的未决操作可以读取受保护的原配方。"""
    for path in (handoff.PENDING, handoff.RECEIPT, handoff.ENABLED, handoff.ACTIVE):
        require(not os.path.lexists(path), "catalog_handoff_in_progress")
    require(pre.catalog_mode(recovery=pending) == "embedded", "must_be_embedded")
    return machine.compose_base(pending=pending)


def versions_of(state):
    """只向备用版校验器传递获准的三项版本，不传其他回执内容。"""
    return {key: state[key] for key in ("platform", "catalog", "previous")}


def approved_spare(versions):
    """备用镜像是以目录提交构建的主站组合镜像，不是独立目录容器镜像。"""
    from reserve import verify_reserved

    spare = pre.candidate_image(versions["catalog"])
    require(spare["Id"] == verify_reserved(versions), "reserve_identity_drift")
    return spare


def api_view(state, key, cid):
    """复用主站原角色核验，只将选定版本投影为当前组合 API，不启用 socket 配方。"""
    viewed = {**state, "previous": state[key], "original": {**state["images"][key], "cid": cid}}
    viewed.pop("restored", None)
    return viewed


def sources(versions):
    """核对 API、备用和旧版的源代码关系，禁止把其他后端改动或迁移夹带进来。"""
    platform, catalog, previous = (versions[key] for key in ("platform", "catalog", "previous"))
    require(platform != previous and platform != catalog, "invalid_upgrade_versions")
    for parent in (catalog, previous):
        run("git", "merge-base", "--is-ancestor", parent, platform)
    run("git", "diff", "--quiet", "--no-renames", catalog, platform, "--", "apps/api")
    run("git", "diff", "--quiet", "--no-renames", previous, platform, "--", "apps/api",
        ":(exclude)apps/api/catalog_api/", ":(exclude)apps/api/tests/",
        "docker-compose.yml", "deploy/docker-compose.worker-isolation.yml",
        "deploy/docker-compose.migration.yml")
    chain = pre.migration_chain(platform)
    require(chain == pre.migration_chain(previous), "upgrade_schema_changed")
    return chain[-1]


def validate_spare(state, compose):
    """停机和恢复之前确认可恢复镜像、真实数据目录、配置与清理任务都未变化。"""
    machine.worker_unchanged(state)
    machine.check_covers(state, state["worker"])
    require(state["covers"] == machine.cover_snapshot(state["catalog"]), "reserve_cover_drift")
    spare = approved_spare(versions_of(state))
    require(spare["Id"] == state["images"]["catalog"]["image"]
            and machine.recipe(compose, spare, enabled=False) == state["images"]["catalog"]["config"],
            "reserve_changed")


def prepare(versions, archive, digest):
    """先验旧版和两份安全组合镜像，再允许产生未决记录。此阶段不停止任何进程。"""
    require(hasattr(os, "pidfd_open") and hasattr(signal, "pidfd_send_signal"), "drain_unavailable")
    require(not any(os.path.lexists(path) for path in (PENDING, RECEIPT, archived(versions))),
            "upgrade_already_recorded")
    compose = embedded()
    head = sources(versions)
    old = read_release_state(ROOT)["backend"]
    require(old and old["containers"].keys() == {"api", "worker"}, "unknown_backend")
    # 仍以实际 worker 对应的共同基线核对，禁止假定它也会随 API 升级。
    worker_before = machine.worker_preimage(versions["previous"], revision(old["revision"]))
    covers = machine.cover_snapshot(versions["catalog"])
    require(machine.private_source(versions["platform"]) == covers["source"], "policy_changed")
    before = pre.candidate_image(versions["previous"])
    backup = approved_spare(versions)
    cid, worker = (old["containers"][name] for name in ("api", "worker"))
    reference = machine.inspect(cid)["Config"]["Image"]
    require(reference in ("parallellines-api", API_TAG), "unknown_api_reference")
    state = {
        **versions, "head": head, "worker": worker, "worker_before": worker_before,
        "worker_config": machine.inspect(worker)["Config"]["Labels"][machine.HASH],
        "others": machine.members(), "reference": reference, "covers": covers,
        "original": {"cid": cid, "image": before["Id"],
                     "config": machine.recipe(compose, before, enabled=False)},
    }
    handoff.installed(state, compose, enabled=False, legacy=True)
    machine.public_ready(None)
    candidate = machine.load_bridge(versions["platform"], archive, digest)
    require((candidate["Config"].get("Labels") or {}).get(pre.BRIDGE_LABEL) == pre.BRIDGE_VERSION,
            "missing_bridge_capability")
    state["images"] = {
        "previous": state["original"],
        "catalog": {"image": backup["Id"], "config": machine.recipe(compose, backup, enabled=False)},
        "platform": {"image": candidate["Id"], "config": machine.recipe(compose, candidate, enabled=False)},
    }
    # 相同配方只能改变 API 的镜像；worker 环境和上传挂载必须保持原样。
    require(all(record["config"] == state["original"]["config"] for record in state["images"].values()),
            "unexpected_upgrade_recipe")
    validate_spare(state, compose)
    return state, compose


def require_upgraded(versions, old, image):
    """同版交接只认刚通过的组合升级，不能凭标签认领被其他人换过的实例。"""
    require(not os.path.lexists(PENDING), "api_upgrade_pending")
    state = handoff.load(RECEIPT, {k: versions[k] for k in ("platform", "catalog")})
    require(state["images"]["platform"]["image"] == image["Id"]
            and old["containers"] == {"api": state["api"], "worker": state["worker"]}
            and state["worker_before"]["revision"] == old["revision"], "upgrade_baseline_changed")
    machine.worker_unchanged(state)


def confirm(state, compose, key, cid):
    """只验嵌入式主站，确认版本、实际配置及两个上传子目录；不接触目录服务。"""
    handoff.installed(api_view(state, key, cid), compose, enabled=False)
    machine.public_ready(None)


def start_safe(state, compose, key):
    """只允许启动新组合镜像或安全备用镜像，绝不把旧版公开上传入口重新带回。"""
    require(key in ("platform", "catalog"), "unsafe_restore_target")
    version = state[key]
    expected = state["images"][key]["image"]
    require(image_id(BACKEND + version, version) == expected, "replacement_image_drift")
    machine.worker_unchanged(state)
    run("docker", "tag", expected, API_TAG)
    require(image_id(API_TAG, version) == expected, "replacement_alias_drift")
    return machine.up(api_view(state, key, None), compose, enabled=False)


def upgrade(versions, archive, digest):
    """仅重建主 API；开始交接后出现故障即按安全备用版自动恢复。"""
    state, compose = prepare(versions, archive, digest)
    save(state, start=True)
    try:
        record_release(ROOT, ["backend"], None)
        # 区分仅写入临时回执与已经进入停机窗口，中断恢复不能误停原本未动的服务。
        state["draining"] = True
        save(state)
        machine.graceful_api_stop(state, state["original"]["cid"], enabled=False)
        require(image_id(API_TAG, state["previous"]) == state["original"]["image"], "old_alias_changed")
        state["starting"] = True
        save(state)
        state["api"] = start_safe(state, compose, "platform")
        save(state)
        confirm(state, compose, "platform", state["api"])
        handoff.record(state, state["api"])
    except Exception:
        restored = restore(handoff.load(PENDING, versions))
        if not restored:
            raise Refused("upgrade_not_started_original_untouched") from None
        raise Refused("upgrade_failed_private_fallback_restored") from None
    PENDING.replace(RECEIPT)
    handoff.sync_parent(RECEIPT)


def ownership(state):
    """仅允许原有容器号、已登记候选，或本次启动意图下尚未回写容器号的对应镜像。"""
    alias = run("docker", "image", "inspect", "--format", "{{.Id}}", API_TAG)
    allowed = {"previous": state["original"]["cid"]}
    if state.get("starting"):
        allowed["platform"] = state.get("api")
    if state.get("restoring"):
        allowed["catalog"] = state.get("restored")
    require(alias in {state["images"][key]["image"] for key in allowed}, "unknown_api_tag")
    cid = machine.api_id()
    if not cid:
        return None, None
    ident = machine.inspect(cid)["Image"]
    # 原版可能已经是同一安全备用镜像，仍只按原 CID 认领停止前的旧实例。
    keys = [key for key, wanted in allowed.items()
            if (wanted == cid or (wanted is None and cid != state["original"]["cid"]))
            and state["images"][key]["image"] == ident]
    require(len(keys) == 1, "unknown_api_owner")
    key, = keys
    machine.api_owned(api_view(state, key, cid), cid, enabled=False)
    return key, cid


def restore(state):
    """未停机且原实例无变化返回 False，否则仅恢复确切备用版，成功返回 True。"""
    old = handoff.common_receipt(state)
    compose = embedded(pending=True)
    validate_spare(state, compose)
    role, cid = ownership(state)
    if not state.get("draining"):
        # 未发过停止请求时才允许将健康原实例原样保留；这里不允许启动、重贴标签或补写旧版文件。
        require(role == "previous" and cid == state["original"]["cid"]
                and image_id(API_TAG, state["previous"]) == state["original"]["image"],
                "original_not_intact")
        handoff.installed(state, compose, enabled=False, legacy=True)
        if not old:
            handoff.record(state, cid)
        PENDING.unlink()
        handoff.sync_parent(PENDING)
        return False
    if old:
        record_release(ROOT, ["backend"], None)
    if role == "catalog" and machine.inspect(cid)["State"]["Running"]:
        require(state.get("restoring"), "foreign_reserve")
    else:
        if cid:
            machine.graceful_api_stop(api_view(state, role, cid), cid, enabled=False, failed_candidate=True)
        state["restoring"] = True
        save(state)
        cid = start_safe(state, compose, "catalog")
    state["restored"] = cid
    save(state)
    confirm(state, compose, "catalog", cid)
    handoff.record(state, cid)
    if pre.catalog_file(RECEIPT, 0o600):
        original = handoff.load(RECEIPT, versions_of(state))
        require(all(state[k] == value for k, value in original.items()), "upgrade_record_changed")
        RECEIPT.unlink()
    PENDING.replace(archived(state))
    handoff.sync_parent(PENDING)
    return True


def execute(action, versions, archive, digest):
    """共用外层 TLS 锁；升级未决只允许恢复；其他状态不得覆盖或开启目录接管。"""
    require(action in ACTIONS, "unknown_upgrade_operation")
    if action == "recover-api":
        restore(handoff.load(PENDING, versions))
        return
    require(not os.path.lexists(PENDING), "api_upgrade_pending")
    if action == "upgrade":
        upgrade(versions, archive, digest)
        return
    state = handoff.load(RECEIPT, versions)
    compose = embedded()
    current = handoff.common_receipt(state)
    require(current and current["containers"]["api"] == state["api"], "newer_api_release")
    validate_spare(state, compose)
    if action == "verify-api":
        confirm(state, compose, "platform", state["api"])
    else:
        # 显式回退先核准当前身份再设置未决标记，不因故障候选不健康而拒绝恢复。
        require(ownership(state) in (("platform", state["api"]), (None, None))
                and image_id(API_TAG, state["platform"]) == state["images"]["platform"]["image"],
                "changed_candidate")
        save(state, start=True)
        restore(state)
