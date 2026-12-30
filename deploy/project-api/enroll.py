"""项目一次性接入操作器。只接受原平台版本，不能传远端路径、SQL、脚本或密钥。"""

import base64
import io
import json
import os
from pathlib import Path
import re
import runpy
import shlex
import subprocess
import sys
import tempfile
import zipfile

ROOT = Path("/opt/parallellines")
PHASE = "operator"


def phase(name):
    """输出固定阶段和项目标识，不传播容器环境或命令内容。"""
    global PHASE
    PHASE = name
    print("phase=" + name, flush=True)


def check(condition, code):
    if not condition:
        raise ValueError(code)


def validate_host(expected):
    """只允许从核定平台工作树导入既有主机边界，不更新服务器工作树。"""
    check(os.geteuid() == 0 and sys.flags.isolated and sys.dont_write_bytecode
          and ROOT.resolve(strict=True) == ROOT and Path.cwd() == ROOT, "host")
    check(re.fullmatch("[a-f0-9]{40}", expected), "version")
    paths = (".github/scripts", "deploy/desk-api", "deploy/catalog-api", "deploy/nginx",
             "apps/api/desk_api/access.py")
    subprocess.run(["git", "diff", "--quiet", "--no-ext-diff", "--no-textconv", expected, "--", *paths],
                   timeout=20, check=True, stderr=subprocess.DEVNULL)
    sys.path.extend(str(ROOT / path) for path in paths[:3])


def main(action, expected):
    """预置独立目录、账号、密钥和私有卷。成功也不把任何生产请求送往新服务。"""
    os.umask(0o077)
    os.chdir(ROOT)
    phase("baseline")
    validate_host(expected)
    lock = runpy.run_path(str(ROOT / "deploy/nginx/run-deploy-with-tls-lock.py"))
    from deploy_artifacts import read_release_state, running_release_containers
    from release import BASE, ROUTES, Project, private, require
    from release_preflight import candidate_image, run, verify_pool
    from provision import HOME, OWNER, STAGE, cache_user, directory, prepare, redis_id
    from policy import PROJECTS
    from storage_access import prepare_storage
    from urllib.parse import urlsplit

    require(action in ("prepare", "restore-cache"), "action")
    with lock["existing_tls_lock"](lock["LOCK_FILE"]):
        if action == "restore-cache":
            # 缓存重启时只恢复已登记专户的缺失 ACL，不改变密钥和任何已有同名用户。
            phase("restore_acl")
            require(json.loads(private(OWNER))["version"] == expected, "different_registration")
            cache = redis_id()
            for name in PROJECTS:
                project = Project(name)
                project.check()
                values = dict(line.split("=", 1) for line in private(project.env).decode().splitlines())
                cache_user(cache, name, urlsplit(values["REDIS_URL"]).password)
            print("enrollment=cache_restored")
            return
        require(not os.path.lexists(ROUTES) and not os.path.lexists(BASE / "backend-role-pending.json")
                and BASE.resolve(strict=True) == BASE, "platform_pending")
        prior = read_release_state(ROOT)["backend"]
        require(prior and prior.get("role_versions", {}).get("api", prior["revision"]) == expected,
                "unexpected_api")
        live = running_release_containers()
        cid = prior["containers"]["api"]
        require(cid == live["api"] and live["worker"] == prior["containers"]["worker"], "runtime_drift")
        image = candidate_image(expected)
        row, = json.loads(run("docker", "inspect", "--type", "container", cid))
        require(row["Id"] == cid and row["Image"] == image["Id"] and row["State"]["Health"]["Status"] == "healthy"
                and image["Config"]["Labels"].get("io.parallellines.project-routing") in ("v1-pool12", "v1-pool9")
                and "COMMUNITY_TRANSPORT=socket" not in row["Config"]["Env"], "unsupported_baseline")
        require(not run("docker", "ps", "-q", "--filter", "label=com.docker.compose.service=community-api"),
                "legacy_space_in_use")
        limit = verify_pool("api", cid)
        print(f"verified_platform={expected} limit={limit}", flush=True)
        phase("prepare_accounts")
        directory(HOME)
        prepare(row, expected, phase)
        phase("prepare_private_files")
        mounts = {m["Destination"]: m["Source"] for m in row["Mounts"] if m["Type"] == "bind"}
        require(mounts.get("/var/lib/parallellines/uploads") == "/data/uploads/parallellines" and
                mounts.get("/var/lib/parallellines/backups") == "/data/backups/parallellines", "storage_changed")
        prepare_storage()
        require(private(STAGE / "enabled") == b"v1\n" and not list(STAGE.glob("*.active"))
                and running_release_containers().get("api") == cid, "handoff_drift")
        print("enrollment=ready accounts=6 connected=0", flush=True)


def operator():
    """仅使用当前受信工作流检出的固定模块；传输中不包含主机配置。"""
    data = io.BytesIO()
    with zipfile.ZipFile(data, "w", compression=zipfile.ZIP_DEFLATED) as bundle:
        for name in ("enroll", "provision", "policy", "storage_access", "release"):
            src = Path(__file__).with_name(name + ".py")
            bundle.writestr(src.name, src.read_bytes())
    payload = base64.b64encode(data.getvalue()).decode("ascii")
    check(len(payload) < 90000, "operator_size")
    code = f"""import base64,os,pathlib,re,sys,tempfile
os.umask(0o077)
with tempfile.TemporaryDirectory() as tmp:
    path=pathlib.Path(tmp)/'enrollment.zip'
    path.write_bytes(base64.b64decode({payload!r},validate=True))
    sys.path.insert(0,str(path))
    import enroll
    try:
        enroll.main(*sys.argv[1:])
    except Exception as exc:
        category=type(exc).__name__
        if category in ('Refused','Stop') and re.fullmatch('[a-zA-Z0-9_-]+',str(exc)):
            category=str(exc)
        if category=='CalledProcessError':
            import subprocess
            raw=getattr(exc,'stderr',None) or b''
            if isinstance(raw,bytes):
                found=re.search(rb'ERROR ([0-9]+)',raw)
                if found: category='database_'+found[1].decode()
        raise SystemExit('enrollment_failed phase='+enroll.PHASE+' reason='+category) from None
"""
    return shlex.join(["sudo", "-n", "python3", "-I", "-B", "-c", code])


if __name__ == "__main__":
    check(sys.argv[1:] == ["operator"], "operator_only")
    print(operator())
