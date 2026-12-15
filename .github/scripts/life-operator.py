"""平行人生单网关发布：只根据固定的旧签收记录和已签收的 CI 归档执行。"""
import contextlib
import fcntl
import hashlib
import importlib.util
import json
import os
from pathlib import Path
import re
import runpy
import sqlite3
import subprocess
import sys
import time

BASE = Path("/data/deployment/parallellines-signup-9bf37916")
DEST = Path("/data/deployment/parallel-life-20261215")
ROOT = Path("/opt/pl-official-candidate-20261030")
DB = Path("/data/candidates/pl-official-candidate-20261030/newapi/new-api.db")
NAME = "pl-official-candidate-20261030-newapi-1"
MAIN = "parallellines-api-1"
EDGE = "parallellines-nginx-1"
LISTENER = Path("/opt/parallellines/.deployment/workspace-ai-private.conf")
DISPATCH = BASE / "dispatch"
OPS = Path("/data/deployment/parallellines-tavern-complete-20261204/ops.r2.py")
REF = "ghcr.io/ixiaoyy/parallellines-new-api@sha256:865b5cdc20fab2544aa53cd477773731f19c19e7696dbc4f47a4464bbf4bdfe1"
ARCHIVE = "62b5e24115bbcdf01aa5518654865e2c0429ef5e9b22586434550e9fb1fcf60a"
VERSION = "v0.13.2-pkce.16-life.1"
REV = "79b2486ec9889d18b73c52640a8ada30d8e9a60a"
OLD_BINARY = "406d12611773f025f3bdde7b74d782e6fc8d7121994e0cc9ee2dba390017ef79"
BINARY = "a35d94c271cefa1e0dd420b7cd369d88f7b4268771ccc9f0c96886c10383889b"
RUNTIME = "v0.13.2-pkce.16-loginfix.7-models62.2-reasoning"
OVER = DEST / "image.yaml"
SCOPE = dict(project=ROOT.name, data_source=str(DB.parent))


def require(ok, label):
    if not ok:
        raise RuntimeError(label)


def digest(path):
    with path.open("rb") as f:
        return hashlib.file_digest(f, "sha256").hexdigest()


def run(*args, timeout=15):
    proc = subprocess.run(args, capture_output=True, timeout=timeout)
    require(not proc.returncode, "failed_" + args[0] + "_" + args[1])
    return proc.stdout.decode().strip()


def docker(*args):
    return run("docker", *args)


def put(path, content):
    if path.exists():
        require(not path.is_symlink() and path.read_bytes() == content, "private_receipt_drift_" + path.name)
        return
    with path.open("xb") as file:
        file.write(content)


def active():
    return json.loads((BASE / "release.json").read_bytes())[NAME]


def baseline():
    # 旧镜像继承了早期标签。身份同时核对原始注册回执、镜像、实际二进制和运行版本。
    old = active()
    image = docker("inspect","--format","{{.Image}}",NAME)
    require(image == old["new"], "signup_image_changed")
    require(docker("exec",NAME,"sha256sum","/new-api").split()[0] == OLD_BINARY, "signup_binary_changed")
    label = docker("image","inspect","--format",'{{index .Config.Labels "org.opencontainers.image.revision"}}',image)
    require(re.fullmatch("[0-9a-f]{40}",label), "missing_legacy_label")
    print("legacy base revision", label, flush=True)
    require(old["base"]["files"] == docker("inspect","--format",'{{index .Config.Labels "com.docker.compose.project.config_files"}}',NAME).split(","), "stack_changed")
    require(all(digest(Path(f)) == h for f,h in old["hashes"].items()), "stack_overlay_changed")
    require(not DISPATCH.is_symlink() and DISPATCH.read_bytes().count(b"expected=json.loads((D/'release.json').read_bytes())[name]['new']") == 1, "signup_guard_has_changed")
    require(not LISTENER.is_symlink() and LISTENER.read_bytes().count(b"location = /workspace-ai/internal/v1/chat/completions {")==1, "private_listener_changed")
    require("images/edits" not in LISTENER.read_text(), "new_route_already_present")
    require(docker("exec",EDGE,"sha256sum","/etc/nginx/conf.d/workspace-ai-private.conf").split()[0]==digest(LISTENER), "listener_mount_changed")
    require(docker("image","inspect","--format","{{.Id}}",old["base"]["tag"])==image,"old_tag_changed")
    require(run("systemctl","is-active","parallellines-account-projection.timer")=="active","signup_not_running")
    require(DB.resolve()==DB and DB.stat().st_size < 512*1024*1024, "unexpected_db")
    with contextlib.closing(sqlite3.connect(DB.as_uri()+"?mode=ro",uri=True,timeout=2)) as db:
        require(db.execute("SELECT 1 FROM tavern_flux_invocations WHERE state='wallet_reserved' LIMIT 1").fetchone() is None and db.execute("SELECT 1 FROM tavern_flux_grants WHERE quota_reserved <> 0 LIMIT 1").fetchone() is None,"wallet_not_drained")
    return old, label


def status_probe(edit):
    # 缺少服务授权时必须在验票前拒绝，不携带照片、票据或账户信息。
    script = """import http.client,sys
c=http.client.HTTPSConnection('www.pingxingxian.space',8443,timeout=5)
if sys.argv[1]=='1':
 c.request('POST','/workspace-ai/internal/v1/images/edits',b'{}',{'Content-Type':'application/json'})
else:
 c.request('GET','/workspace-ai/v1/policy')
print(c.getresponse().status)
"""
    return int(docker("exec",MAIN,"python","-B","-c",script,"1" if edit else "0"))


def DOCKER_IMAGE():
    return docker("inspect","-f","{{.Image}}",NAME)


def snapshot():
    target=DEST/"before.db"
    end=time.monotonic()+80
    def progress(*_):
        require(time.monotonic()<end,"backup_timeout")
    require(not target.exists(),"snapshot_already_exists")
    with contextlib.closing(sqlite3.connect(DB.as_uri()+"?mode=ro",uri=True,timeout=4)) as db,contextlib.closing(sqlite3.connect(target)) as out:
        db.backup(out,pages=256,sleep=.05,progress=progress)
        require(out.execute("pragma quick_check").fetchone()==("ok",),"snapshot_invalid")


def replace_guard(expected,value):
    require(DISPATCH.read_bytes()==expected and DISPATCH.resolve()==DISPATCH,"guard_changed")
    temp=DISPATCH.with_name("dispatch.life-"+str(os.getpid()))
    st=DISPATCH.stat()
    with temp.open("xb") as f:
        f.write(value)
        os.fchmod(f.fileno(),st.st_mode & 0o777)
        os.fchown(f.fileno(),st.st_uid,st.st_gid)
        f.flush()
        os.fsync(f.fileno())
    os.replace(temp,DISPATCH)


def update_listener(expected,value):
    require(LISTENER.read_bytes()==expected and LISTENER.resolve()==LISTENER,"listener_changed")
    def reload(content):
        with LISTENER.open("r+b") as f:
            f.write(content)
            f.truncate()
            f.flush()
            os.fsync(f.fileno())
        require(docker("exec",EDGE,"sha256sum","/etc/nginx/conf.d/workspace-ai-private.conf").split()[0]==hashlib.sha256(content).hexdigest(),"mount_mismatch")
        docker("exec",EDGE,"nginx","-t")
        docker("exec",EDGE,"nginx","-s","reload")
    try:
        reload(value)
    except Exception:
        reload(expected)
        raise


@contextlib.contextmanager
def locks():
    with contextlib.ExitStack() as stack:
        for lock in ["/opt/parallellines-tools/ops/tls.lock","/data/deployment/.newapi-tavern-reply-rollout.lock",
                     "/data/deployment/parallellines-flux-pkce11/newapi/private/operation.lock","/run/parallellines-account-projection.lock"]:
            p=Path(lock)
            require(p.is_file() and not p.is_symlink(),"lock_missing_"+p.name)
            fd=stack.enter_context(p.open("rb"))
            fcntl.flock(fd,fcntl.LOCK_EX|fcntl.LOCK_NB)
        yield


def recovery(action):
    # 独立健康与精确回退；只能回本次切换前的镜像，不覆盖数据库。
    plan=json.loads((DEST/"plan.json").read_bytes())
    current=DOCKER_IMAGE()
    old=active()
    require(old["new"]==plan["before"]["image"] and current in (old["new"],plan["target"]["image"]),"unknown_image")
    dp0,dp1=[(DEST/("dispatch."+k)).read_bytes() for k in ("before","after")]
    ln0,ln1=[(DEST/("listener."+k)).read_bytes() for k in ("before","after")]
    require(DISPATCH.read_bytes() in (dp0,dp1) and LISTENER.read_bytes() in (ln0,ln1),"recovery_drift")
    if action=="health":
        print("LIFE STATUS",dict(candidate=current==plan["target"]["image"],new_guard=DISPATCH.read_bytes()==dp1,
                new_listener=LISTENER.read_bytes()==ln1,policy=status_probe(False),image_auth=status_probe(True)),flush=True)
        return
    require(action=="rollback" and docker("image","inspect","-f","{{.Id}}",old["base"]["tag"])==old["new"],"rollback_target_changed")
    require(all(digest(Path(f))==h for f,h in old["hashes"].items()),"rollback_files_changed")
    cfg=runpy.run_path(str(OPS),run_name="life_recovery")["context"]
    files=old["base"]["files"]
    require(cfg(files,False,"config","--hash","newapi").decode().split()[-1]==plan["before"]["compose_hash"],"rollback_hash_drift")
    if current!=old["new"]:
        cfg(files,False,"up","-d","--no-deps","--no-build","--pull","never","newapi",t=130)
    require(DOCKER_IMAGE()==old["new"] and docker("exec",NAME,"sha256sum","/new-api").split()[0]==OLD_BINARY,"old_binary_mismatch")
    if DISPATCH.read_bytes()==dp1:
        replace_guard(dp1,dp0)
    if LISTENER.read_bytes()==ln1:
        update_listener(ln1,ln0)
    for i in range(20):
        if status_probe(False)==200:
            print("LIFE ROLLBACK original chain and policy restored")
            return
        time.sleep(2)
    raise RuntimeError("rollback_unhealthy")


def release(action):
    os.umask(0o077)
    os.chdir(ROOT)
    require(action == "activate", "unsupported_action")
    old, revision = baseline()
    print("verified signup receipt and image guard, private listener, recovery tag, idle wallet",flush=True)
    require(OPS.resolve()==OPS and OPS.stat().st_uid==0 and not OPS.stat().st_mode & 0o022, "operator_unknown")
    ops = runpy.run_path(str(OPS), run_name="life_release")
    files = old["base"]["files"]
    current = ops["context"](files,False,"config","--hash","newapi").decode().split()[-1]
    require(current==docker("inspect","--format",'{{index .Config.Labels "com.docker.compose.config-hash"}}',NAME),"compose_drift")
    require(docker("exec",NAME,"/new-api","--version")==RUNTIME,"version_drift")
    require(docker("exec","-e","VERSION=",NAME,"/new-api","--version")=="v0.13.2-pkce.16-loginfix.7-models62.2-reasoning-console-recovery-signup.1","compiled_version_drift")
    print("verified locked Compose chain and compiled signup version",flush=True)
    require(revision=="adb6413a5e50f901f328191b3b204ea1b779ca44","unreviewed_legacy_revision")
    require(DEST.resolve()==DEST,"unexpected_stage_path")
    DEST.mkdir(mode=0o700,exist_ok=True)
    require(DEST.stat().st_uid==0 and DEST.stat().st_mode & 0o077==0,"stage_permissions")
    # 原发布入口在控制节点按固定 Git SHA 取回，宿主再次核验脚本，复用现有受控 Compose 服务上下文。
    expected = {"plan-release.py":"0df0ec9c660b65ad0d1aa73820284a0e39ebd3deefee03b760f28474a96345f2",
                "release-image.py":"3a938b0e97e15412d9acf7074bd970b6c6136aac27eef2f2c3168ec917278abd"}
    for filename,sha in expected.items():
        path=DEST/filename
        require(path.is_file() and not path.is_symlink() and digest(path)==sha,"operator_changed")
    spec=importlib.util.spec_from_file_location("life_deploy",DEST/"release-image.py")
    tool=importlib.util.module_from_spec(spec)
    spec.loader.exec_module(tool)

    class OfficialHost(tool.Host):
        def compose(self, chain, *args):
            require(chain in (":".join(files),":".join(files+[str(OVER)])), "file_chain_unknown")
            return ops["context"](chain.split(":"),False,*args,t=130 if args[0]=="up" else 35).decode().strip()

    host=OfficialHost()
    target_id=host.inspect(REF)
    require(target_id in ("sha256:695e3e31695597d4eaaf2cf4068d9f0c428f94c1161d0b0a2f35f1d74546150b",
                          REF.split("@")[1]),"unknown_loaded_image")
    require(docker("image","inspect","-f",'{{range .Config.Env}}{{if eq . "WORKSPACE_IMAGE_ENABLED=true"}}enabled{{end}}{{end}}',REF)=="enabled","feature_not_enabled")
    # 旧镜像标签、旧二进制和继承的 VERSION 分开锁定，不能用同名标签或猜测补齐。
    proposed = host.compose(":".join(files+[str(OVER)]),"config","--hash","newapi").split()[-1]
    plan={"schema":1,"scope":SCOPE,
          "before":dict(image=old["new"],binary_sha256=OLD_BINARY,compose_hash=current,
                        revision=revision,version="v0.13.2-pkce.16-loginfix.7-session-recovery",runtime_version=RUNTIME),
          "target":dict(image=target_id,binary_sha256=BINARY,compose_hash=proposed,
                        revision=REV,version=VERSION,runtime_version=RUNTIME)}
    result=tool.guarded_release(plan,":".join(files),OVER,REF,False,host)
    require(result["decision"]=="ready_image_only","image_not_ready")
    put(DEST/"plan.json",json.dumps(plan,sort_keys=True).encode())
    put(DEST/"dispatch.before",DISPATCH.read_bytes())
    put(DEST/"listener.before",LISTENER.read_bytes())
    put(DEST/"provenance.json",json.dumps(dict(archive=ARCHIVE,source="0c984a6da7537e653b732851dcd22cf63134f64c4ccf9524849c5e406954ae51",
            reference=REF,base_binary=OLD_BINARY,base_release="v0.13.2-pkce.16-loginfix.7-models62.2-reasoning-console-recovery-signup.1",files=files),sort_keys=True).encode())
    print("LIFE STAGE ready_image_only; reference + binary + pricing base + dispatch recorded",flush=True)
    old_route=(DEST/"listener.before").read_bytes()
    old_dispatch=(DEST/"dispatch.before").read_bytes()
    anchor=b"    location = /workspace-ai/internal/v1/chat/completions {"
    start=old_route.index(anchor)
    end=old_route.index(b"\n    }",start)+6
    block=old_route[start:end]
    require(block.count(b"/workspace-ai/internal/v1/chat/completions")==2 and b"deny all;" in block
            and b"allow " in block and b"POST" in block and b"proxy_pass http://" in block,"template_drift")
    new_route=old_route[:end]+b"\n\n"+block.replace(b"/chat/completions", b"/images/edits")+old_route[end:]
    key=b"expected=json.loads((D/'release.json').read_bytes())[name]['new']"
    require(old_dispatch.count(key)==1 and b"assert image==expected" in old_dispatch,"dispatch_drift")
    updated=old_dispatch.replace(key, b"expected="+repr(target_id).encode("ascii"))
    compile(updated,str(DISPATCH),"exec")
    put(DEST/"dispatch.after",updated)
    put(DEST/"listener.after",new_route)
    # 先验证本次编译版本、私网和可恢复性，再切换同一服务。独立只读镜像不会接触任何业务挂载。
    require(run("docker","run","--rm","--network","none","--entrypoint","/new-api","-e","VERSION=",REF,"--version",timeout=35)==VERSION,"candidate_binary_version_changed")
    require(status_probe(False)==200,"policy_unavailable")
    require(run("systemctl","is-active","parallellines-account-projection.timer")=="active","signup_guard_unavailable")
    require(docker("exec",EDGE,"sha256sum","/etc/nginx/conf.d/workspace-ai-private.conf").split()[0]==digest(LISTENER),"unexpected_mount")
    docker("exec",EDGE,"nginx","-t")
    snapshot()
    baseline()
    require(LISTENER.read_bytes()==old_route and DISPATCH.read_bytes()==old_dispatch,"preimage_changed")
    # 私网监听是单文件 bind mount。原 inode 写入、测试并重载；测试失败恢复原内容。
    update_listener(old_route,new_route)
    print("LIFE CHECK private route ready; snapshot saved; starting single gateway switch",flush=True)
    with tool.release_lock():
        result=tool.guarded_release(plan,":".join(files),OVER,REF,True,host)
        require(result["decision"]=="activated","activation_incomplete")
        require(tool.guarded_release(plan,":".join(files+[str(OVER)]),OVER,REF,False,host)["decision"]=="skip_unchanged","postcheck_failed")
    # 处在开户任务锁内，不允许两个不同镜像同时通过开户检查。
    replace_guard(old_dispatch,updated)
    require(DOCKER_IMAGE()==target_id and DISPATCH.read_bytes()==updated,"projection_guard_mismatch")
    require(docker("exec","-e","VERSION=",NAME,"/new-api","--version")==VERSION,"new_binary_version_mismatch")
    require(status_probe(False)==200 and status_probe(True)==401,"private_channel_health")
    require(run("systemctl","is-active","parallellines-account-projection.timer")=="active","projection_not_active")
    put(DEST/"active.json",json.dumps({"target":target_id,"files":files+[str(OVER)],"dispatch":digest(DISPATCH),"listener":digest(LISTENER)},sort_keys=True).encode())
    print("LIFE ACTIVE verified binary, exact image, private policy 200, protected edit route 401, signup guard",flush=True)


if __name__=="__main__":
    try:
        action=sys.argv[1]
        if action=="health":
            recovery(action)
        else:
            with locks():
                if action=="rollback":
                    recovery(action)
                else:
                    release(action)
    except Exception as exc:
        reason = str(exc) if re.fullmatch("[a-z_0-9.:-]{1,120}",str(exc)) else type(exc).__name__
        raise SystemExit("blocked: "+reason) from None
