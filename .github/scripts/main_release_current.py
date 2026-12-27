"""只读核对已验证的主站候选是否被新的主干变更取代，不检出或执行后续代码。"""

import re
import subprocess
import sys


def require_ancestor(target: str, head: str) -> None:
    """要求两个完整提交号且候选在主干历史中；缺提交、分叉或核对超时均阻止发布。"""
    if not all(re.fullmatch(r"[0-9a-f]{40}", sha) for sha in (target, head)):
        raise ValueError("invalid release revision")
    subprocess.run(
        ["git", "merge-base", "--is-ancestor", target, head], check=True, timeout=45,
    )


def browser_paths(target: str, app: str) -> list[str]:
    """从本次候选读取独立站输入，不执行后来提交中的脚本或配置。"""
    workflows = {
        "catalog": "catalog-site", "local-tools": "local-tools", "dongjing": "dongjing",
        "parallel-life": "parallel-life", "wish-star": "wish-star", "afei": "afei",
        "forum": "forum-site", "christmas-tree": "christmas-tree", "legacy-tree": "legacy-tree",
    }
    workflow = workflows[app]
    text = subprocess.check_output(
        ["git", "show", f"{target}:.github/workflows/{workflow}.yml"],
        encoding="utf-8", timeout=30,
    )
    block = text.split("\n    paths: &inputs\n", 1)[1].split("\n  pull_request:", 1)[0]
    paths = []
    for line in block.splitlines():
        match = re.fullmatch(r"      - '([a-zA-Z0-9_./*-]+)'", line)
        if not match:
            raise ValueError("invalid browser workflow input")
        paths.append(match[1])
    if not paths:
        raise ValueError("empty browser workflow inputs")
    return paths


def unchanged(target: str, head: str, paths: list[str]) -> bool:
    """比较完整输入，不能把无法核对版本当作没有变更。"""
    result = subprocess.run([
        "git", "diff", "--quiet", "--no-ext-diff", "--no-textconv", "--no-renames",
        target, head, "--", *[":(glob)" + path for path in paths],
    ], timeout=45)
    if result.returncode not in (0, 1):
        result.check_returncode()
    return result.returncode == 0


def browser_current(target: str, head: str, app: str) -> bool:
    """源码、工作流、发布规则均可使前序候选过期。"""
    return unchanged(target, head, browser_paths(target, app))


def publish_needed(before: str, target: str, app: str) -> bool:
    """只改交付脚本会验证制品，但不自动替换没有业务或构建源变更的在用版本。"""
    require_ancestor(before, target)
    inputs = [p for p in browser_paths(target, app) if p.startswith("apps/")]
    source = f"apps/tree-sites/{app}" if app in ("christmas-tree", "legacy-tree") else f"apps/{app}"
    if source + "/**" not in inputs:
        raise ValueError("missing application source")
    return not unchanged(before, target, inputs)


def is_current(target: str, head: str, app: str | None = None) -> bool:
    """仅在主干未前进，或差异全部属于独立交付范围时保留主站和主机任务候选。"""
    require_ancestor(target, head)
    if target == head:
        return True
    if app:
        return browser_current(target, head, app)
    # 与候选 CI 使用同一份排除表。仅读取普通路径和目录前缀，不解释后续提交的配置。
    ci = subprocess.check_output(
        ["git", "show", f"{target}:.github/workflows/ci.yml"], encoding="utf-8", timeout=30,
    )
    ignores = ci.split("\n    paths-ignore:\n", 1)[1].split("\n\nconcurrency:", 1)[0]
    prefixes, files = [], set()
    for line in ignores.splitlines():
        match = re.fullmatch(r"      - '([a-zA-Z0-9_./-]+)(/\*\*)?'", line)
        if not match:
            raise ValueError("unsupported main CI path filter")
        if match[2]:
            prefixes.append((match[1] + "/").encode())
        else:
            files.add(match[1].encode())
    # 跨目录改名按删除和新增分别比较，不遗漏主站侧。
    paths = subprocess.check_output(
        ["git", "diff", "--name-only", "--no-renames", "--no-ext-diff", "--no-textconv",
         "--ignore-submodules=none", "-z", target, head, "--"],
        timeout=45,
    ).split(b"\0")
    return len(paths) > 1 and paths[-1] == b"" and all(
        path.startswith(tuple(prefixes)) or path in files for path in paths[:-1]
    )


if __name__ == "__main__":
    if sys.argv[1] == "--publish-needed":
        print("publish" if publish_needed(*sys.argv[2:]) else "validate")
    else:
        print("current" if is_current(*sys.argv[1:]) else "superseded")
