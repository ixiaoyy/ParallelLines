"""按提交两端识别首次交接、纯工作台服务更新和常规主站更新。"""

import re
import subprocess
import sys

SERVICE = {
    "apps/api/Dockerfile.desk",
    *("apps/api/desk_api/" + name + ".py" for name in (
        "access", "runtime", "runtime_config", "config", "weather", "todos", "devices", "identity")),
}
FIRST = {
    ".github/ops-domains.json", ".github/workflows/ci.yml", ".github/workflows/desk-api.yml",
    ".github/workflows/deploy.yml", ".github/scripts/select_compose_files.sh",
    ".github/scripts/release_preflight.py", ".github/scripts/deploy_artifacts.py",
    ".github/scripts/frontend_images.py", "apps/api/Dockerfile", "apps/api/app/api/workspace_contract.py",
    *("apps/api/app/api/v1/" + name + ".py" for name in (
        "router", "workspace", "workspace_todos", "workspace_research", "workspace_mini_share")),
    *("apps/api/app/services/" + name + ".py" for name in (
        "workspace", "workspace_todos", "workspace_weather", "todo_channels")),
}
CONTROL = "deploy/desk-api/handoff_desk.py"


def mode(changes, initial):
    """新增操作器与路由迁移必须同批，拒绝混入其他站点、共享模型或迁移。"""
    if changes and changes <= SERVICE:
        return "service"
    if not initial:
        # 已恢复的交接重试只允许修正本服务的操作器，不接受业务变更或普通平台更新。
        if changes and all(p.startswith("deploy/desk-api/") or p == ".github/workflows/desk-api.yml"
                           for p in changes):
            return "handoff"
        return "platform"
    if not {CONTROL, "apps/api/app/api/v1/router.py", "apps/api/Dockerfile.desk"} <= changes:
        raise ValueError("incomplete_desk_activation")
    extra = [p for p in changes - FIRST - SERVICE if not p.startswith((
        "deploy/desk-api/", "apps/api/desk_api/", "apps/api/tests/test_workspace",
        "apps/api/tests/test_research_delivery.py"))]
    if extra:
        raise ValueError("mixed_desk_activation")
    return "handoff"


if __name__ == "__main__":
    before, after = sys.argv[1:]
    if before != "HEAD" and not re.fullmatch("[a-f0-9]{40}", before) or not re.fullmatch("[a-f0-9]{40}", after):
        raise SystemExit("invalid_desk_revision")
    files = subprocess.check_output(
        ["git", "diff", "--name-only", "-z", "--no-renames", before, after, "--"],
        timeout=25,
    ).decode("utf-8", errors="surrogateescape").split(chr(0))
    initial = subprocess.run(["git", "cat-file", "-e", before + ":" + CONTROL],
                             stderr=subprocess.DEVNULL, timeout=10).returncode != 0
    print(mode(set(files[:-1]), initial))
