"""工作台首次交接。沿用平台锁、目录挂载和原 worker，单独替换主 API。"""

import json
import os
from pathlib import Path
import re
import signal
import subprocess
import sys

HERE = Path(__file__).resolve().parent
sys.path[:0] = [str(HERE.parent / "catalog-api"), str(HERE), str(HERE.parents[1] / ".github/scripts")]

import handoff as platform
import handoff_host as host
import release_preflight as pre
from backend_pool_release import image_id
from deploy_artifacts import record_release, revision
from handoff_host import API_TAG, BACKEND, DEPLOYMENT, ROOT, Refused, require, run

PENDING = DEPLOYMENT / "desk-handoff-pending.json"
DONE = DEPLOYMENT / "desk-handoff.json"
RESTORED = DEPLOYMENT / "desk-handoff-restored.json"
ACTIVE = pre.DESK_ROOT / "run/active"
ACCOUNT = DEPLOYMENT / "desk-account.json"


def phase(code):
    """仅输出固定阶段，不包含访问参数、响应、容器或上传目录内容。"""
    print("desk_stage=" + code, flush=True)


def invoke(program, action, sha, *args):
    """只传递固定操作、审批版本和归档信息；只回传已知错误码。"""
    phase(program + "_" + action)
    result = subprocess.run(
        [sys.executable, "-I", "-B", str(HERE / (program + ".py")), action, "--revision", sha, *args],
        stdout=subprocess.PIPE, stderr=subprocess.STDOUT, text=True, timeout=540,
    )
    if result.returncode:
        for line in result.stdout.splitlines():
            if re.fullmatch(r"desk_(api_release|account)_failed:[a-zA-Z0-9_:-]{1,100}", line):
                print(line, flush=True)
        raise Refused(program + "_" + action + "_failed")
    return result.stdout.strip()


def save(state, *, new=False):
    """危险步骤前写明允许恢复的版本和本次操作已到达的位置。"""
    platform.write(PENDING, platform.host.encode(state), new=new)


def compose_base():
    """锁内原配方必须仍是已接管目录的组合，不能用旧配方恢复。"""
    require(pre.catalog_mode() == "socket", "catalog_unregistered")
    raw = run("sh", "-ec", 'export DEPLOY_JOB=desk-handoff-base; COMPOSE="docker compose"; '
              '. .github/scripts/select_compose_files.sh; printf "%s" "$COMPOSE_FILES"', seconds=60)
    base = ["docker", "compose", *raw.split()]
    require(base.count(pre.CATALOG_OVERLAY) == 1 and pre.DESK_OVERLAY not in base, "wrong_base")
    return base


def view(state, cid, new):
    """按当前主站来源构造目录侧原有核对视图，不修改目录制品、挂载或回执。"""
    return {**state, "api": cid, "platform": state["platform" if new else "previous"],
            "bridge": state["bridge" if new else "original"]}


def weather(expected):
    """只走天气城市的本地索引查询，验证匿名实际经过了工作台服务，不读写用户配置。"""
    domain = "pingxingxian.space"
    raw = run("curl", "-q", "--silent", "--show-error", "--noproxy", "*", "--resolve",
              domain + ":443:127.0.0.1", "--connect-timeout", "2", "--max-time", "8",
              "--max-filesize", "65536", "--include", "-X", "POST",
              "https://" + domain + "/api/v1/workspace/weather-city", seconds=10)
    header, body = raw.split("\n\n", 1)
    versions = [line.partition(":")[2].strip() for line in header.splitlines()[1:]
                if line.partition(":")[0].lower() == "x-desk-api-revision"]
    require(header.split()[1] == "200" and versions == ([expected] if expected else [])
            and "data" in json.loads(body), "desk_weather_route")


def confirm(state, compose, cid, new):
    """按原域区分工作台实际在用版本，同时保护目录和 worker 的在用版本。"""
    phase("confirm_new" if new else "confirm_original")
    platform.installed(view(state, cid, new), compose, enabled=True)
    require(host.catalog_identity(state) == "running", "catalog_changed")
    host.public_ready(state["catalog"])
    weather(state["platform"] if new else None)


def prepare(sha, previous, archive, digest):
    """核对在用主 API、原目录和恢复镜像；新镜像通过离线导入后才可开始预置。"""
    phase("original")
    require(hasattr(os, "pidfd_open") and hasattr(signal, "pidfd_send_signal"), "no_drain")
    require(not any(os.path.lexists(p) for p in (DONE, PENDING, ACCOUNT, pre.DESK_ROOT)),
            "existing_desk")
    require(sha != previous and pre.desk_mode() == "embedded", "invalid_baseline")
    run("git", "merge-base", "--is-ancestor", previous, sha)
    require(pre.migration_chain(sha) == pre.migration_chain(previous), "schema_change")
    prior = platform.load(platform.RECEIPT, {"platform": previous})
    require(prior["api"] == host.api_id() and platform.common_receipt(prior)["containers"]["api"]
            == prior["api"], "unexpected_api")
    parent = run("git", "rev-parse", sha + "^")
    if parent != previous:
        # 仅接续已完整撤回且从未进入主站排空阶段的操作。工作树可快进，主站版本和实例不变。
        restored = platform.load(RESTORED, {"platform": parent, "previous": previous,
                                            "restored": prior["api"], "worker": prior["worker"]})
        require(not restored.get("draining") and not restored.get("opening")
                and restored["original"]["cid"] == prior["api"], "not_untouched")
        run("git", "diff", "--quiet", "--no-renames", parent, sha, "--", ".",
            ":(exclude)deploy/desk-api/", ":(exclude).github/workflows/desk-api.yml")
    else:
        require(not os.path.lexists(RESTORED), "unexpected_restore")
    old = pre.candidate_image(previous)
    require(old["Id"] == prior["bridge"]["image"] == image_id(API_TAG, previous), "original_image")
    base = compose_base()
    require(host.recipe(base, old, enabled=True) == prior["bridge"]["config"], "original_recipe")
    state = {**prior, "previous": previous, "platform": sha,
             "original": {**prior["bridge"], "cid": prior["api"]}}
    del state["api"]
    confirm(state, base, prior["api"], False)
    phase("platform_image")
    candidate = host.load_bridge(sha, archive, digest)
    require(candidate["Config"]["Labels"].get(pre.DESK_LABEL) == "v1", "wrong_bridge_label")
    run("docker", "run", "--rm", "--pull", "never", "--network", "none", "--read-only",
        "--cap-drop", "ALL", "--security-opt", "no-new-privileges:true", "--entrypoint", "python",
        "-e", "WORKSPACE_TRANSPORT=socket", "-e", "CATALOG_TRANSPORT=socket",
        "-e", "CATALOG_R2_SCOPED=true", candidate["Id"], "-B", "-c",
        "from app.main import app; assert '/api/v1/workspace/config' in app.openapi()['paths']",
        seconds=60)
    target = [*base, "-f", pre.DESK_OVERLAY]
    pre.desk_recipe(json.loads(run(*target, "config", "--format", "json"))["services"], True, candidate)
    state["bridge"] = {"image": candidate["Id"], "config": host.recipe(target, candidate, enabled=True)}
    require(state["bridge"]["config"] != state["original"]["config"], "missing_overlay")
    if parent != previous:
        # 先封存且不覆盖同名历史。保留原恢复记录到本轮结果落盘，以免中断丢失对照。
        history = DEPLOYMENT / ("desk-handoff-" + parent + ".restored.json")
        platform.write(history, platform.host.encode(restored))
    return state, target


def switch(state, compose, new):
    """只重建一个已审批镜像的 API，Compose 不构建、拉取或更换其依赖。"""
    role = "bridge" if new else "original"
    image = state[role]["image"]
    sha = state["platform" if new else "previous"]
    require(image_id(BACKEND + sha, sha) == image, "image_drift")
    host.worker_unchanged(state)
    run("docker", "tag", image, API_TAG)
    require(image_id(API_TAG, sha) == image, "alias_drift")
    return host.up(view(state, None, new), compose, enabled=True)


def ownership(state):
    """不按名称盲停：仅认领原实例或本次已记录启动意图的镜像、配置和容器。"""
    alias = run("docker", "image", "inspect", "--format", "{{.Id}}", API_TAG)
    old = state["original"]
    require(alias == old["image"] or (state.get("starting") and alias == state["bridge"]["image"]),
            "foreign_alias")
    cid = host.api_id()
    if not cid:
        return None, False
    new = host.inspect(cid)["Image"] != old["image"]
    if new:
        require(state.get("starting") and cid == state.get("api", cid), "unknown_bridge")
    else:
        require(cid == old["cid"] or (state.get("restoring") and state.get("restored", cid) == cid),
                "unknown_original")
    host.api_owned(view(state, cid, new), cid, True)
    return cid, new


def restore(state):
    """恢复前先核实原版及归属，先停写入方再撤标；不能用旧网关或重启 worker 代替。"""
    phase("restore")
    sha = state["platform"]
    base = compose_base()
    old = pre.candidate_image(state["previous"])
    require(old["Id"] == state["original"]["image"]
            and host.recipe(base, old, enabled=True) == state["original"]["config"], "fallback_changed")
    host.worker_unchanged(state)
    common = platform.common_receipt(state)
    cid, new = ownership(state)
    if new:
        host.graceful_api_stop(view(state, cid, True), cid, enabled=True)
    if os.path.lexists(ACTIVE):
        require(state.get("opening"), "unowned_active")
        platform.remove_marker(ACTIVE)
    if state.get("opening") and not state.get("drained"):
        # 公开过的写入可能仍在服务内执行，必须等独立进程正常排空，不重放请求。
        invoke("release", "stop", sha)
        state["drained"] = True
        save(state)
    if cid and not new and host.inspect(cid)["State"]["Running"]:
        if host.inspect(cid)["HostConfig"]["RestartPolicy"]["Name"] == "no":
            run("docker", "update", "--restart=unless-stopped", cid)
    else:
        require(state.get("draining"), "original_missing")
        if common:
            record_release(ROOT, ["backend"], None)
        state["restoring"] = True
        save(state)
        cid = switch(state, base, False)
    state["restored"] = cid
    save(state)
    if state.get("draining"):
        confirm(state, base, cid, False)
    if state.get("draining") or not common:
        platform.record(state, cid)
    # 恢复原主 API 后，目录自身依旧接管，只更新平台交接回执中的主 API 容器号。
    prior = platform.load(platform.RECEIPT, {"platform": state["previous"]})
    require(prior["api"] in (state["original"]["cid"], cid) and prior["worker"] == state["worker"],
            "catalog_platform_changed")
    if prior["api"] != cid:
        prior["api"] = cid
        platform.write(platform.RECEIPT, platform.host.encode(prior), new=False)
    if os.path.lexists(ACCOUNT):
        if state.get("provisioned") and not state.get("removed"):
            invoke("release", "unprepare", sha)
            state["removed"] = True
            save(state)
        invoke("account", "cleanup", sha)
    require(not os.path.lexists(ACCOUNT) and not os.path.lexists(pre.DESK_ROOT), "check_account_recovery")
    if pre.catalog_file(DONE, 0o600):
        platform.load(DONE, {"platform": sha, "api": state["api"]})
        DONE.unlink()
    PENDING.replace(RESTORED)
    platform.sync_parent(RESTORED)
    phase("restored")


def activate(sha, previous, desk_archive, desk_digest, api_archive, api_digest):
    """在同一排他锁内完成私有准备与首切，主站成功前禁止转交写请求。"""
    state, target = prepare(sha, previous, api_archive, api_digest)
    save(state, new=True)
    try:
        invoke("account", "provision", sha)
        state["provisioned"] = True
        save(state)
        result = invoke("release", "prepare", sha, "--archive", desk_archive, "--digest", desk_digest)
        require(result == f"verified={sha} active=0", "standby_unconfirmed")
        host.worker_unchanged(state)
        require(ownership(state) == (state["original"]["cid"], False), "platform_changed")
        phase("drain")
        record_release(ROOT, ["backend"], None)
        state["draining"] = True
        save(state)
        host.graceful_api_stop(view(state, state["original"]["cid"], False),
                               state["original"]["cid"], enabled=True)
        phase("switch")
        state["starting"] = True
        save(state)
        state["api"] = switch(state, target, True)
        state["opening"] = True
        save(state)
        platform.write(ACTIVE, b"v1\n")
        confirm(state, target, state["api"], True)
        require(pre.catalog_file(ACTIVE, 0o600, marker=True), "inactive")
        platform.record(state, state["api"])
    except Exception:
        restore(platform.load(PENDING, {"platform": sha}))
        raise
    PENDING.replace(DONE)
    platform.sync_parent(DONE)


def main():
    """限定本轮版本和工作树。单服务发布与恢复不加载主站镜像，不变更接管状态。"""
    os.umask(0o077)
    action, sha, expected, *archives = sys.argv[1:]
    revision(sha)
    revision(expected)
    require(os.geteuid() == 0 and sys.flags.isolated and Path.cwd() == ROOT
            and DEPLOYMENT.resolve(strict=True) == DEPLOYMENT, "wrong_host")
    run("git", "diff", "--quiet", "HEAD", "--")
    current = run("git", "rev-parse", "HEAD")
    if action == "recover":
        restore(platform.load(PENDING, {"platform": sha, "previous": expected}))
    elif action == "activate":
        require(current == sha, "wrong_checkout")
        activate(sha, expected, *archives)
    else:
        require(pre.desk_mode() == "socket" and pre.catalog_mode() == "socket", "not_active")
        state = platform.load(DONE, {})
        if action in ("rollback", "verify"):
            require((sha, expected) == (state["platform"], state["previous"]), "different_handoff")
            require(platform.common_receipt(state)["containers"]["api"] == state["api"], "platform_changed")
            if action == "rollback":
                # 不能把独立更新过的服务或其他版本的未决记录当作首切失败一并删除。
                release = json.loads(platform.stage.private(pre.DESK_ROOT / "state.json", 65536))
                require(release["current"]["revision"] == sha and not release["previous"]
                        and not release["pending"], "service_changed")
                save(state, new=True)
                restore(state)
            else:
                require(invoke("release", "verify", sha) == f"verified={sha} active=1", "verify_failed")
                confirm(state, pre.compose_args(), state["api"], True)
        elif action == "restore-cache":
            require(sha == state["platform"] and expected == state["previous"], "different_account")
            invoke("account", "restore-cache", sha)
        else:
            require(action in ("publish", "rollback-service", "recover-service"), "unknown_operation")
            args = ["--expected", expected]
            if action == "publish":
                require(current == sha and len(archives) == 2, "wrong_candidate")
                args.extend(("--archive", archives[0], "--digest", archives[1]))
            result = invoke("release", action.split("-")[0], sha, *args)
            require(result == f"verified={sha} active=1", "release_unconfirmed")
            weather(sha)
    print(f"desk_handoff_verified action={action} revision={sha}")


if __name__ == "__main__":
    try:
        main()
    except Exception as exc:
        reason = str(exc) if isinstance(exc, Refused) else type(exc).__name__
        raise SystemExit("desk_handoff_failed:" + reason) from None
