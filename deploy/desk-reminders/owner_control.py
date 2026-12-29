"""独立待办执行器的单一调度权。只在受控发布目录与已核实的 Compose 实例之间交接。"""

from contextlib import contextmanager
import json
import os
import re
import stat
import subprocess
import tempfile
import time
from pathlib import Path

from frontend_images import DESK_REMINDERS, REVISION_LABEL

ROOT = Path("/opt/parallellines/.deployment/desk-reminders")
CONTROL = ROOT / "control"
OWNER = CONTROL / "owner"
TARGET = "/run/parallellines-reminders"
ENV = ROOT / "runtime.env"
COMMAND = ["python", "-B", "-m", "desk_reminders"]
OWNERS = ("platform", "paused", "reminders")
BASE_ENV = {"PATH", "LANG", "GPG_KEY", "PYTHON_VERSION", "PYTHON_SHA256",
            "PYTHONDONTWRITEBYTECODE", "PYTHONUNBUFFERED"}
RUNTIME_KEYS = {
    "DATABASE_URL", "PUBLIC_SITE_URL", "WORKSPACE_TODO_CLOUD_ENABLED",
    "WORKSPACE_TODO_VAPID_PRIVATE_KEY", "WORKSPACE_TODO_VAPID_SUBJECT", "REFRESH_TOKEN_DAYS",
    "EMAIL_DELIVERY_MODE", "SMTP_HOST", "SMTP_PORT", "SMTP_USERNAME", "SMTP_PASSWORD",
    "SMTP_FROM_EMAIL", "SMTP_USE_TLS", "SMTP_USE_SSL", "SMTP_TIMEOUT_SECONDS",
    "BACKGROUND_JOB_POLL_SECONDS", "BACKGROUND_JOB_BATCH_SIZE", "BACKGROUND_JOB_RETRY_DELAY_SECONDS",
}
# 只比较公开推送标识和实际渠道配置，禁止返回 SMTP 口令、订阅地址或用户信息。
CAPABILITIES = """
import json
from app.core.config import get_settings
from app.services.todo_channels import public_key
s = get_settings()
print(json.dumps([s.workspace_todo_cloud_enabled, s.public_site_url, s.refresh_token_days,
                  s.background_job_poll_seconds, s.background_job_batch_size,
                  s.background_job_retry_delay_seconds,
                  bool(s.workspace_todo_cloud_enabled and s.email_delivery_mode == "smtp" and s.smtp_host),
                  public_key(s) if s.workspace_todo_cloud_enabled else None]))
"""


class ContractError(ValueError):
    """只接受本操作器内写死的校验码，不用于保存驱动异常。"""


@contextmanager
def step(name):
    """保留离失败最近的固定步骤，不改变原异常类型或恢复控制流。"""
    try:
        yield
    except Exception as exc:
        if not hasattr(exc, "reminder_step"):
            exc.reminder_step = name
        raise


def reason(exc):
    """返回白名单阶段和错误类别，不能串出原始命令、异常内容或配置。"""
    kind = "failed"
    if isinstance(exc, ContractError):
        kind = exc.args[0]
    elif isinstance(exc, subprocess.TimeoutExpired):
        kind = "timeout"
    elif isinstance(exc, subprocess.CalledProcessError):
        kind = "command"
    elif isinstance(exc, FileNotFoundError):
        kind = "missing"
    elif isinstance(exc, PermissionError):
        kind = "permission"
    elif isinstance(exc, OSError):
        kind = "io"
    elif isinstance(exc, json.JSONDecodeError):
        kind = "json"
    return getattr(exc, "reminder_step", "operator") + "_" + kind


def require(condition, code):
    """校验条件失败时只返回固定分类，不输出配置、路径或异常上下文。"""
    if not condition:
        raise ContractError(code)


def command(*args, seconds=30, data=None):
    """只允许固定命令，原始诊断和 Docker 配置不进入日志。"""
    return subprocess.run(
        args, timeout=seconds, input=data, check=True,
        stdout=subprocess.PIPE, stderr=subprocess.DEVNULL,
    ).stdout


def validate_root():
    """控制目录只对宿主 root 可写；私有参数与回执不能挂入任何消费者。"""
    require(ROOT.resolve(strict=True) == ROOT and ROOT.is_dir(), "invalid_worker_root")
    host = ROOT.stat()
    require(host.st_uid == 0 and stat.S_IMODE(host.st_mode) == 0o700, "private_root_required")
    directory = CONTROL.lstat()
    require(stat.S_ISDIR(directory.st_mode) and directory.st_uid == 0
            and stat.S_IMODE(directory.st_mode) == 0o755 and set(CONTROL.iterdir()) == {OWNER},
            "control_not_protected")


def read_file(path, *, public=False):
    """只接受受控目录内唯一普通文件；区分只读控制标记与宿主机私有文件。"""
    fd = os.open(path, os.O_RDONLY | os.O_NOFOLLOW | os.O_NONBLOCK)
    with os.fdopen(fd, "rb") as source:
        info = os.fstat(fd)
        require(stat.S_ISREG(info.st_mode) and info.st_nlink == 1 and info.st_uid == 0
                and 0 < info.st_size <= 65536, "unexpected_control_file")
        if public:
            require(stat.S_IMODE(info.st_mode) == 0o644, "unreadable_owner")
        else:
            require(not info.st_mode & 0o077, "private_file_required")
        return source.read(65537)


def atomic(path, data):
    """同目录原子替换，心跳以目标 inode 及时间对应单次转换。"""
    with tempfile.TemporaryDirectory(dir=ROOT) as tmp:
        item = Path(tmp) / "new"
        with item.open("xb") as output:
            os.fchmod(output.fileno(), 0o644 if path == OWNER else 0o600)
            output.write(data)
            output.flush()
            os.fsync(output.fileno())
        item.replace(path)
        fd = os.open(path.parent, os.O_RDONLY | os.O_DIRECTORY)
        try:
            os.fsync(fd)
        finally:
            os.close(fd)


def owner():
    """不能因缺文件或计划不明而擅自切换到旧执行器。"""
    value = read_file(OWNER, public=True).decode("ascii").removesuffix("\n")
    require(value in OWNERS, "unknown_reminder_owner")
    return value


def container():
    """不得并行启动第二个消费者，即使它来自另一个同名部署。"""
    template = ('{{.ID}}|{{.Names}}|{{.Image}}|{{.Label "com.docker.compose.project"}}'
                '|{{.Label "com.docker.compose.service"}}')
    ids = []
    for row in command("docker", "ps", "-a", "--no-trunc", "--format", template).decode().splitlines():
        cid, name, image, project, service = row.split("|")
        if name == DESK_REMINDERS or image.startswith(DESK_REMINDERS + ":") or project == DESK_REMINDERS:
            require(name == project == DESK_REMINDERS and service == "desk-reminders"
                    and re.fullmatch("[a-f0-9]{64}", cid), "unexpected_worker_instance")
            ids.append(cid)
    require(len(ids) <= 1, "multiple_reminder_workers")
    return ids[0] if ids else None


def check_control(mounts):
    """两个执行入口都只能看到同一份只读控制目录，不挂运行参数或可写宿主目录。"""
    matches = [item for item in mounts if item["Destination"] == TARGET]
    require(len(matches) == 1 and matches[0]["Type"] == "bind"
            and matches[0]["Source"] == str(CONTROL) and not matches[0]["RW"],
            "reminder_control_mount_mismatch")


def environment():
    """按 Compose raw 语义校验固定字段，禁用时不允许携带投递凭据。"""
    values = {}
    for line in read_file(ENV).decode("utf-8").splitlines():
        key, sep, value = line.partition("=")
        require(sep and key in RUNTIME_KEYS and key not in values, "unexpected_environment")
        values[key] = value
    require(RUNTIME_KEYS - values.keys() <= {"PUBLIC_SITE_URL"}
            and re.fullmatch(r"mysql\+asyncmy://pl_reminders:[a-zA-Z0-9._~%-]+@db(?::3306)?/"
                             r"parallellines(?:\?charset=utf8mb4)?", values["DATABASE_URL"]),
            "unexpected_database")
    require(values["WORKSPACE_TODO_CLOUD_ENABLED"].lower() in ("true", "false"), "invalid_cloud_switch")
    if values["WORKSPACE_TODO_CLOUD_ENABLED"].lower() == "false":
        require(values["EMAIL_DELIVERY_MODE"] == "memory"
                and not any(values[key] for key in ("SMTP_PASSWORD", "SMTP_USERNAME", "SMTP_HOST",
                            "WORKSPACE_TODO_VAPID_PRIVATE_KEY", "WORKSPACE_TODO_VAPID_SUBJECT")),
                "disabled_channel_credentials")
    return values


def check_instance(cid, versions):
    """验实例版本、命令、网络和凭据边界，拒绝替换未登记的其他服务。"""
    row, = json.loads(command("docker", "inspect", "--type", "container", cid))
    config, host = row["Config"], row["HostConfig"]
    sha = config["Labels"].get(REVISION_LABEL)
    record = next((v for v in versions if v and v["revision"] == sha), None)
    require(record and row["Id"] == cid and row["Image"] == record["image"]
            and config["Image"] == DESK_REMINDERS + ":" + sha
            and config["Cmd"] == COMMAND and config.get("User") == "10001:10001"
            and not config.get("Entrypoint") and not host.get("PortBindings")
            and host["ReadonlyRootfs"] and host["RestartPolicy"]["Name"] == "no"
            and set(row["NetworkSettings"]["Networks"]) == {"parallellines_default"},
            "worker_not_owned")
    check_control(row["Mounts"])
    for item in row["Mounts"]:
        require(item["Destination"] == TARGET or (
            item["Type"] == "tmpfs" and item["Destination"] == "/tmp"), "unexpected_mount")
    # 比对真实生效值，不把密钥或完整环境带入日志或版本回执。
    expected = dict(environment(), ENVIRONMENT="production", REMINDER_REVISION=sha)
    actual = {}
    for entry in config["Env"]:
        key, sep, value = entry.partition("=")
        require(sep and key not in actual and (key in BASE_ENV or key in expected), "unexpected_runtime_key")
        actual[key] = value
    require(all(actual.get(key) == value for key, value in expected.items()), "environment_changed")
    return row["State"]["Status"]


def capabilities(cid):
    """核对现有账号站地址、有效会话时长、轮询规则、邮件能力及推送公钥。"""
    result = json.loads(command("docker", "exec", "-i", cid, "python", "-B", "-",
                                data=CAPABILITIES.encode(), seconds=55))
    require(len(result) == 8 and type(result[0]) is bool, "invalid_channels")
    return result


def platform(*, managed=True):
    """只在首次安装或跨进程交还调度权时核对主任务及只读挂载。"""
    cid = command("docker", "ps", "--no-trunc", "--format", "{{.ID}}",
                  "--filter", "label=com.docker.compose.project=parallellines",
                  "--filter", "label=com.docker.compose.service=worker",
                  "--filter", "label=com.docker.compose.oneoff=False").decode().strip()
    require(re.fullmatch("[0-9a-f]{64}", cid), "platform_worker_not_unique")
    row, = json.loads(command("docker", "inspect", "--type", "container", cid))
    require(row["Config"]["Cmd"] == ["python", "-m", "app.workers.background_jobs"]
            and not row["Config"].get("Entrypoint"), "platform_worker_command")
    if managed:
        check_control(row["Mounts"])
        require("WORKSPACE_REMINDER_HANDOFF=managed" in row["Config"]["Env"], "platform_not_managed")
    return cid


def wait_ack(cid, sha, desired, primary, *, managed=True):
    """本代暂停心跳已确认数据库锁和无在途；仅跨进程交接额外等主任务确认。"""
    deadline = time.monotonic() + 120
    while time.monotonic() < deadline:
        require(container() == cid and owner() == desired, "worker_or_owner_changed")
        try:
            if primary is not None and managed:
                ack = command("docker", "exec", primary, "python", "-B", "-m", "app.workers.worker_state",
                              "ready", desired, seconds=35)
                require(ack.strip() == b"worker_state_verified", "platform_heartbeat_missing")
            data = json.loads(command("docker", "exec", cid, "python", "-B", "-m",
                                      "desk_reminders.health", desired, seconds=15))
        except (subprocess.CalledProcessError, subprocess.TimeoutExpired):
            # 只等待运行中的进程刷新心跳，不重启退出的执行器或重试真实任务。
            require(command("docker", "inspect", "--format", "{{.State.Running}}", cid).strip() == b"true",
                    "reminder_exited")
            time.sleep(2)
            continue
        require(data["revision"] == sha and data["owner"] == desired
                and container() == cid and owner() == desired
                and (primary is None or platform(managed=managed) == primary),
                "wrong_heartbeat")
        return data
    raise ContractError("reminder_ack_timeout")


def confirm(version, *, managed=None):
    """日常操作只核对本服务的版本、配置和心跳；显式交接时再对照两端的投递能力。"""
    cid = container()
    require(cid and check_instance(cid, [version]) == "running", "reminder_worker_stopped")
    before = owner()
    primary = platform(managed=managed) if managed is not None else None
    # 首次加载依赖时先等轻量心跳；不要让两个渠道探测和进程冷启动争用同一批资源。
    with step("heartbeat"):
        heartbeat = wait_ack(cid, version["revision"], before, primary, managed=managed)
    with step("reminder_channels"):
        features = capabilities(cid)
    if primary is not None:
        with step("primary_channels"):
            require(capabilities(primary) == features and platform(managed=managed) == primary,
                    "delivery_channels_changed")
    require(container() == cid and owner() == before, "owner_drift")
    require((heartbeat["enabled"], heartbeat["smtp"], heartbeat["push"])
            == (features[0], features[6], bool(features[7])), "delivery_heartbeat_changed")
    return cid


def transfer(version, action):
    """暂停和恢复本项目只等本代回执。首次交接、从主站收回或交还主站必须双方确认。"""
    current = owner()
    target = {"pause": "paused", "resume": "reminders", "return-platform": "platform"}[action]
    crossing = "platform" in (current, target) or os.path.lexists(ROOT.parent / "reminders-handoff-pending.json")
    primary = platform() if crossing else None
    if action == "pause":
        require(current in ("reminders", "platform"), "owner_already_paused")
        cid = container()
        require(cid, "worker_missing")
        status = check_instance(cid, [version])
        require(status in ("running", "exited", "created"), "unsafe_worker_state")
    else:
        require(current == "paused", "drain_before_transfer")
        cid = confirm(version, managed=True if crossing else None)
    require(owner() == current and container() == cid and (not crossing or platform() == primary),
            "owner_or_container_changed")
    try:
        atomic(OWNER, (target + "\n").encode("ascii"))
        if action == "pause" and status != "running":
            raise ContractError("worker_offline_pause_unconfirmed")
        wait_ack(cid, version["revision"], target, primary)
    except Exception:
        if target != "paused" and owner() == target:
            atomic(OWNER, b"paused\n")
        raise
