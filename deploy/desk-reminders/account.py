"""工作台提醒执行器的受限账号及通道配置。仅由持平台交接锁的发布器运行。"""

import argparse
import json
import os
from pathlib import Path
import re
import secrets
import stat
import sys
from urllib.parse import quote

HERE = Path(__file__).resolve().parent
REPO = HERE.parents[1]
sys.path[:0] = [str(HERE), str(REPO / ".github/scripts")]

import account_sql as sql
import owner_control as control
from account_sql import Stop, database, docker, mysql, require
from deploy_artifacts import read_release_state, running_release_containers
from owner_control import CONTROL, ENV, OWNER, ROOT

HOME = REPO / ".deployment"
RECEIPT = HOME / "reminders-account.json"

# 只在核准的常驻 worker 内投影实际生效的少量设置，经私有管道接收；不展开容器环境。
# 原开关关闭时只交付禁用状态，禁止将无用的投递凭据带进新进程。
CHANNELS = """
import json
from app.core.config import get_settings
from app.services.todo_channels import public_key

s = get_settings()
enabled = s.workspace_todo_cloud_enabled
smtp = enabled and s.email_delivery_mode == "smtp"
push = enabled and bool(public_key(s))
if enabled and (s.workspace_todo_vapid_subject or s.workspace_todo_vapid_private_key) and not push:
    raise ValueError
fields = {
    "WORKSPACE_TODO_CLOUD_ENABLED": str(enabled).lower(),
    "WORKSPACE_TODO_VAPID_PRIVATE_KEY": s.workspace_todo_vapid_private_key.get_secret_value() if push else "",
    "WORKSPACE_TODO_VAPID_SUBJECT": s.workspace_todo_vapid_subject if push else "",
    "REFRESH_TOKEN_DAYS": str(s.refresh_token_days),
    "BACKGROUND_JOB_POLL_SECONDS": str(s.background_job_poll_seconds),
    "BACKGROUND_JOB_BATCH_SIZE": str(s.background_job_batch_size),
    "BACKGROUND_JOB_RETRY_DELAY_SECONDS": str(s.background_job_retry_delay_seconds),
    "EMAIL_DELIVERY_MODE": "smtp" if smtp else "memory",
    "SMTP_HOST": (s.smtp_host or "") if smtp else "",
    "SMTP_PORT": str(s.smtp_port),
    "SMTP_USERNAME": (s.smtp_username or "") if smtp else "",
    "SMTP_PASSWORD": (s.smtp_password or "") if smtp else "",
    "SMTP_FROM_EMAIL": s.smtp_from_email,
    "SMTP_USE_TLS": str(s.smtp_use_tls).lower(),
    "SMTP_USE_SSL": str(s.smtp_use_ssl).lower(),
    "SMTP_TIMEOUT_SECONDS": str(s.smtp_timeout_seconds),
}
if s.public_site_url is not None:
    fields["PUBLIC_SITE_URL"] = s.public_site_url
print(json.dumps(fields))
"""


def channels():
    """只接受回执中的唯一常驻通用任务，且 Compose、容器及镜像别名仍共同指向它。"""
    released = read_release_state(REPO)["backend"]
    require(released, "missing_worker_receipt")
    cid = released["containers"]["worker"]
    require(running_release_containers().get("worker") == cid == control.platform(managed=False),
            "worker_identity")
    image = docker("image", "inspect", "--format", "{{.Id}}", "parallellines-worker:latest")
    require(docker("inspect", "--type", "container", "--format", "{{.Image}} {{.State.Status}}", cid)
            == image + " running", "worker_image")
    try:
        values = json.loads(docker("exec", "-i", cid, "python", "-B", "-", sql=CHANNELS))
    except Exception:
        raise Stop("worker_projection") from None
    expected = control.RUNTIME_KEYS - {"DATABASE_URL"}
    require(values.keys() <= expected and expected - values.keys() <= {"PUBLIC_SITE_URL"}
            and values["WORKSPACE_TODO_CLOUD_ENABLED"] in ("true", "false"), "channel_fields")
    require(all(isinstance(value, str) and "\0" not in value
                and (not value or value.splitlines() == [value]) for value in values.values()),
            "unsupported_channel_encoding")
    return values


def write(path, data, mode=0o600):
    """只创建新文件；在交接前持久化回执、专属配置和归属标记。"""
    with path.open("xb") as stream:
        os.fchmod(stream.fileno(), mode)
        stream.write(data)
        stream.flush()
        os.fsync(stream.fileno())
    require(control.read_file(path, public=mode == 0o644) == data, "write_failed")
    fd = os.open(path.parent, os.O_DIRECTORY | os.O_NOFOLLOW | os.O_RDONLY)
    try:
        os.fsync(fd)
    finally:
        os.close(fd)


def directory():
    """只认 root 创建的私有目录，核实设备和 inode，不沿符号链接恢复。"""
    info = ROOT.lstat()
    require(stat.S_ISDIR(info.st_mode) and info.st_uid == info.st_gid == 0
            and stat.S_IMODE(info.st_mode) == 0o700, "directory_drift")
    return [info.st_dev, info.st_ino]


def receipt(sha, network):
    """恢复只能使用本版本与原目录共同绑定的唯一标记。"""
    row = json.loads(control.read_file(RECEIPT))
    require(row["directory"] == directory() and row["revision"] == sha and row["network"] == network
            and re.fullmatch(r"reminders-[a-f0-9]{32}", row["marker"]), "receipt_drift")
    return row


def verify(cid, network, sha):
    """只比较实际设置和访问边界；不触发投递、领取或更新业务记录。"""
    row = receipt(sha, network)
    control.validate_root()
    control.owner()
    sql.verify(cid, network, row["marker"])
    settings = control.environment()
    settings.pop("DATABASE_URL")
    require(settings == channels(), "channel_drift")


def cleanup(cid, network, sha):
    """仅在本轮投递权已交还、实例已撤且没有残留制品时清理。"""
    row = receipt(sha, network)
    require(control.container() is None and set(ROOT.iterdir()) <= {CONTROL, ENV}, "worker_not_removed")
    if os.path.lexists(CONTROL):
        control.validate_root()
        require(set(CONTROL.iterdir()) <= {OWNER}, "control_files")
        if os.path.lexists(OWNER):
            require(control.owner() == "platform", "handoff_in_progress")
    if os.path.lexists(ENV):
        control.read_file(ENV)
    sql.cleanup(cid, network, row["marker"])
    if CONTROL.exists():
        OWNER.unlink(missing_ok=True)
        CONTROL.rmdir()
    ENV.unlink(missing_ok=True)
    ROOT.rmdir()
    RECEIPT.unlink()


def provision(cid, network, sha):
    """只装空槽，先记录本次归属，后建专户；全部核准后只解锁一个连接的执行器。"""
    require(not os.path.lexists(ROOT) and not os.path.lexists(RECEIPT)
            and control.container() is None, "existing_installation")
    sql.vacant(cid)
    values = channels()
    marker = "reminders-" + secrets.token_hex(16)
    ROOT.mkdir(mode=0o700)
    try:
        write(RECEIPT, json.dumps({
            "network": network, "revision": sha, "directory": directory(), "marker": marker,
        }).encode("ascii"))
    except Exception:
        ROOT.rmdir()
        raise
    phase = "mysql_create"
    try:
        password = sql.create(cid, network, marker)
        phase = "mysql_grants"
        sql.verify(cid, network, marker, locked=True)
        phase = "private_files"
        values["DATABASE_URL"] = (
            "mysql+asyncmy://pl_reminders:" + quote(password, safe="") + "@db:3306/parallellines?charset=utf8mb4"
        )
        raw = "".join(key + "=" + value + "\n" for key, value in sorted(values.items()))
        write(ENV, raw.encode("utf8"))
        CONTROL.mkdir(mode=0o700)
        CONTROL.chmod(0o755)
        write(OWNER, b"platform\n", 0o644)
        require(control.owner() == "platform" and control.environment() == values, "private_policy")
        phase = "unlock"
        require(sql.owns_user(cid, "pl_reminders", network, marker), "account_changed")
        mysql(cid, "ALTER USER " + sql.user(network) + " ACCOUNT UNLOCK")
        verify(cid, network, sha)
    except BaseException as exc:
        reason = str(exc) if isinstance(exc, Stop) else phase
        try:
            cleanup(cid, network, sha)
        except Exception:
            raise Stop(reason + "_cleanup_unconfirmed") from None
        raise Stop(reason + "_restored") from None


def execute(action, sha):
    """仅允许固定入口与完整平台版本；将所有驱动错误限制在进程内。"""
    require(os.geteuid() == 0 and HOME.resolve(strict=True) == HOME and REPO == Path("/opt/parallellines")
            and Path.cwd() == REPO and re.fullmatch("[0-9a-f]{40}", sha), "invalid_context")
    os.umask(0o077)
    cid, network = database()
    actions = {"provision": provision, "verify": verify, "cleanup": cleanup}
    actions[action](cid, network, sha)


if __name__ == "__main__":
    parser = argparse.ArgumentParser()
    parser.add_argument("action", choices=("provision", "verify", "cleanup"))
    parser.add_argument("--revision", required=True)
    args = parser.parse_args()
    try:
        execute(args.action, args.revision)
        print("reminders_account_verified action=" + args.action)
    except Exception as exc:
        code = str(exc) if isinstance(exc, Stop) else "account_" + args.action + "_failed"
        print("reminders_account_failed:" + code, file=sys.stderr)
        raise SystemExit(1) from None
