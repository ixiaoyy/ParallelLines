"""只在两版的实际导入关系均能证明独占时，选择主 API 或通用任务单独发布。"""

import ast
import io
import os
from pathlib import Path
import re
import subprocess
import sys

ROOT = "apps/api/"
PACKAGES = ("app", "catalog_api", "community_api", "desk_api", "desk_reminders", "scripts")
ENTRIES = {"api": "app.main", "worker": "app.workers.background_jobs"}
# 这些入口也可能引用平台源码，不能将其共用实现当成某一个角色的私有文件。
OTHER = {
    "app.workers.community_content", "app.account_projection_queue",
    "catalog_api.runtime", "community_api.runtime", "desk_api.runtime", "desk_reminders.runtime",
    "scripts.publish_dongjing", "scripts.dongjing_daily",
}
# 只对现有业务入口、处理器及服务做推导。模型、迁移、池、镜像和未知目录走共同流程。
CANDIDATE = re.compile(r"apps/api/app/(?:main|(?:api|workers|services)/(?:\w+/)*\w+)\.py")


def _git(*args, data=None):
    """只读调用者已备妥的 Git 对象，缺失时不得在发布锁内隐式拉取。"""
    return subprocess.check_output(
        ["git", *args], input=data, stderr=subprocess.DEVNULL, timeout=25,
        env={**os.environ, "GIT_NO_LAZY_FETCH": "1", "GIT_NO_REPLACE_OBJECTS": "1"},
    )


def _sources(sha):
    """一次批量读取该提交的 Python 源文件；不检出、导入或执行目标代码。"""
    tree = _git("ls-tree", "-rlz", sha, "--", *(ROOT + name for name in PACKAGES))
    files = []
    size = 0
    for item in tree.split(b"\0"):
        if not item:
            continue
        meta, path = item.split(b"\t", 1)
        mode, kind, oid, length = meta.split()
        if mode not in (b"100644", b"100755") or kind != b"blob":
            raise ValueError("unsupported_backend_entry")
        if path.endswith(b".py"):
            files.append((path.decode(), oid))
            size += int(length)
    # 限制一次选版的解析开销；超出范围只影响单角色优化。
    if not files or len(files) > 2048 or size > 16 * 1024 * 1024:
        raise ValueError("backend_source_limit")
    raw = _git("cat-file", "--batch", data=b"".join(oid + b"\n" for _, oid in files))
    stream = io.BytesIO(raw)
    result = {}
    for path, oid in files:
        ident, kind, length = stream.readline().split()
        if ident != oid or kind != b"blob":
            raise ValueError("invalid_backend_blob")
        result[path] = stream.read(int(length))
        if stream.read(1) != b"\n":
            raise ValueError("incomplete_backend_blob")
    return result


def _imports(body, package, modules):
    """包含函数内导入、相对导入和别名；动态加载及无法确定的项目内路径不作独占证明。"""
    for node in ast.walk(ast.parse(body)):
        if isinstance(node, ast.Name) and node.id in {"__import__", "__builtins__", "exec", "eval"}:
            raise ValueError("dynamic_backend_code")
        if isinstance(node, (ast.FunctionDef, ast.AsyncFunctionDef)) and node.name == "__getattr__":
            raise ValueError("dynamic_backend_exports")
        if isinstance(node, ast.Attribute) and node.attr in {"import_module", "__import__", "exec_module"}:
            raise ValueError("dynamic_backend_import")
        if isinstance(node, ast.Import):
            names = [part.name for part in node.names]
        elif isinstance(node, ast.ImportFrom):
            base = node.module or ""
            if node.level:
                parts = package.split(".")
                if node.level > len(parts):
                    raise ValueError("invalid_relative_import")
                base = ".".join(parts[:len(parts) - node.level + 1] + ([base] if base else []))
            names = [base]
            for part in node.names:
                if part.name == "*":
                    raise ValueError("unknown_backend_exports")
                # from app.services import research_jobs 同时消费包初始化和相应子模块。
                child = base + "." + part.name
                if child in modules:
                    names.append(child)
                elif base in modules and not modules[base]:
                    raise ValueError("unresolved_namespace_import")
        else:
            continue
        for name in names:
            root = name.split(".", 1)[0]
            if root in {"importlib", "runpy", "pkgutil", "builtins", "zipimport"}:
                raise ValueError("dynamic_backend_import")
            if root in PACKAGES:
                if name not in modules:
                    raise ValueError("unresolved_backend_import")
                yield name


def _role(files, changes):
    """按固定启动入口遍历消费者，包初始化参与依赖；缺文件、未到达或有第二消费者均拒绝。"""
    if not changes <= files.keys():
        return None
    modules = {}
    for path in files:
        name = path.removeprefix(ROOT).removesuffix(".py").replace("/", ".")
        module = name.removesuffix(".__init__")
        if modules.get(module):
            return None
        modules[module] = path
        # services 等命名空间包没有 __init__.py，也必须能解析其子模块。
        while "." in module:
            module = module.rsplit(".", 1)[0]
            modules.setdefault(module, None)
    edges = {}

    def consumes(roots):
        """收集一组入口的可达变更；同一份模块在不同角色间只解析一次。"""
        pending, seen, found = set(roots), set(), set()
        while pending:
            name = pending.pop()
            if name in seen:
                continue
            seen.add(name)
            if "." in name:
                pending.add(name.rsplit(".", 1)[0])
            path = modules[name]
            if not path:
                continue
            if path in changes:
                found.add(path)
            if name not in edges:
                package = name if path.endswith("/__init__.py") else name.rpartition(".")[0]
                edges[name] = set(_imports(files[path], package, modules))
            pending.update(edges[name] - seen)
        return found

    if not all(modules.get(entry) for entry in ENTRIES.values()):
        return None
    hits = {role: consumes([entry]) for role, entry in ENTRIES.items()}
    owners = [role for role, found in hits.items() if found]
    if len(owners) != 1 or hits[owners[0]] != changes or consumes(OTHER & modules.keys()):
        return None
    return owners[0]


def select_role(before: str, target: str, changes: set[str]) -> str | None:
    """changes 为平台后端完整净差异；两端都需证明全部文件仍由同一角色独占。"""
    if not changes or before == target or not all(
        re.fullmatch("[0-9a-f]{40}", sha) for sha in (before, target)
    ):
        return None
    if any(not CANDIDATE.fullmatch(p) or p.endswith("/__init__.py") for p in changes):
        return None
    try:
        role = _role(_sources(before), changes)
        if role and role == _role(_sources(target), changes):
            return role
    except (OSError, subprocess.SubprocessError, ValueError, SyntaxError, RecursionError):
        # 例如宿主解释器不支持应用使用的语法时，继续走原共同发布及其完整校验。
        return None
    return None


if __name__ == "__main__":
    sys.path.insert(0, str(Path(__file__).resolve().parent))
    from deploy_artifacts import RELEASE_PATHS, revision

    before, target = map(revision, sys.argv[1:])
    paths = _git("diff", "--no-renames", "--no-ext-diff", "--no-textconv", "--name-only", "-z",
                 before, target, "--", *RELEASE_PATHS["backend"])
    print(select_role(before, target, set(paths.decode().split("\0")[:-1])) or "both")
