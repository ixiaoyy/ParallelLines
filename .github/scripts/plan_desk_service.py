"""工作台独立服务选版。只校验本地受信主线及发布输入，不连接服务器。"""

import os
from pathlib import Path
import re
import subprocess
import sys

sys.path.insert(0, str(Path(__file__).resolve().parent))
import desk_service
from plan_desk_release import MAIN, REVISION, changed, git

CONTROL = (
    ".github/workflows/desk-ops.yml", ".github/workflows/desk-service.yml",
    ".github/scripts/plan_desk_release.py", ".github/scripts/plan_desk_service.py",
    ".github/scripts/desk_service.py", "deploy/nginx/run-deploy-with-tls-lock.py",
)
WORKFLOWS = {"api": ".github/workflows/desk-api.yml", "reminders": ".github/workflows/reminders.yml"}
# 与工作台首切 scope 的专属实现一致。路由、端点声明和包入口同时被 platform 加载。
API_PRIVATE = {
    "desk_api/" + name + ".py"
    for name in ("access", "runtime", "runtime_config", "config", "weather", "todos", "devices", "identity")
}


def inputs(service, revision):
    """按该版 Dockerfile 的本地 COPY 计算私有与共享路径，不执行构建或目标提交的脚本。"""
    recipe = "apps/api/Dockerfile." + ("desk" if service == "api" else "reminders")
    private = {recipe}
    shared = {"apps/api/.dockerignore": [], recipe + ".dockerignore": []}
    source = git("show", revision + ":" + recipe).decode("utf-8").replace("\r\n", "\n")
    for line in source.replace(chr(92) + "\n", " ").splitlines():
        fields = line.split()
        if not fields or fields[0].startswith("#"):
            continue
        if fields[0].upper() == "ADD" or (
            fields[0].upper() == "RUN" and any(
                part.startswith("--mount=") and not part.startswith("--mount=type=cache,")
                for part in fields
            )
        ):
            raise ValueError("unsupported_desk_source")
        if fields[0].upper() != "COPY":
            continue
        # 依赖层构建自同一份清单与锁文件，它们本身也是共享 COPY 输入。
        if fields[1:] == ["--from=dependencies", "/app/.venv", "/app/.venv"]:
            continue
        if len(fields) < 3:
            raise ValueError("invalid_desk_copy")
        for path in fields[1:-1]:
            if not re.fullmatch(r"[\w.-]+(?:/[\w.-]+)*/?", path, re.ASCII) or (
                path.startswith("-") or set(path.split("/")) & {".", ".."}
            ):
                raise ValueError("unsupported_desk_copy")
            # 公用任务、模型与热榜实现仍被其他角色消费；天气索引仅由工作台读取。
            if service == "api":
                own = path in API_PRIVATE or path == "app/weather_data/"
            else:
                own = bool(re.fullmatch(r"desk_reminders/[a-zA-Z0-9_]+[.]py", path))
            source_path = "apps/api/" + path
            if own:
                private.add(source_path)
            else:
                # 即使共享源文件没变，也不能增删共享目录或把它改投到新的镜像路径。
                shared.setdefault(source_path, []).append(fields[-1])
    return private, shared


def export_inputs(revision, private, shared, archive):
    """只交付已核定的 COPY 输入；不存在的可选忽略文件不交给 git archive。"""
    sources = set(private)
    for path, destinations in shared.items():
        if destinations or git("ls-tree", revision, "--", path):
            sources.add(path)
    git("archive", "--format=tar", "--output=" + archive, revision, "--", *sorted(sources))


def plan(service, action, target, expected, operator, archive=None):
    """批准指定输入或抛错；恢复、验收与调度权只使用保留的生产回执及当前操作器。"""
    if service not in WORKFLOWS or not (
        action in desk_service.COMMON or service == "reminders" and action in desk_service.CONTROL
    ):
        raise ValueError("invalid_desk_operation")
    if not all(REVISION.fullmatch(sha) for sha in (target, expected, operator)):
        raise ValueError("invalid_desk_revision")
    git("merge-base", "--is-ancestor", operator, MAIN)
    operators = (*CONTROL, WORKFLOWS[service], *desk_service.operator_files(service))
    if changed(operator, MAIN, operators):
        raise ValueError("desk_operator_changed")
    if action != "publish":
        return

    git("merge-base", "--is-ancestor", target, MAIN)
    git("merge-base", "--is-ancestor", expected, target)
    private, shared = inputs(service, target)
    before, contracts = inputs(service, expected)
    if shared != contracts or changed(expected, target, shared):
        raise ValueError("desk_shared_contract_changed")
    if not changed(expected, target, before | private):
        raise ValueError("desk_service_unchanged")
    if changed(target, MAIN, private | shared.keys()):
        raise ValueError("desk_service_superseded")
    if archive:
        export_inputs(target, private, shared, archive)


if __name__ == "__main__":
    if len(sys.argv) not in (5, 6):
        raise SystemExit("invalid_desk_plan_arguments")
    try:
        plan(*sys.argv[1:5], os.environ.get("GITHUB_SHA", ""), sys.argv[5] if len(sys.argv) == 6 else None)
    except ValueError as exc:
        code = str(exc)
        raise SystemExit(code if re.fullmatch("[a-z_]+", code) else "invalid_desk_spec") from None
    except (subprocess.SubprocessError, OSError):
        raise SystemExit("desk_history_unverified") from None
