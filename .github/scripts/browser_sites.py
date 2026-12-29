"""原域页面按应用独立换版，每款的不同域入口在同一版本中配对。"""

import argparse
import base64
from concurrent.futures import ThreadPoolExecutor, as_completed
import gzip
from html.parser import HTMLParser
from io import BytesIO
import json
from pathlib import Path
import re
import subprocess
import sys
from threading import Event
import time

from static_slots import MEDIA_TYPES, SHA, current, origin, read_tree, switch_version

ROOT = Path("/opt/parallellines/var")
APPS = ("catalog", "dongjing", "local-tools", "parallel-life", "wish-star", "afei", "forum")
MAIN_ONLY = {"dongjing", "parallel-life"}
MARKERS = Path("/opt/parallellines/.deployment")
MAIN = "pingxingxian.space"
MAX_FILES = 192
MAX_BYTES = 24 * 1024 * 1024
MAX_FILE_BYTES = 8 * 1024 * 1024
# 圈子同时交付三套入口和编辑器分块。限额按展开后的完整清单计算，不放宽其他站点。
FORUM_MAX_FILES = 512
FORUM_MAX_BYTES = 48 * 1024 * 1024
DOWNLOADS = {
    "licenses/excel-formula-engine.txt", "licenses/sheetjs-ce.txt",
    "tools/excel-formulas/excel-formula-practice.xlsx",
    "tools/bead-pattern/OPEN_SOURCE.md", "tools/bead-pattern/SOURCES.md",
    "tools/bead-pattern/pixel-example.svg", "tools/bead-pattern/portrait-example.png",
    "tools/bead-pattern/portrait-example.webp",
}
TYPES = {
    **MEDIA_TYPES, ".md": (b"text/plain",),
    ".xlsx": (b"application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",),
}


SUBDIRS = ("main", "games", "assets", "licenses", "tools", "bead-pattern", "excel-formulas")
ASSET = re.compile(r"assets/[A-Za-z0-9_-]+\.(?:js|css|webp|png|svg|woff2?)")
TOOL_WORKER = re.compile(r"assets/worker-[A-Za-z0-9_.-]+\.js")
RELATIVE = re.compile(r"""["'](?:\./|assets/)([A-Za-z0-9_.-]+\.(?:js|css|webp|png|svg|woff2?))["']""")
ABSOLUTE = re.compile(r"""/(?:catalog|dongjing|local-tools|parallel-life|wish-star|afei|forum)-assets/[^"'()\s]+""")


# 共用路由会构造其他站点的 URL；脚本中的异站常量只有作为模块导入时才算错误依赖。
MODULE_IMPORT = re.compile(
    r"""\b(?:import|from)\s*\(?\s*["'](/[^"']+-assets/[^"']+)["']"""
)


class SiteShell(HTMLParser):
    """只解析构建产物的站点标识、外部脚本和样式引用，不执行页面代码。"""

    def __init__(self):
        super().__init__()
        self.sites = []
        self.scripts = []
        self.styles = []

    def handle_starttag(self, tag, attrs):
        data = dict(attrs)
        if tag == "meta" and data.get("name") in ("catalog-site", "application-site"):
            self.sites.append(data.get("content"))
        if tag == "script" and "src" in data:
            self.scripts.append(data["src"])
        if tag == "link" and data.get("rel") == "stylesheet":
            self.styles.append(data.get("href"))


def manifest(revision):
    """清单只给提交号，不允许制品向浏览器指定脚本、域名或任意路径。"""
    return json.dumps({"revision": revision}, separators=(",", ":")).encode("ascii")


def enabled(name):
    """与生产 Compose 选择器一致，存在但不是普通文件的开关不能当成未启用。"""
    marker = MARKERS / name
    if marker.is_symlink() or (marker.exists() and not marker.is_file()):
        raise RuntimeError("invalid deployment marker: " + name)
    return marker.is_file()


def verify_forum_batch(host, prefix, names, files, deadline):
    """同域一批 URL 复用连接；调用方限制每批最多 64 件、响应正文总预算 8 MiB。"""
    remaining = deadline - time.monotonic()
    if remaining <= 0:
        raise TimeoutError("browser asset verification timeout")
    # 域名仍用于证书校验与 SNI。禁用用户配置、代理和通配，不跟随重定向。
    result = subprocess.run([
        "curl", "-q", "--silent", "--fail", "--fail-early", "--globoff", "--noproxy", "*",
        "--resolve", f"{host}:443:127.0.0.1", "--connect-timeout", "3", "--max-time", "8",
        "--max-filesize", str(len(files[names[0]])),
        "-H", "Accept-Encoding: identity", "-H", "Cache-Control: no-cache",
        "--write-out", r"%{stderr}%{http_code} %{size_download} %{content_type}\n",
        "--", *(f"https://{host}{prefix}{name}" for name in names),
    ], capture_output=True, check=True, timeout=remaining)
    # curl 将每件的状态、实际长度及类型写入另一条管道，任意二进制正文都不会碰撞分隔符。
    records = result.stderr.splitlines()
    if len(records) != len(names):
        raise RuntimeError("forum response count mismatch: " + host)
    content = memoryview(result.stdout)
    offset = 0
    for name, record in zip(names, records):
        expected = files[name]
        end = offset + len(expected)
        head = f"200 {len(expected)} ".encode("ascii")
        if (not record.startswith(head)
                or record[len(head):].partition(b";")[0] not in TYPES[Path(name).suffix]
                or content[offset:end] != expected):
            raise RuntimeError("browser asset mismatch: " + host + prefix + name)
        offset = end
    if offset != len(content) or time.monotonic() >= deadline:
        raise RuntimeError("forum batch incomplete: " + host)


def verify_forum_origin(host, folder, prefix, revision, files, deadline, stopped):
    """一域一个任务：先核对版本，再逐件核实本站资产，不跨域复用响应。"""
    info, mime = origin(host, prefix + "current.json")
    if mime != b"application/json" or info != files["current.json"]:
        raise RuntimeError("browser version mismatch: " + host + prefix)
    # 从大到小分组，以组内最大文件设单件上限；即使同批全返回最大值也不超单件原预算。
    names = sorted((name for name in files if name.startswith(folder + "assets/")),
                   key=lambda name: len(files[name]), reverse=True)
    start = 0
    while start < len(names) and not stopped.is_set():
        largest = len(files[names[start]])
        if not 0 < largest <= MAX_FILE_BYTES:
            raise RuntimeError("invalid forum asset size")
        count = min(64, MAX_FILE_BYTES // largest)
        verify_forum_batch(host, prefix + revision + "/", names[start:start + count], files, deadline)
        start += count


class BrowserSite:
    """只使用仓内固定的入口、目录和编译模式。读取清单与切换锁均以产品隔离。"""

    def __init__(self, app):
        if app not in APPS:
            raise ValueError("invalid browser application")
        self.app = app
        self.root = ROOT / ("catalog-site" if app == "catalog" else app)
        self.prefix = "/" + app + "-assets/"
        self.folders = {"main": ""} if app in MAIN_ONLY else {"main": "main/", "games": "games/"}
        if app == "forum":
            self.folders["forum"] = "forum/"
        self.style = "catalog.css" if app == "catalog" else "app.css"
        self.max_files = FORUM_MAX_FILES if app == "forum" else MAX_FILES
        self.max_bytes = FORUM_MAX_BYTES if app == "forum" else MAX_BYTES
        self.subdirs = (*SUBDIRS, "forum") if app == "forum" else SUBDIRS

    def check(self, files, revision):
        """核对真实域标识、入口、异步块、样式与版本边界，拒绝未知文件及目录穿越。"""
        if not SHA.fullmatch(revision) or not 1 <= len(files) <= self.max_files:
            raise ValueError("invalid browser revision or file count")
        if sum(map(len, files.values())) > self.max_bytes or not all(
            0 < len(content) <= MAX_FILE_BYTES for content in files.values()
        ):
            raise ValueError("invalid browser payload size")
        if files.get("current.json") != manifest(revision):
            raise ValueError("manifest mismatch")
        resources = DOWNLOADS if self.app == "local-tools" else set()
        for path in files.keys() - {"current.json"}:
            if not any(
                path.startswith(folder) and (
                    path[len(folder):] in resources | {"index.html"}
                    or ASSET.fullmatch(path[len(folder):])
                    or (self.app == "local-tools" and TOOL_WORKER.fullmatch(path[len(folder):]))
                ) for folder in self.folders.values()
            ):
                raise ValueError("invalid browser file: " + path)
        for site, folder in self.folders.items():
            self.check_site(files, revision, site, folder)
        # 跨域客户端身份由编译期固定，不能把同一份入口复制给不同域名。
        entries = {files[folder + "assets/entry.js"] for folder in self.folders.values()}
        if len(entries) != len(self.folders):
            raise ValueError("missing site identity")
        if any(files.get("main/" + f) != files.get("games/" + f) for f in resources):
            raise ValueError("inconsistent downloads")

    def check_site(self, files, revision, site, folder):
        """资源都须来自本版的同域构建，下载文件除外，跨应用不能相互兜底。"""
        prefix = self.prefix + revision + "/" + folder
        directory = folder + "assets/"
        html = files.get(folder + "index.html", b"")
        if len(html) > 256 * 1024:
            raise ValueError("browser shell too large")
        shell = SiteShell()
        shell.feed(html.decode("utf-8"))
        shell.close()
        if (
            shell.sites != [site] or shell.scripts != [prefix + "assets/entry.js"]
            or shell.styles != [prefix + "assets/" + self.style]
            or directory + "entry.js" not in files or directory + self.style not in files
        ):
            raise ValueError("invalid browser shell: " + site)
        for name, content in files.items():
            if not name.startswith(folder) or not name.endswith((".html", ".js", ".css")):
                continue
            text = content.decode("utf-8")
            refs = ABSOLUTE.findall(text)
            if self.app == "forum" and name.endswith(".js"):
                refs = [ref for ref in refs if ref.startswith(self.prefix)]
                refs.extend(MODULE_IMPORT.findall(text))
            for ref in refs:
                if ref != prefix and (
                    not ref.startswith(prefix + "assets/") or folder + ref[len(prefix):] not in files
                ):
                    raise ValueError("invalid version reference in " + name)
            for ref in RELATIVE.findall(text):
                if directory + ref not in files:
                    raise ValueError(f"missing browser chunk {ref} in {name}")
        if self.app == "local-tools":
            # 公式、工作簿、拼豆必须各有一个本地线程，不能把缺少的下载地址转到 HTML。
            workers = [p for p in files if p.startswith(directory + "worker-") and p.endswith(".js")]
            expected = ("algorithm", "formulaTrial", "localWorkbook")
            if len(workers) != len(expected) or not all(
                any(re.fullmatch(rf"worker-{stem}(?:\.worker)?-[\w-]+\.js", Path(w).name)
                    for w in workers) for stem in expected
            ) or not all(folder + path in files for path in DOWNLOADS):
                raise ValueError("missing tools worker or download")

    def load(self, path, revision):
        """已有版本、首次预置及回退均使用同样的清单规则。"""
        files = read_tree(path, self.max_bytes, self.max_files, subdirs=self.subdirs)
        self.check(files, revision)
        return files

    def targets(self):
        """只验使用中的域；主域始终保留清单导出，工作台首页不作目录验收。"""
        if self.app == "dongjing":
            yield MAIN, "main", ["/dongjing", "/dongjing/?issue=1&item=1"]
            return
        if self.app == "parallel-life":
            # 只取创作页外壳，不发报价、生成或模型调用。
            yield MAIN, "main", ["/parallel-life", "/parallel-life/"]
            return
        games = enabled("games-enabled")
        if self.app == "forum":
            # 旧域和游戏域的 /forum 会跳转，/space 才是原域手账入口。子域 /forum/ 也会跳转。
            yield MAIN, "main", ["/space", "/space/"]
            if games:
                yield "games." + MAIN, "games", ["/space", "/space/"]
            if enabled("forum-enabled"):
                yield "forum." + MAIN, "forum", ["/", "/forum", "/space", "/space/"]
            return
        if self.app == "wish-star":
            # 不发送任何邀请片段；参与权限只在浏览器内处理。
            paths = ["/wish-tree", "/wish-tree/share"]
            yield MAIN, "main", paths
            if games:
                yield "games." + MAIN, "games", paths
            return
        if self.app == "local-tools":
            paths = ["/tools/excel-formulas?lesson=person-total", "/tools/list-compare",
                     "/tools/bead-pattern"]
            yield MAIN, "main", paths
            if games:
                yield "games." + MAIN, "games", paths
            return
        redirect = enabled("games-redirect-enabled")
        if redirect and not games:
            raise RuntimeError("catalog redirect requires games host")
        if self.app == "afei":
            # 游戏域接管 /play 时，主域只负责原链接 301，不把重定向当成房间页面。
            if not redirect:
                yield MAIN, "main", ["/play/afei"]
            if games:
                yield "games." + MAIN, "games", ["/play/afei"]
            return
        paths = ["/game-library-transfer"]
        if not redirect:
            paths.append("/games")
        if not enabled("desk-root-enabled"):
            paths.append("/")
        yield MAIN, "main", paths
        if games:
            yield "games." + MAIN, "games", ["/"]

    def verify_entrypoints(self):
        """仅在 Web 外壳交接时核对页面加载器，日常换版不要求 SEO 和业务 API 在线。"""
        deadline = time.monotonic() + 90
        for host, _, paths in self.targets():
            for path in paths:
                # 允许 API 上一版首屏最多缓存 30 秒。
                for attempt in range(12):
                    if time.monotonic() >= deadline:
                        raise TimeoutError("browser entry verification timeout")
                    html, mime = origin(host, path)
                    if mime == b"text/html" and f'data-{self.app}-loader="v1"'.encode() in html:
                        break
                    if mime != b"text/html" or attempt == 11:
                        raise RuntimeError("browser loader unavailable: " + host + path)
                    time.sleep(3)

    def verify(self, revision, files):
        """独立发布和回退仍须核实本站指针、原域版本清单及每个静态文件。"""
        if current(self.root) != revision:
            raise RuntimeError("browser pointer mismatch")
        deadline = time.monotonic() + 90
        if self.app == "forum":
            # 三个固定入口最多并行三条连接；回退后的旧版核验另有完整期限。
            stopped = Event()
            try:
                with ThreadPoolExecutor(max_workers=3) as pool:
                    jobs = [
                        pool.submit(verify_forum_origin, host, self.folders[site], self.prefix,
                                    revision, files, deadline, stopped)
                        for host, site, _ in self.targets()
                    ]
                    try:
                        for job in as_completed(jobs):
                            job.result()
                    finally:
                        stopped.set()
            except Exception as exc:
                # 将线程和解析错误也交给共享切换器的原有恢复分支。
                raise RuntimeError("forum origin verification failed") from exc
            return
        for host, site, _ in self.targets():
            info, mime = origin(host, self.prefix + "current.json")
            if mime != b"application/json" or info != files["current.json"]:
                raise RuntimeError("browser version mismatch: " + host + self.prefix)
            folder = self.folders[site]
            for name, expected in files.items():
                if name.startswith(folder + "assets/"):
                    url = self.prefix + revision + "/" + name
                elif self.app == "local-tools" and name.removeprefix(folder) in DOWNLOADS:
                    url = "/" + name.removeprefix(folder)
                else:
                    continue
                if time.monotonic() >= deadline:
                    raise TimeoutError("browser asset verification timeout")
                data, mime = origin(host, url)
                if data != expected or mime not in TYPES[Path(name).suffix]:
                    raise RuntimeError("browser asset mismatch: " + host + url)


def forum_active():
    """域名登记不代表资源挂载成功。只有平台核实交接后写入的普通标记才允许日常切换。"""
    name = "forum-assets-enabled"
    if not enabled(name):
        return False
    if (MARKERS / name).read_bytes() not in (b"v1", b"v1\n"):
        raise ValueError("invalid forum asset registration")
    return True


def unpack_forum(payload):
    """恢复三域共享分块；先限制文件数与展开大小，再交给常规清单检查。"""
    files = {}
    remaining = FORUM_MAX_BYTES
    for paths, encoded in payload.items():
        names = paths.split("|")
        if len(files) + len(names) > FORUM_MAX_FILES or any(name in files for name in names):
            raise ValueError("invalid forum payload inventory")
        if len(set(names)) != len(names):
            raise ValueError("duplicate forum asset")
        bound = min(MAX_FILE_BYTES, remaining // len(names))
        with gzip.GzipFile(fileobj=BytesIO(base64.b64decode(encoded, validate=True))) as block:
            data = block.read(bound + 1)
        if not 0 < len(data) <= bound:
            raise ValueError("invalid forum asset size")
        remaining -= len(data) * len(names)
        files.update(dict.fromkeys(names, data))
    return files


def receive(payload, app):
    """首次自动操作仅预置；已安装的版本可发布，回退只接收精确的在用和目标提交号。"""
    site = BrowserSite(app)
    action, revision, expected = sys.argv[1:]
    if app == "forum":
        # 首次预置不等于已经切流。同版重试仍按预置处理，异版由槽位锁拒绝覆盖。
        active = forum_active()
        if action == "auto":
            action = "publish" if active else "prepare"
        if active and action == "prepare":
            raise ValueError("forum handoff already complete")
        if not active and action != "prepare":
            raise ValueError("forum assets not yet mounted")
    elif action == "auto":
        action = "publish" if current(site.root) else "prepare"
    if action == "rollback":
        if payload or not SHA.fullmatch(expected):
            raise ValueError("invalid browser rollback")
        files = {}
    else:
        if action not in ("prepare", "publish") or expected != "none":
            raise ValueError("invalid browser operation")
        if action == "publish" and not current(site.root):
            raise ValueError("prepare application before activation")
        if app == "forum":
            files = unpack_forum(payload)
        else:
            files = {key: base64.b64decode(data, validate=True) for key, data in payload.items()}
        site.check(files, revision)
    switch_version(site.root, action, revision, expected, files, load=site.load, verify=site.verify)


# RUNNER_ONLY
def pack(site, directory, revision, output):
    """构建结束后补入唯一的版本清单；回退不重打包或依赖故障版。"""
    from static_slots import write_operator

    files = {}
    if directory is not None:
        files = read_tree(
            directory.absolute(), site.max_bytes, site.max_files - 1, subdirs=site.subdirs,
        )
        if "current.json" in files:
            raise ValueError("browser manifest must be supplied by release operator")
        files["current.json"] = manifest(revision)
        site.check(files, revision)
        if site.app == "forum":
            # 仅传一份字节相同的文件；分隔符不在本应用合法路径字符集内。
            groups = {}
            for name, data in files.items():
                groups.setdefault(data, []).append(name)
            files = {"|".join(names): gzip.compress(data, mtime=0) for data, names in groups.items()}
    write_operator(__file__, files, output, app=site.app)


def handoff(site, check_origin, expected=None):
    """Web 交接前只检查已装版本，交接后再核实线上；并发切换时不混用验收结果。"""
    revision = current(site.root)
    if not revision:
        raise ValueError("prepare application site before replacing Web")
    if expected is not None and revision != expected:
        raise ValueError("application handoff revision mismatch")
    files = site.load(site.root / "versions" / revision, revision)
    if check_origin:
        site.verify_entrypoints()
        site.verify(revision, files)
    if current(site.root) != revision:
        raise RuntimeError("application revision changed during handoff")
    print(f"app={site.app} revision={revision} origin_checked={check_origin}")


if __name__ == "__main__":
    parser = argparse.ArgumentParser()
    parser.add_argument("--app", required=True, choices=APPS)
    mode = parser.add_mutually_exclusive_group()
    mode.add_argument("--handoff", action="store_true")
    mode.add_argument("--verify", action="store_true")
    parser.add_argument("--revision")
    parser.add_argument("--output", type=Path)
    parser.add_argument("--dist", type=Path)
    args = parser.parse_args()
    site = BrowserSite(args.app)
    if args.handoff or args.verify:
        handoff(site, args.verify, args.revision)
    elif not args.output or not SHA.fullmatch(args.revision or ""):
        parser.error("expected --output and --revision")
    else:
        pack(site, args.dist, args.revision, args.output)
