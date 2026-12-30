"""独立入口的首次登记、显式交还和中断恢复。日常单项目换版不执行本脚本。"""

import argparse
from contextlib import ExitStack
import fcntl
import json
import os
from pathlib import Path
import re
import runpy
import sys
import time

HERE = Path(__file__).resolve().parent
ROOT = HERE.parents[1]
sys.path[:0] = [str(HERE), str(ROOT / ".github/scripts"), str(ROOT / "deploy/project-api"),
                str(ROOT / "deploy/admin")]
import release
from release import BASE, ROUTES, Project, private, persist, require, revision, run
from deploy_artifacts import read_release_state
from evidence_release import gateway
from reserve import prepare

sys.modules["project_release"] = release
from release_entry import Entry

HOME = BASE / "project-entry"
RULES = HOME / "routes"
ACTIVE = RULES / "active.map"
PENDING = HOME / "route-pending.json"
MOUNT = BASE / "project-entry-mounted"
RECIPE = ROOT / "deploy/nginx/project-entry.map"


def gateway_id():
    """只允许已登记的网关从约定的只读目录访问入口，核对所有已挂载域的配置。"""
    require(private(MOUNT) == b"v1\n", "entry_not_mounted")
    cid = gateway()
    mounts = json.loads(run("docker", "inspect", "--format", "{{json .Mounts}}", cid))
    for src, dst in ((HOME / "run", "/run/project-entry"), (RULES, "/etc/nginx/project-entry")):
        require(any(m["Type"] == "bind" and not m["RW"] and m["Source"] == str(src)
                    and m["Destination"] == dst for m in mounts), "entry_mount_missing")
    for mount in mounts:
        dest = mount["Destination"]
        if dest in ("/etc/nginx/conf.d/default.conf", "/etc/nginx/conf.d/games.conf", "/etc/nginx/conf.d/forum.conf"):
            require(b"$pl_api_target" in run("docker", "exec", cid, "cat", dest), "entry_route_missing")
    require(b"set $admin_api $pl_api_target;" in run("docker", "exec", cid, "cat", "/etc/nginx/sites.d/admin.conf"),
            "admin_entry_not_registered")
    return cid


def check_platform(entry, *, connect):
    """只有协调操作核对真实平台；不传出账号密钥。显式交还允许当前入口已经故障。"""
    record = read_release_state(ROOT)["backend"]
    cid = record["containers"]["api"]
    api, = json.loads(run("docker", "inspect", "--type", "container", cid))
    require(api["State"]["Health"]["Status"] == "healthy"
            and api["Config"]["Labels"].get("io.parallellines.entry-cache") == "v1"
            and "PROJECT_ROUTES=v1" in api["Config"]["Env"], "incompatible_platform")
    if not connect:
        return
    wanted = dict(line.split("=", 1) for line in private(entry.env).decode().splitlines())
    # 只比较与转发有关的配置，既不输出值，也不从登录服务提取其他参数。
    check = """import json,sys,hmac
from app.core.config import get_settings
s=get_settings()
x=json.load(sys.stdin)
if not (hmac.compare_digest(s.jwt_secret_key.encode(), x['JWT_SECRET_KEY'].encode()) and
        s.jwt_algorithm == x['JWT_ALGORITHM'] and sorted(s.cors_origins) == sorted(json.loads(x['CORS_ORIGINS']))):
    raise SystemExit(1)
"""
    import subprocess

    subprocess.run(["docker", "exec", "-i", cid, "python", "-B", "-c", check],
                   input=json.dumps(wanted).encode(), timeout=15, check=True,
                   stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
    # 只核对空间特殊协议的静态兼容性，不调用其他业务接口。
    community = Project("community")
    state = community.state()
    require(state["current"] and not state["pending"], "community_pending")
    image = state["current"]["image"]
    community.installed(state["current"])
    require(run("docker", "image", "inspect", "--format",
                '{{index .Config.Labels "io.parallellines.entry-space"}}', image).strip() == b"v1",
            "community_protocol_missing")
    # 两个版本采用同一组无敏感值的风控参数；不能用新进程默认值覆盖原限制。
    policies = """from app.core.config import get_settings
import json
s=get_settings()
print(json.dumps([s.rate_limit_window_seconds,s.rate_limit_reply_user,s.rate_limit_reply_ip,
                  s.new_user_link_limit,s.new_user_screening_days]))"""
    current = community.owned([state["current"]])
    require(current and current["State"]["Running"] and
            run("docker", "exec", cid, "python", "-B", "-c", policies) ==
            run("docker", "exec", current["Id"], "python", "-B", "-c", policies),
            "community_reply_policy_changed")


def observe(sha, enabled):
    """用无身份、无正文、不会执行业务的 CORS 预检确认实际选路，等待网关平滑重载。"""
    for attempt in range(12):
        raw = run("curl", "-q", "-sS", "--noproxy", "*", "--connect-timeout", "2", "--max-time", "5",
                  "--resolve", "pingxingxian.space:443:127.0.0.1", "-X", "OPTIONS",
                  "-H", "Origin: https://pingxingxian.space", "-H", "Access-Control-Request-Method: GET",
                  "-o", "/dev/null", "-D", "-", "https://pingxingxian.space/api/v1/boards")
        values = re.findall(rb"(?im)^x-platform-entry:[ \t]*([^\r\n]+)", raw)
        if raw.splitlines()[0].split()[1] in (b"200", b"400") and values == ([sha.encode()] if enabled else []):
            return
        if attempt != 11:
            time.sleep(1)
    raise ValueError("entry_switch_unconfirmed")


def apply(cid, sha, enabled):
    """同目录替换唯一规则，只平滑重载；不重建任何业务容器或更换其他项目的版本。"""
    require(gateway_id() == cid, "gateway_changed")
    if enabled:
        persist(ACTIVE, RECIPE.read_bytes())
    elif os.path.lexists(ACTIVE):
        persist(ACTIVE, None)
    run("docker", "exec", cid, "nginx", "-t")
    run("docker", "exec", cid, "nginx", "-s", "reload")
    observe(sha, enabled)


def change(action, sha):
    """持平台、入口和圈子版本锁进行首次交接。失败恢复前像；未确认时保留未决记录。"""
    entry = Entry()
    state = entry.state()
    require(state["current"] and not state["pending"] and state["current"]["revision"] == sha,
            "wrong_entry_version")
    cid = gateway_id()
    active = os.path.lexists(ACTIVE)
    require(set(RULES.iterdir()) <= {ACTIVE} and (not active or private(ACTIVE) == RECIPE.read_bytes()),
            "unexpected_rule")
    if action == "recover":
        data = json.loads(private(PENDING))
        require(data["revision"] == sha and data["gateway"] == cid and type(data["before"]) is bool,
                "stale_entry_recovery")
        apply(cid, sha, data["before"])
        persist(PENDING, None)
        return
    enable = action == "connect"
    require(active != enable and not os.path.lexists(PENDING), "wrong_entry_state")
    check_platform(entry, connect=enable)
    if enable:
        entry.check()
        entry.installed(state["current"])
        entry.ready(state["current"])
    persist(PENDING, json.dumps(dict(revision=sha, before=active, gateway=cid)).encode())
    try:
        apply(cid, sha, enable)
    except Exception:
        apply(cid, sha, active)
        persist(PENDING, None)
        raise
    persist(PENDING, None)


def main():
    """只允许在明确审批的主机根目录，使用本机已安装的固定程序操作。"""
    parser = argparse.ArgumentParser()
    parser.add_argument("action", choices=("prepare", "connect", "disconnect", "recover"))
    parser.add_argument("revision", type=revision)
    args = parser.parse_args()
    require(os.geteuid() == 0 and ROOT == Path.cwd() == Path("/opt/parallellines")
            and sys.flags.isolated and sys.dont_write_bytecode, "unexpected_host")
    os.umask(0o077)
    locks = runpy.run_path(str(ROOT / "deploy/nginx/run-deploy-with-tls-lock.py"))
    with locks["existing_tls_lock"](locks["LOCK_FILE"]), ExitStack() as stack:
        if args.action == "prepare":
            require(run("git", "rev-parse", "HEAD").decode().strip() == args.revision, "wrong_checkout")
            prepare()
        else:
            for folder in (HOME, BASE / "project-apis/community"):
                fd = os.open(folder, os.O_RDONLY | os.O_DIRECTORY | os.O_NOFOLLOW)
                stack.callback(os.close, fd)
                fcntl.flock(fd, fcntl.LOCK_EX | fcntl.LOCK_NB)
            change(args.action, args.revision)
    print("entry_operation=" + args.action + " revision=" + args.revision)


if __name__ == "__main__":
    try:
        main()
    except Exception as exc:
        raise SystemExit("entry_route_failed:" + type(exc).__name__) from None
