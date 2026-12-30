"""只换已接管的工具站镜像。证书、网关和平台的配置均不属于本事务。"""

import fcntl
import json
import os
import re
import sys
import time

import deploy as ops
import health
from deploy import DeployError


def confirm(version):
    """锁内核对实际实例、源站和工具域，不读取主站、个人聊天、身份桥或模型网关。"""
    ops.wait_application(version["image_id"])
    live = ops.tools_metadata()
    if not live or live["revision"] != version["applicationRevision"] or live["image"] != version["image_id"]:
        raise DeployError("tools_image_mismatch")
    # 网关 DNS 缓存至多十秒。仅轮询无副作用的健康页，不重新执行切换。
    for attempt in range(4):
        try:
            budget = health.Budget()
            health.tools_origin_tls(budget)
            health.tools_public_health(budget)
            health.tools_public_title(budget)
            return
        except health.HealthError:
            if attempt == 3:
                raise
            time.sleep(4)


def previous(record):
    """只接受工具箱已有的可恢复版本和配方，不接管同名未知服务。"""
    if not record or record.get("source") != ops.SOURCE_REPOSITORY or not record.get("renewal_verified_at"):
        raise DeployError("tools_existing_registration_required")
    sha = ops.revision(record["applicationRevision"])
    if ops.verify_image(record["image_tag"], sha) != record["image_id"]:
        raise DeployError("tools_previous_image_missing")
    if ops.read_json(ops.owned_path(record["compose"])) != ops.compose_spec():
        raise DeployError("tools_recipe_changed")


def restore(state, report):
    """只撤销本次镜像及回执，旧版涉及路由变更的事务仍走原有受控恢复。"""
    if not state.get("tools_only") or state.get("source") != ops.SOURCE_REPOSITORY or state.get("before_config"):
        raise DeployError("not_tools_only")
    if ops.assert_attempt_owner(state):
        report["already_restored"] = True
        return
    prior = state["before_current"]
    previous(prior)
    live = ops.tools_metadata()
    if live and live["image"] not in {prior["image_id"], state["image_id"]}:
        raise DeployError("tools_instance_changed")
    ops.up_application(ops.owned_path(prior["compose"]), prior["image_tag"])
    confirm(prior)
    ops.assert_attempt_owner(state)
    ops.save_json(ops.CURRENT, prior)
    state["status"] = "rolled_back"
    ops.save_json(ops.owned_path(state["attempt"]) / "transaction.json", state)
    ops.save_json(ops.OPS / "last-rollback.json", {"applicationRevision": state["applicationRevision"],
                                                 "attempt": state["attempt"]})
    ops.PENDING.unlink(missing_ok=True)
    report["restored"] = prior["applicationRevision"]


def update(tag, receipt, report, expected=None):
    """使用既有制品校验器；先封存可恢复版本，新版验收成功后才推进 current。"""
    if not re.fullmatch("site-[0-9a-f]{40}", tag) or not re.fullmatch("[a-f0-9]{64}", receipt):
        raise DeployError("invalid_release_inputs")
    if ops.PENDING.exists():
        raise DeployError("unfinished_deployment_requires_rollback")
    prior = ops.read_json(ops.CURRENT)
    previous(prior)
    # 手动指定前像时在工具箱自己的锁内复核，防止排队期间覆盖后来的发布。
    if expected is not None and ops.revision(expected) != prior["applicationRevision"]:
        raise DeployError("tools_current_revision_changed")
    live = ops.tools_metadata()
    if live and (live["image"] != prior["image_id"] or live["revision"] != prior["applicationRevision"]):
        raise DeployError("unexpected_tools_instance")
    sha = tag[5:]
    if sha == prior["applicationRevision"]:
        if receipt != prior["receipt_sha256"]:
            raise DeployError("different_receipt")
        confirm(prior)
        report["already_current"] = True
        return
    folder, image, label = ops.prepare_release_image(tag, receipt, report)
    compose = folder / "compose.json"
    ops.save_json(compose, ops.compose_spec())
    target = {**prior, "applicationRevision": sha, "image_id": image, "image_tag": label,
              "compose": str(compose), "receipt_sha256": receipt, "attempt": str(folder)}
    state = {**target, "before_current": prior, "before_container": live, "before_config": None,
             "tools_only": True, "status": "prepared"}
    if ops.read_json(ops.CURRENT) != prior or ops.tools_metadata() != live:
        raise DeployError("tools_switch_preimage_changed")
    ops.save_json(folder / "transaction.json", state)
    ops.save_json(ops.PENDING, state)
    try:
        ops.up_application(compose, label)
        confirm(target)
        ops.assert_attempt_owner(state)
        ops.save_json(ops.CURRENT, target)
        ops.save_json(folder / "transaction.json", {**state, "status": "committed"})
        ops.PENDING.unlink()
    except Exception:
        restore(state, report)
        raise
    report["applicationRevision"] = sha


def rollback(sha, report, target=None):
    """按在用版本或中断事务定位；跨越首次安装的旧版恢复不能省去网关保护。"""
    ops.revision(sha)
    state = ops.read_json(ops.PENDING)
    if not state:
        record = ops.read_json(ops.CURRENT)
        if not record or record["applicationRevision"] != sha:
            record = ops.read_json(ops.OPS / "last-rollback.json")
        if not record or record["applicationRevision"] != sha:
            raise DeployError("rollback_revision_is_not_current")
        state = ops.read_json(ops.owned_path(record["attempt"]) / "transaction.json")
    if not state or state["applicationRevision"] != sha:
        raise DeployError("rollback_transaction_not_found")
    # 只接受当前事务封存的上一版，不能用工具站退版参数切进旧网关恢复流程。
    if target is not None and (
        not state.get("tools_only") or (state.get("before_current") or {}).get("applicationRevision") != ops.revision(target)
    ):
        raise DeployError("tools_rollback_target_changed")
    if state.get("tools_only"):
        # 对已提交版本先建立恢复意图，故障后可以再次按原版本恢复。
        if not ops.assert_attempt_owner(state):
            ops.save_json(ops.PENDING, state)
        restore(state, report)
    else:
        ops.rollback_application(sha, report)


def site_inventory():
    """自动发布规则盘点只读工具箱容器、版本和恢复前像，不查询全机容器、证书或其他站点。"""
    prior = ops.read_json(ops.CURRENT)
    if ops.PENDING.exists():
        raise DeployError("unfinished_tools_deployment")
    previous(prior)
    live = ops.tools_metadata()
    if (not live or not live["running"] or live["health"] != "healthy"
            or live["image"] != prior["image_id"] or live["revision"] != prior["applicationRevision"]):
        raise DeployError("tools_image_or_health_mismatch")
    transaction = ops.read_json(ops.owned_path(prior["attempt"]) / "transaction.json")
    rollback_revision = None
    if (transaction and transaction.get("tools_only") and not transaction.get("before_config")
            and transaction.get("before_current")):
        if transaction.get("attempt") != prior["attempt"] or transaction.get("applicationRevision") != prior["applicationRevision"]:
            raise DeployError("tools_rollback_receipt_changed")
        previous(transaction["before_current"])
        rollback_revision = transaction["before_current"]["applicationRevision"]
    if ops.PENDING.exists() or ops.read_json(ops.CURRENT) != prior:
        raise DeployError("tools_revision_changed_during_inventory")
    return {"operation": "site-inventory", "complete": True, "read_only": True,
            "applicationRevision": live["revision"], "rollback_revision": rollback_revision}


def main(args):
    """当前工作流按工具箱单独排队，主机只锁本应用自己的受控目录。"""
    if args == ["site-inventory"]:
        print(json.dumps(site_inventory()))
        return
    report = {"complete": False, "tools_only": True}
    fd = os.open(ops.directory(ops.OPS), os.O_DIRECTORY | os.O_NOFOLLOW | os.O_RDONLY)
    try:
        fcntl.flock(fd, fcntl.LOCK_EX | fcntl.LOCK_NB)
        if len(args) in (2, 3) and args[0] == "rollback":
            rollback(args[1], report, *args[2:])
        elif len(args) in (3, 4) and args[0] == "deploy":
            update(args[1], args[2], report, *args[3:])
        else:
            raise DeployError("invalid_tools_operation")
        print(json.dumps({**report, "complete": True}))
    finally:
        os.close(fd)


if __name__ == "__main__":
    try:
        main(sys.argv[1:])
    except Exception as error:
        code = str(error) if isinstance(error, DeployError) else type(error).__name__
        raise SystemExit("tools_site:" + (code if re.fullmatch("[a-zA-Z_0-9]+", code) else "failed")) from None
