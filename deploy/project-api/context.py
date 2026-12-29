"""从本项目源码和固定公共版本解析 Python 依赖。只做静态分析，不导入或执行被选源码。"""

import argparse
import ast
import json
from pathlib import Path
import re
import subprocess
import sys

ROOT = Path(__file__).resolve().parents[2]
sys.path.insert(0, str(Path(__file__).resolve().parent))
from policy import PROJECTS, limit_sources
PACKAGES = ("app", "community_api", "catalog_api", "desk_api")
CONTROL = ("deploy/project-api/", ".github/workflows/project-api.yml", ".github/scripts/frontend_images.py",
           ".github/scripts/deploy_artifacts.py", "apps/project-api/v1/")


def git(*args: str, data: bytes | None = None) -> bytes:
    """所有 Git 读取均受时限约束，缺提交立即停止。"""
    return subprocess.check_output(["git", *args], cwd=ROOT, input=data, timeout=45)


def pinned(base: str) -> dict[str, bytes]:
    """一次取得已批准提交中的显式包，禁止 env、任意宿主路径、迁移、测试或链接进入制品。"""
    if not re.fullmatch("[a-f0-9]{40}", base):
        raise ValueError("invalid_project_base")
    folder = "apps/api/"
    entries = git("ls-tree", "-rzl", base, "--", *(folder + name for name in
                  (*PACKAGES, "pyproject.toml", "uv.lock")))
    files = {}
    for line in entries.split(b"\0")[:-1]:
        meta, name = line.split(b"\t", 1)
        path = name.decode().removeprefix(folder)
        if not path.endswith(".py") and path not in ("pyproject.toml", "uv.lock", "app/services/workspace_ai_lexicon.json"):
            continue
        mode, kind, oid, size = meta.split()
        if kind != b"blob" or mode not in (b"100644", b"100755"):
            raise ValueError("unexpected_project_input")
        files[path] = oid, int(size)
    if sum(size for _, size in files.values()) > 64 * 1024**2:
        raise ValueError("source_budget")
    raw = git("cat-file", "--batch", data=b"".join(oid + b"\n" for oid, _ in files.values()))
    result = {}
    offset = 0
    for name, (oid, size) in files.items():
        start = raw.index(b"\n", offset) + 1
        if raw[offset:start].split() != [oid, b"blob", str(size).encode()]:
            raise ValueError("unexpected_object")
        result[name] = raw[start:start + size]
        offset = start + size + 1
    if offset != len(raw):
        raise ValueError("unexpected_source_length")
    return result


def imports(code: bytes, path: str):
    """包括函数内部按需导入和包初始化；只选择镜像内的业务模块。"""
    for node in ast.walk(ast.parse(code, filename=path)):
        if isinstance(node, ast.Import):
            for alias in node.names:
                yield alias.name
        if isinstance(node, ast.ImportFrom):
            if node.level:
                raise ValueError("relative_project_import:" + path)
            yield node.module
            for alias in node.names:
                yield node.module + "." + alias.name


def collect(project: str) -> dict[str, bytes]:
    """同名文件以本项目为准，不从其他项目当前分支补齐。只打包可达依赖及固定资源。"""
    if project not in PROJECTS:
        raise ValueError("unknown_project")
    root = ROOT / "apps/project-api" / project
    lock = json.loads((root / "source-lock.json").read_bytes())
    if lock["runtime"] != "v1":
        raise ValueError("unsupported_project_runtime")
    runtime = root.parent / "v1"
    sources = pinned(lock["base"])
    for path in root.rglob("*.py"):
        if not path.resolve().is_relative_to(root) or path.is_symlink():
            raise ValueError("unsafe_project_source")
        sources[path.relative_to(root).as_posix()] = path.read_bytes()
    sources["app/db/session.py"] = (runtime / "session.py").read_bytes()
    sources["project_service.py"] = (runtime / "project_service.py").read_bytes()
    limit_sources(project, sources)
    result = {name: sources[name] for name in ("pyproject.toml", "uv.lock")}
    result.update({"Dockerfile": (runtime / "Dockerfile").read_bytes(),
                   "source/project-name": project.encode("ascii")})
    queue = {"project_service.py", "project_routes.py"}
    while queue:
        path = queue.pop()
        if "source/" + path in result:
            continue
        if path in {"app/main.py", "app/api/v1/router.py", "app/workers/background_jobs.py"}:
            raise ValueError("combined_entry_forbidden:" + path)
        result["source/" + path] = sources[path]
        for name in imports(sources[path], path):
            parts = name.split(".")
            if parts[0] not in PACKAGES:
                continue
            for level in range(1, len(parts) + 1):
                key = "/".join(parts[:level])
                for candidate in (key + "/__init__.py", key + ".py"):
                    if candidate in sources:
                        queue.add(candidate)
    if "source/app/services/workspace_ai_policy.py" in result:
        name = "app/services/workspace_ai_lexicon.json"
        result["source/" + name] = sources[name]
    return result


def current(project: str, sha: str, latest: str, publish: bool):
    """新版本只按同项目输入判旧，回退不依赖旧 Git 树；后续提交不作为可执行操作器。"""
    if project not in PROJECTS or not all(re.fullmatch("[a-f0-9]{40}", s) for s in (sha, latest)):
        raise ValueError("invalid_version")
    git("merge-base", "--is-ancestor", sha, latest)
    paths = (*CONTROL, f"apps/project-api/{project}/") if publish else CONTROL
    git("diff", "--quiet", "--no-renames", sha, latest, "--", *paths)


if __name__ == "__main__":
    parser = argparse.ArgumentParser()
    parser.add_argument("project", choices=PROJECTS)
    parser.add_argument("--output", type=Path)
    parser.add_argument("--latest")
    parser.add_argument("--publish", action="store_true")
    args = parser.parse_args()
    if args.latest:
        current(args.project, git("rev-parse", "HEAD").decode().strip(), args.latest, args.publish)
    else:
        files = collect(args.project)
        if args.output:
            args.output.mkdir()
            for name, content in files.items():
                target = args.output / name
                target.parent.mkdir(parents=True, exist_ok=True)
                with target.open("xb") as stream:
                    stream.write(content)
        print(f"project={args.project} inputs={len(files)}")
