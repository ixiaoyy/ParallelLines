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
PRIOR = Path("/data/deployment/parallel-life-20261215")
DEST = Path("/data/deployment/parallel-life-model-20261215")
ROOT = Path("/opt/pl-official-candidate-20261030")
DB = Path("/data/candidates/pl-official-candidate-20261030/newapi/new-api.db")
NAME = "pl-official-candidate-20261030-newapi-1"
MAIN = "parallellines-api-1"
EDGE = "parallellines-nginx-1"
LISTENER = Path("/opt/parallellines/.deployment/workspace-ai-private.conf")
DISPATCH = BASE / "dispatch"
OPS = Path("/data/deployment/parallellines-tavern-complete-20261204/ops.r2.py")
REF = "ghcr.io/ixiaoyy/parallellines-new-api@sha256:77a19d86af59a6d689948d6e3c3729c540cd83844ad6fda9c8bfd464fb571527"
ARCHIVE = "74b2a0d619662005dc70dc5ea8ceb764039a052b2e970f4bb4f2b70b9420edb9"
VERSION = "v0.13.2-pkce.16-life.2"
REV = "108751208fb923b522d87710142b2bef5a96e5c4"
OLD_BINARY = "a35d94c271cefa1e0dd420b7cd369d88f7b4268771ccc9f0c96886c10383889b"
BINARY = "d0341fa92258e035f85af2b77fa29bccda4a7b99b6983d0dc2d51ebd6c3fff31"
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
    # 延续上次正式签收的精确文件链；不能把已签收的 life.1 替换回注册基线。
    record=json.loads((PRIOR/"active.json").read_bytes())
    plan=json.loads((PRIOR/"plan.json").read_bytes())
    previous=json.loads((PRIOR/"provenance.json").read_bytes())
    old=plan["target"]
    require(plan["scope"]==SCOPE and record["target"]==old["image"] and old["binary_sha256"]==OLD_BINARY and
            old["revision"]=="79b2486ec9889d18b73c52640a8ada30d8e9a60a" and old["version"]=="v0.13.2-pkce.16-life.1", "life1_receipt_changed")
    require(previous["reference"]=="ghcr.io/ixiaoyy/parallellines-new-api@sha256:865b5cdc20fab2544aa53cd477773731f19c19e7696dbc4f47a4464bbf4bdfe1", "unexpected_previous_reference")
    legacy=json.loads((BASE/"release.json").read_bytes())[NAME]
    require(record["files"]==legacy["base"]["files"]+[str(PRIOR/"image.yaml")],"unexpected_file_chain")
    require((PRIOR/"image.yaml").read_bytes()==('services:\n  newapi:\n    image: "'+previous["reference"]+'"\n').encode(),"old_descriptor_changed")
    require(all(digest(Path(f))==h for f,h in legacy["hashes"].items()), "old_overlay_changed")
    require(docker("image","inspect","-f","{{.Id}}",previous["reference"])==old["image"],"recovery_image_changed")
    require(not LISTENER.is_symlink() and digest(LISTENER)==record["listener"] and
            docker("exec",EDGE,"sha256sum","/etc/nginx/conf.d/workspace-ai-private.conf").split()[0]==record["listener"],"listener_drift")
    return old,record


def baseline():
    old,record=active()
    require(DOCKER_IMAGE()==old["image"],"gateway_changed")
    require(docker("exec",NAME,"sha256sum","/new-api").split()[0]==OLD_BINARY,"binary_changed")
    require(record["files"]==docker("inspect","--format",'{{index .Config.Labels "com.docker.compose.project.config_files"}}',NAME).split(","),"compose_changed")
    require(not DISPATCH.is_symlink() and digest(DISPATCH)==record["dispatch"],"guard_drift")
    require(DB.resolve()==DB and DB.stat().st_size < 512*1024*1024,"unexpected_db")
    with contextlib.closing(sqlite3.connect(DB.as_uri()+"?mode=ro",uri=True,timeout=2)) as db:
        require(db.execute("SELECT 1 FROM tavern_flux_invocations WHERE state='wallet_reserved' LIMIT 1").fetchone() is None and db.execute("SELECT 1 FROM tavern_flux_grants WHERE quota_reserved <> 0 LIMIT 1").fetchone() is None,"wallet_not_drained")
        require(db.execute("""SELECT 1 FROM abilities a JOIN channels c ON c.id=a.channel_id
           WHERE a.model='gpt-image-2.6-flare' AND a."group"='default' AND a.enabled=1
             AND c.status=1 AND c.type=1 LIMIT 1""").fetchone() is not None,"flare_channel_not_available")
    return old,record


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
    old,record=active()
    require(old==plan["before"] and current in (old["image"],plan["target"]["image"]),"unknown_image")
    dp0,dp1=[(DEST/("dispatch."+k)).read_bytes() for k in ("before","after")]
    require(DISPATCH.read_bytes() in (dp0,dp1),"recovery_drift")
    if action=="health":
        print("LIFE STATUS",dict(candidate=current==plan["target"]["image"],new_guard=DISPATCH.read_bytes()==dp1,
                policy=status_probe(False),image_auth=status_probe(True)),flush=True)
        return
    require(action=="rollback","unsupported_operation")
    require(digest(OVER)==hashlib.sha256(('services:\n  newapi:\n    image: "'+REF+'"\n').encode()).hexdigest(), "rollback_descriptor_drift")
    cfg=runpy.run_path(str(OPS),run_name="life_recovery")["context"]
    files=record["files"]
    require(cfg(files,False,"config","--hash","newapi").decode().split()[-1]==plan["before"]["compose_hash"],"rollback_hash_drift")
    if current!=old["image"]:
        cfg(files,False,"up","-d","--no-deps","--no-build","--pull","never","newapi",t=130)
    require(DOCKER_IMAGE()==old["image"] and docker("exec",NAME,"sha256sum","/new-api").split()[0]==OLD_BINARY,"old_binary_mismatch")
    if DISPATCH.read_bytes()==dp1:
        replace_guard(dp1,dp0)
    for i in range(20):
        if status_probe(False)==200:
            print("LIFE ROLLBACK original chain and policy restored")
            return
        time.sleep(2)
    raise RuntimeError("rollback_unhealthy")


def release(action):
    os.umask(0o077)
    os.chdir(ROOT)
    require(action in ("stage-flare","switch-flare"), "unsupported_action")
    old,record=baseline()
    print("verified life.1 receipt and image guard, private listener, recovery tag, idle wallet",flush=True)
    require(OPS.resolve()==OPS and OPS.stat().st_uid==0 and not OPS.stat().st_mode & 0o022, "operator_unknown")
    ops = runpy.run_path(str(OPS), run_name="life_release")
    files = record["files"]
    current = ops["context"](files,False,"config","--hash","newapi").decode().split()[-1]
    require(current==old["compose_hash"] and current==docker("inspect","--format",'{{index .Config.Labels "com.docker.compose.config-hash"}}',NAME),"compose_drift")
    require(docker("exec",NAME,"/new-api","--version")==RUNTIME,"version_drift")
    require(docker("exec","-e","VERSION=",NAME,"/new-api","--version")=="v0.13.2-pkce.16-life.1","compiled_version_drift")
    print("verified locked Compose chain and compiled life.1 version",flush=True)

    require(DEST.resolve()==DEST,"unexpected_stage_path")
    DEST.mkdir(mode=0o700,exist_ok=True)
    require(DEST.stat().st_uid==0 and DEST.stat().st_mode & 0o077==0,"stage_permissions")
    # 原发布入口在控制节点按固定 Git SHA 取回，宿主再次核验脚本，复用现有受控 Compose 服务上下文。
    expected = {"plan-release.py":"0df0ec9c660b65ad0d1aa73820284a0e39ebd3deefee03b760f28474a96345f2",
                "release-image.py":"3a938b0e97e15412d9acf7074bd970b6c6136aac27eef2f2c3168ec917278abd"}
    for filename,sha in expected.items():
        path=PRIOR/filename
        require(path.is_file() and not path.is_symlink() and digest(path)==sha,"operator_changed")
    spec=importlib.util.spec_from_file_location("life_deploy",PRIOR/"release-image.py")
    tool=importlib.util.module_from_spec(spec)
    spec.loader.exec_module(tool)

    class OfficialHost(tool.Host):
        def compose(self, chain, *args):
            require(chain in (":".join(files),":".join(files+[str(OVER)])), "file_chain_unknown")
            return ops["context"](chain.split(":"),False,*args,t=130 if args[0]=="up" else 35).decode().strip()

    host=OfficialHost()
    if action=="stage-flare":
        image_path=DEST/"life.oci.tar"
        require(not image_path.is_symlink(),"unsafe_stage")
        if not image_path.exists():
            import shutil
            incoming=Path(sys.argv[2])
            require(incoming.parent==Path("/tmp") and re.fullmatch("pl-life-[0-9]+-[0-9]+[.]tar",incoming.name)
                    and incoming.is_file() and not incoming.is_symlink() and incoming.stat().st_size==81345024, "invalid_transport")
            with incoming.open("rb") as a,image_path.open("xb") as b:
                shutil.copyfileobj(a,b)
        require(digest(image_path)==ARCHIVE,"invalid_oci_archive")
        loaded=run("docker","load","-i",str(image_path),timeout=165)
        require("Loaded image" in loaded,"stage_oci_failed")
        put(OVER,tool.overlay(REF))
    target_id=host.inspect(REF)
    require(target_id in ("sha256:2384b38b2612e5b4b8c6194955a20c76b60da7c11166f761bc788c4160a952e0",
                          REF.split("@")[1]),"unknown_loaded_image")
    require(docker("image","inspect","-f",'{{range .Config.Env}}{{if eq . "WORKSPACE_IMAGE_ENABLED=true"}}enabled{{end}}{{end}}',REF)=="enabled","feature_not_enabled")
    # 旧镜像标签、旧二进制和继承的 VERSION 分开锁定，不能用同名标签或猜测补齐。
    proposed = host.compose(":".join(files+[str(OVER)]),"config","--hash","newapi").split()[-1]
    plan={"schema":1,"scope":SCOPE,
          "before":old,
          "target":dict(image=target_id,binary_sha256=BINARY,compose_hash=proposed,
                        revision=REV,version=VERSION,runtime_version=RUNTIME)}
    result=tool.guarded_release(plan,":".join(files),OVER,REF,False,host)
    require(result["decision"]=="ready_image_only","image_not_ready")
    put(DEST/"plan.json",json.dumps(plan,sort_keys=True).encode())
    put(DEST/"dispatch.before",DISPATCH.read_bytes())
    put(DEST/"listener.before",LISTENER.read_bytes())
    put(DEST/"provenance.json",json.dumps(dict(archive=ARCHIVE,source="d12c230dea2d7be07c8765aa19a650e195e4953e4b5d09c22a32aaf2c6f92394",
            reference=REF,base_binary=OLD_BINARY,base_release="v0.13.2-pkce.16-life.1",files=files),sort_keys=True).encode())
    print("LIFE STAGE ready_image_only; reference + binary + pricing base + dispatch recorded",flush=True)
    old_route=(DEST/"listener.before").read_bytes()
    old_dispatch=(DEST/"dispatch.before").read_bytes()
    key=b"expected="+repr(old["image"]).encode("ascii")
    require(old_dispatch.count(key)==1 and b"assert image==expected" in old_dispatch,"dispatch_drift")
    updated=old_dispatch.replace(key, b"expected="+repr(target_id).encode("ascii"))
    compile(updated,str(DISPATCH),"exec")
    put(DEST/"dispatch.after",updated)

    # 先验证本次编译版本、私网和可恢复性，再切换同一服务。独立只读镜像不会接触任何业务挂载。
    require(run("docker","run","--rm","--network","none","--entrypoint","/new-api","-e","VERSION=",REF,"--version",timeout=35)==VERSION,"candidate_binary_version_changed")
    require(status_probe(False)==200,"policy_unavailable")
    require(run("systemctl","is-active","parallellines-account-projection.timer")=="active","signup_guard_unavailable")
    require(docker("exec",EDGE,"sha256sum","/etc/nginx/conf.d/workspace-ai-private.conf").split()[0]==digest(LISTENER),"unexpected_mount")
    docker("exec",EDGE,"nginx","-t")
    if action=="stage-flare":
        return
    snapshot()
    baseline()
    require(LISTENER.read_bytes()==old_route and DISPATCH.read_bytes()==old_dispatch,"preimage_changed")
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


def receipt():
    import datetime, json, re, sqlite3, subprocess
    from pathlib import Path

    begin="2026-12-15T05:37:10Z"
    end="2026-12-15T05:39:35Z"
    def logs(service):
        proc=subprocess.run(["docker","logs","--timestamps","--since",begin,"--until",end,"--tail","3000",service],timeout=12,capture_output=True)
        assert proc.returncode==0
        return (proc.stdout+proc.stderr).decode("utf8","replace").splitlines()

    main=logs("parallellines-api-1")
    for line in main:
        if "/parallel-life/" in line and ("quote" in line or "render" in line):
            print("LIFE CHECK",line[:19],"quote" if "/quote" in line else "render",re.findall(r"(?:status_code\D{1,9}|HTTP/1.1.\s)(\d{3})",line),re.findall(r"duration_ms\D{1,8}([0-9.]+)",line))

    gw=logs("pl-official-candidate-20261030-newapi-1")
    for line in gw:
        if "[GIN]" not in line or "/images/edits" not in line:continue
        parts=line.split("|")
        if len(parts)<7:continue
        rid=parts[2].strip()
        if not re.fullmatch(r"[a-zA-Z0-9_-]{10,80}",rid):continue
        related="\n".join(v for v in gw if rid in v)
        keys=("信任且不需要预扣费","返还预扣费","funding=wallet","Workspace model request failed","workspace_image_upstream")
        print("LIFE CHECK",line[:19],parts[3].strip() if parts[3].strip().isdigit() else "-",re.sub(r"[^0-9.msµ]","",parts[4])[:15],[key for key in keys if key in related])
    print("LIFE CHECK refund errors",sum("error refunding" in v.lower() for v in gw))
    db=sqlite3.connect("file:/data/candidates/pl-official-candidate-20261030/newapi/new-api.db?mode=ro",uri=True,timeout=3)
    low,high=[int(datetime.datetime.fromisoformat(x.replace("Z","+00:00")).timestamp()) for x in (begin,end)]
    counts=db.execute("""SELECT type,count(*),sum(quota) FROM logs WHERE created_at BETWEEN ? AND ? AND token_name='Workspace AI internal' AND model_name='gpt-image-2.6-flare' GROUP BY type""",(low,high)).fetchall()
    print("LIFE CHECK type-count-quota",counts)
    db.close()


def inventory():
    """只报告版本、私网路由与发布回执的匹配状态，不输出环境或业务资料。"""
    mounted=docker("exec",EDGE,"sha256sum","/etc/nginx/conf.d/workspace-ai-private.conf").split()[0]
    files=docker("inspect","--format",'{{index .Config.Labels "com.docker.compose.project.config_files"}}',NAME).split(",")
    print("LIFE LIVE",docker("exec","-e","VERSION=",NAME,"/new-api","--version"),DOCKER_IMAGE(),docker("exec",NAME,"sha256sum","/new-api").split()[0],flush=True)
    print("LIFE LISTENER",digest(LISTENER),mounted,LISTENER.is_symlink(),re.findall(r"location = ([/a-z0-9_-]+) ",LISTENER.read_text()),flush=True)
    print("LIFE CHAIN",len(files),[Path(f).parent.name for f in files],flush=True)
    for root in sorted(Path("/data/deployment").glob("*life*")):
        if not re.fullmatch("[a-z0-9._-]{1,90}",root.name): continue
        if (root/"active.json").is_file():
            rec=json.loads((root/"active.json").read_bytes())
            print("LIFE RECORD",root.name,dict(image=rec.get("target")==DOCKER_IMAGE(),chain=rec.get("files")==files,
              guard=rec.get("dispatch")==digest(DISPATCH),listener=rec.get("listener")==digest(LISTENER)),flush=True)
    print("LIFE PROBE",status_probe(False),status_probe(True),flush=True)


if __name__=="__main__":
    try:
        action=sys.argv[1]
        if action=="inventory-portrait":
            inventory()
        elif action=="receipt-flare":
            receipt()
        elif action in ("health","stage-flare"):
            recovery(action) if action=="health" else release(action)
        else:
            with locks():
                if action=="rollback":
                    recovery(action)
                else:
                    release(action)
    except Exception as exc:
        reason = str(exc) if re.fullmatch("[a-z_0-9.:-]{1,120}",str(exc)) else type(exc).__name__
        raise SystemExit("blocked: "+reason) from None
