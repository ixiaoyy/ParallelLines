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
PACKAGES = ("app", "community_api", "catalog_api", "desk_api")
CONTROL = ("deploy/project-api/release.py", "deploy/project-api/context.py",
           ".github/workflows/project-api.yml", ".github/scripts/frontend_images.py",
           ".github/scripts/deploy_artifacts.py")
RUNTIME = ("Dockerfile", "project_service.py", "session.py")


def git(*args: str, data: bytes | None = None) -> bytes:
    """所有 Git 读取均受时限约束，缺提交立即停止。"""
    return subprocess.check_output(["git", *args], cwd=ROOT, input=data, timeout=45)


def pinned(base: str, *, runtime: bool = False) -> dict[str, bytes]:
    """从各自锁定的祖先提交读取业务依赖或运行时，禁止链接、未合入提交及任意宿主路径。"""
    if not isinstance(base, str) or not re.fullmatch("[a-f0-9]{40}", base):
        raise ValueError("invalid_project_base")
    git("merge-base", "--is-ancestor", base, "HEAD")
    folder = "apps/project-api/v1/" if runtime else "apps/api/"
    selected = RUNTIME if runtime else (*PACKAGES, "pyproject.toml", "uv.lock")
    entries = git("ls-tree", "-rzl", base, "--", *(folder + name for name in selected))
    files = {}
    for line in entries.split(b"\0")[:-1]:
        meta, name = line.split(b"\t", 1)
        path = name.decode().removeprefix(folder)
        if not runtime and not path.endswith(".py") and path not in (
            "pyproject.toml", "uv.lock", "app/services/workspace_ai_lexicon.json"
        ):
            continue
        mode, kind, oid, size = meta.split()
        if kind != b"blob" or mode not in (b"100644", b"100755"):
            raise ValueError("unexpected_project_input")
        files[path] = oid, int(size)
    if runtime and set(files) != set(RUNTIME):
        raise ValueError("invalid_runtime_inputs")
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
    from policy import PROJECTS, limit_sources

    if project not in PROJECTS:
        raise ValueError("unknown_project")
    root = ROOT / "apps/project-api" / project
    lock = json.loads((root / "source-lock.json").read_bytes())
    if lock["runtime"] != "v1":
        raise ValueError("unsupported_project_runtime")
    runtime = pinned(lock["runtime_revision"], runtime=True)
    sources = pinned(lock["base"])
    for path in root.rglob("*.py"):
        if not path.resolve().is_relative_to(root) or path.is_symlink():
            raise ValueError("unsafe_project_source")
        sources[path.relative_to(root).as_posix()] = path.read_bytes()
    sources["app/db/session.py"] = runtime["session.py"]
    sources["project_service.py"] = runtime["project_service.py"]
    limit_sources(project, sources)
    result = {name: sources[name] for name in ("pyproject.toml", "uv.lock")}
    result.update({"Dockerfile": runtime["Dockerfile"],
                   "source/project-name": project.encode("ascii")})
    if project == "community":
        # 独立入口只能交给含私有空间路由的版本。旧镜像不补标签，可在交还后按原协议恢复。
        if b"router.include_router(space.entry_router," not in sources["project_routes.py"]:
            raise ValueError("private_space_route_missing")
        result["Dockerfile"] += b"\nLABEL io.parallellines.entry-space=v1\n"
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
    sys.path.insert(0, str(ROOT / ".github/scripts"))
    from frontend_images import PROJECT_APIS

    if f"parallellines-project-{project}" not in PROJECT_APIS or not all(
        re.fullmatch("[a-f0-9]{40}", s) for s in (sha, latest)
    ):
        raise ValueError("invalid_version")
    git("merge-base", "--is-ancestor", sha, latest)
    # 仅生成新镜像需要依赖构建策略；历史镜像回退不能因他项开户或说明文件变化失效。
    paths = (*CONTROL, "deploy/project-api/policy.py", f"apps/project-api/{project}/") if publish else CONTROL
    git("diff", "--quiet", "--no-renames", sha, latest, "--", *paths)


if __name__ == "__main__":
    parser = argparse.ArgumentParser()
    parser.add_argument("project")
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
