"""工作台独立服务选版。只校验本地受信主线及发布输入，不连接服务器。"""

import json
import os
from pathlib import Path
import re
import subprocess
import sys

sys.path.insert(0, str(Path(__file__).resolve().parent))
import desk_service
from deploy_artifacts import DESK_PRIVATE
from plan_desk_release import MAIN, REVISION, changed, git

CONTROL = (
    ".github/workflows/desk-ops.yml", ".github/workflows/desk-service.yml",
    ".github/scripts/plan_desk_release.py", ".github/scripts/plan_desk_service.py",
    ".github/scripts/desk_service.py",
)
WORKFLOWS = {"api": ".github/workflows/desk-api.yml", "reminders": ".github/workflows/reminders.yml"}
# 与工作台首切 scope 的专属实现一致。路由、端点声明和包入口同时被 platform 加载。
API_PRIVATE = {f"desk_api/{name}.py" for name in DESK_PRIVATE}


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


def shared_revision(service, target, lock, shared):
    """只从候选自己的锁选择祖先版本；无锁历史版本仍受原共享差异检查。"""
    if not git("ls-tree", target, "--", lock):
        return None
    spec = json.loads(git("show", target + ":" + lock))
    if (not isinstance(spec, dict) or set(spec) not in ({"base"}, {"base", "reader"})
            or not isinstance(spec["base"], str)
            or not REVISION.fullmatch(spec["base"])):
        raise ValueError("invalid_desk_source_lock")
    base = spec["base"]
    git("merge-base", "--is-ancestor", base, target)
    expected = inputs(service, base)[1]
    if "reader" in spec:
        # 网页合同先于独立配方进入主线。仅允许本服务在同一锁定提交增取这两个精确输入。
        if service != "api" or spec["reader"] != "read-v1":
            raise ValueError("invalid_desk_source_lock")
        expected.setdefault("apps/api/app/schemas/workspace_web.py", ["./app/schemas/"])
        expected.setdefault("apps/api/app/services/public_url.py", ["./app/services/"])
    # 私有配方不能借锁版引入其他共享输入或改写镜像路径。
    if expected != shared:
        raise ValueError("desk_shared_contract_changed")
    return base


def export_inputs(revision, private, base, shared, archive):
    """私有文件取目标版，共享文件和忽略规则取锁定版；缺少必要输入由 Git 拒绝。"""
    sources = set()
    for path, destinations in shared.items():
        if destinations or git("ls-tree", base, "--", path):
            sources.add(path)
    git("archive", "--format=tar", "--output=" + archive, revision, "--", *sorted(private))
    git("archive", "--format=tar", "--output=" + archive + ".shared", base, "--", *sorted(sources))


def initial(service, target, archive):
    """空槽首次接入使用与日常发布同一套源锁，不要求存在工作台服务的上一版。"""
    if service not in WORKFLOWS or not REVISION.fullmatch(target) or target != os.environ["GITHUB_SHA"]:
        raise ValueError("invalid_initial_desk_version")
    git("merge-base", "--is-ancestor", target, MAIN)
    private, shared = inputs(service, target)
    base = shared_revision(service, target, f"deploy/desk-{service}/source-lock.json", shared)
    if not base:
        raise ValueError("desk_source_lock_required")
    export_inputs(target, private, base, shared, archive)


def plan(service, action, target, expected, operator, archive=None):
    """批准指定输入或抛错；恢复、验收与调度权只使用保留的生产回执及当前操作器。"""
    if not desk_service.allowed(service, action):
        raise ValueError("invalid_desk_operation")
    if not all(REVISION.fullmatch(sha) for sha in (target, expected, operator)):
        raise ValueError("invalid_desk_revision")
    git("merge-base", "--is-ancestor", operator, MAIN)
    operators = (*CONTROL, WORKFLOWS[service], *desk_service.operator_files(service, action))
    if changed(operator, MAIN, operators):
        raise ValueError("desk_operator_changed")
    if action not in desk_service.BUILDS:
        return

    git("merge-base", "--is-ancestor", target, MAIN)
    git("merge-base", "--is-ancestor", expected, target)
    private, shared = inputs(service, target)
    before, contracts = inputs(service, expected)
    lock = f"deploy/desk-{service}/source-lock.json"
    base = shared_revision(service, target, lock, shared)
    if action == "prepare-extended" and not base:
        raise ValueError("desk_source_lock_required")
    watched = private | {lock}
    if not base:
        # 兼容历史候选，不接受通过删除锁来重新引入浮动依赖。
        legacy = {f"apps/api/desk_api/{name}.py" for name in ("shares", "share_policy", "research")}
        # 无锁历史版本中的三个实现仍由主站共同装配，不能重新解释为可单独交付。
        inherited = shared.keys() | (legacy & (before | private))
        if git("ls-tree", expected, "--", lock) or shared != contracts or changed(expected, target, inherited):
            raise ValueError("desk_shared_contract_changed")
        watched.update(inherited)
    if not changed(expected, target, before | private | {lock}):
        raise ValueError("desk_service_unchanged")
    if changed(target, MAIN, watched):
        raise ValueError("desk_service_superseded")
    if archive:
        export_inputs(target, private, base or target, shared, archive)


if __name__ == "__main__":
    if len(sys.argv) not in (5, 6):
        raise SystemExit("invalid_desk_plan_arguments")
    try:
        if sys.argv[1] == "--initial" and len(sys.argv) == 5:
            initial(*sys.argv[2:])
        else:
            plan(*sys.argv[1:5], os.environ.get("GITHUB_SHA", ""), sys.argv[5] if len(sys.argv) == 6 else None)
    except ValueError as exc:
        code = str(exc)
        raise SystemExit(code if re.fullmatch("[a-z_]+", code) else "invalid_desk_spec") from None
    except (subprocess.SubprocessError, OSError):
        raise SystemExit("desk_history_unverified") from None
