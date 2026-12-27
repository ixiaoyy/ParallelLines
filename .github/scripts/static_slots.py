"""静态制品共用的只读核对、目录锁与原子切换。各产品自己限定根目录、树形及验收地址。"""

import base64
import os
from pathlib import Path
import re
import subprocess
import tempfile

SHA = re.compile(r"[0-9a-f]{40}")
MEDIA_TYPES = {
    ".js": (b"text/javascript", b"application/javascript"),
    ".css": (b"text/css",), ".webp": (b"image/webp",), ".txt": (b"text/plain",),
    ".png": (b"image/png",), ".svg": (b"image/svg+xml",),
    ".woff": (b"font/woff", b"application/font-woff"), ".woff2": (b"font/woff2",),
}


def read_tree(directory, max_bytes, max_files, *, subdirs=("main", "games", "assets")):
    """加载可信版本的有限文件；不跟随任何链接。"""
    if directory.resolve(strict=True) != directory or not directory.is_dir():
        raise ValueError("unsafe package directory")
    files = {}
    remaining = max_bytes
    for path in directory.rglob("*"):
        if path.is_symlink():
            raise ValueError("symlink in static release")
        if path.is_dir() and path.name in subdirs:
            continue
        if not path.is_file() or len(files) >= max_files or path.stat().st_size > remaining:
            raise ValueError("invalid static tree")
        files[path.relative_to(directory).as_posix()] = path.read_bytes()
        remaining -= path.stat().st_size
    return files


def install(directory, revision, files, load):
    """先完整落盘，复核后才可用；同一提交重试不得覆盖已有字节。"""
    versions = directory / "versions"
    target = versions / revision
    if target.exists():
        if load(target, revision) != files:
            raise ValueError("immutable version conflict")
        return
    with tempfile.TemporaryDirectory(dir=versions) as scratch:
        staged = Path(scratch) / "bundle"
        staged.mkdir()
        for name, content in files.items():
            # 即便产品校验被误改，静态包也不得越出本次目录。
            if not re.fullmatch(r"[A-Za-z0-9_.-]+(?:/[A-Za-z0-9_.-]+)*", name) or (
                any(part in (".", "..") for part in name.split("/"))
            ):
                raise ValueError("unsafe static asset path")
            path = staged / name
            path.parent.mkdir(parents=True, exist_ok=True)
            with path.open("xb") as stream:
                stream.write(content)
                stream.flush()
                os.fsync(stream.fileno())
        if load(staged, revision) != files:
            raise RuntimeError("static readback mismatch")
        staged.rename(target)


def current(directory):
    """只解析该产品的版本指针，拒绝损坏的前像。"""
    link = directory / "current"
    if not link.is_symlink() and not link.exists():
        return None
    match = re.fullmatch(r"versions/([a-f0-9]{40})", os.readlink(link))
    if not match:
        raise ValueError("invalid current pointer")
    return match[1]


def point(directory, before, after):
    """锁内再次核对前像，以同文件系统原子替换切换；首次激活失败只撤本次指针。"""
    if current(directory) != before:
        raise ValueError("version changed during release")
    if after is None:
        (directory / "current").unlink()
        return
    with tempfile.TemporaryDirectory(dir=directory) as scratch:
        pending = Path(scratch) / "current"
        pending.symlink_to("versions/" + after)
        pending.replace(directory / "current")


def origin(host, path):
    """有界读取本机正式 HTTPS 入口，不接受重定向、CDN 缓存或通用 HTML 冒充。"""
    result = subprocess.run([
        "curl", "--fail", "--silent", "--show-error", "--noproxy", "*",
        "--connect-timeout", "3", "--max-time", "8", "--max-filesize", str(8 * 1024 * 1024),
        "--resolve", f"{host}:443:127.0.0.1", "-H", "Accept-Encoding: identity",
        "-H", "Cache-Control: no-cache", "--write-out", "\n%{http_code} %{content_type}",
        f"https://{host}{path}",
    ], capture_output=True, timeout=10, check=True)
    body, _, metadata = result.stdout.rpartition(b"\n")
    status, _, mime = metadata.partition(b" ")
    if status != b"200":
        raise RuntimeError("static origin did not return 200")
    return body, mime.partition(b";")[0]


def switch_version(
    directory, action, revision, expected, files, *, load, verify,
    expose=None, replace_prepared=False,
):
    """按产品加锁；只有确认入口尚未接管的调用方可显式替换指定预置版本。"""
    import fcntl

    if action not in ("prepare", "publish", "rollback") or not SHA.fullmatch(revision):
        raise ValueError("invalid release operation")
    if directory.parent.resolve(strict=True) != directory.parent:
        raise ValueError("unexpected release root")
    os.umask(0o022)
    for folder in (directory, directory / "versions"):
        folder.mkdir(exist_ok=True)
        if folder.resolve(strict=True) != folder or not folder.is_dir():
            raise ValueError("unsafe release directory")
    with os.fdopen(os.open(directory / ".lock", os.O_RDWR | os.O_CREAT | os.O_NOFOLLOW, 0o600), "r+b") as lock:
        fcntl.flock(lock, fcntl.LOCK_EX | fcntl.LOCK_NB)
        before = current(directory)
        if replace_prepared:
            if action != "prepare" or not before or expected != before:
                raise ValueError("prepare preimage mismatch")
        elif action == "prepare" and before not in (None, revision):
            raise ValueError("prepare cannot overwrite an active version")
        if action == "rollback":
            if not before or before != expected or before == revision:
                raise ValueError("rollback preimage mismatch")
            files = load(directory / "versions" / revision, revision)
        else:
            install(directory, revision, files, load)
        if before and action != "rollback":
            previous = load(directory / "versions" / before, before)
        # 旧网址不带版本号的应用，切入口前先让新旧指纹块共存；失败不改变原入口。
        if expose is not None:
            expose(directory, revision, files)
        # 回滚只依赖已知可恢复版本，不能要求故障版文件仍然完整。
        print(f"component={directory.name} action={action} before={before} target={revision}", flush=True)
        if before != revision:
            point(directory, before, revision)
        if action == "prepare":
            print("prepared only; origin not verified")
            return
        try:
            verify(revision, files)
        except (OSError, RuntimeError, subprocess.SubprocessError):
            if action == "rollback":
                print("rollback target unverified; keep target for manual recovery", flush=True)
            elif before != revision:
                point(directory, revision, before)
                if before:
                    verify(before, previous)
                print(f"restored={before}", flush=True)
            raise
        print(f"verified={revision} rollback_target={before}")


# RUNNER_ONLY
def write_operator(script, files, output, *, app=None):
    """只在 runner 把当前提交的固定操作和共享切换代码拼装为单文件，不要求生产工作树同步。"""
    def source(path):
        return Path(path).read_text(encoding="utf-8").split("\n# RUNNER_ONLY\n")[0]

    shared = source(__file__)
    body = source(script)
    lines = [line for line in body.splitlines() if line.startswith("from static_slots import ")]
    if len(lines) != 1:
        raise ValueError("missing static release boundary")
    body = body.replace(lines[0], shared)
    payload = {name: base64.b64encode(data).decode("ascii") for name, data in files.items()}
    # 共用操作器在打包时固定应用，SSH 参数不能改写目标。单款游戏仍用原来的单参数入口。
    binding = "" if app is None else ", " + repr(app)
    output.write_text(body + "\nreceive(" + repr(payload) + binding + ")\n", encoding="utf-8")
