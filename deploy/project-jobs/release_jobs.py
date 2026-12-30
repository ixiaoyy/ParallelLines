"""任务版本管理。复用项目镜像前像与中断恢复，调度权与换版严格分离。"""

import argparse
import fcntl
import hashlib
import json
import os
import re
import stat
import subprocess
import sys
import tempfile
import time
from pathlib import Path

from frontend_images import PROJECT_JOBS
from project_release import BASE, Project, Refused, private, require, revision, run

HOME = BASE / "project-jobs"
TARGET = "/run/parallellines-job-owners"
OPERATIONS = ("publish", "verify", "recover", "rollback", "pause", "resume", "return-platform")
COMMON = {"ENVIRONMENT", "DATABASE_URL", "BACKGROUND_JOB_POLL_SECONDS", "BACKGROUND_JOB_BATCH_SIZE",
          "BACKGROUND_JOB_RETRY_DELAY_SECONDS"}
FLAGS = {"afei": set(), "desk": {"WORKSPACE_RESEARCH_ENABLED"},
         "admin": {"ADMIN_AUTOMATION_ENABLED", "ADMIN_AUTOMATION_NETWORK_ENABLED", "REDIS_URL"}}
# 交接时只读取通用执行器实际生效的开关与调度参数，不展开进程环境或数据库配置。
POLICY = """
import json
from app.core.config import get_settings
from app.workers.background_jobs import _configured_enqueue_scheduled, _configured_worker_queues
settings = get_settings()
queues = _configured_worker_queues()
print(json.dumps({
    "scheduled": _configured_enqueue_scheduled(),
    "maintenance": queues is None or "maintenance" in queues,
    "mail": queues is None or "mail" in queues,
    "WORKSPACE_RESEARCH_ENABLED": settings.workspace_research_enabled,
    "ADMIN_AUTOMATION_ENABLED": settings.admin_automation_enabled,
    "ADMIN_AUTOMATION_NETWORK_ENABLED": settings.admin_automation_network_enabled,
    "REDIS_URL": bool(settings.redis_url),
    "BACKGROUND_JOB_POLL_SECONDS": settings.background_job_poll_seconds,
    "BACKGROUND_JOB_BATCH_SIZE": settings.background_job_batch_size,
    "BACKGROUND_JOB_RETRY_DELAY_SECONDS": settings.background_job_retry_delay_seconds,
}))
"""


class Worker(Project):
    """每个任务进程独立保存镜像与配置回执，只读挂载本项目的调度目录。"""

    command = ["python", "-B", "runner.py"]

    def __init__(self, name):
        self.name = name
        self.image = "parallellines-jobs-" + name
        require(self.image in PROJECT_JOBS, "unknown_job_role")
        self.root = HOME / name
        self.control = HOME / "owners" / name
        self.receipt = self.root / "state.json"
        self.env = self.root / "runtime.env"
        self.marker = self.sock = None
        self.mounts = {f"{TARGET}/{name}": self.control}
        self.read_only = set(self.mounts)

    def owner(self):
        """状态只由 root 在受控目录内原子替换，不从项目运行环境读取。"""
        with os.fdopen(os.open(self.control / "owner", os.O_RDONLY | os.O_NOFOLLOW | os.O_NONBLOCK), "rb") as file:
            info = os.fstat(file.fileno())
            raw = file.read(16)
            require(info.st_uid == 0 and stat.S_ISREG(info.st_mode) and info.st_nlink == 1
                    and stat.S_IMODE(info.st_mode) == 0o644
                    and raw in (b"paused\n", b"platform\n", b"project\n"), "invalid_owner")
            return raw.decode().strip()

    def check(self):
        """仅验证预置回执、本项目专户和最小开关，拒绝邮件凭据、平台令牌和额外变量。"""
        require(not os.path.lexists(BASE / "job-mount-pending.json"), "job_admission_pending")
        for path, mode in ((HOME, 0o700), (self.root, 0o700), (self.control, 0o755)):
            require(path.resolve(strict=True) == path and path.is_dir() and not path.stat().st_uid
                    and stat.S_IMODE(path.stat().st_mode) == mode, "unsafe_jobs_directory")
        receipt = json.loads(private(HOME / "capacity.json"))
        require(receipt == dict(version=revision(receipt["version"]), api=9, projects=6, jobs=3, reserve=4),
                "job_capacity_not_reserved")
        raw = private(self.env)
        values = {}
        for line in raw.decode().splitlines():
            key, sep, value = line.partition("=")
            require(sep and key not in values and key in COMMON | FLAGS[self.name]
                    and value and value.isprintable() and value == value.strip(), "invalid_job_env")
            values[key] = value
        require(values["ENVIRONMENT"] == "production" and FLAGS[self.name] <= values.keys()
                and re.fullmatch(r"mysql\+asyncmy://pl_" + self.name
                                 + r"_jobs:[^@/]+@db:3306/parallellines\?charset=utf8mb4", values["DATABASE_URL"]),
                "job_account_mismatch")
        if self.name == "admin":
            require(re.fullmatch(r"redis://pl_admin_jobs:[^@/]+@redis:6379/0", values["REDIS_URL"]),
                    "admin_cache_mismatch")
        self.interval = int(values.get("BACKGROUND_JOB_POLL_SECONDS", "5"))
        self.policy = {
            "BACKGROUND_JOB_POLL_SECONDS": self.interval,
            "BACKGROUND_JOB_BATCH_SIZE": int(values.get("BACKGROUND_JOB_BATCH_SIZE", "25")),
            "BACKGROUND_JOB_RETRY_DELAY_SECONDS": int(values.get("BACKGROUND_JOB_RETRY_DELAY_SECONDS", "60")),
        }
        require(self.interval > 0 and self.policy["BACKGROUND_JOB_BATCH_SIZE"] > 0, "invalid_job_interval")
        for key in FLAGS[self.name]:
            if key == "REDIS_URL":
                self.policy[key] = True
                continue
            raw_flag = values[key].lower()
            on = {"1", "true", "yes", "on", "y", "t"}
            require(raw_flag in on | {"0", "false", "no", "off", "n", "f"}, "invalid_job_flag")
            self.policy[key] = raw_flag in on
        self.owner()
        return hashlib.sha256(raw).hexdigest()

    def runtime_args(self, record):
        """任务容器不继承上传、备份、网关或外部模型配置。"""
        return ["--env", "JOB_PROJECT=" + self.name, "--env", "JOB_REVISION=" + record["revision"]]

    def ready(self, selected):
        """只确认私有进程已经核过数据库角色和当前版本，不执行调度或业务探测。"""
        row = self.owned([selected])
        require(row and row["State"]["Running"], "jobs_not_running")
        for attempt in range(20):
            try:
                value = run("docker", "exec", row["Id"], "cat", "/tmp/job-state", timeout=4)
                sha, phase, stamp, generation = value.decode().split()
                expected = ("idle", "claimed") if self.owner() == "project" else ("standby",)
                if (sha == selected["revision"] and phase in expected
                        and int(generation) == (self.control / "owner").lstat().st_ino
                        and 0 <= time.monotonic() - int(stamp) < max(60, self.interval * 2)):
                    require(self.owned([selected])["Id"] == row["Id"], "job_instance_changed")
                    return
            except subprocess.CalledProcessError:
                # 首次就绪前还没有心跳文件，不重启、也不自动补跑任何任务。
                if attempt == 19:
                    raise
            time.sleep(1)
        raise Refused("job_heartbeat_missing")

    def transfer(self, action, current):
        """同一目录租约排空原批次，必须先暂停才能变更归属。只在明确交还时要求通用进程可用。"""
        desired = {"pause": "paused", "resume": "project", "return-platform": "platform"}[action]
        if desired == "project":
            self.ready(current)
        if desired == "platform":
            require_platform_worker(self.name, self.policy)
        fd = os.open(self.control, os.O_DIRECTORY | os.O_RDONLY | os.O_NOFOLLOW)
        try:
            fcntl.flock(fd, fcntl.LOCK_EX | fcntl.LOCK_NB)
            require((self.owner() == "paused") != (desired == "paused"), "pause_required")
            if self.owner() == "platform":
                # 首次从通用进程交出任务时核对挂载；后续本项目暂停不依赖平台。
                require_platform_worker(self.name, self.policy)
            with tempfile.TemporaryDirectory(dir=self.control) as tmp:
                marker = Path(tmp) / "owner"
                with marker.open("xb") as file:
                    file.write((desired + "\n").encode())
                    os.fchmod(file.fileno(), 0o644)
                    file.flush()
                    os.fsync(file.fileno())
                marker.replace(self.control / "owner")
            os.fsync(fd)
            require(self.owner() == desired, "owner_write_failed")
        finally:
            os.close(fd)
        if desired == "project":
            # 标记已生效后只等待本代回执；超时不自动改归属或重发可能已执行的任务。
            self.ready(current)

    def apply(self, args):
        """换版和恢复不领取执行权；归属动作只接受该项目当前精确版本。"""
        if args.operation in ("pause", "resume", "return-platform"):
            state = self.state()
            current = state["current"]
            require(current and not state["pending"] and current["revision"] == args.expected == args.revision
                    and current["binding"] == self.check(), "job_version_changed")
            self.transfer(args.operation, current)
            return
        if args.operation != "verify":
            require(self.owner() != "project", "pause_required")
        super().apply(args)


def require_platform_worker(project, expected):
    """首次交接及明确交还前核对通用执行器的配置、功能开关与同一个只读控制目录。"""
    cid = run("docker", "ps", "-q", "--no-trunc", "--filter", "label=com.docker.compose.project=parallellines",
              "--filter", "label=com.docker.compose.service=worker").decode().strip()
    require(re.fullmatch("[a-f0-9]{64}", cid), "platform_worker_missing")
    row, = json.loads(run("docker", "inspect", "--type", "container", cid))
    require(row["State"]["Running"] and row["Config"]["Labels"].get("io.parallellines.job-ownership") == "v1"
            and "PROJECT_JOB_OWNERS=v1" in row["Config"]["Env"]
            and any(m["Source"] == str(HOME / "owners") and m["Destination"] == TARGET
                    and m["Type"] == "bind" and not m["RW"] for m in row["Mounts"]), "platform_control_missing")
    policy = json.loads(run("docker", "exec", cid, "python", "-B", "-c", POLICY))
    require(policy["scheduled"] and policy["maintenance"] and (project != "desk" or policy["mail"])
            and all(policy[key] == value for key, value in expected.items()), "platform_job_policy_changed")
    return policy


def main():
    """只接收固定动作、项目和完整版本；锁争用或 Docker 结果未知时停止。"""
    parser = argparse.ArgumentParser()
    parser.add_argument("operation", choices=OPERATIONS)
    parser.add_argument("name", choices=FLAGS)
    parser.add_argument("revision", type=revision)
    parser.add_argument("expected")
    parser.add_argument("digest")
    args = parser.parse_args()
    try:
        require(os.geteuid() == 0 and sys.flags.isolated and sys.dont_write_bytecode, "unsafe_operator")
        require(args.expected == "none" or revision(args.expected), "invalid_expected")
        require(re.fullmatch("[a-f0-9]{64}" if args.operation == "publish" else "none", args.digest), "invalid_image_digest")
        project = Worker(args.name)
        fd = os.open(project.root, os.O_DIRECTORY | os.O_RDONLY | os.O_NOFOLLOW)
        try:
            fcntl.flock(fd, fcntl.LOCK_EX | fcntl.LOCK_NB)
            # 新的自动预置未确认时禁止发布候选；原来手工登记的环境沿用既有检查。
            admission = project.root / "admission.json"
            if os.path.lexists(admission):
                record = json.loads(private(admission))
                require(record["project"] == project.name and record["phase"] == "ready", "job_admission_pending")
            project.check()
            project.apply(args)
            current = project.state()["current"]
            print(f"jobs={args.name} revision={current['revision'] if current else 'none'} owner={project.owner()}")
        finally:
            os.close(fd)
    except Exception as exc:
        raise SystemExit("job_release_failed:" + (str(exc) if isinstance(exc, Refused) else type(exc).__name__)) from None
