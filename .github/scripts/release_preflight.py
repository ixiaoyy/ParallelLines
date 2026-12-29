"""主站只读发布预检。预览生产配置，不改发布记录，不输出容器环境。"""

import argparse
import ast
import io
import json
import os
from pathlib import Path
import re
import runpy
import shlex
import stat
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


API_COMMAND = ["uvicorn", "app.main:app", "--host", "0.0.0.0", "--port", "8000"]
WORKER_COMMAND = ["python", "-m", "app.workers.background_jobs"]
ROLE_POOLS = {"api": (5, 10), "worker": (1, 0)}
REVISION_LABEL = "org.opencontainers.image.revision"
BRIDGE_LABEL = "io.parallellines.catalog-bridge"
BRIDGE_VERSION = "r2-v1"
CATALOG_OVERLAY = "deploy/catalog-api/platform.yml"
CATALOG_TARGET = "/run/parallellines-catalog"
CATALOG_ENV = {"CATALOG_TRANSPORT": "socket", "CATALOG_R2_SCOPED": "true"}


def catalog_file(path, mode, *, marker=False):
    """只接受 root 管理的单链接文件；权限错误或断链不是未登记。"""
    try:
        info = path.lstat()
    except FileNotFoundError:
        return False
    if (not stat.S_ISREG(info.st_mode) or info.st_uid or info.st_gid
            or stat.S_IMODE(info.st_mode) != mode or info.st_nlink != 1 or not info.st_size
            or (marker and (info.st_size != 3 or path.read_bytes() != b"v1\n"))):
        raise ValueError("invalid_catalog_registration")
    return True


def catalog_mode(*, recovery=False):
    """普通发版只能接续完整交接；恢复操作器在未决窗口单独取得切换前的基础链。"""
    directory = ROOT / ".deployment"
    if os.geteuid() != 0 or directory.resolve(strict=True) != directory:
        raise ValueError("invalid_catalog_parent")
    # 组合版升级和目录切流绝不同时在途；普通发布不能绕过任一操作的恢复记录。
    switching = catalog_file(directory / "catalog-handoff-pending.json", 0o600)
    upgrading = catalog_file(directory / "catalog-api-upgrade-pending.json", 0o600)
    if switching and upgrading:
        raise ValueError("conflicting_catalog_operations")
    if switching or upgrading:
        if recovery:
            return "embedded"
        raise ValueError("catalog_handoff_pending")
    enabled = catalog_file(directory / "catalog-handoff-enabled", 0o644, marker=True)
    recorded = catalog_file(directory / "catalog-handoff.json", 0o600)
    run_dir = directory / "catalog-api/run"
    for folder, uid in ((run_dir.parent, 0), (run_dir, 10001)):
        try:
            info = folder.lstat()
        except FileNotFoundError:
            if not enabled and not recorded:
                return "embedded"
            raise ValueError("catalog_handoff_directory_missing") from None
        if (not stat.S_ISDIR(info.st_mode) or info.st_uid != uid or info.st_gid != uid
                or stat.S_IMODE(info.st_mode) != 0o700):
            raise ValueError("invalid_catalog_handoff_directory")
    active = catalog_file(run_dir / "active", 0o600, marker=True)
    if enabled != recorded or enabled != active:
        raise ValueError("catalog_handoff_registration_drift")
    if not enabled:
        return "embedded"
    sock = (run_dir / "api.sock").lstat()
    if not stat.S_ISSOCK(sock.st_mode) or sock.st_uid != 10001 or sock.st_nlink != 1:
        raise ValueError("invalid_catalog_socket")
    return "socket"


DESK_OVERLAY = "deploy/desk-api/platform.yml"
DESK_ROOT = ROOT / ".deployment/desk-api"
DESK_TARGET = Path("/run/parallellines-desk-api")
DESK_LABEL = "io.parallellines.desk-bridge"


def desk_mode(*, base=False):
    """切换期间禁止常规发布选错配方；只有操作器持锁时能显式取得原主站链。"""
    directory = ROOT / ".deployment"
    if os.geteuid() or directory.resolve(strict=True) != directory:
        raise ValueError("invalid_desk_parent")
    if base:
        return "embedded"
    if catalog_file(directory / "desk-handoff-pending.json", 0o600):
        raise ValueError("desk_handoff_pending")
    done = catalog_file(directory / "desk-handoff.json", 0o600)
    for folder, uid in ((DESK_ROOT, 0), (DESK_ROOT / "run", 10002)):
        if not done and not os.path.lexists(folder):
            return "embedded"
        info = folder.lstat()
        if (not stat.S_ISDIR(info.st_mode) or info.st_uid != uid or info.st_gid != uid
                or stat.S_IMODE(info.st_mode) != 0o700):
            raise ValueError("invalid_desk_directory")
    if catalog_file(DESK_ROOT / "run/active", 0o600, marker=True) != done:
        raise ValueError("desk_registration_drift")
    return "socket" if done else "embedded"


def desk_role(role, env, mounts, enabled):
    """仅主 API 可只读挂接工作台套接字，主站和通用任务都不能持有服务凭据。"""
    bridge = enabled and role == "api"
    if ({"DESK_DATABASE_URL", "DESK_REDIS_URL"} & env.keys()
            or env.get("WORKSPACE_TRANSPORT", "embedded") != ("socket" if bridge else "embedded")):
        raise ValueError("unsafe_desk_environment")
    count = 0
    for src, dst, kind, readonly in mounts:
        src, dst = Path(src or ""), Path(dst)
        if not (src == DESK_ROOT or src in DESK_ROOT.parents or DESK_ROOT in src.parents
                or dst == DESK_TARGET or dst in DESK_TARGET.parents or DESK_TARGET in dst.parents):
            continue
        if not bridge or src != DESK_ROOT / "run" or dst != DESK_TARGET or kind != "bind" or not readonly:
            raise ValueError("unsafe_desk_mount")
        count += 1
    if count != int(bridge):
        raise ValueError("desk_mount_count")


def desk_recipe(services, enabled, image=None):
    """对照实际配方和镜像能力，拒绝旧版被直接接到工作台。"""
    if enabled and image and (image["Config"].get("Labels") or {}).get(DESK_LABEL) != "v1":
        raise ValueError("missing_desk_bridge")
    for role in ROLE_POOLS:
        service = services[role]
        mounts = ((m.get("source"), m["target"], m["type"], m.get("read_only") is True)
                  for m in service.get("volumes", []))
        desk_role(role, merged_env(service, {}), mounts, enabled)


def desk_live(role, row, enabled):
    """容器内生效值与初始 Compose 审批分开确认。"""
    if enabled and role == "api" and row["Config"]["Labels"].get(DESK_LABEL) != "v1":
        raise ValueError("invalid_running_desk_bridge")
    mounts = ((m.get("Source"), m["Destination"], m["Type"], m.get("RW") is False)
              for m in row.get("Mounts", []))
    desk_role(role, runtime_env(row["Config"]["Env"]), mounts, enabled)


REMINDERS_OVERLAY = "deploy/desk-reminders/platform.yml"
REMINDERS_ROOT = ROOT / ".deployment/desk-reminders"
REMINDERS_TARGET = Path("/run/parallellines-reminders")
REMINDERS_LABEL = "io.parallellines.reminders-owner"


def reminders_mode(*, base=False):
    """在任意普通发布前核实提醒调度权。恢复入口仅在持锁时使用原始配方。"""
    directory = ROOT / ".deployment"
    if os.geteuid() or directory.resolve(strict=True) != directory:
        raise ValueError("invalid_reminders_parent")
    if base:
        return "embedded"
    if catalog_file(directory / "reminders-handoff-pending.json", 0o600):
        raise ValueError("reminders_handoff_pending")
    if not catalog_file(directory / "reminders-handoff.json", 0o600):
        if os.path.lexists(REMINDERS_ROOT):
            raise ValueError("reminders_registration_missing")
        return "embedded"
    control = REMINDERS_ROOT / "control"
    for folder, mode in ((REMINDERS_ROOT, 0o700), (control, 0o755)):
        info = folder.lstat()
        if not stat.S_ISDIR(info.st_mode) or info.st_uid or info.st_gid or stat.S_IMODE(info.st_mode) != mode:
            raise ValueError("unsafe_reminders_control")
    if not catalog_file(control / "owner", 0o644) or (control / "owner").read_bytes().strip() not in (
        b"paused", b"platform", b"reminders"
    ):
        raise ValueError("unknown_reminders_owner")
    return "managed"


def reminders_role(role, env, mounts, enabled, labels):
    """只有通用任务容器可以只读获取调度标记，禁止暴露专户和交付目录。"""
    managed = enabled and role == "worker"
    if (env.get("WORKSPACE_REMINDER_HANDOFF", "embedded") != ("managed" if managed else "embedded")
            or managed and labels is not None and labels.get(REMINDERS_LABEL) != "v1"):
        raise ValueError("invalid_reminder_worker")
    count = 0
    for src, dst, kind, readonly in mounts:
        src, dst = Path(src or ""), Path(dst)
        if not (src == REMINDERS_ROOT or src in REMINDERS_ROOT.parents or REMINDERS_ROOT in src.parents
                or dst == REMINDERS_TARGET or dst in REMINDERS_TARGET.parents or REMINDERS_TARGET in dst.parents):
            continue
        if not managed or src != REMINDERS_ROOT / "control" or dst != REMINDERS_TARGET or kind != "bind" or not readonly:
            raise ValueError("unsafe_reminders_mount")
        count += 1
    if count != int(managed):
        raise ValueError("reminders_mount_count")


def reminders_recipe(services, enabled, image=None):
    """同时约束本次目标镜像与合成后的角色配置。"""
    for role in ROLE_POOLS:
        spec = services[role]
        mounts = ((m.get("source"), m["target"], m["type"], m.get("read_only") is True)
                  for m in spec.get("volumes", []))
        reminders_role(role, merged_env(spec, {}), mounts, enabled, image["Config"]["Labels"] if image else None)


def reminders_live(role, row, enabled):
    """核对实际运行的 worker 已获得受控文件，不能仅看待部署文本。"""
    mounts = ((m.get("Source"), m["Destination"], m["Type"], m.get("RW") is False)
              for m in row.get("Mounts", []))
    reminders_role(role, runtime_env(row["Config"]["Env"]), mounts, enabled, row["Config"]["Labels"])


def check_catalog_role(role, env, mounts, *, enabled):
    """按真实角色约束两个开关与唯一只读套接字挂载，拒绝父目录、子路径或别名泄漏。"""
    if "CATALOG_DATABASE_URL" in env:
        raise ValueError("platform_received_catalog_database")
    bridge = enabled and role == "api"
    if bridge:
        if any(env.get(key) != val for key, val in CATALOG_ENV.items()):
            raise ValueError("catalog_bridge_settings_missing")
    elif role == "worker" and any(key in env for key in CATALOG_ENV):
        raise ValueError("worker_received_catalog_settings")
    elif env.get("CATALOG_TRANSPORT", "embedded") != "embedded" or env.get("CATALOG_R2_SCOPED", "false") != "false":
        raise ValueError("unexpected_catalog_bridge_settings")
    source = ROOT / ".deployment/catalog-api/run"
    target = Path(CATALOG_TARGET)
    count = 0
    for item in mounts:
        src, dst = Path(item.get("source") or ""), Path(item["target"])
        # 不允许挂整个私有根、run 别名或用另一个卷覆盖 /run 下的固定入口。
        if not (src in source.parents or source.parent in src.parents or dst == target
                or target in dst.parents or dst in target.parents):
            continue
        if (not bridge or src != source or dst != target or item["type"] != "bind"
                or item.get("read_only") is not True):
            raise ValueError("unexpected_catalog_mount")
        count += 1
    if count != int(bridge):
        raise ValueError("catalog_mount_count")


def check_catalog_recipe(services, *, enabled, image=None):
    """检查展开后的目标配方；只有实际接管目录时才要求新版桥接镜像。"""
    defaults = runtime_env(image["Config"]["Env"]) if image else {}
    if enabled and image and (image["Config"].get("Labels") or {}).get(BRIDGE_LABEL) != BRIDGE_VERSION:
        raise ValueError("candidate_missing_catalog_bridge")
    for role in ROLE_POOLS:
        service = services[role]
        check_catalog_role(role, merged_env(service, defaults), service.get("volumes", []), enabled=enabled)


def check_catalog_runtime(role, row, *, enabled):
    """同样检查 inspect 的最终容器身份、环境与实际挂载，不以 Compose 文本替代实况。"""
    config = row["Config"]
    if enabled and role == "api" and (config.get("Labels") or {}).get(BRIDGE_LABEL) != BRIDGE_VERSION:
        raise ValueError("running_api_missing_catalog_bridge")
    mounts = ({"source": m.get("Source"), "target": m["Destination"],
               "type": m["Type"], "read_only": m.get("RW") is False}
              for m in row.get("Mounts", []))
    check_catalog_role(role, runtime_env(config["Env"]), mounts, enabled=enabled)


def service_command(role, command):
    """只认可当前两个入口。Compose 的折叠空白可变，不接受追加参数、第二个进程或额外迁移。"""
    if isinstance(command, str):
        command = shlex.split(command)
    if role == "worker":
        return command == WORKER_COMMAND
    return (
        role == "api" and isinstance(command, list) and len(command) == 3
        and command[0] in ("sh", "/bin/sh") and command[1] == "-c"
        and command[2].split() == ["alembic", "upgrade", "head", "&&", *API_COMMAND]
    )


def require_single_api(env):
    """未设置时沿用 Uvicorn 的单进程默认值；显式设置须唯一，禁止重载再派生进程。"""
    if any(env.get(key, "1") != "1" for key in ("WEB_CONCURRENCY", "UVICORN_WORKERS")):
        raise ValueError("api_concurrency_invalid")
    if env.get("UVICORN_RELOAD", "false").lower() not in ("false", "0", "no", "off"):
        raise ValueError("api_reload_forbidden")


def check_recipe(services, image_env=None):
    """只核对主 API 和通用执行器；其他站点或独立任务的副本不计入这两个角色。"""
    for role in ROLE_POOLS:
        service = services[role]
        deploy = service.get("deploy", {})
        counts = (service.get("scale", 1), deploy.get("replicas", 1))
        if deploy.get("mode", "replicated") != "replicated" or any(
            type(count) not in (int, str) or str(count) != "1" for count in counts
        ):
            raise ValueError(role + "_replicas_invalid")
        if service.get("entrypoint") is not None or not service_command(role, service.get("command")):
            raise ValueError(role + "_entrypoint_invalid")
        if image_env is not None:
            # 配方显式取消的变量不能重新继承镜像默认值。空字符串仍视为存在。
            desired = merged_env(service, image_env)
            if role == "api":
                require_single_api(desired)
            elif any(key in desired for key in PRIVATE):
                raise ValueError("worker_would_inherit_api_settings")


def merged_env(service, defaults):
    """按 Docker 覆盖语义在内存中还原最终环境，只供比较使用。"""
    plan = defaults.copy()
    for key, val in service["environment"].items():
        if val is None:
            plan.pop(key, None)
        else:
            plan[key] = val
    return plan


def verify_process(role, init, listing):
    """用 Docker inspect 的宿主 PID 锚定进程树，不把 exec 探针、健康检查或僵尸计为副本。"""
    if type(init) is not int or init <= 0:
        raise ValueError(role + "_pid_invalid")
    processes = {}
    for line in listing.splitlines()[1:]:
        pid, parent, status, command = line.split(None, 3)
        if status.startswith(("Z", "X")):
            continue
        pid = int(pid)
        if pid in processes:
            raise ValueError(role + "_process_ambiguous")
        processes[pid] = int(parent), command.split()
    if init not in processes:
        raise ValueError(role + "_process_missing")
    # sh -c 可能等待 Uvicorn 子进程，也可能 exec 为 Uvicorn。只沿本容器 init 的子树计数。
    tree = {init}
    while True:
        children = {pid for pid, (parent, _) in processes.items() if parent in tree}
        if children <= tree:
            break
        tree.update(children)
    count = 0
    for pid in tree:
        words = processes[pid][1]
        program = Path(words[0]).name
        python = re.fullmatch(r"python(?:[0-9]+(?:\.[0-9]+)?)?", program)
        if python and words[1:2] == ["-c"]:
            if "multiprocessing.spawn" in words[2:]:
                raise ValueError(role + "_multiprocessing_forbidden")
            continue
        if python and words[1:3] == ["-m", WORKER_COMMAND[2]]:
            if role != "worker" or words[1:] != WORKER_COMMAND[1:]:
                raise ValueError(role + "_wrong_process")
            count += 1
            continue
        if python and len(words) > 1:
            words = words[2:] if words[1] == "-m" else words[1:]
        if words and Path(words[0]).name == "uvicorn":
            if role != "api" or words[1:] != API_COMMAND[1:]:
                raise ValueError(role + "_wrong_process")
            count += 1
    if count != 1:
        raise ValueError(role + "_process_count_invalid")


def check_running_role(role, container, row):
    """比对容器启动指令、实际并发环境与进程；进程参数不得进入发布日志。"""
    config = row["Config"]
    if (config.get("Entrypoint") or not service_command(role, config["Cmd"])
            or not service_command(role, [row["Path"], *row["Args"]])):
        raise ValueError(role + "_runtime_entrypoint_invalid")
    if role == "api":
        require_single_api(runtime_env(config["Env"]))
    verify_process(role, row["State"]["Pid"], run("docker", "top", container, "-eo", "pid,ppid,stat,args", "-ww"))


def candidate_image(target):
    """从本机已加载的不可变提交标签取镜像，不跨存储引擎比较不同主机的镜像 ID。"""
    if not SHA.fullmatch(target):
        raise ValueError("invalid_target")
    image, = json.loads(run("docker", "image", "inspect", "parallellines-backend:" + target))
    config = image["Config"]
    if (not re.fullmatch(r"sha256:[0-9a-f]{64}", image["Id"])
            or config["Labels"].get(REVISION_LABEL) != target
            or config.get("Entrypoint") or config.get("Cmd") != API_COMMAND):
        raise ValueError("backend_image_contract_invalid")
    return image


def guard_switch(live, services, target):
    """锁内复核候选和旧进程。首次人工开站允许尚无旧容器，但不能绕过候选的配方限制。"""
    image = candidate_image(target)
    check_recipe(services, runtime_env(image["Config"]["Env"]))
    enabled = services["api"]["environment"].get("CATALOG_TRANSPORT") == "socket"
    check_catalog_recipe(services, enabled=enabled, image=image)
    desk = desk_mode() == "socket"
    desk_recipe(services, desk, image)
    current_api = None
    managed = reminders_mode() == "managed"
    reminders_recipe(services, managed, image)
    for role in ROLE_POOLS:
        if role in live:
            row, = json.loads(run("docker", "inspect", live[role]))
            check_running_role(role, live[role], row)
            check_catalog_runtime(role, row, enabled=enabled)
            desk_live(role, row, desk)
            reminders_live(role, row, managed)
            if role == "api":
                current_api = row["Config"]
    if desk:
        # 只有接口代次或工作台开关变化才联查工作台，不能阻断无关的主站恢复。
        sys.path.insert(0, str(ROOT / "deploy/desk-api"))
        try:
            from api_host import before_platform_switch
            env = merged_env(services["api"], runtime_env(image["Config"]["Env"]))
            before_platform_switch(image, env, current_api)
        finally:
            sys.path.pop(0)


# 仅在新镜像中导入实际会话工厂；不启动服务、不取连接、不读取数据库容量。
ROLE_PROBE = """
import json
import sys
from app.db.capacity import POOLS, validate_budget, verify_role_engine
role = sys.argv[1]
if role == "api":
    from app.db.session import engine, AsyncSessionLocal
else:
    from app.workers.background_jobs import engine, AsyncSessionLocal
validate_budget(30)
if AsyncSessionLocal.kw["bind"] is not engine or POOLS["catalog-api"] != (2, 0):
    raise RuntimeError("session_role_contract")
print(json.dumps(verify_role_engine(engine, role)))
"""


def verify_pool(role, container):
    """只接受本次批准的角色、连接上限与会话绑定，拒绝跨角色或无法解析的结果。"""
    size, overflow = ROLE_POOLS[role]
    result = json.loads(run("docker", "exec", "-i", container, "python", "-B", "-", role,
                            data=ROLE_PROBE, seconds=25))
    if not (
        isinstance(result, dict) and result.get("role") == role
        and all(type(result.get(key)) is int for key in ("pool_size", "max_overflow", "limit", "pool_timeout"))
        and result.get("pool_size") == size
        and result.get("max_overflow") == overflow and result.get("limit") == size + overflow
        and result.get("pool_timeout") == 30 and result.get("pre_ping") is True
    ):
        raise ValueError(role + "_pool_contract_invalid")


def check_env(actual, desired, defaults):
    """在主机内比较两服务环境，只返回服务和问题类别，不记录值或其他变量名。"""
    issues = []
    for role in ("api", "worker"):
        plan = merged_env(desired[role], defaults[role])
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
    files = raw.split()
    # probe 可通过 stdin 运行于旧工作树。旧选择器若遗漏已启用挂载，必须在重建前停止。
    if (ROOT / ".deployment").exists():
        enabled = catalog_mode(recovery=os.environ.get("DEPLOY_JOB") == "catalog-handoff-base") == "socket"
        if files.count(CATALOG_OVERLAY) != int(enabled):
            raise ValueError("catalog_overlay_selection_mismatch")
        if files.count(DESK_OVERLAY) != int(desk_mode() == "socket"):
            raise ValueError("desk_overlay_selection_mismatch")
        if files.count(REMINDERS_OVERLAY) != int(reminders_mode() == "managed"):
            raise ValueError("reminders_overlay_mismatch")
    return ["docker", "compose", *files]


def check_backend(live, compose, policy=None, *, target=None):
    """在当前配置链末端预演候选隔离文件。只在首次引入隔离时允许原 worker 配置摘要变化。"""
    if policy:
        compose = [*compose, "-f", "-"]
    services = json.loads(run(*compose, "config", "--format", "json", data=policy))["services"]
    check_recipe(services)
    # 旧版预检和回退不要求镜像已有新工厂；仅对明确指定的新版交付核验其标签和实际池。
    candidate = candidate_image(target) if target is not None else None
    enabled = CATALOG_OVERLAY in compose
    check_catalog_recipe(services, enabled=enabled, image=candidate)
    desk_recipe(services, DESK_OVERLAY in compose, candidate)
    reminders_recipe(services, REMINDERS_OVERLAY in compose, candidate)
    actual, defaults, issues = {}, {}, []
    for name in ("api", "worker"):
        # 只在进程内取参与比对的字段。不要将 inspect、配置值或差异内容写入输出。
        row = json.loads(run("docker", "inspect", live[name]))[0]
        image = json.loads(run("docker", "image", "inspect", row["Image"]))[0]
        check_running_role(name, live[name], row)
        check_catalog_runtime(name, row, enabled=enabled)
        desk_live(name, row, DESK_OVERLAY in compose)
        reminders_live(name, row, REMINDERS_OVERLAY in compose)
        if enabled and name == "api" and (image["Config"].get("Labels") or {}).get(BRIDGE_LABEL) != BRIDGE_VERSION:
            raise ValueError("running_image_missing_catalog_bridge")
        if candidate:
            if (image["Id"] != candidate["Id"] or row["Config"]["Labels"].get(REVISION_LABEL) != target
                    or image["Config"]["Labels"].get(REVISION_LABEL) != target):
                raise ValueError(name + "_active_image_mismatch")
            verify_pool(name, live[name])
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
    from deploy_artifacts import ADMIN_PATHS, RELEASE_PATHS, release_inputs_changed, revision
    from plan_desk_release import DESK_INPUTS

    def changes(base, paths):
        return release_inputs_changed(base, target, paths)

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
    parser.add_argument("mode", choices=["pack", "probe", "push", "guard", "verify",
                                         "catalog-mode", "catalog-base", "desk-mode", "desk-base",
                                         "reminders-mode", "reminders-base"])
    parser.add_argument("--target")
    parser.add_argument("--before")
    args = parser.parse_args()
    if args.mode in ("catalog-mode", "catalog-base"):
        print(catalog_mode(recovery=args.mode == "catalog-base"))
    elif args.mode in ("desk-mode", "desk-base"):
        print(desk_mode(base=args.mode == "desk-base"))
    elif args.mode in ("reminders-mode", "reminders-base"):
        print(reminders_mode(base=args.mode == "reminders-base"))
    elif args.mode == "pack":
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
            compose = compose_args()
            services = json.loads(run(*compose, "config", "--format", "json"))["services"]
            if (services["api"]["environment"].get("CATALOG_TRANSPORT") == "socket") != (CATALOG_OVERLAY in compose):
                raise ValueError("catalog_transport_mismatch")
            if any(services["worker"]["environment"].get(key) is not None for key in PRIVATE):
                raise ValueError("worker_would_inherit_api_settings")
            # 主流程已在锁内把 HEAD 对齐到候选；兼容已有不带 --target 的调用。
            guard_switch(running_release_containers(), services, args.target or run("git", "rev-parse", "HEAD"))
        else:
            live = running_release_containers()
            wait_for_api(live["api"])
            issues = check_backend(live, compose_args(), target=args.target)
            if issues:
                raise ValueError(",".join(issues))
            if migration_status(live["api"]) != migration_chain(args.target)[-1]:
                raise ValueError("database_head_mismatch")
            current = running_release_containers()
            if any(current.get(role) != live[role] for role in ROLE_POOLS):
                raise ValueError("backend_changed_during_verification")
            print("backend_config_verified database_head_verified api_limit=15 worker_limit=1 catalog_reserved=2")


if __name__ == "__main__":
    try:
        main()
    except ValueError as exc:
        # 只允许受控的检查标识进入日志，避免转发解析错误中的原文。
        print("preflight: " + (str(exc) if re.fullmatch(r"[a-zA-Z0-9_,:]+", str(exc))
                               else "invalid_input"), file=sys.stderr)
        sys.exit(1)
    except (KeyError, IndexError, AttributeError, TypeError, OSError, SyntaxError, subprocess.SubprocessError) as exc:
        print("preflight: " + type(exc).__name__, file=sys.stderr)
        sys.exit(1)
