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


def is_current(target: str, head: str) -> bool:
    """仅当主干未前进，或差异全部属于独立游戏时，保留原主站、Desk 和主机任务候选。"""
    require_ancestor(target, head)
    if target == head:
        return True
    # 与 ci.yml 的 push 排除范围一致。跨目录改名按删除和新增分别比较，不遗漏非游戏侧。
    paths = subprocess.check_output(
        ["git", "diff", "--name-only", "--no-renames", "--no-ext-diff", "--no-textconv",
         "--ignore-submodules=none", "-z", target, head, "--"],
        timeout=45,
    ).split(b"\0")
    return len(paths) > 1 and paths[-1] == b"" and all(
        path.startswith(b"apps/games/") for path in paths[:-1]
    )


if __name__ == "__main__":
    print("current" if is_current(*sys.argv[1:]) else "superseded")
