"""目录 API 候选及复核共用的取源规则。只读取 Git 对象，不运行候选提供的命令。"""

import io
import json
from pathlib import Path
import re
import subprocess
import sys
import tarfile

LOCK = "deploy/catalog-api/source-lock.json"
RECIPE = "apps/api/Dockerfile.catalog"
SERVICE = ("deploy/catalog-api/release.py", "deploy/catalog-api/catalog_host.py")
LIBRARY = (".github/scripts/frontend_images.py", ".github/scripts/deploy_artifacts.py")
OWNED = (LOCK, RECIPE, "apps/api/catalog_api/", *SERVICE)
SCHEMAS = ("apps/api/app/schemas/catalog.py", "apps/api/app/schemas/catalog_ai_ratings.py",
           "apps/api/app/schemas/common.py")


def git(*args):
    """限时读取本地受信历史，缺少对象时拒绝候选。"""
    return subprocess.check_output(["git", *args], timeout=45)


def base(revision, *, legacy=False):
    """仅已安装的旧版可无锁，旧版共享合同按当时实际构建提交比较。"""
    if not re.fullmatch("[a-f0-9]{40}", revision):
        raise ValueError("invalid_catalog_revision")
    if legacy and not git("ls-tree", revision, "--", LOCK):
        return revision
    lock = json.loads(git("show", revision + ":" + LOCK))
    if not isinstance(lock, dict) or set(lock) != {"base"} or not isinstance(lock["base"], str):
        raise ValueError("invalid_catalog_lock")
    ref = lock["base"]
    if not re.fullmatch("[a-f0-9]{40}", ref):
        raise ValueError("invalid_catalog_lock")
    git("merge-base", "--is-ancestor", ref, revision)
    return ref


def shared(revision):
    """从配方提取共享 COPY 清单；仅目录包跟随业务提交，禁止扩大到任意仓库路径。"""
    recipe = git("show", revision + ":" + RECIPE).decode().replace("\r\n", "\n")
    sources = {"apps/api/.dockerignore"}
    for line in recipe.replace(chr(92) + "\n", " ").splitlines():
        words = line.split()
        if not words or words[0].startswith("#"):
            continue
        if words[0].upper() == "ADD":
            raise ValueError("unsupported_catalog_add")
        if words[0].upper() != "COPY" or words[1:] == ["--from=dependencies", "/app/.venv", "/app/.venv"]:
            continue
        for name in words[1:-1]:
            if not re.fullmatch(r"[a-zA-Z0-9_]+(?:/[a-zA-Z0-9_]+)*[.](?:py|toml|lock)|app/models/", name):
                raise ValueError("invalid_catalog_copy")
            if name.startswith("catalog_api/"):
                continue
            if not name.startswith("app/") and name not in ("pyproject.toml", "uv.lock"):
                raise ValueError("invalid_catalog_source")
            sources.add("apps/api/" + name)
    return sources


def export(revision, paths, root):
    """只展开必要的常规文件；拒绝符号链接、重复目标与目录逃逸。"""
    data = git("archive", "--format=tar", revision, "--", *sorted(paths))
    with tarfile.open(fileobj=io.BytesIO(data), mode="r:") as archive:
        for entry in archive:
            if entry.isdir():
                continue
            path = root / entry.name
            if not entry.isfile() or not path.resolve().is_relative_to(root.resolve()):
                raise ValueError("unsafe_catalog_source")
            path.parent.mkdir(parents=True, exist_ok=True)
            with archive.extractfile(entry) as src, path.open("xb") as dest:
                dest.write(src.read())


def materialize(revision, root, *, image=False):
    """封装与上线复核使用同一组已锁定的操作器依赖，不读取最新平台脚本替代。"""
    ref = base(revision)
    local = set(SERVICE)
    pinned = set(LIBRARY)
    if image:
        contract = shared(revision)
        if contract != shared(ref):
            raise ValueError("catalog_copy_requires_lock_update")
        local.update((RECIPE, "apps/api/catalog_api/"))
        pinned.update(contract)
    export(ref, pinned, root)
    export(revision, local, root)
    return root / SERVICE[0]


def current(latest, candidate):
    """排队时只比较本项目实际输入。共享文件的变化只通过本项目的锁生效。"""
    git("merge-base", "--is-ancestor", candidate, latest)
    git("diff", "--quiet", "--no-renames", candidate, latest, "--", *OWNED,
        "deploy/catalog-api/locked.py", "deploy/catalog-api/stage.py",
        ".github/workflows/catalog-api.yml", ".github/workflows/catalog-stage.yml")


if __name__ == "__main__":
    materialize(sys.argv[1], Path(sys.argv[2]), image=True)
