"""独立小游戏发布：只写单款不可变目录和 current 指针，不操作应用进程或 Git 工作树。"""

import argparse
import base64
import json
import os
from pathlib import Path
import re
import stat
import tempfile
import time

from static_slots import MEDIA_TYPES, SHA, current, origin, read_tree, switch_version

ROOT = Path("/opt/parallellines/var/standalone-games")
ACCEPTED = ROOT / "accepted"
MAIN = "pingxingxian.space"
# 有上游许可的玩法必须交付与组件链接匹配的许可原文。
LICENSED_GAMES = {"snake-escape", "flappy-dunk"}
GAMES = {"minesweeper", "generals-soldiers", *LICENSED_GAMES}
ASSET = re.compile(r"assets/[A-Za-z0-9_-]+\.(?:js|css|woff2?|webp|png|svg|txt)")
MAX_BYTES = 8 * 1024 * 1024
MAX_FILES = 64


def check_slug(value):
    """命令、文件和目录只能引用单个安全的游戏标识。"""
    if value not in GAMES:
        raise ValueError("invalid game slug")
    return value


def linked_license(files):
    """返回脚本直接引用的唯一许可文件；不能用未链接的附件代替。"""
    names = [name for name in files if re.fullmatch(r"assets/LICENSE-[\w-]+\.txt", name)]
    if len(names) != 1 or names[0].encode() not in files["assets/entry.js"]:
        raise ValueError("missing linked game license")
    return files[names[0]]


def check_board_assets(files, prefix):
    """棋局不能靠备用走法掩盖漏发 Worker，也不能到结算时才发现缺图。"""
    entry = files["assets/entry.js"]
    for name, ext in (
        ("worker", "js"), ("general-chibi", "webp"), ("soldier-chibi", "webp"),
        ("miaomiao-chibi", "webp"), ("miaomiao-win", "webp"), ("miaomiao-try-again", "webp"),
    ):
        pattern = re.compile(rf"assets/{name}-[\w-]+\.{ext}")
        matches = [path for path in files if pattern.fullmatch(path)]
        if len(matches) != 1 or (prefix + matches[0]).encode() not in entry:
            raise ValueError("missing versioned game dependency: " + name)


def check_package(files, slug, revision):
    """确保 HTML、清单、静态引用来自同一次构建；目录不接收任意路径。"""
    if not SHA.fullmatch(revision) or not 4 <= len(files) <= MAX_FILES:
        raise ValueError("invalid game revision or file count")
    if sum(map(len, files.values())) > MAX_BYTES or not all(files.values()):
        raise ValueError("invalid game file size")
    for path in files:
        if path not in ("game.json", "index.html") and not ASSET.fullmatch(path):
            raise ValueError("unexpected game file: " + path)
    if not {"assets/entry.js", "assets/game.css", "index.html", "game.json"} <= files.keys():
        raise ValueError("missing standalone entry")
    if slug in LICENSED_GAMES:
        linked_license(files)
    if len(files["game.json"]) > 8192 or len(files["index.html"]) > 256 * 1024:
        raise ValueError("oversized description or HTML")
    info = json.loads(files["game.json"])
    if (info["slug"] != slug or info["revision"] != revision
            or any(not isinstance(info.get(k), str) or not info[k].strip() or len(info[k]) > limit
                   for k, limit in (("name", 120), ("description", 300)))
            or not isinstance(info.get("category"), str) or len(info["category"]) > 80
            or not re.fullmatch("[a-z0-9]+(-[a-z0-9]+)*", info["category"])
            or not re.fullmatch(r"/catalog/\d{4}-\d{2}-\d{2}-v[1-9]\d*/covers/" + slug + r"\.webp", info["cover"])
            or type(info["cover_aspect"]) not in (int, float) or not 0 < info["cover_aspect"] <= 4_000_000):
        raise ValueError("invalid game identity")
    html = files["index.html"].decode()
    prefix = f"/game-assets/{slug}/{revision}/"
    if slug == "generals-soldiers":
        check_board_assets(files, prefix)
    refs = re.findall(r'(?:src|href)="(/game-assets/[^"]+)"', html)
    if (not {prefix + "assets/entry.js", prefix + "assets/game.css"} <= set(refs)
            or any(not ref.startswith(prefix) or ref[len(prefix):] not in files for ref in refs)
            or any(html.count(f"<!-- parallellines-seo-{marker} -->") != 1
                   for marker in ("head-start", "head-end", "body"))):
        raise ValueError("incomplete game entry")
    return info


def load(directory, slug, revision):
    """读取单款已安装版本并校验发布身份与引用。"""
    files = read_tree(directory, MAX_BYTES, MAX_FILES)
    check_package(files, slug, revision)
    return files


def verify(slug, revision, files):
    """逐站确认原地址、版本引用和实际脚本/样式内容，不能只认符号链接。"""
    markers = Path("/opt/parallellines/.deployment")
    hosts = [MAIN]
    if (markers / "games-enabled").is_file():
        hosts.append("games." + MAIN)
    if (markers / "games-redirect-enabled").is_file():
        if len(hosts) == 1:
            raise RuntimeError("redirect requires games host")
        hosts.remove(MAIN)
    deadline = time.monotonic() + 90
    base = f"/game-assets/{slug}/"
    prefix = base + revision + "/"
    for host in hosts:
        # 首次接管沿用 API 的 SEO 首屏，等原来缓存的 Web 壳自然过期。
        for attempt in range(12):
            html, mime = origin(host, "/play/" + slug)
            marker = re.search(rb'data-game-loader="([^"]+)"', html)
            if mime == b"text/html" and marker and slug.encode() in marker[1].split():
                break
            if time.monotonic() >= deadline or attempt == 11:
                raise RuntimeError("game loader unavailable: " + host)
            time.sleep(3)
        info, mime = origin(host, base + "current.json")
        if mime != b"application/json" or info != files["game.json"]:
            raise RuntimeError("game origin version mismatch: " + host)
        for name, data in files.items():
            if name.startswith("assets/"):
                if time.monotonic() >= deadline:
                    raise TimeoutError("game asset verification deadline")
                body, mime = origin(host, prefix + name)
                # Worker 的 JS、许可原文和棋子图片同样属于已发布版本，不能用 SPA 页面替代。
                if body != data or mime not in MEDIA_TYPES[Path(name).suffix]:
                    raise RuntimeError("game origin asset mismatch: " + name)


def registration(slug, manifest):
    """单款锁内同步已验收清单。换版前撤下本款旧登记，不枚举其他游戏或请求后台。"""
    if ROOT.resolve(strict=True) != ROOT:
        raise RuntimeError("unexpected game directory")
    try:
        ACCEPTED.mkdir(mode=0o755)
    except FileExistsError:
        pass  # 其他游戏或管理中心可提前创建，必须继续核对属主和权限。
    else:
        ACCEPTED.chmod(0o755)
    directory = ACCEPTED.lstat()
    if not stat.S_ISDIR(directory.st_mode) or directory.st_uid or stat.S_IMODE(directory.st_mode) != 0o755:
        raise RuntimeError("unsafe game registry")
    target = ACCEPTED / (check_slug(slug) + ".json")
    if os.path.lexists(target):
        meta = target.lstat()
        if not stat.S_ISREG(meta.st_mode) or meta.st_uid or meta.st_nlink != 1:
            raise RuntimeError("unsafe game registration")
    if manifest is None:
        target.unlink(missing_ok=True)
    else:
        with tempfile.TemporaryDirectory(dir=ACCEPTED) as tmp:
            path = Path(tmp) / "game.json"
            with path.open("xb") as stream:
                stream.write(manifest)
                os.fchmod(stream.fileno(), 0o644)
                stream.flush()
                os.fsync(stream.fileno())
            path.replace(target)
    fd = os.open(ACCEPTED, os.O_RDONLY | os.O_DIRECTORY | os.O_NOFOLLOW)
    try:
        os.fsync(fd)
    finally:
        os.close(fd)


def accept(slug, revision, files):
    """只登记当前原域已完整验收的版本；发布失败后原版本复核成功也走这里。"""
    verify(slug, revision, files)
    if current(ROOT / slug) != revision:
        raise RuntimeError("game changed during verification")
    registration(slug, files["game.json"])
    print(f"registered_game={slug} revision={revision}", flush=True)


def register_current(slug, revision):
    """旧版补登记：与本款发布互斥，仅复核指定在用版本，不安装或改变 current。"""
    import fcntl

    directory = ROOT / check_slug(slug)
    if not SHA.fullmatch(revision) or directory.resolve(strict=True) != directory:
        raise ValueError("invalid registration target")
    with os.fdopen(os.open(directory / ".lock", os.O_RDWR | os.O_NOFOLLOW), "r+b") as lock:
        fcntl.flock(lock, fcntl.LOCK_EX | fcntl.LOCK_NB)
        if current(directory) != revision:
            raise ValueError("registration preimage mismatch")
        accept(slug, revision, load(directory / "versions" / revision, slug, revision))


def activate(slug, action, revision, expected, files):
    """按单款根目录隔离游戏锁和回滚目标，不触碰目录站点的版本。"""
    check_slug(slug)
    if action == "register":
        if files or expected != revision:
            raise ValueError("invalid registration payload")
        register_current(slug, revision)
        return
    # 首次推送仅预置，不能接管尚未挂载资源目录的旧 Web。后续只切换本款。
    if action == "auto":
        action = "publish" if current(ROOT / slug) else "prepare"
    if action != "rollback":
        check_package(files, slug, revision)
    elif files:
        raise ValueError("unexpected rollback payload")
    if action == "publish" and not current(ROOT / slug):
        raise ValueError("prepare game before publishing")
    if ROOT.parent.resolve(strict=True) != ROOT.parent:
        raise ValueError("unexpected game root")
    ROOT.mkdir(mode=0o755, exist_ok=True)
    switch_version(
        ROOT / slug, action, revision, expected, files,
        load=lambda path, ref: load(path, slug, ref),
        # prepare 也会设置 current，但只有正式切换并通过原域验收后才能供后台发现。
        expose=None if action == "prepare" else lambda *_: registration(slug, None),
        verify=lambda ref, data: accept(slug, ref, data),
    )


def receive(payload):
    """远端只接受受限动作和固定格式参数。"""
    import sys

    action, slug, revision, expected = sys.argv[1:]
    files = {name: base64.b64decode(data, validate=True) for name, data in payload.items()}
    activate(slug, action, revision, expected, files)


# RUNNER_ONLY
def pack(directory, slug, revision, output):
    """将单款发布程序、公共槽位逻辑和可选静态包交付给固定的 SSH 步骤。"""
    from static_slots import write_operator

    files = load(directory.resolve(), slug, revision) if directory else {}
    if files and slug in LICENSED_GAMES:
        license_text = (Path("apps/games") / slug / "LICENSE.txt").read_bytes()
        if not license_text or license_text != linked_license(files):
            raise ValueError("game license content mismatch")
    write_operator(__file__, files, output)


def affected_games(before, after):
    """只让同一款或它的直接构建依赖影响选版；选款和防旧提交覆盖使用相同口径。"""
    import subprocess

    if not SHA.fullmatch(before) or before == "0" * 40:
        raise ValueError("missing game comparison base; dispatch a game explicitly")
    paths = subprocess.check_output([
        "git", "diff", "--name-only", "--no-renames", "-z", before, after, "--", "apps/games",
    ], timeout=30).decode().split("\0")
    games = set()
    for path in paths:
        if not path or path.endswith((".md", ".test.ts", ".spec.ts", ".gitignore", ".d.ts")):
            continue
        file = Path(path).relative_to("apps/games")
        # 校验器本身不进入任何游戏包；后续提交改了它仍会阻止旧候选上线。
        if file.as_posix() == "verify-cover.mjs":
            continue
        if len(file.parts) > 1:
            games.add(check_slug(file.parts[0]))
        elif file.name == "GameButton.vue":
            # 只有实际引入该组件的游戏需要更新；扫雷原生按钮不依赖它。
            for slug in GAMES:
                if any("../GameButton.vue" in f.read_text(encoding="utf-8")
                       for f in (Path("apps/games") / slug).glob("*.vue")):
                    games.add(slug)
        else:
            games.update(GAMES)
    return games


def is_game_current(slug, target, head):
    """自动推送允许后续无关修改；发布脚本或原封面归属变化时须重新核验。"""
    import subprocess

    from main_release_current import require_ancestor

    require_ancestor(target, head)
    if slug in affected_games(target, head):
        return False
    # 不运行后来提交中的代码。覆盖文件或交付规则变化不等同于有新版游戏可接手。
    cover = json.loads((Path("apps/games") / slug / "game.json").read_bytes())["cover"]
    subprocess.run([
        "git", "diff", "--quiet", "--no-ext-diff", "--no-textconv", "--no-renames",
        target, head, "--", ".github/workflows/static-games.yml", ".github/scripts/static_games.py",
        ".github/scripts/main_release_current.py", ".github/scripts/static_slots.py",
        "apps/games/verify-cover.mjs", "apps/web/src/shared/assets/staticAssets.ts",
        "apps/web/src/features/catalog/covers.ts", "apps/web/src/features/catalog/coverManifest.ts",
        "apps/web/src/features/catalog/coverAspectManifest.ts", "static/web" + cover,
    ], check=True, timeout=30)
    return True


def select_games(before, selected):
    """手动操作只切指定游戏，自动操作按提交差异选款。"""
    games = {check_slug(selected)} if selected else affected_games(before, "HEAD")
    for game in games:
        if not (Path("apps/games") / game / "game.json").is_file():
            raise ValueError("cannot remove an active game through automatic deployment")
    print("games=" + json.dumps(sorted(games), separators=(",", ":")))


def handoff(slug, *, check_origin):
    """首次重建 Web 前校验磁盘版本；更新后从原域读取同版本清单、样式和脚本。"""
    directory = ROOT / check_slug(slug)
    revision = current(directory)
    if not revision:
        raise ValueError("game has not been prepared")
    files = load(directory / "versions" / revision, slug, revision)
    if check_origin:
        verify(slug, revision, files)
    print(f"game={slug} revision={revision} origin_checked={check_origin}")


def cover_check(slug):
    """游戏独立更新只接受已登记的原封面；换图、改比例或新收录须先走目录发布。"""
    import subprocess

    directory = Path("apps/games") / check_slug(slug)
    key = json.loads((directory / "game.json").read_bytes())["cover"]
    if not re.fullmatch(r"/catalog/\d{4}-\d{2}-\d{2}-v[1-9]\d*/covers/" + slug + r"\.webp", key):
        raise ValueError("invalid cover key")
    cover = directory / "cover.webp"
    registered = Path("static/web") / key[1:]
    for file in (cover, registered):
        if file.is_symlink() or not 0 < file.stat().st_size <= 2 * 1024 * 1024:
            raise ValueError("invalid cover size or path")
    info = json.loads((directory.parent / "dist" / slug / "game.json").read_bytes())
    if info["cover"] != key or cover.read_bytes() != registered.read_bytes():
        raise ValueError("publish catalog cover before game update")
    # 沿用真实的主站封面寻址与比例计算，避免在运维脚本维护第二套旧清单。
    subprocess.run(["node", "apps/games/verify-cover.mjs", slug], timeout=15, check=True)


if __name__ == "__main__":
    parser = argparse.ArgumentParser()
    commands = parser.add_subparsers(dest="action", required=True)
    guard = commands.add_parser("current")
    guard.add_argument("--game", required=True, type=check_slug)
    guard.add_argument("--target", required=True)
    guard.add_argument("--head", required=True)
    select = commands.add_parser("select")
    select.add_argument("--before", default="")
    select.add_argument("--game", default="")
    for action in ("handoff", "verify"):
        commands.add_parser(action).add_argument("--game", type=check_slug)
    check = commands.add_parser("cover")
    check.add_argument("--game", type=check_slug, required=True)
    package = commands.add_parser("pack")
    package.add_argument("--game", required=True, type=check_slug)
    package.add_argument("--revision", required=True)
    package.add_argument("--dist", type=Path)
    package.add_argument("--output", type=Path, required=True)
    args = parser.parse_args()
    if args.action == "current":
        print("current" if is_game_current(args.game, args.target, args.head) else "superseded")
    elif args.action == "select":
        select_games(args.before, args.game)
    elif args.action in ("handoff", "verify"):
        for slug in [args.game] if args.game else sorted(GAMES):
            handoff(slug, check_origin=args.action == "verify")
    elif args.action == "cover":
        cover_check(args.game)
    else:
        pack(args.dist, args.game, args.revision, args.output)
