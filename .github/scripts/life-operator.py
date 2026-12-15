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


def release(action):
    os.umask(0o077)
    os.chdir(ROOT)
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


if __name__=="__main__":
    try:
        release(sys.argv[1])
    except Exception as exc:
        reason = str(exc) if re.fullmatch("[a-z_0-9.:-]{1,120}",str(exc)) else type(exc).__name__
        raise SystemExit("blocked: "+reason) from None
