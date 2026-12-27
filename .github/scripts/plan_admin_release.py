"""管理中心按独立输入构建；交付前仅等待与该版本有关的 API 和 Compose 回执。"""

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


def readiness(state: dict, target: str, expected: str, latest: str, platform: dict | None) -> str:
    """累计比较在用后台到目标的依赖，缺失或尚未到位的依赖只允许等待，不授权发布。"""
    base = release_input(state, target, expected, latest)
    if base in {"disabled", "superseded", "unchanged"}:
        return base
    # 与主站实际交付范围一致；CI 脚本和测试变动不能让后台等待不存在的后端发布。
    for component in ("backend", "compose"):
        if not changed_since_release(component, base, target):
            continue
        if platform is None:
            return "pending"
        live = platform["revisions"][component]
        if live is None or changed_since_release(component, revision(live), target):
            return "pending"
    return base


if __name__ == "__main__":
    parser = argparse.ArgumentParser()
    parser.add_argument("--target", required=True)
    parser.add_argument("--before", default="")
    parser.add_argument("--expected", default="")
    parser.add_argument("--latest")
    parser.add_argument("--state", type=Path)
    parser.add_argument("--platform", type=Path)
    args = parser.parse_args()
    if args.state:
        print(readiness(
            json.loads(args.state.read_bytes()), args.target, args.expected, args.latest,
            json.loads(args.platform.read_bytes()) if args.platform else None,
        ))
    else:
        print("build=" + str(build_required(args.before, args.target)).lower())
