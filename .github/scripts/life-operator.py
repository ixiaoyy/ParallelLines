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
PREVIOUS = Path("/data/deployment/parallel-life-persona-20261215")
DEST = Path("/data/deployment/parallel-life-portrait-20261215")
ROOT = Path("/opt/pl-official-candidate-20261030")
DB = Path("/data/candidates/pl-official-candidate-20261030/newapi/new-api.db")
NAME = "pl-official-candidate-20261030-newapi-1"
MAIN = "parallellines-api-1"
EDGE = "parallellines-nginx-1"
LISTENER = Path("/opt/parallellines/.deployment/workspace-ai-private.conf")
DISPATCH = BASE / "dispatch"
OPS = Path("/data/deployment/parallellines-tavern-complete-20261204/ops.r2.py")
REF = "ghcr.io/ixiaoyy/parallellines-new-api@sha256:0e2e61b589ecea6a2d27d279fff513e0c2f5de722a26ccff350c43c6e5e50751"
ARCHIVE = "4dc7cf29a3b1d9795acaf44e7d7fdf9e80ea97b7e01b35ec948783596f796c37"
VERSION = "v0.13.2-pkce.16-life.4"
REV = "010d3792b79823eba0060e45fc6741e91bda4c19"
OLD_BINARY = "16c7deb16afe5a1a0f69a846d52b6367bbe40c41558c41e060dc61eaf5b64cc9"
BINARY = "6efb46001f517afa469a1bdfd5cf3e7e8602e04e316c8e2bf4b386ef97b768a6"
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
    # 核对已发布的三次图片覆盖链与当前开户检查；不能用更早的 life.2 回执替代。
    record=json.loads((PREVIOUS/"active.json").read_bytes())
    plan=json.loads((PREVIOUS/"plan.json").read_bytes())
    old=plan["target"]
    require(plan["scope"]==SCOPE and record["target"]==old["image"] and old["binary_sha256"]==OLD_BINARY and
            old["revision"]=="40277fc5122a05d817c6bdb1c541469f0cacde9c" and old["version"]=="v0.13.2-pkce.16-life.3", "life3_receipt_changed")
    legacy=json.loads((BASE/"release.json").read_bytes())[NAME]
    files=legacy["base"]["files"].copy()
    for directory, manifest in [
        (PRIOR, "865b5cdc20fab2544aa53cd477773731f19c19e7696dbc4f47a4464bbf4bdfe1"),
        (Path("/data/deployment/parallel-life-model-20261215"),"77a19d86af59a6d689948d6e3c3729c540cd83844ad6fda9c8bfd464fb571527"),
        (PREVIOUS,"5538aea4c0d00a550236bba79e830ae73d193abac6134cecdd76690b0127294d"),
    ]:
        reference="ghcr.io/ixiaoyy/parallellines-new-api@sha256:"+manifest
        desc=directory/"image.yaml"
        require(desc.resolve()==desc and desc.read_bytes()==('services:\n  newapi:\n    image: "'+reference+'"\n').encode(),"old_descriptor_changed")
        files.append(str(desc))
    require(record["files"]==files,"unexpected_file_chain")
    require(all(digest(Path(f))==h for f,h in legacy["hashes"].items()),"old_overlay_changed")
    require(docker("image","inspect","-f","{{.Id}}",reference)==old["image"],"recovery_image_changed")
    require(record["listener"]=="139c7be46dbf7d9e02af65ae26e924a0149d1f17effb110e19eee19e83a26fb4" and
            not LISTENER.is_symlink() and docker("exec",EDGE,"sha256sum","/etc/nginx/conf.d/workspace-ai-private.conf").split()[0]==digest(LISTENER),"listener_drift")
    return old,record


def baseline():
    old,record=active()
    require(digest(LISTENER)==record["listener"],"unexpected_listener")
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
if sys.argv[1]=='2':
 c.request('POST','/workspace-ai/internal/v1/images/generations',b'{}',{'Content-Type':'application/json'})
elif sys.argv[1]=='1':
 c.request('POST','/workspace-ai/internal/v1/images/edits',b'{}',{'Content-Type':'application/json'})
else:
 c.request('GET','/workspace-ai/v1/policy')
print(c.getresponse().status)
"""
    return int(docker("exec",MAIN,"python","-B","-c",script,str(int(edit))))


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


def recovery(action):
    # 独立健康与精确回退；只能回本次切换前的镜像，不覆盖数据库。
    plan=json.loads((DEST/"plan.json").read_bytes())
    current=DOCKER_IMAGE()
    old,record=active()
    require(old==plan["before"] and current in (old["image"],plan["target"]["image"]),"unknown_image")
    dp0,dp1=[(DEST/("dispatch."+k)).read_bytes() for k in ("before","after")]
    require(DISPATCH.read_bytes() in (dp0,dp1),"recovery_drift")
    ln0,ln1=[(DEST/("listener."+k)).read_bytes() for k in ("before","after")]
    require(LISTENER.read_bytes() in (ln0,ln1),"recovery_listener_drift")
    if action=="health":
        print("LIFE STATUS",dict(candidate=current==plan["target"]["image"],new_guard=DISPATCH.read_bytes()==dp1,
                policy=status_probe(False),image_auth=status_probe(True),generation_auth=status_probe(2),new_listener=LISTENER.read_bytes()==ln1),flush=True)
        return
    require(action=="rollback","unsupported_operation")
    require(digest(OVER)==hashlib.sha256(('services:\n  newapi:\n    image: "'+REF+'"\n').encode()).hexdigest(), "rollback_descriptor_drift")
    cfg=runpy.run_path(str(OPS),run_name="life_recovery")["context"]
    files=record["files"]
    require(cfg(files,False,"config","--hash","newapi").decode().split()[-1]==plan["before"]["compose_hash"],"rollback_hash_drift")
    if LISTENER.read_bytes()==ln1:
        update_listener(ln1,ln0)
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
    require(action in ("stage-portrait","switch-portrait"), "unsupported_action")
    old,record=baseline()
    print("verified life.3 receipt and image guard, private listener, recovery tag, idle wallet",flush=True)
    require(OPS.resolve()==OPS and OPS.stat().st_uid==0 and not OPS.stat().st_mode & 0o022, "operator_unknown")
    ops = runpy.run_path(str(OPS), run_name="life_release")
    files = record["files"]
    current = ops["context"](files,False,"config","--hash","newapi").decode().split()[-1]
    require(current==old["compose_hash"] and current==docker("inspect","--format",'{{index .Config.Labels "com.docker.compose.config-hash"}}',NAME),"compose_drift")
    require(docker("exec",NAME,"/new-api","--version")==RUNTIME,"version_drift")
    require(docker("exec","-e","VERSION=",NAME,"/new-api","--version")=="v0.13.2-pkce.16-life.3","compiled_version_drift")
    print("verified locked Compose chain and compiled life.3 version",flush=True)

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
    if action=="stage-portrait":
        image_path=DEST/"life.oci.tar"
        require(not image_path.is_symlink(),"unsafe_stage")
        if not image_path.exists():
            import shutil
            incoming=Path(sys.argv[2])
            require(incoming.parent==Path("/tmp") and re.fullmatch("pl-life-[0-9]+-[0-9]+[.]tar",incoming.name)
                    and incoming.is_file() and not incoming.is_symlink() and incoming.stat().st_size==81347584, "invalid_transport")
            with incoming.open("rb") as a,image_path.open("xb") as b:
                shutil.copyfileobj(a,b)
        require(digest(image_path)==ARCHIVE,"invalid_oci_archive")
        loaded=run("docker","load","-i",str(image_path),timeout=165)
        require("Loaded image" in loaded,"stage_oci_failed")
        put(OVER,tool.overlay(REF))
    target_id=host.inspect(REF)
    require(target_id in ("sha256:a5d2a312ca21b0c8b3f227ba960b4a9439c2b0da12934d564362617474207ce4",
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
    put(DEST/"provenance.json",json.dumps(dict(archive=ARCHIVE,source="e6ec5cf8211243f27262f1a56ae319702a9021d69f7a5424e89055c960b25e20",
            reference=REF,base_binary=OLD_BINARY,base_release="v0.13.2-pkce.16-life.3",files=files),sort_keys=True).encode())
    print("LIFE STAGE ready_image_only; reference + binary + pricing base + dispatch recorded",flush=True)
    old_route=(DEST/"listener.before").read_bytes()
    old_dispatch=(DEST/"dispatch.before").read_bytes()
    anchor=b"    location = /workspace-ai/internal/v1/images/edits {"
    start=old_route.index(anchor)
    end=old_route.index(b"\n    }",start)+6
    block=old_route[start:end]
    require(block.count(b"/workspace-ai/internal/v1/images/edits")==2 and b"deny all;" in block
            and b"allow " in block and b"POST" in block and b"proxy_pass http://" in block and b"/images/generations" not in old_route,"template_drift")
    generation,n=re.subn(rb"client_max_body_size [0-9]+[kK];",b"client_max_body_size 16k;",block)
    require(n==1,"unexpected_body_limit")
    new_route=old_route[:end]+b"\n\n"+generation.replace(b"/images/edits", b"/images/generations")+old_route[end:]
    put(DEST/"listener.after",new_route)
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
    if action=="stage-portrait":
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
    update_listener(old_route,new_route)
    for _ in range(10):
        time.sleep(1)
        if status_probe(False)==200 and status_probe(True)==401 and status_probe(2)==401:
            break
    else:
        raise RuntimeError("private_channel_health")
    require(run("systemctl","is-active","parallellines-account-projection.timer")=="active","projection_not_active")
    put(DEST/"active.json",json.dumps({"target":target_id,"files":files+[str(OVER)],"dispatch":digest(DISPATCH),"listener":digest(LISTENER)},sort_keys=True).encode())
    print("LIFE ACTIVE verified binary, exact image, private policy 200, protected edits and generations 401, signup guard",flush=True)


"""使用现有网关发布锁、签收记录与镜像切换器，发布参数来自构建回执。"""
import importlib.util
import json
import os
from pathlib import Path
import re
import time
import urllib.request


def activate_image_only(incoming, receipt, model):
    """只切换 New API 镜像及既有开户保护中的镜像约束，不改渠道、路由或数据库。"""
    global DEST
    os.umask(0o077)
    os.chdir(ROOT)
    require(re.fullmatch(r'[a-z0-9][a-z0-9.-]{0,79}', receipt['version']), 'invalid_release_version')
    require(re.fullmatch(r'[a-z0-9][a-z0-9.-]{0,79}', model), 'invalid_model_id')
    for key in ('image', 'manifest'):
        require(re.fullmatch('sha256:[0-9a-f]{64}', receipt[key]), 'invalid_image_identity')
    for key in ('archive_sha256', 'binary_sha256', 'source_sha256'):
        require(re.fullmatch('[0-9a-f]{64}', receipt[key]), 'invalid_build_digest')
    require(re.fullmatch('[0-9a-f]{40}', receipt['revision']), 'invalid_source_revision')
    require(incoming.parent == Path('/tmp') and re.fullmatch(r'pl-life-[0-9]+-[0-9]+[.]tar', incoming.name)
            and incoming.is_file() and not incoming.is_symlink() and digest(incoming) == receipt['archive_sha256'],
            'invalid_transport')
    ref = 'ghcr.io/ixiaoyy/parallellines-new-api@' + receipt['manifest']
    with locks():
        files = docker('inspect', '--format', '{{index .Config.Labels "com.docker.compose.project.config_files"}}', NAME).split(',')
        overlay = Path(files[-1])
        previous = overlay.parent
        require(overlay.name == 'image.yaml' and previous.parent == Path('/data/deployment')
                and previous.resolve() == previous, 'unknown_active_release')
        record = json.loads((previous / 'active.json').read_bytes())
        old_plan = json.loads((previous / 'plan.json').read_bytes())
        old = old_plan['target']
        require(old_plan['scope'] == SCOPE and record['files'] == files and record['target'] == old['image']
                and DOCKER_IMAGE() == old['image'] and digest(DISPATCH) == record['dispatch']
                and digest(LISTENER) == record['listener'], 'active_receipt_drift')
        require(docker('image', 'inspect', '-f', '{{.Id}}', old['image']) == old['image']
                and status_probe(False) == 200, 'rollback_or_health_unavailable')
        require(OPS.resolve() == OPS and OPS.stat().st_uid == 0 and not OPS.stat().st_mode & 0o022, 'operator_unknown')
        ops = runpy.run_path(str(OPS), run_name='life_image_context')
        spec = importlib.util.spec_from_file_location('life_image_release', PRIOR / 'release-image.py')
        require(digest(PRIOR / 'plan-release.py') == '0df0ec9c660b65ad0d1aa73820284a0e39ebd3deefee03b760f28474a96345f2'
                and digest(PRIOR / 'release-image.py') == '3a938b0e97e15412d9acf7074bd970b6c6136aac27eef2f2c3168ec917278abd',
                'operator_changed')
        tool = importlib.util.module_from_spec(spec)
        spec.loader.exec_module(tool)
        DEST = Path('/data/deployment') / ('newapi-image-' + receipt['version'] + '-' + incoming.stem.removeprefix('pl-life-'))
        DEST.mkdir(mode=0o700)
        candidate = DEST / 'image.yaml'
        put(candidate, tool.overlay(ref))
        composed = files + [str(candidate)]

        class ExistingHost(tool.Host):
            def compose(self, chain, *args):
                require(chain in (':'.join(files), ':'.join(composed)), 'unexpected_compose_chain')
                return ops['context'](chain.split(':'), False, *args, t=130 if args[0] == 'up' else 35).decode().strip()

        host = ExistingHost()
        run('docker', 'load', '-i', str(incoming), timeout=165)
        image = host.inspect(ref)
        # Docker 的容器镜像存储可返回 OCI 清单 ID 或配置 ID；二者均已记录在制品回执。
        require(image in (receipt['image'], receipt['manifest']), 'loaded_image_mismatch')
        require(run('docker', 'run', '--rm', '--network', 'none', '--entrypoint', '/new-api', '-e', 'VERSION=',
                    ref, '--version', timeout=35) == receipt['version'], 'compiled_version_mismatch')
        target = dict(image=image, binary_sha256=receipt['binary_sha256'], revision=receipt['revision'],
                      version=receipt['version'], runtime_version=old['runtime_version'],
                      compose_hash=tool.config_hash(host.compose(':'.join(composed), 'config', '--hash', 'newapi')))
        plan = dict(schema=1, scope=SCOPE, before=old, target=target)
        before = DISPATCH.read_bytes()
        anchor = ('expected=' + repr(old['image'])).encode()
        require(before.count(anchor) == 1, 'projection_guard_drift')
        after = before.replace(anchor, ('expected=' + repr(image)).encode(), 1)
        compile(after, str(DISPATCH), 'exec')
        result = tool.guarded_release(plan, ':'.join(files), candidate, ref, False, host)
        require(result['decision'] == 'ready_image_only', 'image_not_ready')
        snapshot()
        put(DEST / 'plan.json', json.dumps(plan, sort_keys=True).encode())
        put(DEST / 'dispatch.before', before)
        put(DEST / 'dispatch.after', after)
        put(DEST / 'build.json', json.dumps(receipt, sort_keys=True).encode())
        with tool.release_lock():
            try:
                tool.guarded_release(plan, ':'.join(files), candidate, ref, True, host)
                replace_guard(before, after)
                for _ in range(8):
                    with urllib.request.urlopen('http://127.0.0.1:13000/api/pricing', timeout=5) as response:
                        rows = json.loads(response.read(4 * 1024 * 1024))['data']
                    if any(x['model_name'] == model and x.get('standard_pricing_state') == 'enabled' for x in rows):
                        break
                    time.sleep(2)
                else:
                    raise RuntimeError('target_model_pricing_unavailable')
                require(status_probe(False) == 200 and digest(LISTENER) == record['listener'], 'private_route_changed')
            except Exception:
                require(DOCKER_IMAGE() in (image, old['image']), 'rollback_image_drift')
                if DOCKER_IMAGE() == image:
                    host.compose(':'.join(files), 'up', '-d', '--no-deps', '--no-build', '--pull', 'never', 'newapi')
                if DISPATCH.read_bytes() == after:
                    replace_guard(after, before)
                host.wait_healthy(dict(schema=1, scope=SCOPE, before=target, target=old))
                raise
        put(DEST / 'active.json', json.dumps(dict(target=image, files=composed, dispatch=digest(DISPATCH),
                                                 listener=digest(LISTENER)), sort_keys=True).encode())
        print(json.dumps(dict(active=True, version=receipt['version'], model=model, paid_requests=0)), flush=True)


if __name__=="__main__":
    try:
        action=sys.argv[1]
        if action=="image-only":
            import base64
            activate_image_only(Path(sys.argv[2]), json.loads(base64.b64decode(sys.argv[3], validate=True)), sys.argv[4])
        elif action in ("health","stage-portrait"):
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
