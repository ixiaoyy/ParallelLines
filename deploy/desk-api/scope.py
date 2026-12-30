"""按提交两端识别首次交接、纯工作台服务更新和常规主站更新。"""

import re
import subprocess
import sys

SERVICE = {
    "apps/api/Dockerfile.desk",
    *("apps/api/desk_api/" + name + ".py" for name in (
        "access", "ai", "ai_todo", "runtime", "runtime_config", "config", "weather", "todos", "devices", "identity",
        "shares", "share_policy", "research", "web_material", "web_document")),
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
PROJECT_RELEASE = {
    ".github/ops-domains.json", ".github/workflows/ci.yml", ".github/workflows/desk-ops.yml",
    ".github/workflows/desk-api.yml", ".github/workflows/reminders.yml",
    ".github/workflows/desk-service.yml", ".github/scripts/desk_service.py",
    ".github/scripts/plan_desk_service.py", ".github/scripts/test_plan_desk_service.py",
    ".github/scripts/deploy_artifacts.py",
}


def mode(changes, initial):
    """新增操作器与路由迁移必须同批，拒绝混入其他站点、共享模型或迁移。"""
    if changes and all(p in SERVICE or p.startswith("apps/api/app/weather_data/") for p in changes):
        return "service"
    if not initial:
        # 已恢复的交接重试只允许修正本服务的操作器，不接受业务变更或普通平台更新。
        if changes and all(p.startswith("deploy/desk-api/") or p == ".github/workflows/desk-api.yml"
                           for p in changes):
            return "handoff"
        # 仅安装项目发布入口时，不能因同步调整累计补发清单而顺带发布已运行的主站。
        if ".github/workflows/desk-service.yml" in changes and all(
            p in PROJECT_RELEASE or p.startswith(("deploy/desk-api/", "deploy/desk-reminders/"))
            for p in changes
        ):
            return "project"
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
