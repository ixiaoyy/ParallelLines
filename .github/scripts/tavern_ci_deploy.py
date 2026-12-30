#!/usr/bin/env python3
"""CI 受控发布 Tavern Element 静态叠加层与 Synapse 模块（含备份、健康核验与自动回退）。"""

import argparse
import contextlib
import hashlib
import json
import os
from pathlib import Path
import re
import runpy
import shutil
import stat
import subprocess
import sys
import tarfile
import tempfile
import time


ROOT = Path("/data/services/parallellines-entertainment")
ELEMENT_CONTAINER = "parallellines-entertainment-element-1"
SYNAPSE_CONTAINER = "parallellines-entertainment-synapse-1"
SYNAPSE_DIR = ROOT / "data/synapse"
ROLLBACK_DIR = ROOT / "runtime/ci-tavern-rollback"


def sha256_bytes(data: bytes) -> str:
    return hashlib.sha256(data).hexdigest()


def run(args, *, input_bytes=None, timeout=180, check=True):
    return subprocess.run(
        [str(a) for a in args],
        input=input_bytes,
        capture_output=True,
        timeout=timeout,
        check=check,
    )


def curl_origin(host: str, path: str, *, method: str = "GET", headers=()):
    cmd = [
        "curl", "-sS", "--noproxy", "*",
        "--connect-timeout", "4", "--max-time", "15",
        "--resolve", f"{host}:443:127.0.0.1",
        "-H", "Accept-Encoding: identity",
        "-H", "Cache-Control: no-cache",
        "-X", method,
        "-w", "\n%{http_code}",
    ]
    for h in headers:
        cmd += ["-H", h]
    cmd.append(f"https://{host}{path}")
    proc = run(cmd, timeout=20, check=False)
    if proc.returncode != 0:
        return 0, b""
    body, _, code = proc.stdout.rpartition(b"\n")
    return int(code.decode("ascii", "ignore") or "0"), body


def atomic_switch_element_index(index_bytes: bytes, *, before: bytes | None = None) -> None:
    """切换静态入口；自动发布和恢复必须匹配本次读取的前像。"""
    expected = sha256_bytes(index_bytes)
    script = r"""
set -eu
expected=$1
before=$2
tmp=$(mktemp /app/.tavern-index.XXXXXXXX)
trap 'rm -f "$tmp"' EXIT
cat > "$tmp"
chmod 644 "$tmp"
seen=$(sha256sum "$tmp" | awk '{print $1}')
[ "$seen" = "$expected" ]
if [ -n "$before" ]; then
  current=$(sha256sum /app/index.html)
  [ "${current%% *}" = "$before" ]
fi
mv -f "$tmp" /app/index.html
trap - EXIT
"""
    run(["docker", "exec", "-i", "--user", "0:0", ELEMENT_CONTAINER, "sh", "-c", script, "switch-index", expected,
         sha256_bytes(before) if before is not None else ""],
        input_bytes=index_bytes, timeout=30)


def deploy_element(tarball: Path) -> dict:
    inspect = run(["docker", "inspect", "--format", "{{.State.Running}}", ELEMENT_CONTAINER], timeout=15)
    if inspect.stdout.decode().strip() != "true":
        raise RuntimeError("element_container_not_running")

    previous_index = run(["docker", "exec", ELEMENT_CONTAINER, "cat", "/app/index.html"], timeout=20).stdout
    if not (0 < len(previous_index) < 131072):
        raise RuntimeError("unexpected_previous_element_index")

    ROLLBACK_DIR.mkdir(parents=True, exist_ok=True)
    os.chmod(ROLLBACK_DIR, 0o700)
    backup_path = ROLLBACK_DIR / "index.before.html"
    backup_path.write_bytes(previous_index)
    os.chmod(backup_path, 0o600)

    with tempfile.TemporaryDirectory(prefix="tavern-element-extract-") as tmp:
        stage = Path(tmp)
        with tarfile.open(tarball, "r:gz") as archive:
            archive.extractall(stage, filter="data")

        new_index_path = stage / "index.html"
        if not new_index_path.is_file():
            raise RuntimeError("missing_index_html_in_archive")
        new_index = new_index_path.read_bytes()
        new_index_path.unlink()

        # 先复制所有非 index.html 资源，保留旧版本哈希文件以免在线标签页 404。
        for entry in sorted(stage.iterdir()):
            run(["docker", "cp", str(entry), f"{ELEMENT_CONTAINER}:/app/"], timeout=180)

        atomic_switch_element_index(new_index)
        code, live_body = curl_origin("tavern.pingxingxian.space", "/")
        if code != 200 or sha256_bytes(live_body) != sha256_bytes(new_index):
            atomic_switch_element_index(previous_index)
            raise RuntimeError(f"element_origin_verify_failed_http_{code}")

    return {
        "deployed": True,
        "before_sha256": sha256_bytes(previous_index),
        "after_sha256": sha256_bytes(new_index),
        "restarted": False,
    }


def static_release_root(release: str) -> Path:
    """每次自动运行单独留回退前像，沿用清理任务识别的登记目录。"""
    if not re.fullmatch(r"[1-9][0-9]{0,19}-[1-9][0-9]{0,5}", release):
        raise ValueError("invalid Element release ID")
    return ROOT / "runtime" / f"ci-element-auto-{release}"


def prepare_static_assets(tarball: Path, stage: Path) -> tuple[bytes, str, dict, dict]:
    """只接收新入口、同批脚本样式和版本化角色图；返回独立清单供生产核对。"""
    if not 0 < tarball.stat().st_size <= 128 * 1024 * 1024:
        raise ValueError("invalid Element archive size")
    with tarfile.open(tarball, "r:gz") as archive:
        members = {}
        total = 0
        for entry in archive:
            parts = entry.name.split("/")
            if (not (entry.isdir() or entry.isfile()) or entry.name in members or
                any(not re.fullmatch(r"[A-Za-z0-9_@~-][A-Za-z0-9_@.~-]*", part) for part in parts) or
                parts[0] not in {"index.html", "bundles", "media"}):
                raise ValueError("invalid Element archive entry")
            members[entry.name] = entry
            total += entry.size
            if total > 128 * 1024 * 1024 or len(members) > 2048:
                raise ValueError("Element archive exceeds publication bounds")
        archive.extractall(stage, members=members.values(), filter="data")
    index = (stage / "index.html").read_bytes()
    groups = set(re.findall(rb"bundles/([a-f0-9]{20})/", index))
    if not (0 < len(index) < 65536 and len(groups) == 1):
        raise ValueError("invalid Element index bundle references")
    group, = (item.decode("ascii") for item in groups)
    files, media = {}, {}
    for name, entry in members.items():
        if not entry.isfile() or name == "index.html":
            continue
        if name.startswith(f"bundles/{group}/") and not name.endswith((".map", ".pem", ".key")):
            target = files
        elif re.fullmatch(r"media/tavern-characters/v[1-9][0-9]*/[A-Za-z0-9_-]+\.(png|webp)", name):
            target = media
        else:
            raise ValueError("unexpected Element asset")
        with (stage / name).open("rb") as source:
            target[name] = hashlib.file_digest(source, "sha256").hexdigest()
    required = {f"bundles/{group}/{name}" for name in ("bundle.js", "bundle.css")}
    if not required <= files.keys() or not media:
        raise ValueError("incomplete Element static cohort")
    return index, group, files, media


def install_static_assets(stage: Path, group: str, files: dict, media: dict, runtime: dict) -> None:
    """完整批次先入容器临时目录；已存在的路径只能验同，不原地覆盖。"""
    docker = runtime["docker"]
    temporary = docker("mktemp", "-d", "/tmp/tavern-ci-assets.XXXXXXXX").decode().strip()
    if not re.fullmatch(r"/tmp/tavern-ci-assets\.[A-Za-z0-9]{8}", temporary):
        raise ValueError("unsafe Element asset staging directory")
    sums = "".join(f"{digest}  {name}\n" for name, digest in sorted((files | media).items())).encode()
    install = r"""
set -eu
cd "$1"
sha256sum -c - >/dev/null
test -d /app/bundles && test ! -L /app/bundles
test -d /app/media && test ! -L /app/media
test ! -L /app/media/tavern-characters
mkdir -p /app/media/tavern-characters
shift
for path; do
    test ! -L "/app/$path"
    if [ ! -e "/app/$path" ]; then
        # 回退回执保持私有权限；这里仅放开经清单校验、即将发布的静态资源。
        find "$path" -type d -exec chmod 0755 {} +
        find "$path" -type f -exec chmod 0644 {} +
        mv -T "$path" "/app/$path"
    fi
done
"""
    versions = sorted({name.rsplit("/", 1)[0] for name in media})
    try:
        run(["docker", "cp", str(stage) + "/.", f"{ELEMENT_CONTAINER}:{temporary}"], timeout=90)
        docker("sh", "-c", install, "install-element", temporary, f"bundles/{group}", *versions, data=sums, timeout=60)
        docker("sh", "-c", "cd /app && sha256sum -c - >/dev/null", data=sums, timeout=60)
    finally:
        docker("rm", "-rf", "--", temporary, timeout=20)


def verify_element_origin_assets(group: str, files: dict) -> None:
    """用实际 Web 进程的 HTTP 响应核对入口资源，不以 root 能读文件代替。"""
    for name in ("bundle.js", "bundle.css"):
        path = f"bundles/{group}/{name}"
        code, content = curl_origin("tavern.pingxingxian.space", "/" + path)
        if code != 200 or sha256_bytes(content) != files.get(path):
            raise RuntimeError(f"Element origin asset check failed: {name} HTTP {code}")


def deploy_static_element(tarball: Path, release: str) -> dict:
    """自动发布只改前端，登记上一个可用批次并在源站核对失败时回退。"""
    output = static_release_root(release)
    runtime = runpy.run_path(str(ROOT / "runtime/tavern-release-cleanup/cleanup.py"))
    docker = runtime["docker"]
    with tempfile.TemporaryDirectory(prefix="tavern-static-ci-") as stage, runtime["release_lock"]():
        index, group, files, media = prepare_static_assets(tarball, Path(stage))
        before = docker("cat", "/app/index.html")
        if curl_origin("tavern.pingxingxian.space", "/") != (200, before):
            raise RuntimeError("Element origin differs from the current container")
        previous = runtime["find_release"](runtime["registry"](), sha256_bytes(before))
        checks = "".join(f"{digest}  {name}\n" for name, digest in previous.files).encode()
        docker("sh", "-c", "cd /app && sha256sum -c - >/dev/null", data=checks, timeout=60)
        verify_element_origin_assets(previous.group, dict(previous.files))
        if before == index:
            return {"deployed": False, "unchanged": True, "bundle": group, "restarted": False}
        if previous.group == group:
            raise RuntimeError("changed Element entry must reference a new bundle for automatic release")
        # 先保全前像并核对新批次，再切换入口；准备失败不会影响在线用户。
        output.mkdir(mode=0o700)
        (output / "artifacts").mkdir(mode=0o700)
        (output / "element").mkdir(mode=0o700)
        (output / "artifacts/element.json").write_text(json.dumps({"index.html": sha256_bytes(index), "files": files}))
        (output / "element/index.before").write_bytes(before)
        (output / "element/index.after").write_bytes(index)
        install_static_assets(Path(stage), group, files, media, runtime)
        verify_element_origin_assets(group, files)
        receipt = output / "element/transition.json"
        record = {"status": "active", "before": sha256_bytes(before), "after": sha256_bytes(index)}
        pending = receipt.with_suffix(".prepared")
        pending.write_text(json.dumps(record))
        try:
            atomic_switch_element_index(index, before=before)
            if curl_origin("tavern.pingxingxian.space", "/") != (200, index):
                raise RuntimeError("new Element origin entry was not verified")
            os.replace(pending, receipt)
        except Exception:
            if docker("cat", "/app/index.html") == index:
                atomic_switch_element_index(before, before=index)
                if curl_origin("tavern.pingxingxian.space", "/") != (200, before):
                    raise RuntimeError("Element rollback health check failed") from None
            raise
    return {"deployed": True, "bundle": group, "rollback_directory": str(output),
            "index_sha256": record["after"], "restarted": False}


def rollback_static_element(release: str) -> dict:
    """只恢复当前这批发布的已登记前像；后续发布已切换时拒绝覆盖。"""
    output = static_release_root(release) / "element"
    runtime = runpy.run_path(str(ROOT / "runtime/tavern-release-cleanup/cleanup.py"))
    with runtime["release_lock"]():
        current = runtime["docker"]("cat", "/app/index.html")
        entry = runtime["load_release"](output)
        if entry is None or sha256_bytes(current) != entry.after:
            raise RuntimeError("the selected Element release is no longer active")
        before = runtime["read"](output / "index.before")
        previous = runtime["find_release"](runtime["registry"](), entry.before)
        runtime["verify_active"](entry, previous)
        verify_element_origin_assets(previous.group, dict(previous.files))
        atomic_switch_element_index(before, before=current)
        if curl_origin("tavern.pingxingxian.space", "/") != (200, before):
            atomic_switch_element_index(current, before=before)
            raise RuntimeError("Element rollback did not pass origin validation")
        # 历史登记保留，当前入口的摘要决定运行版本，不删除任何批次或快照。
        return {"restored": previous.group, "restarted": False}


def write_synapse_module(target: Path, content: bytes) -> None:
    """只替换指定模块，保留其他模块、运行配置与密钥。"""
    tmp = SYNAPSE_DIR / f".{target.name}.{os.getpid()}.tmp"
    try:
        tmp.write_bytes(content)
        os.chmod(tmp, 0o644)
        os.chown(tmp, 0, 0)
        os.replace(tmp, target)
    finally:
        tmp.unlink(missing_ok=True)


def wait_synapse_ready() -> None:
    deadline = time.time() + 65
    while time.time() < deadline:
        code, _ = curl_origin("matrix.pingxingxian.space", "/_matrix/client/versions")
        if code == 200:
            r_code, _ = curl_origin(
                "matrix.pingxingxian.space",
                "/_synapse/client/tavern-invites/v1/redeem",
                method="POST",
                headers=("Origin: https://tavern.pingxingxian.space", "Content-Type: application/json"),
            )
            if r_code in (400, 401, 403):
                return
        time.sleep(2)
    raise RuntimeError("synapse_health_timeout")


def check_modules():
    """从本机入口确认三个处理器均已装载，只验证未认证响应，不创建账号或邀请。"""
    wait_synapse_ready()
    for path, status in (("/_parallellines/tavern-account-provision/v1", 404),
                         ("/_synapse/client/tavern-flux/v1/roles", 401),
                         ("/_synapse/client/tavern-invites/v1/redeem", 401)):
        result = run(["curl", "--silent", "--show-error", "--connect-timeout", "3", "--max-time", "8",
                      "-H", "Content-Type: application/json", "-H", "Origin: https://tavern.pingxingxian.space",
                      "-d", "{}", "-w", "\n%{http_code}", "http://127.0.0.1:13102" + path], timeout=10)
        body, _, code = result.stdout.rpartition(b"\n")
        if int(code) != status or (status == 404 and json.loads(body) != {"error": "not_found"}):
            raise RuntimeError("synapse_module_route_failed:" + path)


@contextlib.contextmanager
def module_lock():
    """只串行化同一 Synapse 实例的模块和登录修改；GitHub 断开后主机上仍能互斥。"""
    import fcntl

    path = ROOT / "runtime/main-login.lock"
    if path.parent.resolve(strict=True) != path.parent:
        raise RuntimeError("invalid_synapse_lock_dir")
    fd = os.open(path, os.O_WRONLY | os.O_CREAT | os.O_NOFOLLOW | os.O_NONBLOCK, 0o600)
    try:
        info = os.fstat(fd)
        if not stat.S_ISREG(info.st_mode) or info.st_uid or stat.S_IMODE(info.st_mode) != 0o600:
            raise RuntimeError("invalid_synapse_lock")
        fcntl.flock(fd, fcntl.LOCK_EX | fcntl.LOCK_NB)
        yield
    finally:
        os.close(fd)


def set_module_slot(slot):
    """保留最新模块事务的唯一编号，避免相同文件内容出现在多个历史版本时误退。"""
    target = ROLLBACK_DIR / "modules.current"
    with tempfile.TemporaryDirectory(dir=ROLLBACK_DIR) as temp:
        source = Path(temp) / "slot"
        source.write_text(slot, encoding="ascii")
        os.replace(source, target)


@module_lock()
def deploy_modules(module_file: Path, siblings: bool) -> dict:
    """自动发布核对整组，手动旧入口只更新邀请模块；同一进程只重启一次。"""
    names = ["tavern_invites.py"]
    if siblings:
        names.extend(["tavern_flux.py", "tavern_account_provision.py"])
    old, changes = {}, {}
    for name in names:
        target = SYNAPSE_DIR / name
        incoming = module_file.with_name(name) if siblings else module_file
        if target.is_symlink() or incoming.is_symlink() or not target.is_file() or not incoming.is_file():
            raise RuntimeError("invalid_synapse_module:" + name)
        old[target] = target.read_bytes()
        new = incoming.read_bytes()
        # 旧账号安装回执记录 CRLF 原件；仅换行差异不改写、不重启。
        if old[target].replace(b"\r\n", b"\n") != new.replace(b"\r\n", b"\n"):
            compile(new, name, "exec")
            changes[target] = new
    check_modules()
    if not changes:
        return {"unchanged": names, "restarted": False}
    backup = ROLLBACK_DIR / f"modules-{time.time_ns()}"
    backup.mkdir(mode=0o700, parents=True)
    for target in changes:
        (backup / target.name).write_bytes(old[target])
    # 固定本轮模块清单和两侧版本；不备份或回写消息数据库与加密设备状态。
    current = ROLLBACK_DIR / "modules.current"
    previous = current.read_text(encoding="ascii") if current.exists() else ""
    (backup / "previous").write_text(previous, encoding="ascii")
    (backup / "receipt.json").write_text(json.dumps({
        target.name: [sha256_bytes(old[target]), sha256_bytes(data)] for target, data in changes.items()
    }))
    set_module_slot(backup.name)
    print(json.dumps({"synapse_slot": backup.name}), flush=True)
    started = False
    try:
        for target, content in changes.items():
            write_synapse_module(target, content)
        run(["docker", "exec", "--user", "991:991", SYNAPSE_CONTAINER, "python", "-B", "-c",
             "from data.tavern_invites import TavernInvites; from data.tavern_flux import TavernFlux; "
             "from data.tavern_account_provision import TavernAccountProvision"], timeout=65)
        started = True
        run(["docker", "restart", SYNAPSE_CONTAINER], timeout=90)
        check_modules()
        if any(p.read_bytes() != v for p, v in changes.items()):
            raise RuntimeError("synapse_module_changed")
    except subprocess.TimeoutExpired:
        if started:
            raise RuntimeError("synapse_restart_unconfirmed") from None
        for target in changes:
            write_synapse_module(target, old[target])
        check_modules()
        set_module_slot(previous)
        raise
    except Exception:
        for target in changes:
            write_synapse_module(target, old[target])
        if started:
            run(["docker", "restart", SYNAPSE_CONTAINER], timeout=90)
        check_modules()
        set_module_slot(previous)
        raise
    return {"modules": [p.name for p in changes], "backup": backup.name, "restarted": True}


@module_lock()
def restore_modules(slot: str) -> dict:
    """只恢复该次发布写过的模块；其他版本或未登记文件不会被替换。"""
    if not re.fullmatch(r"modules-[0-9]{15,22}", slot):
        raise ValueError("invalid_modules_slot")
    backup = ROLLBACK_DIR / slot
    if backup.resolve(strict=True) != backup or backup.stat().st_uid or backup.stat().st_mode & 0o077:
        raise RuntimeError("unsafe_synapse_backup")
    if (ROLLBACK_DIR / "modules.current").read_text(encoding="ascii") != slot:
        raise RuntimeError("later_module_release")
    previous = (backup / "previous").read_text(encoding="ascii")
    if previous and not re.fullmatch(r"modules-[0-9]{15,22}", previous):
        raise RuntimeError("invalid_previous_module_slot")
    records = json.loads((backup / "receipt.json").read_bytes())
    allowed = {"tavern_invites.py", "tavern_flux.py", "tavern_account_provision.py"}
    if not records or not set(records) <= allowed or (backup / "restored").exists():
        raise RuntimeError("invalid_module_receipt")
    recover, original = {}, {}
    for name, (before, after) in records.items():
        target = SYNAPSE_DIR / name
        source = backup / name
        if target.is_symlink() or source.is_symlink():
            raise RuntimeError("unsafe_module")
        old = source.read_bytes()
        original[target] = target.read_bytes()
        active = sha256_bytes(original[target])
        if sha256_bytes(old) != before or active not in (before, after):
            raise RuntimeError("module_release_changed")
        compile(old, name, "exec")
        if active == after:
            recover[target] = old
    # 允许上一次恢复在写入部分模块后中断；全部恢复后再启动一次。
    try:
        for target, content in recover.items():
            write_synapse_module(target, content)
        run(["docker", "restart", SYNAPSE_CONTAINER], timeout=90)
        check_modules()
        if any(sha256_bytes((SYNAPSE_DIR / name).read_bytes()) != before for name, (before, _) in records.items()):
            raise RuntimeError("module_restore_drift")
    except subprocess.TimeoutExpired:
        raise RuntimeError("synapse_restore_unconfirmed") from None
    except Exception:
        # 只有完整的在用代次才允许恢复到它；不拼装跨版本的半成品。
        if len(recover) == len(records):
            for target, content in original.items():
                if target.read_bytes() not in (content, recover[target]):
                    raise RuntimeError("later_module_change")
            for target, content in original.items():
                write_synapse_module(target, content)
            run(["docker", "restart", SYNAPSE_CONTAINER], timeout=90)
            check_modules()
        raise
    set_module_slot(previous)
    (backup / "restored").touch(exist_ok=False)
    return {"restored": slot, "modules": sorted(records)}


def main() -> int:
    parser = argparse.ArgumentParser()
    parser.add_argument("--element-tar", type=Path, default=None)
    parser.add_argument("--synapse-invites", type=Path, default=None)
    parser.add_argument("--static-release", default=None, help="GitHub run-attempt; automatic Element only")
    parser.add_argument("--rollback-static", default=None, help="restore the prior entry of this GitHub run-attempt")
    parser.add_argument("--with-siblings", action="store_true")
    args = parser.parse_args()
    if os.geteuid() != 0:
        raise RuntimeError("root_required")
    result = {}
    if args.rollback_static is not None:
        if args.element_tar is not None or args.synapse_invites is not None or args.static_release is not None:
            parser.error("Element rollback must run on its own")
        os.umask(0o077)
        result["element"] = rollback_static_element(args.rollback_static)
    elif args.static_release is not None:
        if args.element_tar is None or args.synapse_invites is not None:
            parser.error("automatic release accepts only the Element archive")
        os.umask(0o077)
        result["element"] = deploy_static_element(args.element_tar, args.static_release)
    elif args.element_tar is not None:
        result["element"] = deploy_element(args.element_tar)
    if args.synapse_invites is not None:
        result["synapse_invites"] = deploy_modules(args.synapse_invites, args.with_siblings)
    print(json.dumps(result, sort_keys=True))
    return 0


if __name__ == "__main__":
    try:
        raise SystemExit(main())
    except Exception as exc:
        print(json.dumps({"error": str(exc)}, sort_keys=True), file=sys.stderr)
        raise SystemExit(1)
