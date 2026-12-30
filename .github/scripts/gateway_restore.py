"""仅装配到受信网关恢复入口。按当前和前一版本成对恢复，不把数据库快照写回线上。"""

import contextlib
import importlib.util
import json
import os
from pathlib import Path
import re
import runpy
import sqlite3
import subprocess
import time


def schema(path):
    """只读结构，不读钱包、令牌或用户记录；跨结构版本不得走镜像单退。"""
    require(path.resolve(strict=True) == path and path.is_file(), "database_path_changed")
    with contextlib.closing(sqlite3.connect(path.as_uri() + "?mode=ro", uri=True, timeout=5)) as db:
        db.execute("PRAGMA query_only=ON")
        return db.execute("SELECT type,name,tbl_name,sql FROM sqlite_schema ORDER BY type,name").fetchall()


def retained(files):
    """仅信任运行中 Compose 链尾部登记的独立版本及其主机审批记录。"""
    overlay = Path(files[-1])
    root = overlay.parent
    require(overlay.name == "image.yaml" and root.parent == Path("/data/deployment")
            and overlay.resolve(strict=True) == overlay and not root.stat().st_uid
            and not root.stat().st_mode & 0o022, "wrong_release")
    for name in ("active.json", "plan.json"):
        path = root / name
        require(path.resolve(strict=True) == path and path.is_file() and not path.stat().st_uid
                and not path.stat().st_mode & 0o022 and 0 < path.stat().st_size <= 131072, "invalid_gateway_receipt")
    record = json.loads((root / "active.json").read_bytes())
    plan = json.loads((root / "plan.json").read_bytes())
    require(plan["scope"] == SCOPE and record["files"] == files
            and record["target"] == plan["target"]["image"] and digest(LISTENER) == record["listener"],
            "receipt_changed")
    # VERSION 修正也会重建有效链。以签收的 build.json、实际 image.yaml 和计划共同识别镜像。
    if plan["target"]["version"].startswith("v0.13.2-pkce.16-split-"):
        build_file = root / "build.json"
        require(build_file.resolve(strict=True) == build_file and not build_file.stat().st_uid
                and not build_file.stat().st_mode & 0o022 and 0 < build_file.stat().st_size <= 8192, "invalid_build_receipt")
        build = json.loads(build_file.read_bytes())
        require(all(build[k] == plan["target"][k] for k in ("version", "revision", "binary_sha256"))
                and record["target"] in (build["manifest"], build["image"])
                and re.fullmatch(r"sha256:[0-9a-f]{64}", build["manifest"])
                and overlay.read_text() == ('services:\n  newapi:\n    image: "ghcr.io/ixiaoyy/parallellines-new-api@'
                                            + build["manifest"] + '"\n'), "build_identity_changed")
    return root, record, plan


def restore_image(expected, target):
    """沿用当前安装器的镜像、源码、二进制和 Compose 核验；只允许相同计费代次内退一版。"""
    global DEST
    os.chdir(ROOT)
    with gateway_image_locks():
        files = docker("inspect", "--format", '{{index .Config.Labels "com.docker.compose.project.config_files"}}',
                       NAME).split(",")
        directory, active_record, plan = retained(files)
        previous_directory, previous_record, previous = retained(files[:-1])
        old, current = plan["before"], plan["target"]
        require(current["revision"] == expected and old["revision"] == target and previous["target"] == old
                and DOCKER_IMAGE() == current["image"], "unexpected_gateway_version")
        # pkce.1 及其他未确认私网票据和原生计费协议的旧代次均不能由此入口激活。
        require(all(re.fullmatch(r"v0[.]13[.]2-pkce[.]16(?:[.-][a-z0-9.-]+)?", v["version"])
                    for v in (old, current)), "incompatible_gateway_generation")
        require(schema(directory / "before.db") == schema(DB), "schema_changed")
        active_guard = DISPATCH.read_bytes()
        current_line = ("expected=" + repr(current["image"])).encode()
        previous_line = ("expected=" + repr(old["image"])).encode()
        require(DISPATCH.resolve(strict=True) == DISPATCH and active_guard.count(current_line) == 1
                and gateway_guard(directory, active_record, active_guard), "active_guard_changed")
        # 回退只改网关的镜像约束。保留个人聊天在本次发布之后更新的实际镜像标识。
        old_guard = active_guard.replace(current_line, previous_line)
        require(gateway_guard(previous_directory, previous_record, old_guard)
                and gateway_guard(previous_directory, previous_record, (directory / "dispatch.before").read_bytes()),
                "previous_guard_changed")
        compile(old_guard, str(DISPATCH), "exec")
        require(OPS.resolve(strict=True) == OPS and OPS.stat().st_uid == 0 and not OPS.stat().st_mode & 0o022,
                "operator_changed")
        require(digest(PRIOR / "plan-release.py") == "0df0ec9c660b65ad0d1aa73820284a0e39ebd3deefee03b760f28474a96345f2"
                and digest(PRIOR / "release-image.py") == "3a938b0e97e15412d9acf7074bd970b6c6136aac27eef2f2c3168ec917278abd",
                "gateway_release_tool_changed")
        ops = runpy.run_path(str(OPS), run_name="gateway_recovery")
        spec = importlib.util.spec_from_file_location("gateway_release", PRIOR / "release-image.py")
        tool = importlib.util.module_from_spec(spec)
        spec.loader.exec_module(tool)
        active_chain, previous_chain = ":".join(files), ":".join(files[:-1])

        class Host(tool.Host):
            def compose(self, chain, *args):
                """只允许已核准的两条原有配置链。"""
                require(chain in (active_chain, previous_chain), "invalid_gateway_chain")
                return ops["context"](chain.split(":"), False, *args, t=130 if args[0] == "up" else 35).decode().strip()

        host = Host()
        reverse = dict(plan, before=current, target=old)
        up = ("up", "-d", "--no-deps", "--no-build", "--pull", "never", "newapi")
        with tool.release_lock():
            require(host.preflight(reverse)["decision"] == "ready_for_review", "gateway_preflight")
            ref = json.loads(host.compose(previous_chain, "config", "--format", "json"))["services"]["newapi"]["image"]
            require(host.inspect(ref) == old["image"], "target_image_missing")
            tool.verify_compose(host, reverse, active_chain, previous_chain, ref)
            enabled = billing_terms()
            require(enabled.get("gpt-6.3-astra", {}).get("standard_pricing_state") == "enabled", "pricing_changed")
            require(gateway_policy_status() == 200, "policy_missing")
            DEST = directory / ("restore-" + str(time.time_ns()))
            DEST.mkdir(mode=0o700)
            snapshot()
            require_wallet_idle()
            require(host.preflight(reverse)["decision"] == "ready_for_review" and DISPATCH.read_bytes() == active_guard,
                    "gateway_changed_after_backup")
            switching = True
            try:
                host.compose(previous_chain, *up)
                switching = False
                host.wait_healthy(reverse)
                replace_guard(active_guard, old_guard)
                verify_terms(enabled)
                require(gateway_policy_status() == 200 and digest(LISTENER) == previous_record["listener"],
                        "gateway_policy_mismatch")
                verify_public_image(old["image"], old["version"])
            except Exception as exc:
                # Compose 超时不代表旧命令已退出；不得在两个写入者之间盲目来回切换。
                if switching and isinstance(exc, subprocess.TimeoutExpired):
                    raise RuntimeError("gateway_switch_unconfirmed") from None
                require(DOCKER_IMAGE() in (current["image"], old["image"]), "later_gateway_release")
                host.compose(active_chain, *up)
                if DISPATCH.read_bytes() == old_guard:
                    replace_guard(old_guard, active_guard)
                host.wait_healthy(plan)
                verify_terms(enabled)
                verify_public_image(current["image"], current["version"])
                raise
