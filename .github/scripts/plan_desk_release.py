"""Plan a Desk release from its verified live revision, not from the latest push diff."""

import os
import re
import subprocess
import sys

REVISION = re.compile(r"[0-9a-f]{40}")
DESK_INPUTS = (
    "apps/desk/", ".dockerignore", "apps/web/public/favicon.png",
    "apps/web/public/apple-touch-icon.png", "apps/web/public/app-icon-192.png",
    "apps/web/public/logo-lines-mark.png",
)
DESK_CONTROL = (
    ".github/workflows/desk-ops.yml", ".github/scripts/plan_desk_release.py",
    ".github/scripts/read_desk_release.sh", ".github/scripts/desk_switch.sh",
    "deploy/nginx/run-deploy-with-tls-lock.py", "docker-compose.desk.yml",
    "deploy/nginx/desk-main.conf", "docker-compose.desk-root.yml",
    "deploy/nginx/desk-root-switch.conf",
)
MAIN = "refs/remotes/origin/main"


def git(*args):
    """读取有超时的本地 Git 结果；缺历史或分叉时不允许当作无需发布。"""
    return subprocess.run(["git", *args], capture_output=True, timeout=45, check=True).stdout


def changed(before, after, paths):
    """按完整输入检查增删改，跨目录移动必须同时比较移入和移出侧。"""
    return bool(git("diff", "--no-renames", "--no-ext-diff", "--no-textconv",
                    "--name-only", before, after, "--", *paths))


def check_operator(revision):
    """运行中的发布或恢复规则过期时要求重新派发，不执行后续提交的脚本。"""
    if not REVISION.fullmatch(revision):
        raise ValueError("invalid workflow revision")
    git("merge-base", "--is-ancestor", revision, MAIN)
    if changed(revision, MAIN, DESK_CONTROL):
        raise ValueError("Desk release rules changed; dispatch from current main")


def needs_deploy(target, live, automatic):
    """用线上版本决定累计差异；后续非工作台提交不能取代已触发的发布。"""
    if not REVISION.fullmatch(target):
        raise ValueError("invalid target revision")
    git("merge-base", "--is-ancestor", target, MAIN)
    if not automatic:
        return True
    if live == "disabled":
        return False
    # 只在更新的工作台输入会触发另一次发布时让位。
    if changed(target, MAIN, DESK_INPUTS):
        return False
    pending = live.startswith("pending:")
    if pending:
        _, live, running = live.split(":")
        if running != "none":
            if not REVISION.fullmatch(running):
                raise ValueError("invalid interrupted Desk revision")
            git("merge-base", "--is-ancestor", running, target)
    if not REVISION.fullmatch(live):
        raise ValueError("invalid live Desk revision")
    git("merge-base", "--is-ancestor", live, target)
    return pending or changed(live, target, DESK_INPUTS)


if __name__ == "__main__":
    target, live, automatic = sys.argv[1:]
    if automatic not in {"true", "false"}:
        raise SystemExit("invalid automatic mode")
    try:
        check_operator(os.environ.get("GITHUB_SHA", target))
        needed = needs_deploy(target, live, automatic == "true")
    except (ValueError, subprocess.CalledProcessError, subprocess.TimeoutExpired, OSError):
        raise SystemExit("Desk release scope could not be verified") from None
    print(f"needed={str(needed).lower()}")
