"""管理中心仅核对自身输入、在用版本和安装配方，日常换版不等待其他项目。"""

import argparse
import json
from pathlib import Path
import subprocess

from deploy_artifacts import admin_recipes, changed_since_release, revision


def build_required(before: str, target: str) -> bool:
    """只有后台输入变更才自动构建；无法识别推送前像时不复用历史制品。"""
    revision(target)
    if not before or before == "0" * 40:
        return True
    found = subprocess.run(
        ["git", "cat-file", "-e", revision(before) + "^{commit}"], capture_output=True, timeout=15,
    )
    return found.returncode != 0 or changed_since_release("admin", before, target)


def release_input(state: dict, target: str, expected: str, latest: str) -> str:
    """返回已核实的在用版本或明确的跳过原因；手动发布不接受过期前像。"""
    revision(target)
    revision(latest)
    base = state["admin_revision"]
    redirects = state["admin_redirects"]
    if type(redirects) is not bool or (redirects and not base):
        raise ValueError("admin_registration_invalid")
    if expected and revision(expected) != base:
        raise ValueError("admin_baseline_changed")
    if base is None:
        return "disabled"
    revision(base)
    if admin_recipes(Path.cwd(), redirects) != state["admin_recipes"]:
        raise ValueError("admin_recipe_update_requires_approval")
    # 不执行后续提交中的代码。只有不触及后台输入的推送才可越过当前候选。
    subprocess.run(["git", "merge-base", "--is-ancestor", target, latest], check=True, timeout=30)
    if changed_since_release("admin", target, latest):
        if expected:
            raise ValueError("admin_target_superseded")
        return "superseded"
    if not changed_since_release("admin", base, target):
        return "unchanged"
    subprocess.run(["git", "merge-base", "--is-ancestor", base, target], check=True, timeout=30)
    return base


if __name__ == "__main__":
    parser = argparse.ArgumentParser()
    parser.add_argument("--target", required=True)
    parser.add_argument("--before", default="")
    parser.add_argument("--expected", default="")
    parser.add_argument("--latest")
    parser.add_argument("--state", type=Path)
    args = parser.parse_args()
    if args.state:
        print(release_input(
            json.loads(args.state.read_bytes()), args.target, args.expected, args.latest,
        ))
    else:
        print("build=" + str(build_required(args.before, args.target)).lower())
