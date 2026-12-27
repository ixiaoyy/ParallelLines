"""同源礼盒版和历史版的静态交付：各自切换入口，保留已经发给浏览器的指纹地址。"""

import argparse
import base64
import os
import re
import stat
import subprocess
import sys
import time
from contextlib import contextmanager
from pathlib import Path

from static_slots import MEDIA_TYPES, SHA, current, origin, read_tree, switch_version

DOMAIN = "pingxingxian.space"
MARKERS = Path("/opt/parallellines/.deployment")
ROOT = Path("/opt/parallellines/var/standalone-games")
TLS_LOCK = Path("/opt/parallellines-tools/ops/tls.lock")
WEB_ENABLED = MARKERS / "tree-web-enabled"
WEB_PENDING = MARKERS / "tree-web-pending.json"
PREFIX = {"christmas-tree": "/christmas-tree/", "legacy-tree": "/games/wish-tree/"}
MAX_BYTES = 24 * 1024 * 1024
MAX_FILES = 96
SUBDIRS = ("assets", "static", "environment", "examples", "fonts", "music")
TRACK = "static/music/Christmas_List.m4a"
FIXED = {
    "index.html", "LICENSE.txt", "static/fonts/OFL.txt", TRACK,
    "static/environment/potsdamer_platz_1k.hdr",
    "static/examples/christmas-cabin.jpg", "static/examples/christmas-cocoa.jpg",
    "static/examples/christmas-ornament.jpg",
    "static/fonts/SpaceMono-Bold.ttf", "static/fonts/SpaceMono-Regular.ttf",
}
# 迁出前已经公开的入口。通过每个 JS 的静态和动态引用继续检查旧页面依赖。
COMPAT = {
    "christmas-tree": {"index-D_c9Zb5_.js", "index-vfCPqxhL.css"},
    "legacy-tree": {"index-BH1LeZ5P.js", "index-CHlb1Lfp.js", "index-CJFFq2Kg.css"},
}
TYPES = {
    **MEDIA_TYPES, ".m4a": (b"audio/mp4",), ".hdr": (b"application/octet-stream",),
    ".ttf": (b"font/ttf",), ".jpg": (b"image/jpeg",),
}
ASSET = re.compile(r"assets/[A-Za-z0-9_-]+-[A-Za-z0-9_-]{8}[.](?:js|css)")
IMPORT = re.compile(r"""["'](?:[.]/|assets/)([A-Za-z0-9_.-]+[.](?:js|css))["']""")
ANALYTICS = "https://stats.pingxingxian.space/pingx.js"


def check_chunks(files, prefix):
    """新构建及合并后的版本都须自洽，缺少懒加载场景不能借旧块或主站兜底。"""
    html = files["index.html"].decode("utf-8")
    refs = re.findall(r"""(?:src|href)=["']([^"']+[.](?:js|css))["']""", html)
    local = [ref for ref in refs if ref != ANALYTICS]
    if (
        {Path(ref).suffix for ref in local} != {".js", ".css"}
        or any(not ref.startswith(prefix + "assets/") or ref[len(prefix):] not in files
               for ref in local)
        or refs.count(ANALYTICS) > int(prefix == PREFIX["legacy-tree"])
    ):
        raise ValueError("unexpected tree entry")
    for name, data in files.items():
        if name.endswith(".js"):
            for chunk in IMPORT.findall(data.decode("utf-8")):
                if "assets/" + chunk not in files:
                    raise ValueError("missing tree chunk: " + chunk)


def check_asset_pool(pool, files):
    """在锁内先核对所有已存在的指纹文件，再返回缺项，避免冲突时提前添加其他分块。"""
    if pool.resolve(strict=True) != pool or not pool.is_dir():
        raise ValueError("invalid tree asset pool")
    pending = []
    for name, data in files.items():
        if not ASSET.fullmatch(name):
            continue
        destination = pool / Path(name).name
        if destination.is_symlink():
            raise ValueError("symlink in tree asset pool")
        if not destination.exists():
            pending.append(name)
        elif (
            not destination.is_file() or destination.stat().st_size != len(data)
            or destination.read_bytes() != data
        ):
            raise ValueError("tree asset conflict: " + name)
    return pending


def expose(directory, revision, files):
    """版本已完整复核，在同文件系统追加硬链接；失败可重试，旧页和回退所需分块不清除。"""
    pool = directory / "assets"
    pool.mkdir(exist_ok=True)
    for name in check_asset_pool(pool, files):
        source = directory / "versions" / revision / name
        if source.resolve(strict=True) != source or not source.is_file():
            raise ValueError("invalid tree asset source")
        os.link(source, pool / source.name, follow_symlinks=False)


def probe(host, path, status, *, media=False):
    """只看原域源站第一跳。保留响应头以核验交接、跳转和音频分段，禁止跟随 3xx。"""
    result = subprocess.run([
        "curl", "--disable", "--fail", "--silent", "--show-error", "--noproxy", "*",
        "--connect-timeout", "3", "--max-time", "8", "--max-filesize", "1" if media else "262144",
        "--resolve", f"{host}:443:127.0.0.1", "-H", "Accept-Encoding: identity",
        "-H", "Cache-Control: no-cache", "--include", *(["--range", "0-0"] if media else []),
        f"https://{host}{path}",
    ], capture_output=True, timeout=10, check=True)
    block, separator, body = result.stdout.partition(b"\r\n\r\n")
    lines = block.splitlines()
    if not separator or not lines or lines[0].split()[1:2] != [str(status).encode()]:
        raise RuntimeError(f"unexpected tree response: {host}{path}")
    headers = {}
    for field in lines[1:]:
        name, _, value = field.partition(b":")
        headers.setdefault(name.lower(), []).append(value.strip())
    return headers, body


def verify_entry(host, path, expected):
    """即使预置与 Web 旧页面逐字相同，也必须证明新入口正在交付。"""
    headers, body = probe(host, path, 200)
    if (
        headers.get(b"x-tree-site") != [b"v1"] or body != expected
        or headers.get(b"content-type", [b""])[0].partition(b";")[0] != b"text/html"
    ):
        raise RuntimeError(f"tree entry not active: {host}{path}")


def verify_range(host, path, data):
    """核实播放器按需读取时得到单字节 206 响应而非整文件。"""
    headers, body = probe(host, path, 206, media=True)
    if (
        headers.get(b"content-range") != [f"bytes 0-0/{len(data)}".encode()]
        or headers.get(b"content-type") != [b"audio/mp4"] or body != data[:1]
    ):
        raise RuntimeError("tree range response mismatch: " + host)


def enabled(name):
    """缺失的域名登记表示未启用；损坏的标记不能缩小验收范围。"""
    marker = MARKERS / name
    try:
        info = marker.lstat()
    except FileNotFoundError:
        return False
    if not stat.S_ISREG(info.st_mode):
        raise RuntimeError("invalid site registration: " + name)
    return True


class TreeSite:
    """固定入口和只读版本目录；两个站保持独立的指针、锁及恢复记录。"""

    def __init__(self, site):
        """把工作流选定的站点绑定到固定公开前缀和独立的磁盘槽位。"""
        self.prefix = PREFIX[site]
        self.root = ROOT / site
        self.site = site

    def check(self, files, revision):
        """限定静态文件清单、许可、旧入口和体积；禁止附带多余页面或发布源文件。"""
        if not SHA.fullmatch(revision) or not 1 <= len(files) <= MAX_FILES:
            raise ValueError("invalid tree revision or count")
        if sum(map(len, files.values())) > MAX_BYTES or not all(
            0 < len(value) <= 8 * 1024 * 1024 for value in files.values()
        ):
            raise ValueError("invalid tree payload")
        notices = {"THIRD-PARTY-NOTICES.txt"} if self.site == "christmas-tree" else set()
        if {path for path in files if not ASSET.fullmatch(path)} != FIXED | notices:
            raise ValueError("unexpected tree inventory")
        if not all("assets/" + name in files for name in COMPAT[self.site]):
            raise ValueError("missing legacy tree entry")
        check_chunks(files, self.prefix)

    def load(self, directory, revision):
        """预置、发布和恢复按相同口径复核磁盘版本。"""
        files = read_tree(directory, MAX_BYTES, MAX_FILES, subdirs=SUBDIRS)
        self.check(files, revision)
        return files

    def hosts(self):
        """返回直接交付域及需单独核对的第一跳；圈子历史路径固定先回主站。"""
        games = enabled("games-enabled")
        forum = enabled("forum-enabled")
        redirect = enabled("games-redirect-enabled")
        if redirect and not games:
            raise RuntimeError("missing games host for redirected tree")
        direct = [DOMAIN]
        redirects = []
        if games:
            direct.append("games." + DOMAIN)
        if self.site == "legacy-tree":
            if redirect:
                direct.remove(DOMAIN)
                redirects.append((DOMAIN, 301, "games." + DOMAIN))
            if forum:
                redirects.append(("forum." + DOMAIN, 302, DOMAIN))
        elif forum:
            direct.append("forum." + DOMAIN)
        return direct, redirects

    def verify(self, revision, files):
        """验收入口、固定资源、旧分块及媒体分段，失败交给原子切换器恢复上一版。"""
        deadline = time.monotonic() + 135
        direct, redirects = self.hosts()
        for host, status, target in redirects:
            for url in (self.prefix, self.prefix + "index.html"):
                headers, _ = probe(host, url, status)
                if headers.get(b"location") != [f"https://{target}{url}".encode()]:
                    raise RuntimeError(f"tree redirect mismatch: {host}{url}")
        for host in direct:
            verify_entry(host, self.prefix, files["index.html"])
            for name, expected in files.items():
                if time.monotonic() >= deadline:
                    raise TimeoutError("tree verification timeout")
                url = self.prefix + name
                if name == "index.html":
                    verify_entry(host, url, expected)
                    continue
                body, mime = origin(host, url)
                if body != expected or mime not in TYPES[Path(name).suffix]:
                    raise RuntimeError(f"tree origin mismatch: {host}{url} revision={revision}")
                if name == TRACK:
                    verify_range(host, url, expected)


@contextmanager
def shared_tls_lock():
    """按主站 TLS 锁的前置规则打开原 inode；两树可并行，不能与 Web 首次交接并行。"""
    import fcntl

    if TLS_LOCK.parent.resolve(strict=True) != TLS_LOCK.parent:
        raise ValueError("unexpected TLS lock directory")
    fd = os.open(TLS_LOCK, os.O_RDONLY | os.O_NOFOLLOW | os.O_NONBLOCK)
    try:
        info = os.fstat(fd)
        if not stat.S_ISREG(info.st_mode) or info.st_uid != 0 or info.st_mode & 0o022:
            raise ValueError("unsafe TLS lock")
        try:
            fcntl.flock(fd, fcntl.LOCK_SH | fcntl.LOCK_NB)
        except BlockingIOError:
            # 仅未获得锁时可由工作流有限等待；站点写入一旦开始，任何失败均不能重放。
            print("tree TLS lock busy", file=sys.stderr)
            raise SystemExit(75) from None
        locked = TLS_LOCK.lstat()
        if (info.st_dev, info.st_ino) != (locked.st_dev, locked.st_ino):
            raise ValueError("TLS lock changed")
        yield
    finally:
        os.close(fd)


def web_active():
    """只认 Web 成功交接登记；恢复未决时两站的任何独立写操作均须暂停。"""
    if MARKERS.resolve(strict=True) != MARKERS:
        raise ValueError("invalid deployment directory")
    try:
        WEB_PENDING.lstat()
    except FileNotFoundError:
        pass
    else:
        raise ValueError("tree Web handoff pending")
    try:
        fd = os.open(WEB_ENABLED, os.O_RDONLY | os.O_NOFOLLOW | os.O_NONBLOCK)
    except FileNotFoundError:
        return False
    with os.fdopen(fd, "rb") as source:
        info = os.fstat(fd)
        if (
            not stat.S_ISREG(info.st_mode) or info.st_uid != 0 or info.st_gid != 0
            or info.st_nlink != 1 or info.st_mode & 0o022 or source.read(4) != b"v1\n"
        ):
            raise ValueError("invalid tree Web registration")
    return True


def receive(payload, binding):
    """站点、版本与预置来源在打包时绑定；首次只交付现役文件，回退不重建。"""
    page, packaged_revision, original = binding
    site = TreeSite(page)
    action, revision, expected = sys.argv[1:]
    if revision != packaged_revision or not SHA.fullmatch(revision):
        raise ValueError("tree revision mismatch")
    replace = action == "prepare" and bool(SHA.fullmatch(expected))
    if action == "rollback":
        if payload or not SHA.fullmatch(expected):
            raise ValueError("invalid tree rollback")
        files = {}
    else:
        if action not in ("auto", "prepare", "publish") or (not replace and expected != "none"):
            raise ValueError("invalid tree operation")
        files = {name: base64.b64decode(value, validate=True) for name, value in payload.items()}
        site.check(files, revision)

    with shared_tls_lock():
        active = web_active()
        if action == "auto":
            action = "publish" if active else "prepare"
        if action == "prepare":
            if active or not original:
                raise ValueError("prepare the original tree before Web handoff")
            # 只给首次迁出的原件限定清单数量；独立发布后允许增加新的指纹文件。
            if len(files) != (19 if page == "christmas-tree" else 24):
                raise ValueError("unexpected original tree inventory")
        elif not active or not current(site.root):
            raise ValueError("tree Web handoff required")
        switch_version(
            site.root, action, revision, expected, files,
            load=site.load, verify=site.verify, expose=expose, replace_prepared=replace,
        )


# RUNNER_ONLY
REPO = Path(__file__).resolve().parents[2]


def legacy_shell(html):
    """只在历史站开关启用时复用旧 Web 的统计标签，不把它注入礼盒 iframe。"""
    if os.environ.get("VITE_UMAMI_ANALYTICS_ENABLED") != "true":
        return html
    plugin = (REPO / "apps/web/standalone-analytics.ts").read_text(encoding="utf-8")
    match = re.search(r"^const tag = '([^']+)';$", plugin, re.MULTILINE)
    text = html.decode("utf-8")
    if not match or ANALYTICS not in match[1] or "</head>" not in text:
        raise ValueError("missing standalone analytics tag or head")
    if ANALYTICS not in text:
        text = text.replace("</head>", match[1] + "</head>", 1)
    return text.encode("utf-8")


def package(site, directory, revision):
    """保留两套旧入口；礼盒版构建不能覆盖迁出前使用的同名分块。"""
    files = read_tree(directory.absolute(), MAX_BYTES, MAX_FILES, subdirs=SUBDIRS)
    if site.site == "legacy-tree":
        files["index.html"] = legacy_shell(files["index.html"])
    else:
        check_chunks(files, site.prefix)
        previous = REPO / "apps/tree-sites/christmas-tree/assets"
        for name, data in read_tree(previous, MAX_BYTES, MAX_FILES, subdirs=()).items():
            key = "assets/" + name
            if not ASSET.fullmatch(key) or files.setdefault(key, data) != data:
                raise ValueError("conflicting legacy tree asset: " + name)
    site.check(files, revision)
    return files


if __name__ == "__main__":
    from static_slots import write_operator

    parser = argparse.ArgumentParser()
    parser.add_argument("--site", required=True, choices=PREFIX)
    checks = parser.add_mutually_exclusive_group()
    checks.add_argument("--handoff", action="store_true")
    checks.add_argument("--verify", action="store_true")
    parser.add_argument("--revision")
    parser.add_argument("--dist", type=Path)
    parser.add_argument("--output", type=Path)
    args = parser.parse_args()
    target = TreeSite(args.site)
    if args.handoff or args.verify:
        if args.dist or args.output:
            parser.error("read-only check takes no package")
        active = current(target.root)
        if not active or (args.revision is not None and args.revision != active):
            raise SystemExit("missing or unexpected tree handoff revision")
        files = target.load(target.root / "versions" / active, active)
        if check_asset_pool(target.root / "assets", files):
            raise SystemExit("tree asset pool incomplete")
        if args.verify:
            target.verify(active, files)
        if current(target.root) != active:
            raise RuntimeError("tree revision changed during handoff")
        print(f"site={args.site} revision={active} origin_checked={args.verify}")
    else:
        if not args.output or not SHA.fullmatch(args.revision or ""):
            parser.error("expected output and revision")
        original = bool(args.dist and args.dist.absolute() == REPO / "apps/tree-sites" / args.site)
        files = package(target, args.dist, args.revision) if args.dist else {}
        write_operator(__file__, files, args.output, app=(args.site, args.revision, original))
