"""主站只读发布预检。预览生产配置，不改发布记录，不输出容器环境。"""

import argparse
import ast
import io
import json
import os
from pathlib import Path
import re
import runpy
import subprocess
import sys
import time
from contextlib import redirect_stdout

ROOT = Path("/opt/parallellines")
OVERLAY = "deploy/docker-compose.worker-isolation.yml"
PRIVATE = ("AFEI_MODEL_PREVIEW_LUNA_TOKEN", "AFEI_ROOM_LUNA_ENABLED")
SCRIPT = ".github/scripts/release_preflight.py"
SHA = re.compile(r"[0-9a-f]{40}")
VERSION = re.compile(r"[A-Za-z0-9_-]{1,128}")


def run(*args, data=None, seconds=20):
    """固定参数执行只读命令；Docker 和 SSH 的原始配置或错误不回传给日志。"""
    return subprocess.check_output(
        args, input=data, stderr=subprocess.DEVNULL, timeout=seconds, encoding="utf-8"
    ).strip()


def migration_chain(target):
    """静态解析目标提交唯一线性迁移链，不执行迁移文件或读取开发环境。"""
    if not SHA.fullmatch(target):
        raise ValueError("invalid_target")
    folder = "apps/api/alembic/versions/"
    paths = run("git", "ls-tree", "-r", "--name-only", target, "--", folder).splitlines()
    files = [p for p in paths if p.endswith(".py") and not p.endswith("/__init__.py")]
    # 一次读取 Git 对象，避免在发布锁内逐个拉起几百次 Git。
    blobs = subprocess.check_output(
        ["git", "cat-file", "--batch"], timeout=25, stderr=subprocess.DEVNULL,
        input="".join(f"{target}:{path}\n" for path in files).encode()
    )
    stream = io.BytesIO(blobs)
    parents = {}
    for _ in files:
        _, kind, length = stream.readline().split()
        if kind != b"blob":
            raise ValueError("migration_source_missing")
        body = stream.read(int(length))
        if stream.read(1) != b"\n":
            raise ValueError("migration_source_invalid")
        fields = {}
        for stmt in ast.parse(body).body:
            if isinstance(stmt, ast.AnnAssign):
                key = stmt.target
            elif isinstance(stmt, ast.Assign):
                key = stmt.targets[0]
            else:
                continue
            if isinstance(key, ast.Name) and key.id in ("revision", "down_revision"):
                fields[key.id] = ast.literal_eval(stmt.value)
        rev, parent = fields["revision"], fields["down_revision"]
        if not VERSION.fullmatch(rev) or rev in parents or (
            parent is not None and not VERSION.fullmatch(parent)
        ):
            raise ValueError("migration_identity_invalid")
        parents[rev] = parent
    heads = set(parents) - set(parents.values())
    if len(heads) != 1:
        raise ValueError("migration_head_ambiguous")
    chain = []
    cursor = heads.pop()
    while cursor:
        if cursor not in parents:
            raise ValueError("migration_parent_missing")
        chain.append(cursor)
        cursor = parents.pop(cursor)
    if parents:
        raise ValueError("migration_disconnected")
    return list(reversed(chain))


def runtime_env(entries):
    """Docker 用无等号的名称表示取消继承；KEY= 仍是存在的变量，不能按移除处理。"""
    result = {}
    for item in entries:
        name, assigned, value = item.partition("=")
        if not name:
            raise ValueError("invalid_env_name")
        if assigned:
            result[name] = value
        else:
            result.pop(name, None)
    return result


def check_env(actual, desired, defaults):
    """在主机内比较两服务环境，只返回服务和问题类别，不记录值或其他变量名。"""
    issues = []
    for role in ("api", "worker"):
        plan = defaults[role].copy()
        for key, val in desired[role]["environment"].items():
            if val is None:
                plan.pop(key, None)
            else:
                plan[key] = val
        if role == "worker":
            if any(key in plan for key in PRIVATE):
                issues.append("worker_would_inherit_api_settings")
            if any(key in actual[role] for key in PRIVATE):
                issues.append("worker_has_api_settings")
        if actual[role] != plan:
            issues.append(role + "_environment_change")
    return issues


def compose_args():
    """使用生产正在使用的选择器，不手拼启用中的工作台、网关、AI 等覆盖。"""
    raw = run("sh", "-ec",
              'COMPOSE="docker compose"; . .github/scripts/select_compose_files.sh; '
              'printf "%s" "$COMPOSE_FILES"', seconds=45)
    return ["docker", "compose", *raw.split()]


def check_backend(live, compose, policy=None):
    """在当前配置链末端预演候选隔离文件。只在首次引入隔离时允许原 worker 配置摘要变化。"""
    if policy:
        compose = [*compose, "-f", "-"]
    services = json.loads(run(*compose, "config", "--format", "json", data=policy))["services"]
    actual, defaults, issues = {}, {}, []
    for name in ("api", "worker"):
        # 只在进程内取参与比对的字段。不要将 inspect、配置值或差异内容写入输出。
        row = json.loads(run("docker", "inspect", live[name]))[0]
        image = json.loads(run("docker", "image", "inspect", row["Image"]))[0]
        defaults[name] = runtime_env(image["Config"]["Env"])
        actual[name] = runtime_env(row["Config"]["Env"])
        expected = run(*compose, "config", "--hash", name, data=policy).split()[-1]
        if expected != row["Config"]["Labels"]["com.docker.compose.config-hash"]:
            # 首次引入空变量屏蔽时 Compose 会把 null 键计入摘要，但容器不能新增任何值。
            # 仅允许仍和原成功记录完全一致的旧 worker 进入这一过渡。
            if not (policy and name == "worker" and OVERLAY not in compose):
                issues.append(name + "_compose_drift")
    return issues + check_env(actual, services, defaults)


def migration_status(container):
    """读取正在提供服务的 API 数据库版本；多头或未知状态不按成功处理。"""
    rows = run("docker", "exec", container, "alembic", "current", seconds=30).splitlines()
    if len(rows) != 1 or not re.fullmatch(r"[\w-]+( \(head\))?", rows[0]):
        raise ValueError("migration_current_unknown")
    return rows[0].split()[0]


def wait_for_api(container):
    """全栈入口异步启动，等原有健康检查就绪后才读取迁移结果，不二次重建服务。"""
    for _ in range(48):
        health = run("docker", "inspect", "--format", "{{.State.Health.Status}}", container)
        if health == "healthy":
            return
        time.sleep(5)
    raise ValueError("api_readiness_timeout")


def inspect_live(candidate=None):
    """核对主站基线。仅推送前的全范围预览另读独立前端，普通主站增量不负责修复它们。"""
    os.chdir(ROOT)
    ops = runpy.run_path(".github/scripts/deploy_artifacts.py")
    live = ops["running_release_containers"]()
    failures = []
    try:
        # 首次上线时主机尚无独立交接函数，沿用上一版更严格的联合快照，不能跳过基线。
        state = ops.get("platform_release_state", ops["release_snapshot"])(ROOT)
    except ValueError as exc:
        if not str(exc).startswith("deploy_baseline_drift:"):
            raise
        failures.append(str(exc))
        state = None
    for name, container in live.items():
        # 管理中心的运行身份由自己的发布入口和全栈重建前的锁内检查核实。
        if name == "admin-web":
            continue
        status = run("docker", "inspect", "--format",
                     '{{.State.Status}} {{if .State.Health}}{{.State.Health.Status}}{{else}}none{{end}}',
                     container)
        if status != "running healthy" and not (
            name not in ops["RELEASE_HEALTHCHECKS"] and status == "running none"
        ):
            failures.append(name + "_unhealthy")
    compose = compose_args()
    if candidate and OVERLAY not in compose:
        previous = ops["read_release_state"](ROOT)["backend"]
        if not previous or previous["containers"].get("worker") != live["worker"]:
            failures.append("unverified_worker_transition")
    failures.extend(check_backend(live, compose, candidate and candidate["policy"]))
    desk = None
    if candidate and candidate["approved"] is not None:
        desk = run("sh", ".github/scripts/read_desk_release.sh", seconds=30)
    current = migration_status(live["api"])
    print(f"database={current}" + (f" desk={desk}" if desk else ""), file=sys.stderr)
    if candidate:
        chain = candidate["chain"]
        if current not in chain:
            failures.append("database_not_on_target_chain")
        else:
            pending = chain[chain.index(current) + 1:]
            print("pending=" + (",".join(pending) or "none"), file=sys.stderr)
            if candidate["approved"] is not None and pending != candidate["approved"]:
                failures.append("pending_migrations_not_approved")
    if failures:
        raise ValueError(",".join(failures))
    recipes = ops["admin_recipes"](ROOT, state["admin_redirects"]) if state.get("admin_revision") else {}
    return {"revisions": state["revisions"], "admin_revision": state.get("admin_revision"),
            "admin_recipes": recipes,
            "desk": desk, "current": current}


def pack(target, approved):
    """只传已提交的预检程序、迁移编号及非秘密 worker 隔离规则；不发送工作区内容。"""
    if not SHA.fullmatch(target):
        raise ValueError("invalid_target")
    policy = run("git", "show", target + ":" + OVERLAY)
    manifest = dict(policy=policy, chain=migration_chain(target), approved=approved)
    # repr 将清单封装成单个数据字面量；不解释来自文件的参数或环境变量。
    program = run("git", "show", target + ":" + SCRIPT)
    print("PREFLIGHT_INPUT = " + ascii(manifest))
    print(program)


def compare_scope(target, before, state):
    """推送前复用增量发布路径，比对生产累计差异与本次推送能交付的制品。"""
    from deploy_artifacts import ADMIN_PATHS, RELEASE_PATHS, revision
    from plan_desk_release import DESK_INPUTS

    def changes(base, paths):
        return bool(run("git", "diff", "--name-only", "--no-ext-diff", "--no-textconv",
                        revision(base), revision(target), "--", *paths))

    active = [name for name, paths in RELEASE_PATHS.items()
              if not state["revisions"][name] or changes(state["revisions"][name], paths)]
    if state.get("admin_revision"):
        import hashlib
        from deploy_artifacts import ADMIN_RECIPES, ADMIN_REDIRECT_RECIPES
        deployed = state["admin_recipes"]
        for path in ADMIN_RECIPES + ADMIN_REDIRECT_RECIPES:
            if path not in deployed:
                continue
            raw = subprocess.check_output(["git", "show", revision(target) + ":" + path], timeout=15)
            if hashlib.sha256(raw).hexdigest() != deployed[path]:
                raise ValueError("admin_recipe_update_requires_approval")
    if state.get("admin_revision") and changes(state["admin_revision"], ADMIN_PATHS):
        # 旧版后台未发完，由其独立入口续发；主站不再生产该制品。
        active.append("admin" if changes(before, ADMIN_PATHS) else "admin-pending")
    if state["desk"] != "disabled":
        if state["desk"].startswith("pending:"):
            active.append("desk-pending")
        elif changes(state["desk"], DESK_INPUTS):
            active.append("desk" if changes(before, DESK_INPUTS) else "desk-pending")
    print("release=" + (",".join(active) or "none"), file=sys.stderr)
    if "compose" in active and not changes(before, RELEASE_PATHS["compose"]):
        raise ValueError("pending_full_stack_review")
    # 历史变更也可能要求镜像；没有同次推送的输入时应在推送前报告。
    # 两个发布入口变更均需支持续发前次中断的组件；范围仍由生产回执决定。
    helpers = (".github/scripts/deploy_artifacts.py", SCRIPT)
    if "backend" in active and not changes(
        before, RELEASE_PATHS["backend"] + helpers + (".github/workflows/ci.yml",)
    ):
        raise ValueError("pending_backend_checks")
    if "frontend" in active and not changes(
        before, RELEASE_PATHS["frontend"] + RELEASE_PATHS["compose"] + helpers
    ):
        raise ValueError("pending_web_artifact")


def main():
    """本地预检、Deploy 读检和锁内复核共用一个入口，任何失败均不写生产记录。"""
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("mode", choices=["pack", "probe", "push", "guard", "verify"])
    parser.add_argument("--target")
    parser.add_argument("--before")
    args = parser.parse_args()
    if args.mode == "pack":
        pack(args.target, None)
    elif args.mode == "probe":
        print(json.dumps(inspect_live(globals().get("PREFLIGHT_INPUT"))))
    elif args.mode == "push":
        host = os.environ.get("PL_RELEASE_SSH", "")
        if not re.fullmatch(r"[a-zA-Z0-9_][a-zA-Z0-9_.@-]*", host):
            raise ValueError("set_PL_RELEASE_SSH_for_authorized_main_release")
        approved = os.environ.get("PL_RELEASE_MIGRATIONS", "").split()
        payload = io.StringIO()
        with redirect_stdout(payload):
            pack(args.target, approved)
        result = subprocess.run(
            ["ssh", "-T", "-o", "ConnectTimeout=12", "-o", "BatchMode=yes",
             "-o", "StrictHostKeyChecking=yes", "-o", "UpdateHostKeys=no",
             "-o", "HostKeyAlgorithms=ssh-ed25519", host, "sudo -n python3 -B - probe"],
            input=payload.getvalue().encode("utf-8"), stdout=subprocess.PIPE, timeout=110, check=True,
        )
        compare_scope(args.target, args.before, json.loads(result.stdout))
    else:
        # 锁内使用已检出的真实配置链，手动恢复也不能把专用凭据交给 worker。
        from deploy_artifacts import running_release_containers
        if args.mode == "guard":
            services = json.loads(run(*compose_args(), "config", "--format", "json"))["services"]
            if any(services["worker"]["environment"].get(key) is not None for key in PRIVATE):
                raise ValueError("worker_would_inherit_api_settings")
        else:
            live = running_release_containers()
            wait_for_api(live["api"])
            issues = check_backend(live, compose_args())
            if issues:
                raise ValueError(",".join(issues))
            if migration_status(live["api"]) != migration_chain(args.target)[-1]:
                raise ValueError("database_head_mismatch")
            print("backend_config_verified database_head_verified")


if __name__ == "__main__":
    try:
        main()
    except ValueError as exc:
        # 只允许受控的检查标识进入日志，避免转发解析错误中的原文。
        print("preflight: " + (str(exc) if re.fullmatch(r"[a-zA-Z0-9_,:]+", str(exc))
                               else "invalid_input"), file=sys.stderr)
        sys.exit(1)
    except (KeyError, TypeError, OSError, SyntaxError, subprocess.SubprocessError) as exc:
        print("preflight: " + type(exc).__name__, file=sys.stderr)
        sys.exit(1)
