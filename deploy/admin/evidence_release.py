"""后台投稿依据：在原 Deploy 的 TLS 锁内只允许一条 GET 规则的增减。"""

import json
import os
from pathlib import Path
import re
import stat
import subprocess
import sys
import tempfile
import time

CONFIG = "deploy/nginx/admin.conf"
RULE = b'    "~^GET:/api/v1/admin/catalog/submissions/[1-9][0-9]{0,18}/evidence$" 1;\n'
ANCHOR = b"    ~^GET:/api/v1/admin/catalog(?:/submissions(?:/[A-Za-z0-9_-]+/cover)?)?$ 1;\n"
INPUTS = {
    CONFIG, ".github/workflows/deploy.yml", "deploy/admin/evidence_release.py",
    "deploy/admin/evidence_release.sh", "deploy/catalog-api/ACCESS.md",
}
ROOT = Path("/opt/parallellines")
LIVE = ROOT / "nginx/sites.d/admin.conf"
IN_CONTAINER = "/etc/nginx/sites.d/admin.conf"
HOST = "admin.pingxingxian.space"
PREFIX = "/api/v1/admin/catalog/submissions/"


def require(ok, message):
    """仅报告固定阶段名，不公开配置及请求内容。"""
    if not ok:
        raise ValueError(message)


def run(*args):
    """限时执行固定运维命令；按字节比较配置，禁止把错误输出写进工作流。"""
    return subprocess.check_output(args, stderr=subprocess.DEVNULL, timeout=18)


def pair(target):
    """只承认单一父提交与精确的一行差异；删除同一行时也只能按相反方向交接。"""
    require(re.fullmatch("[a-f0-9]{40}", target), "invalid_revision")
    previous = run("git", "rev-parse", target + "^").decode().strip()
    paths = run("git", "diff", "--name-only", "--no-renames", "-z", previous, target).decode()
    require(set(paths.rstrip("\0").split("\0")) <= INPUTS, "mixed_release")
    before, after = (run("git", "show", rev + ":" + CONFIG) for rev in (previous, target))
    base, expanded = (before, after) if RULE not in before else (after, before)
    require(base.count(ANCHOR) == 1 and RULE not in base
            and expanded == base.replace(ANCHOR, ANCHOR + RULE), "unexpected_admin_rule")
    return previous, before, after


def select():
    """CI 回执只选择一个处理分支。手动全栈、目录仅构建和其他发布保持原路径。"""
    outputs = ["ready=true"]
    if os.environ["GITHUB_EVENT_NAME"] == "workflow_run":
        plan = json.loads((Path(os.environ["RUNNER_TEMP"]) /
                           "parallellines-plan/deploy-plan.json").read_bytes())
        if plan.get("catalog_build_only") is True:
            print("::notice::Catalog API candidate only; no server access.")
            outputs = ["ready=false"]
        elif plan.get("before") and not plan.get("full_scope"):
            target = os.environ["DEPLOY_SHA"]
            previous = run("git", "rev-parse", target + "^").decode().strip()
            if previous == plan["before"] and run("git", "diff", "--name-only", previous, target, "--", CONFIG):
                # 只识别精确的审核依据规则；其他后台配方仍交给原平台预检拒绝。
                old = run("git", "show", previous + ":" + CONFIG)
                new = run("git", "show", target + ":" + CONFIG)
                require((RULE in old) != (RULE in new), "separate_admin_approval_required")
                pair(target)
                sys.path.insert(0, str(Path.cwd() / ".github/scripts"))
                from deploy_artifacts import validate_plan

                scopes = validate_plan(plan, target, os.environ["GITHUB_REPOSITORY"],
                                       os.environ["SOURCE_RUN_ID"], "workflow_run")
                require(plan["schema"] == 3 and not any(scopes.values()), "platform_change")
                outputs = ["ready=false", "evidence=true"]
    with open(os.environ["GITHUB_OUTPUT"], "a", encoding="ascii") as stream:
        print(*outputs, sep="\n", file=stream)


def gateway():
    """锁内重新核对已登记的后台、网关运行身份、站点目录只读挂载及配置文件身份。"""
    markers = ROOT / ".deployment"
    for name in ("admin-enabled", "gateway-sites-enabled", "ci-release-state.json"):
        path = markers / name
        require(path.is_file() and not path.is_symlink(), "missing_registration")
    routes = (markers / "gateway-sites-enabled").read_text().splitlines()
    require("admin.conf=" + HOST in routes, "missing_admin_site")
    args = []
    for line in routes:
        if line and not line.startswith("#"):
            require(re.fullmatch("[A-Za-z0-9._,=-]+", line), "invalid_route")
            args.extend(("--require-route", line))
    run("python3", "-I", "-B", "deploy/nginx/sites.d/verify_gateway_sites.py",
        str(LIVE.parent), "deploy/nginx/sites.d/00-include-sites.conf", "--require-active-routes", *args)
    live = json.loads((markers / "ci-release-state.json").read_bytes())["components"]
    cid = live["nginx"]["containers"]["nginx"]
    require(re.fullmatch("[0-9a-f]{64}", cid), "invalid_gateway")
    current = run("docker", "ps", "--no-trunc", "-q", "--filter",
                  "label=com.docker.compose.project=parallellines", "--filter",
                  "label=com.docker.compose.service=nginx").decode().strip()
    require(cid == current and run("docker", "inspect", "-f", "{{.State.Health.Status}}", cid)
            .strip() == b"healthy", "gateway_changed")
    mounts = json.loads(run("docker", "inspect", "-f", "{{json .Mounts}}", cid))
    bound = [m for m in mounts if m["Destination"] == "/etc/nginx/sites.d"]
    require(len(bound) == 1 and bound[0]["Type"] == "bind" and bound[0]["RW"] is False
            and bound[0]["Source"] == str(LIVE.parent), "gateway_mount")
    require(LIVE.resolve(strict=True) == LIVE, "unsafe_file")
    info = LIVE.lstat()
    require(stat.S_ISREG(info.st_mode) and info.st_nlink == 1 and info.st_size <= 262144,
            "invalid_file")
    inode = run("docker", "exec", cid, "stat", "-c", "%d:%i", IN_CONTAINER)
    require(inode.decode().strip() == f"{info.st_dev}:{info.st_ino}", "gateway_inode")
    return cid


def probe(identifier, *, head=False):
    """只发无凭据请求；不带用户令牌，不读取投稿内容，不跟随跳转。"""
    data = run("curl", "-q", "-sS", "--noproxy", "*", "--connect-timeout", "2",
               "--max-time", "5", "--resolve", HOST + ":443:127.0.0.1",
               "-o", "/dev/null", "-D", "-", *(["-I"] if head else []),
               "https://" + HOST + PREFIX + identifier + "/evidence")
    return int(data.splitlines()[0].split()[1]), data.lower()


def verify(enabled):
    """等候旧进程退出；数字 ID 只能触达认证，非数字及非 GET 在边缘拒绝。"""
    for attempt in range(8):
        code, headers = probe("1")
        if code == (401 if enabled else 404):
            break
        if attempt == 7 or code not in (401, 404):
            raise ValueError("unexpected_evidence_response")
        time.sleep(1)
    require(b"cache-control: private, no-store" in headers, "private_cache_missing")
    require(probe("bad")[0] == 404 and probe("1", head=True)[0] == 404,
            "unexpected_evidence_exposure")


def replace(expected, content):
    """同目录原子替换，保留属主与权限；备份由已核实相等的旧提交提供。"""
    meta = LIVE.lstat()
    require(stat.S_ISREG(meta.st_mode) and LIVE.read_bytes() == expected, "live_source_changed")
    with tempfile.NamedTemporaryFile(dir=LIVE.parent, prefix=".admin-", delete=False) as stream:
        temp = Path(stream.name)
        try:
            stream.write(content)
            os.fchown(stream.fileno(), meta.st_uid, meta.st_gid)
            os.fchmod(stream.fileno(), stat.S_IMODE(meta.st_mode))
            stream.flush()
            os.fsync(stream.fileno())
            stream.close()
            temp.replace(LIVE)
        finally:
            temp.unlink(missing_ok=True)


def activate(cid, data):
    """不重建容器。只在原网关看到同一份文件且语法通过后平滑重载。"""
    require(gateway() == cid and run("docker", "exec", cid, "cat", IN_CONTAINER) == data,
            "gateway_file_changed")
    run("docker", "exec", cid, "nginx", "-t")
    run("docker", "exec", cid, "nginx", "-s", "reload")
    verify(RULE in data)


def switch(target, *, undo):
    """在工作树快进前完成交接；异常恢复已核验前像，未确定状态不得继续。"""
    require(Path.cwd() == ROOT and os.geteuid() == 0, "wrong_host")
    _, old, new = pair(target)
    require(run("git", "show", "HEAD:" + CONFIG) == old == Path(CONFIG).read_bytes(),
            "source_recipe_changed")
    cid = gateway()
    actual = LIVE.read_bytes()
    require(actual in (old, new) and run("docker", "exec", cid, "cat", IN_CONTAINER) == actual,
            "unrelated_live_change")
    run("docker", "exec", cid, "nginx", "-t")
    if undo:
        if actual == new:
            replace(new, old)
        activate(cid, old)
        return
    if actual == old:
        verify(RULE in old)
        replace(old, new)
    try:
        activate(cid, new)
    except Exception:
        replace(new, old)
        activate(cid, old)
        print("admin_evidence_previous_restored", flush=True)
        raise
    print("admin_evidence_verified enabled=" + str(RULE in new), flush=True)


if __name__ == "__main__":
    try:
        if sys.argv[1:] == ["select"]:
            select()
        else:
            action, sha = sys.argv[1:]
            require(action in ("apply", "undo"), "invalid_operation")
            switch(sha, undo=action == "undo")
    except Exception as exc:
        reason = str(exc) if type(exc) is ValueError else type(exc).__name__
        print("admin_evidence_failed:" + (reason if re.fullmatch("[a-z_]+", reason) else "unknown"),
              file=sys.stderr)
        raise SystemExit(1) from None
