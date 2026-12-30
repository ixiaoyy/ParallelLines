"""只修 New API 的 VERSION 前像，保持镜像、渠道、计费和数据挂载不变。"""

import argparse
import copy
import importlib.util
import json
import os
from pathlib import Path
import re
import runpy
import time


def check(ok, reason):
    if not ok:
        raise RuntimeError(reason)


def version_only(before, after, legacy):
    """完整比较 Compose 有效配置，不输出其中的环境值。"""
    expected = copy.deepcopy(before)
    variables = expected["services"]["newapi"]["environment"]
    check(variables.get("VERSION") == legacy, "compose_version_preimage_changed")
    variables["VERSION"] = ""
    check(expected == after, "compose_changed_beyond_version")


def tcp_idle(table):
    """任何仍连到网关监听端口的连接都算忙；已关闭的连接例外。"""
    rows = table.splitlines()
    check(rows and "local_address" in rows[0] and " st " in rows[0], "tcp_table_unavailable")
    return not any(
        fields[1].split(":")[-1].upper() == "0BB8" and fields[3] not in {"06", "07", "0A"}
        for fields in (line.split() for line in rows[1:]) if fields
    )


def quiet(docker, cid):
    """连续观察空闲再切换；遇到现存请求直接停止，不撤流量或关闭连接。"""
    for sample in range(5):
        for family in ("tcp", "tcp6"):
            check(tcp_idle(docker("exec", cid, "cat", f"/proc/net/{family}")), "gateway_connections_active")
        if sample != 4:
            time.sleep(2)


def repair(support, revision, attempt):
    """复用签收记录与网关锁，只重建同一画像的 newapi，失败恢复原链。"""
    root, name = support["ROOT"], support["NAME"]
    docker, run = support["docker"], support["run"]
    prior = support["PRIOR"]
    listener, dispatch = support["LISTENER"], support["DISPATCH"]
    digest, put = support["digest"], support["put"]
    check(re.fullmatch(r"[a-f0-9]{40}", revision) and re.fullmatch(r"[0-9]{1,20}-[0-9]{1,8}", attempt),
          "invalid_release_identity")
    os.chdir(root)
    os.umask(0o077)
    check(digest(prior / "plan-release.py") == "0df0ec9c660b65ad0d1aa73820284a0e39ebd3deefee03b760f28474a96345f2"
          and digest(prior / "release-image.py") == "3a938b0e97e15412d9acf7074bd970b6c6136aac27eef2f2c3168ec917278abd",
          "operator_changed")
    spec = importlib.util.spec_from_file_location("gateway_version_image", prior / "release-image.py")
    tool = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(tool)
    operator = support["OPS"]
    check(operator.resolve() == operator and operator.stat().st_uid == 0
          and not operator.stat().st_mode & 0o022, "operator_unknown")
    context = runpy.run_path(str(operator), run_name="gateway_version")["context"]

    def compose(chain, *args):
        return context(chain, False, *args, t=130 if args[0] == "up" else 35).decode()

    def files():
        return docker("inspect", "--format", '{{index .Config.Labels "com.docker.compose.project.config_files"}}',
                      name).split(",")

    def public_version():
        # 公网独立于 Compose 控制通道。只读取已公开的状态接口，不消耗模型额度。
        data = json.loads(run("curl", "-fsS", "--noproxy", "*", "--connect-timeout", "4", "--max-time", "10",
                              "-H", "Cache-Control: no-cache",
                              "https://api.pingxingxian.space/api/status?gateway-version=" + attempt, timeout=13))
        check(data.get("success") is True, "public_gateway_status_unhealthy")
        return data["data"]["version"]

    def pricing():
        # 对照公开计费和分组目录；只保存在进程内，绝不发起模型请求。
        response = json.loads(run("curl", "-fsS", "--noproxy", "*", "--connect-timeout", "4", "--max-time", "10",
                                  "http://127.0.0.1:13000/api/pricing", timeout=13))
        rows = response["data"]
        check(response.get("success") is True and rows, "gateway_pricing_unavailable")
        fields = ("model_name", "quota_type", "model_price", "model_ratio", "completion_ratio",
                  "cache_ratio", "standard_pricing_state", "enable_groups")
        return sorted(
            json.dumps({k: row.get(k) if k != "enable_groups" else sorted(row.get(k) or []) for k in fields},
                       sort_keys=True)
            for row in rows
        )

    with support["gateway_image_locks"](), tool.release_lock():
        chain = files()
        image_overlay = Path(chain[-1])
        previous = image_overlay.parent
        check(image_overlay.name == "image.yaml" and previous.parent == Path("/data/deployment")
              and previous.resolve() == previous and not image_overlay.is_symlink(), "unknown_active_release")
        original = json.loads(tool.read_small(previous / "plan.json"))
        active = json.loads(tool.read_small(previous / "active.json"))
        old = original["target"]
        check(original["scope"] == support["SCOPE"] and old["revision"] == revision
              and active["files"] == chain and active["target"] == old["image"]
              and support["gateway_guard"](previous, active, dispatch.read_bytes())
              and digest(listener) == active["listener"],
              "active_receipt_drift")
        image = json.loads(tool.read_small(previous / "build.json"))
        check(all(image[key] == old[key] for key in ("revision", "version", "binary_sha256"))
              and old["image"] in (image["image"], image["manifest"]), "build_receipt_drift")
        ref = "ghcr.io/ixiaoyy/parallellines-new-api@" + image["manifest"]
        check(image_overlay.read_bytes() == tool.overlay(ref), "pinned_image_overlay_changed")

        def verify(receipt, expect_chain):
            plan = {"schema": 1, "scope": original["scope"], "before": receipt, "target": receipt}
            tool.PREFLIGHT.check(plan)
            check(files() == expect_chain and digest(dispatch) == active["dispatch"]
                  and digest(listener) == active["listener"], "gateway_deployment_drift")

        verify(old, chain)
        cid, image_id, _ = tool.PREFLIGHT.live_instance(tool.PREFLIGHT.docker, original["scope"])
        version = docker("exec", "-e", "VERSION=", cid, "/new-api", "--version")
        legacy = docker("exec", cid, "/new-api", "--version")
        check(version == old["version"] and legacy == old["runtime_version"]
              and legacy != version and public_version() == legacy, "version_preimage_changed")
        pricing_before = pricing()
        terms = support["billing_terms"]()
        check(support["gateway_policy_status"]() == 200, "workspace_gateway_unavailable")

        # 原链和旧回执均保留，新回执可供以后的镜像发布继续做前像检查。
        output = Path("/data/deployment") / f"newapi-version-{attempt}"
        output.mkdir(mode=0o700)
        override, last = output / "version.yaml", output / "image.yaml"
        put(override, b'services:\n  newapi:\n    environment:\n      VERSION: ""\n')
        put(last, image_overlay.read_bytes())
        proposed = chain[:-1] + [str(override), str(last)]
        before = json.loads(compose(chain, "config", "--format", "json"))
        after = json.loads(compose(proposed, "config", "--format", "json"))
        version_only(before, after, legacy)
        new = {**old, "runtime_version": version,
               "compose_hash": tool.config_hash(compose(proposed, "config", "--hash", "newapi").strip())}
        new_plan = {"schema": 1, "scope": original["scope"], "before": new, "target": new}
        put(output / "plan.json", json.dumps(new_plan, sort_keys=True).encode())
        put(output / "build.json", (previous / "build.json").read_bytes())
        put(output / "previous.json", json.dumps({"receipt": old, "files": chain}).encode())
        # 同一镜像的版本对齐不修改投影。新回执独立封存当前前像，便于后续只恢复网关。
        put(output / "dispatch.after", dispatch.read_bytes())

        def up(chosen):
            compose(chosen, "up", "-d", "--no-deps", "--no-build", "--pull", "never", "newapi")

        def ready(receipt, chosen):
            for _ in range(15):
                try:
                    verify(receipt, chosen)
                    check(public_version() == receipt["runtime_version"], "public_version_mismatch")
                    return
                except (RuntimeError, OSError, ValueError):
                    time.sleep(2)
            raise RuntimeError("gateway_version_or_health_not_verified")

        check(tool.PREFLIGHT.live_instance(tool.PREFLIGHT.docker, original["scope"])[0] == cid
              and files() == chain, "gateway_changed_before_switch")
        quiet(docker, cid)
        support["require_wallet_idle"]()
        try:
            up(proposed)
            ready(new, proposed)
            check(pricing() == pricing_before, "gateway_model_or_pricing_changed")
            support["verify_terms"](terms)
            check(support["gateway_policy_status"]() == 200, "workspace_gateway_unavailable")
            check(digest(listener) == active["listener"] and digest(dispatch) == digest(output / "dispatch.after"),
                  "gateway_controls_changed")
            put(output / "active.json", json.dumps({**active, "files": proposed,
                "dispatch": digest(dispatch)}, sort_keys=True).encode())
        except Exception:
            remaining = docker(
                "ps", "-aq", "--no-trunc",
                "--filter", "label=com.docker.compose.project=" + original["scope"]["project"],
                "--filter", "label=com.docker.compose.service=newapi",
            ).splitlines()
            if remaining:
                check(len(remaining) == 1 and files() in (chain, proposed)
                      and docker("inspect", "--format", "{{.Image}}", name) == image_id,
                      "rollback_refused_external_gateway_change")
            up(chain)
            ready(old, chain)
            raise RuntimeError("version_repair_failed_prior_configuration_restored") from None
        print(json.dumps({"public_version": version, "compiled_version": version, "image_id": image_id,
                          "previous_version": legacy, "release": output.name,
                          "model_and_pricing_catalog_unchanged": True, "paid_requests": 0}))


def version_repair_entry(support):
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("revision")
    parser.add_argument("attempt")
    args = parser.parse_args()
    try:
        repair(support, args.revision, args.attempt)
    except Exception as error:
        # 不打印 Docker/Compose 的配置或子进程输出；仅允许固定原因代码。
        reason = str(error)
        raise SystemExit(reason if re.fullmatch(r"[a-z_0-9.:-]{1,120}", reason) else type(error).__name__) from None
