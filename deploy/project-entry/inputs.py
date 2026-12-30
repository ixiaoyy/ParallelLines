"""只读组装平台入口。共享协议与依赖取锁定祖先，不打包业务路由、数据库会话和运行配置。"""

import argparse
import json
from pathlib import Path
import re
import subprocess

ROOT = Path(__file__).resolve().parents[2]
SITE = "apps/project-entry/"
BASE = "apps/api/"
SHARED = (
    "pyproject.toml", "uv.lock", "app/__init__.py",
    "app/core/config.py", "app/core/exceptions.py", "app/core/security.py",
    "app/core/project_bridge.py", "app/services/wish_tree_limit.py",
)


def git(*args):
    """从受信 Git 历史读取指定对象，缺失或无法确认即停止。"""
    return subprocess.check_output(["git", *args], cwd=ROOT, timeout=45)


def collect(revision):
    """入口只使用核准的私有文件和固定公共清单，不执行仓库脚本。"""
    if not re.fullmatch("[0-9a-f]{40}", revision):
        raise ValueError("invalid_entry_revision")
    git("merge-base", "--is-ancestor", revision, "HEAD")
    spec = json.loads(git("show", revision + ":" + SITE + "source-lock.json"))
    base = spec["base"]
    if set(spec) != {"base"} or not re.fullmatch("[0-9a-f]{40}", base):
        raise ValueError("invalid_entry_lock")
    git("merge-base", "--is-ancestor", base, revision)
    files = {"Dockerfile": git("show", revision + ":" + SITE + "Dockerfile"),
             "source/entry.py": git("show", revision + ":" + SITE + "entry.py")}
    for path in SHARED:
        dest = "source/" + path if path.endswith(".py") else path
        files[dest] = git("show", base + ":" + BASE + path)
    return files


if __name__ == "__main__":
    parser = argparse.ArgumentParser()
    parser.add_argument("--revision", required=True)
    parser.add_argument("--output", type=Path, required=True)
    args = parser.parse_args()
    bundle = collect(args.revision)
    args.output.mkdir()
    for name, data in bundle.items():
        path = args.output / name
        path.parent.mkdir(parents=True, exist_ok=True)
        with path.open("xb") as file:
            file.write(data)
