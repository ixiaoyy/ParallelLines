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
    """按候选的项目目录和锁文件确定输入，不执行后来提交中的脚本。"""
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
    # 禁止将工作流文件或外部源码树重新登记为自动发布输入。
    owned = {f"apps/{app}/**"}
    if app == "legacy-tree":
        owned = {"apps/tree-sites/legacy-tree/**", "apps/tree-sites/legacy-analytics.html"}
    elif app == "christmas-tree":
        owned = {"apps/tree-sites/christmas-tree/**", "apps/wish-tree/**"}
    if set(paths) != owned:
        raise ValueError("invalid browser project scope")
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
    """仅本项目源码、配置或锁定版本变化才淘汰候选。"""
    return unchanged(target, head, browser_paths(target, app))


def publish_needed(before: str, target: str, app: str) -> bool:
    """在安装和构建前确认本项目有实际变化，与切换前的版本判定共用边界。"""
    require_ancestor(before, target)
    return not unchanged(before, target, browser_paths(target, app))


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
