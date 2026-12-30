"""项目入口独立选版、恢复与私有健康确认。只消费预置路由目录，不执行登记、切流或业务请求。"""

import argparse
import fcntl
import hashlib
import json
import os
import re
import stat
import sys

from frontend_images import PROJECT_ENTRY, REVISION_LABEL
from project_release import BASE, ROUTES, Project, Refused, private, require, revision, run

CONTRACT = "io.parallellines.entry-contract"
CONFIG = {"ENVIRONMENT", "JWT_SECRET_KEY", "JWT_ALGORITHM", "CORS_ORIGINS"}
IMAGE_ENV = {
    "PATH", "LANG", "GPG_KEY", "PYTHON_VERSION", "PYTHON_SHA256",
    "PYTHONDONTWRITEBYTECODE", "PYTHONUNBUFFERED",
}


def environment(lines):
    """解析 Docker 的 KEY=value 列表，不允许重复覆盖，不把原值放入错误或回执。"""
    values = {}
    for line in lines:
        key, separator, value = line.partition("=")
        require(separator and key and key not in values and value.strip() and value.isprintable(), "invalid_entry_env")
        values[key] = value
    return values


class Entry(Project):
    """受信转发入口只接受自己的镜像和三处固定挂载。其他业务容器不继承入口权限。"""

    name = "entry"
    image = PROJECT_ENTRY
    command = ["uvicorn", "entry:app", "--uds", "/run/entry/api.sock", "--workers", "1",
               "--no-proxy-headers", "--no-access-log"]
    user = "0:0"
    # 各业务套接字目录由同一非 root 服务 UID 持有且模式为 0700。全部能力移除后只补此项。
    container_options = ("--cap-add", "DAC_OVERRIDE")

    def __init__(self):
        self.root = BASE / "project-entry"
        self.env = self.root / "runtime.env"
        self.receipt = self.root / "state.json"
        self.sock = self.root / "run"
        self.cache = ROUTES / "entry-cache"
        self.marker = None
        self.mounts = {"/run/entry": self.sock, "/run/parallellines-projects": ROUTES, "/run/entry-cache": self.cache}
        self.read_only = {"/run/parallellines-projects"}

    def check(self):
        """核实交接标记及入口自身的目录、配置绑定，不查询业务实例、主 API、MySQL 或 Redis。"""
        for path, mode in ((self.root, 0o700), (self.sock, 0o755), (ROUTES, 0o700), (self.cache, 0o700)):
            info = path.lstat()
            require(path.resolve(strict=True) == path and stat.S_ISDIR(info.st_mode)
                    and info.st_uid == info.st_gid == 0 and stat.S_IMODE(info.st_mode) == mode,
                    "unsafe_entry_directory")
        require(private(ROUTES / "enabled") == b"v1\n", "entry_routes_unavailable")
        require(all(path.name == "api.sock" for path in self.sock.iterdir()), "unexpected_entry_file")
        raw = private(self.env)
        values = environment(raw.decode("utf8").splitlines())
        require(values.keys() == CONFIG and values["ENVIRONMENT"] == "production"
                and values["JWT_ALGORITHM"] == "HS256", "entry_configuration_mismatch")
        origins = json.loads(values["CORS_ORIGINS"])
        require(isinstance(origins, list) and all(isinstance(item, str) and item for item in origins),
                "invalid_entry_origins")
        return hashlib.sha256(raw).hexdigest()

    def validate_image(self, config):
        """入口的授权代次、命令和用户同时匹配才可装入；签名配置只能由运行目录提供。"""
        super().validate_image(config)
        require(config["Labels"].get(CONTRACT) == "v1" and environment(config.get("Env") or []).keys() <= IMAGE_ENV,
                "invalid_entry_image")

    def installed(self, record):
        """回退也检查保留镜像的协议；不能重新启用没有当前隔离保护的旧版本。"""
        tag = super().installed(record)
        config = json.loads(run("docker", "image", "inspect", "--format", "{{json .Config}}", tag))
        self.validate_image(config)
        require(config["Labels"].get(REVISION_LABEL) == record["revision"], "entry_version_mismatch")
        return tag

    def runtime_args(self, record):
        """主机只额外注入当前入口提交，不授予上传、备份或其他角色配置。"""
        return ["--env", "ENTRY_REVISION=" + revision(record["revision"])]

    def owned(self, records):
        """确认真实容器没有额外挂载、设备、宿主网络或额外特权，再允许切换或恢复。"""
        row = super().owned(records)
        if not row:
            return None
        cfg, host = row["Config"], row["HostConfig"]
        sha = cfg["Labels"][REVISION_LABEL]
        require(cfg["Labels"].get(CONTRACT) == "v1" and cfg["Image"] == self.image + ":" + sha
                and not cfg.get("Entrypoint") and not cfg.get("ExposedPorts"), "entry_contract_mismatch")
        require(host["NetworkMode"] == "parallellines_default" and not host.get("Devices")
                and not host.get("DeviceRequests") and not host.get("VolumesFrom") and not host.get("Tmpfs")
                and host.get("CapDrop") == ["ALL"] and host.get("CapAdd") in (["DAC_OVERRIDE"], ["CAP_DAC_OVERRIDE"])
                and host.get("SecurityOpt") in (["no-new-privileges:true"], ["no-new-privileges"]),
                "entry_privileges_changed")
        # 通用操作器已验证每个源路径、目标和读写方向。入口不使用通用 /tmp 临时卷。
        require(len(row["Mounts"]) == len(self.mounts) and all(m["Type"] == "bind" for m in row["Mounts"]),
                "unexpected_entry_mount")
        values = environment(cfg["Env"])
        expected = environment(private(self.env).decode("utf8").splitlines())
        expected["ENTRY_REVISION"] = sha
        require(values.keys() <= (IMAGE_ENV | expected.keys())
                and all(values.get(k) == v for k, v in expected.items()), "entry_runtime_changed")
        return row

    def ready_result(self, selected):
        """本入口没有数据库连接，私有健康只证明运行中的服务与版本。"""
        return {"name": self.name, "revision": selected["revision"]}

    def ready(self, selected):
        """等 Uvicorn 启动和响应后再检查 Nginx 能否进入套接字，避免把创建瞬间当作最终权限。"""
        super().ready(selected)
        info = (self.sock / "api.sock").lstat()
        require(self.socket_identity(info) and not info.st_gid and info.st_nlink == 1
                and stat.S_IMODE(info.st_mode) == 0o666, "entry_socket_permissions")


def main():
    """只接受手动选版、核验和恢复；归属切换需另走平台审批。"""
    parser = argparse.ArgumentParser()
    parser.add_argument("operation", choices=("publish", "verify", "rollback", "recover"))
    parser.add_argument("revision", type=revision)
    parser.add_argument("expected")
    parser.add_argument("digest")
    args = parser.parse_args()
    try:
        require(os.geteuid() == 0 and sys.flags.isolated and sys.dont_write_bytecode, "unsafe_entry_operator")
        require(args.expected == "none" or revision(args.expected), "expected_required")
        require(re.fullmatch("[a-f0-9]{64}" if args.operation == "publish" else "none", args.digest),
                "unexpected_archive")
        project = Entry()
        fd = os.open(project.root, os.O_DIRECTORY | os.O_RDONLY | os.O_NOFOLLOW)
        try:
            fcntl.flock(fd, fcntl.LOCK_EX | fcntl.LOCK_NB)
            project.check()
            # 归属交接和版本恢复共用目录锁。已挂接的入口不得因回执丢失被重新认领为首装。
            require(not os.path.lexists(project.root / "route-pending.json"), "entry_route_pending")
            if os.path.lexists(project.root / "routes/active.map"):
                require(project.state()["current"], "missing_active_entry_receipt")
            project.apply(args)
            state = project.state()
            current = state["current"]
            before = state["previous"]
            expected = args.expected if args.operation == "recover" else args.revision
            active = current["revision"] if current else "none"
            require(state["pending"] is None and active == expected, "entry_receipt_changed")
            print(f"project=entry revision={active} previous={before['revision'] if before else 'none'} "
                  f"operation={args.operation}")
        finally:
            os.close(fd)
    except Exception as exc:
        reason = str(exc) if isinstance(exc, Refused) else type(exc).__name__
        raise SystemExit("entry_release_failed:" + reason) from None
