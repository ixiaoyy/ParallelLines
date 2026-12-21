"""共享网关换版后重新登记已验收的圈子和酒馆续载消费者，不发布聊天服务或替换任何域名配置。"""

import argparse
import copy
import hashlib
import json
import os
from pathlib import Path
import re
import runpy
import subprocess
import sys
import tempfile

ROOT = Path("/opt/parallellines")
TAVERN = Path("/data/services/parallellines-entertainment")
LOCK = ROOT / "deploy/nginx/run-deploy-with-tls-lock.py"
COMMUNITY = ROOT / ".github/scripts/community_ops.py"
CONFIG = "deploy/nginx/default.conf"
FORUM = "deploy/nginx/forum.conf"
REDIRECTS = "deploy/nginx/forum-main-redirects.conf"


def require(condition, label):
    """前像或归属不明时停止；只报告错误类别。"""
    if not condition:
        raise ValueError(label)


def output(*args, timeout=25):
    """固定命令只在进程内处理，屏蔽容器和 Git 原始错误信息。"""
    return subprocess.check_output(args, stderr=subprocess.DEVNULL, timeout=timeout)


def source(revision, path):
    """网关文件必须来自成功发布的指定主站提交，不能按主机未知现状重签。"""
    return output("git", "-c", "safe.directory=/opt/parallellines", "show", revision + ":" + path)


def sha(body):
    """与原有续期登记使用同一种完整性标识。"""
    return hashlib.sha256(body).hexdigest()


def verify_gateway(expected, cid):
    """核验主站发布回执、运行 ID、健康、域名归属所需的只读挂载、宿主机及容器实际文件。"""
    from deploy_artifacts import release_snapshot, running_release_containers

    snapshot = release_snapshot(ROOT)
    require(snapshot["revisions"]["nginx"] == expected, "unexpected_gateway_revision")
    require(running_release_containers().get("nginx") == cid, "gateway_not_current")
    fmt = ('{"id":{{json .Id}},"image_id":{{json .Image}},"mounts":{{json .Mounts}},'
           '"health":{{json .State.Health.Status}},"networks":{{json .NetworkSettings.Networks}}}')
    gateway = json.loads(output("docker", "inspect", "--format", fmt, cid))
    require(gateway["id"] == cid and gateway["health"] == "healthy", "gateway_not_healthy")
    gateway["networks"] = sorted(gateway["networks"])
    require("parallellines_default" in gateway["networks"], "gateway_network")
    paths = {
        CONFIG: "/etc/nginx/conf.d/default.conf",
        FORUM: "/etc/nginx/conf.d/forum.conf",
        REDIRECTS: "/etc/nginx/forum-main/redirects.conf",
        "deploy/nginx/games.conf": "/etc/nginx/conf.d/games.conf",
    }
    for file, mounted in paths.items():
        path = ROOT / file
        require(path.resolve() == path and path.is_file(), "invalid_gateway_source")
        require(any(m["Source"] == str(path) and m["Destination"] == mounted and not m["RW"]
                    for m in gateway["mounts"]), "gateway_mount_mismatch")
        require(source(expected, file) == path.read_bytes() ==
                output("docker", "exec", cid, "cat", mounted), "gateway_content_mismatch")
    output("docker", "exec", cid, "nginx", "-t")
    return gateway


def checked_community(module, gateway, identity):
    """既有恢复前像不作修改；只为证书消费者登记新网关。原脚本除固定身份引用外须逐字匹配。"""
    require(not module["PENDING"].exists(), "pending_community_operation")
    state = module["read"](module["CURRENT"])
    require(state["source_revision"] == module["APP"] and state["status"] == "committed",
            "community_not_committed")
    module["renewal_preflight"](state)
    path = module["ROOT"] / "renew-community.py"
    installed = path.read_bytes()
    original = module["renewal_program"]()
    line = b"before=s['before']; old=before['gateway']; cid=old['id']"
    bound = b"before=s['renewal']['gateway_binding']; old=before['gateway']; cid=old['id']"
    require(original.count(line) == 1, "unexpected_community_guard")
    pin = rb"(?m)^CONFIG_SHA='[0-9a-f]{64}'$"
    require(re.sub(pin, b"", installed).replace(bound, line) == re.sub(pin, b"", original),
            "unreviewed_community_program")
    program = re.sub(pin, ("CONFIG_SHA=" + repr(identity["sha256"])).encode(),
                     original.replace(line, bound))
    require(program.count(identity["sha256"].encode()) == 1, "config_pin_missing")
    updated = copy.deepcopy(state)
    updated["renewal"].update(
        gateway_binding={"gateway": gateway,
                         "config_identity": {k: identity[k] for k in ("device", "inode")}},
        script_sha256=sha(program), forum_sha256=sha((ROOT / FORUM).read_bytes()),
        redirects_sha256=sha((ROOT / REDIRECTS).read_bytes()),
    )
    return path, program, updated


def verified_public(ops, runner, cid):
    """只接续已发布、独占两域且原证书仍加载的持久层，不用旧模板覆盖微信路由。"""
    ops["verify_runtime_program"]()
    ops["verify_renewal_installation"]()
    ops["require_approved_reload"]()
    receipt = ops["public_record"]()
    require(receipt["status"] == "published" and receipt["public_entry"]
            and not receipt["loaded_state_uncertain"], "not_published")
    require(receipt["edge_sha256"] == sha((TAVERN / "compose.edge.yaml").read_bytes()),
            "edge_changed")
    values = ops["containers"](runner)
    gw = ops["gateway_public_context"](runner, values)
    require(gw["id"] == cid and ops["gateway_sites_mount_active"](runner, gw), "gateway_mismatch")
    ops["verify_gateway_sites_host"](runner, require_published=True)
    require(ops["gateway_effective_digest"](runner, gw) == receipt["conf_sha256"]
            == sha((TAVERN / "gateway/active.conf").read_bytes()), "published_bytes_changed")
    require(ops["certificate_leaf_identity"](runner) == receipt["loaded_certificate_identity"],
            "certificate_not_loaded")
    require(ops["health"](runner)["public_entry"], "public_health")
    return receipt, ops["default_identity"](runner, gw)


def run(args):
    """在现有 TLS 锁内检查并备份，将新身份送回原检查路径；失败恢复本次修改的私有登记。"""
    os.chdir(ROOT)
    sys.path.insert(0, str(ROOT / ".github/scripts"))
    ops = runpy.run_path(str(TAVERN / "operations.py"))
    co = runpy.run_path(str(COMMUNITY))
    runner = ops["Runner"](145)
    lock = runpy.run_path(str(LOCK))
    with lock["existing_tls_lock"](lock["LOCK_FILE"]):
        gateway = verify_gateway(args.revision, args.container)
        public, identity = verified_public(ops, runner, args.container)
        require(identity["sha256"] == sha(source(args.revision, CONFIG)), "main_identity")
        program, content, updated = checked_community(co, gateway, identity)
        if not args.apply:
            print("renewal_preimages_verified")
            return
        base = Path("/data/deployment")
        require(base.is_dir() and base.resolve() == base, "recovery_root")
        backup = Path(tempfile.mkdtemp(prefix="admin-renewal-" + args.revision[:10] + "-", dir=base))
        print("recovery=" + str(backup), flush=True)
        entries = [co["CURRENT"], program, ops["PUBLIC_STATE"], ops["RENEWAL_STATE"],
                   ops["RENEWAL_LAST"], co["ROOT"] / "renewal-last.json"]
        for number, path in enumerate(entries):
            require(path.resolve() == path and path.is_file(), "unsafe_record")
            (backup / (str(number) + "-" + path.name)).write_bytes(path.read_bytes())
        # 不更改定时器、证书或聊天配置。重新核验新的消费者后才允许原生续期程序运行。
        public.update(gateway_id=gateway["id"], gateway_image_id=gateway["image_id"],
                      default_identity=identity)
        try:
            co["atomic"](program, content)
            co["save"](co["CURRENT"], updated)
            ops["private_record"](ops["PUBLIC_STATE"], public)
            co["renewal_preflight"](updated)
            check = runpy.run_path(str(program))
            check["guard"](check["record"](), ops["require_approved_reload"]())
            require(check["file_certificate"]() == check["loaded_certificate"](), "forum_certificate")
            ops["renewal_context"](runner)
        except Exception:
            # 原生校验失败时只还原本事务触碰的三个文件，保留故障现场和备份。
            co["atomic"](program, (backup / ("1-" + program.name)).read_bytes())
            co["atomic"](co["CURRENT"], (backup / ("0-" + co["CURRENT"].name)).read_bytes())
            ops["private_record"](ops["PUBLIC_STATE"], json.loads((backup / ("2-" + ops["PUBLIC_STATE"].name)).read_text()))
            raise
    print("bindings_verified_run_native_checks")


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--revision", required=True)
    parser.add_argument("--container", required=True)
    parser.add_argument("--apply", action="store_true")
    args = parser.parse_args()
    require(re.fullmatch("[0-9a-f]{40}", args.revision) and
            re.fullmatch("[0-9a-f]{64}", args.container), "invalid_identity")
    run(args)
