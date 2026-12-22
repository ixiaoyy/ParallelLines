"""在原工作区处理已认领的离线材料。既不访问业务库，也不从申请读取命令或任意路径。"""

import argparse
import csv
import io
import json
import os
import re
import subprocess
from contextlib import redirect_stdout
from pathlib import Path
from zipfile import ZipFile

from app.schemas.operations import Receipt, Ticket

MAX_FILE = 16 * 1024 * 1024
LOCAL_TASKS = {
    "dongjing_screen",
    "ratings_prepare",
    "ratings_validate",
    "weather",
    "image_optimize",
    "extension_bundle",
    "tool_index",
    "game_covers",
    "upgrade_new_api",
    "upgrade_open_webui",
    "upgrade_element_web",
    "upgrade_synapse",
    "upgrade_omni_tools",
}


def local_file(path: Path, limit: int = MAX_FILE) -> Path:
    """仅接受本地普通文件，拒绝符号链接、空文件和超大输入。"""
    if path.is_symlink() or not path.is_file() or not 0 < path.stat().st_size <= limit:
        raise ValueError("invalid_input_file")
    return path


def rating_packages(source: Path, out: Path) -> int:
    """复用原转换规则，按稳定评分批次写新文件。不接受覆盖或补写数据库。"""
    from scripts.prepare_external_ai_ratings import export_bundles

    return export_bundles(local_file(source), out, max_bundles=500)["count"]


def validate_bundle(source: Path, out: Path) -> int:
    """复用原校验算法，逐条留存本地结果。"""
    from scripts.validate_catalog_ai_ratings import validate_bundle as validate

    summary = validate(local_file(source))
    (out / "scores.json").write_text(json.dumps(summary, ensure_ascii=False), encoding="utf-8")
    return len(summary["assessments"])


def screening(source: Path, history: list[Path], out: Path) -> int:
    """由本机脚本一次性生成选片用表；不读取图片，不上传链接和文本。"""
    from scripts.screen_dongjing import main

    args = [str(local_file(source, 2 * 1024 * 1024)), "--out", str(out / "selection")]
    if len(history) > 5:
        raise ValueError("too_many_history_files")
    for file in history:
        args.extend(["--history", str(local_file(file, 2 * 1024 * 1024))])
    with redirect_stdout(io.StringIO()):
        if main(args):
            raise ValueError("screening_failed")
    with (out / "selection/筛选索引.tsv").open(encoding="utf-8-sig") as file:
        return sum(1 for _ in csv.DictReader(file, delimiter="\t"))


def weather(root: Path, out: Path) -> int:
    """将城市与双栈索引生成到新批次，不覆盖主站使用的资源。"""
    from scripts import build_weather_cities as cities

    with ZipFile(local_file(root / "cities15000.zip")) as archive:
        if archive.getinfo("cities15000.txt").file_size > 64 * 1024 * 1024:
            raise ValueError("weather_source_too_large")
    for version in (4, 6):
        local_file(root / f"ipv{version}_source.txt", 512 * 1024 * 1024)
    with redirect_stdout(io.StringIO()):
        cities.build(root, output=out / "weather")
    return len(json.loads((out / "weather/cities.json").read_text(encoding="utf-8")))


def preview_images(sources: list[Path], out: Path) -> int:
    """原脚本显式路径预览，不扫描其他目录、不使用写入选项。"""
    from scripts.optimize_static_images import image_paths, optimize_image

    if not 1 <= len(sources) <= 12:
        raise ValueError("invalid_image_count")
    paths = image_paths([str(source) for source in sources])
    if len(paths) != len(sources):
        raise ValueError("missing_or_duplicate_image")
    results = [optimize_image(local_file(path), write=False) for path in paths]
    (out / "preview.json").write_text(json.dumps(results, ensure_ascii=False), encoding="utf-8")
    return len(results)


def check_extensions(root: Path, out: Path) -> int:
    """检查工具箱目录的扩展清单与实际四件材料。不解包、不运行安装程序。"""
    public = (root / "public").resolve()
    manifest = local_file(root / "src/tools/extensionDownloads.json", 512 * 1024)
    entries = json.loads(manifest.read_text(encoding="utf-8"))
    if not isinstance(entries, dict) or not 1 <= len(entries) <= 100:
        raise ValueError("invalid_extension_list")
    for slug, data in entries.items():
        if not re.fullmatch("[a-z0-9-]{1,80}", slug) or not re.fullmatch(
            r"[A-Za-z0-9][A-Za-z0-9_+.\-]{0,99}", data["version"]
        ):
            raise ValueError("invalid_extension")
        base = (public / "downloads/extensions" / slug / data["version"]).resolve()
        files = set()
        for key in ("packagePath", "sourcePath", "licensePath", "noticePath"):
            path = public / data[key]
            if (
                not base.is_relative_to(public)
                or not path.resolve().is_relative_to(base)
                or not data[key].startswith(f"downloads/extensions/{slug}/{data['version']}/")
                or ".." in data[key]
            ):
                raise ValueError("mixed_release")
            files.add(local_file(path, 512 * 1024 * 1024).resolve())
        if len(files) != 4:
            raise ValueError("duplicate_asset")
    (out / "extensions.json").write_text(json.dumps(entries), encoding="utf-8")
    return len(entries)


def check_index(source: Path) -> int:
    """按公开工具索引协议检查构建结果。"""
    document = json.loads(local_file(source, 2 * 1024 * 1024).read_text(encoding="utf-8"))
    items = document["tools"]
    if document["version"] != 1 or not isinstance(items, list) or not 1 <= len(items) <= 2000:
        raise ValueError("invalid_index")
    if not all(
        isinstance(item, dict)
        and all(isinstance(item.get(k), str) and item[k].strip() for k in ("title", "url"))
        for item in items
    ):
        raise ValueError("missing_tool")
    return len(items)


def check_covers(source: Path, out: Path) -> int:
    """按原静态上传清单核对指定封面版本的实际源文件，绝不上传。"""
    from scripts.upload_static_web_assets import STATIC_ASSETS, repo_root

    root = repo_root()
    if not source.is_dir() or not re.fullmatch("[a-zA-Z0-9_-]{1,100}", source.name):
        raise ValueError("expected_catalog_version_directory")
    selected = [asset for asset in STATIC_ASSETS if asset.key.startswith(f"catalog/{source.name}/")]
    if not selected:
        raise ValueError("unregistered_cover_version")
    report = {}
    for item in selected:
        path = local_file(root / item.source)
        if not path.resolve().is_relative_to(source.resolve()):
            raise ValueError("mixed_cover_version")
        report[item.key] = path.stat().st_size
    if len(report) != len(selected):
        raise ValueError("duplicate_asset_key")
    (out / "assets.json").write_text(json.dumps(report), encoding="utf-8")
    return len(report)


def check_patch(source: Path, patch: Path) -> int:
    """仅对已解压候选的单份显式补丁做上下文检查，不执行代码或落入上层工作树。"""
    root = source.resolve(strict=True)
    if not root.is_dir() or (root / ".git").exists() or patch.suffix != ".patch":
        raise ValueError("expected_extracted_source_and_patch")
    # --check 不写文件；禁用向父目录查找仓库，限定本地候选。多层补丁仍按各仓配方核实。
    env = {k: v for k, v in os.environ.items() if not k.upper().startswith("GIT_")}
    env["GIT_CEILING_DIRECTORIES"] = str(root.parent)
    result = subprocess.run(
        ["git", "apply", "--check", "-"],
        input=local_file(patch).read_bytes(),
        env=env,
        cwd=root,
        timeout=30,
        stdout=subprocess.DEVNULL,
        stderr=subprocess.DEVNULL,
    )
    if result.returncode:
        raise ValueError("patch_not_confirmed")
    return 1


def prepare(ticket: Ticket, output: Path, sources: list[Path], history: list[Path]) -> Receipt:
    """只在所属工作区为一个已认领的准备动作生成材料，目录独占。中断检查现场，不覆盖重跑。"""
    if (
        ticket.status != "claimed"
        or ticket.action != "prepare"
        or not ticket.claimed_at
        or ticket.task not in LOCAL_TASKS
        or not re.fullmatch("[1-9][0-9]{0,18}", ticket.id)
    ):
        raise ValueError("invalid_claim")
    expected = 2 if ticket.task.startswith("upgrade_") else 1
    if not sources or (len(sources) != expected and ticket.task != "image_optimize"):
        raise ValueError("invalid_source_count")
    if history and ticket.task != "dongjing_screen":
        raise ValueError("unexpected_history")
    out = output / ("operation-" + ticket.id)
    out.mkdir(exist_ok=False)
    if ticket.task == "extension_bundle":
        count = check_extensions(sources[0], out)
    elif ticket.task == "game_covers":
        count = check_covers(sources[0], out)
    elif ticket.task == "tool_index":
        count = check_index(sources[0])
    elif ticket.task.startswith("upgrade_"):
        count = check_patch(sources[0], sources[1])
    elif ticket.task == "dongjing_screen":
        count = screening(sources[0], history, out)
    elif ticket.task == "image_optimize":
        count = preview_images(sources, out)
    elif ticket.task == "weather":
        count = weather(sources[0], out)
    elif ticket.task == "ratings_validate":
        count = validate_bundle(sources[0], out)
    else:
        count = rating_packages(sources[0], out)
    result = Receipt(result="succeeded", count=count)
    (out / "receipt.json").write_text(result.model_dump_json(), encoding="utf-8")
    return result


if __name__ == "__main__":
    cli = argparse.ArgumentParser(description=__doc__)
    cli.add_argument("claim", type=Path)
    cli.add_argument("--source", required=True, action="append", type=Path)
    cli.add_argument("--history", default=[], action="append", type=Path)
    cli.add_argument("--output", required=True, type=Path)
    args = cli.parse_args()
    try:
        record = Ticket.model_validate_json(local_file(args.claim, 65536).read_bytes())
        print(prepare(record, args.output, args.source, args.history).model_dump_json())
    except (ValueError, OSError, RuntimeError, KeyError, subprocess.TimeoutExpired) as exc:
        raise SystemExit("prepare_failed:" + type(exc).__name__) from None
