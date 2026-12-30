"""每个业务 API 独占镜像、套接字、锁与恢复记录。不会启动主站、数据库或其他项目。"""

import argparse
import base64
import errno
import hashlib
import io
import json
import os
from pathlib import Path
import re
import shlex
import socket
import stat
import subprocess
import sys
import tempfile
import time
import zipfile

if __name__ == "__main__":
    sys.path.insert(0, str(Path(__file__).resolve().parents[2] / ".github/scripts"))

from deploy_artifacts import revision
from frontend_images import PROJECT_APIS, REVISION_LABEL, archive_identity, verify_loaded

BASE = Path("/opt/parallellines/.deployment")
ROUTES = BASE / "project-routes"
LABEL = "io.parallellines.project"
GAMES_LABEL = "io.parallellines.game-candidates"
GAMES_DIR = Path("/opt/parallellines/var/standalone-games/accepted")
GAMES_TARGET = "/run/accepted-games"
COMMAND = ["uvicorn", "project_service:app", "--uds", "/run/project/api.sock", "--workers", "1",
           "--no-proxy-headers", "--no-access-log"]
ACTIONS = ("publish", "verify", "rollback", "recover", "connect", "disconnect", "inspect-switch")
COMMON = {"ENVIRONMENT", "DATABASE_URL", "REDIS_URL", "JWT_SECRET_KEY", "PUBLIC_SITE_URL",
          "PUBLIC_FORUM_URL", "PUBLIC_ADMIN_URL", "PUBLIC_GAMES_URL", "REFRESH_TOKEN_DAYS",
          "SLOW_REQUEST_MS", "UNIFIED_AUTH_ENABLED", "GAMES_LEGACY_REDIRECT_ENABLED"}
FEATURES = {
    "afei": ("AFEI_MODEL_PREVIEW_", "AFEI_ROOM_"),
    "wish-star": (),
    "dongjing": ("RATE_LIMIT_", "UPLOAD_", "DAILY_READING_"),
    "community": ("RATE_LIMIT_", "UPLOAD_CDN_", "UPLOAD_PUBLIC_", "UPLOAD_MAX_", "NEW_USER_",
                  "WORKSPACE_AI_", "WORKSPACE_TODO_"),
    "admin": ("ADMIN_", "UPLOAD_", "BESZEL_", "UMAMI_REPORT_", "WORKSPACE_AI_", "FABLESPACE_"),
    "parallel-life": ("WORKSPACE_AI_",),
}


class Refused(Exception):
    """仅允许固定阶段码进入工作流。"""


def require(condition, code):
    """校验失败立即终止，不输出工具回显或私有配置。"""
    if not condition:
        raise Refused(code)


def run(*args, timeout=20):
    """限时调用本地 Docker 或只读健康探针，不使用 shell。"""
    return subprocess.check_output(args, stdin=subprocess.DEVNULL, stderr=subprocess.DEVNULL, timeout=timeout)


def private(path):
    """只读管理者预置的专用小文件，不跟随软链接和额外硬链接。"""
    with os.fdopen(os.open(path, os.O_RDONLY | os.O_NOFOLLOW | os.O_NONBLOCK), "rb") as file:
        info = os.fstat(file.fileno())
        require(stat.S_ISREG(info.st_mode) and info.st_uid == 0 and info.st_nlink == 1
                and stat.S_IMODE(info.st_mode) == 0o600 and 0 < info.st_size < 65536, "private_file")
        return file.read(65536)


def persist(path, data):
    """先同步候选内容再替换同目录文件；只有明确交还才可撤下归属标记。"""
    if os.path.lexists(path):
        private(path)
    if data is None:
        path.unlink()
    else:
        with tempfile.TemporaryDirectory(dir=path.parent) as tmp:
            name = Path(tmp) / "state"
            with name.open("xb") as file:
                file.write(data)
                file.flush()
                os.fsync(file.fileno())
            name.replace(path)
    fd = os.open(path.parent, os.O_DIRECTORY | os.O_NOFOLLOW | os.O_RDONLY)
    try:
        os.fsync(fd)
    finally:
        os.close(fd)


class Project:
    """目录与镜像均由固定项目名推导，工作流不能指定其他容器或任意运行文件。"""

    command = COMMAND
    user = "10001:10001"
    container_options = ("--tmpfs", "/tmp:rw,nosuid,nodev,noexec,size=64m")

    def __init__(self, name):
        self.name = name
        self.image = "parallellines-project-" + name
        require(self.image in PROJECT_APIS, "unknown_project")
        self.root = BASE / "project-apis" / name
        self.receipt = self.root / "state.json"
        self.env = self.root / "runtime.env"
        self.sock = ROUTES / name / "run"
        self.marker = ROUTES / (name + ".active")
        self.mounts = {"/run/project": self.sock}
        # 私有图片只能看到自己的目录；反馈原件由主站写入，后台只读。
        self.read_only = set()
        folder = {"admin": "feedback", "wish-star": "wish-trees", "dongjing": "dongjing"}.get(name)
        if folder:
            dest = "/var/lib/parallellines/uploads/" + folder
            self.mounts[dest] = Path("/data/uploads/parallellines") / folder
            if name == "admin":
                self.read_only.add(dest)
        if name == "admin":
            self.mounts["/var/lib/parallellines/backups"] = Path("/data/backups/parallellines")
            self.read_only.add(GAMES_TARGET)

    def mounts_for(self, record):
        """只按原始安装回执选取挂载；回退旧管理镜像不补挂新目录。"""
        if "game_registry" not in record:
            return self.mounts
        require(self.image == "parallellines-project-admin" and record["game_registry"] == "accepted-v1",
                "invalid_game_registry")
        return {**self.mounts, GAMES_TARGET: GAMES_DIR}

    def check(self):
        """接管只认已核准的容量、独立账号和凭据。主机不代建配额或赋权。"""
        for path, uid in ((self.root, 0), (ROUTES, 0), (self.sock.parent, 0), (self.sock, 10001)):
            require(path.resolve(strict=True) == path and path.is_dir() and path.stat().st_uid == uid
                    and stat.S_IMODE(path.stat().st_mode) == 0o700, "unsafe_root")
        require(private(ROUTES / "enabled") == b"v1\n", "platform_not_prepared")
        # 只核对一次性分配回执，不实时探测主站。旧版 15 条连接预算不能与六个新池重叠。
        allocation = json.loads(private(ROUTES / "capacity.json"))
        require(allocation["api"] in (9, 12)
                and allocation == dict(version=revision(allocation["version"]), api=allocation["api"], projects=6, reserve=4),
                "invalid_capacity")
        key = private(self.sock.parent / "key")
        require(re.fullmatch(rb"[a-f0-9]{64}", key), "invalid_key")
        raw = private(self.env)
        values = {}
        for line in raw.decode().splitlines():
            name, sep, value = line.partition("=")
            require(sep and re.fullmatch("[A-Z][A-Z0-9_]*", name) and name not in values
                    and (name in COMMON or name.startswith(FEATURES[self.name]))
                    and value == value.strip() and value.isprintable(), "malformed_configuration")
            values[name] = value
        require(values.get("ENVIRONMENT") == "production" and values.get("JWT_SECRET_KEY") == key.decode()
                and {"DATABASE_URL", "REDIS_URL"} <= values.keys(),
                "wrong_configuration")
        for source in self.mounts.values():
            require(source.resolve(strict=True) == source and source.is_dir(), "mount_missing")
        return hashlib.sha256(raw).hexdigest()

    def state(self):
        """回执中只记录版本、镜像身份和配置绑定，不保存明文配置。"""
        if not os.path.lexists(self.receipt):
            require(self.marker is None or not os.path.lexists(self.marker), "missing_active_receipt")
            return {"current": None, "previous": None, "pending": None}
        saved = json.loads(private(self.receipt))
        require(set(saved) == {"current", "previous", "pending"}, "invalid_receipt")
        return saved

    def save(self, state):
        """在服务目录锁内原子推进本项目回执。"""
        persist(self.receipt, json.dumps(state, sort_keys=True).encode())

    def installed(self, record):
        """核对已保留镜像、版本、入口、平台及项目身份；不按 latest 恢复。"""
        sha = revision(record["revision"])
        require(self.check() == record["binding"], "configuration_changed")
        identity = record["identity"]
        result = verify_loaded(sha, identity["image_config_digest"], identity, image=self.image)
        require(result["native_image_id"] == record["image"], "image_changed")
        # 独立入口承接空间后不能退到只认识主站预核身份头的旧圈子。仅查本地镜像，不探测入口。
        if self.name == "community" and os.path.lexists(BASE / "project-entry/routes/active.map"):
            contract = run("docker", "image", "inspect", "--format",
                           '{{index .Config.Labels "io.parallellines.entry-space"}}', record["image"])
            require(contract.strip() == b"v1", "return_entry_before_space_rollback")
        return self.image + ":" + sha

    def validate_image(self, config):
        """只接受所选服务的固定标签、用户和命令，拒绝附加入口、卷及端口。"""
        require(config["Labels"].get(LABEL) == self.name and config["Cmd"] == self.command
                and config["User"] == self.user and not config.get("Entrypoint")
                and not config.get("ExposedPorts") and not config.get("Volumes")
                and not config.get("Healthcheck"), "invalid_image")

    def install(self, args):
        """只读取一次受限镜像流，确认单一标签和固定入口后才允许加载。"""
        capabilities = {}

        def validate(config):
            """能力由本次已核对的镜像标签决定，旧版回退不继承额外挂载。"""
            self.validate_image(config)
            if GAMES_LABEL in config["Labels"]:
                require(self.image == "parallellines-project-admin" and config["Labels"][GAMES_LABEL] == "accepted-v1",
                        "unexpected_game_registry")
                capabilities["game_registry"] = "accepted-v1"

        sha = args.revision
        with tempfile.TemporaryDirectory(dir=self.root) as tmp:
            path = Path(tmp) / "image.tar.gz"
            digest = hashlib.sha256()
            with path.open("xb") as out:
                while chunk := sys.stdin.buffer.read(1024 * 1024):
                    require(out.tell() + len(chunk) <= 512 * 1024**2, "oversized_archive")
                    out.write(chunk)
                    digest.update(chunk)
            require(args.digest == digest.hexdigest(), "archive_changed")
            proof = archive_identity(path, sha, image=self.image, check_config=validate)
            if not run("docker", "image", "ls", "--no-trunc", "-q", self.image + ":" + sha).strip():
                run("docker", "load", "-i", str(path), timeout=180)
            loaded = verify_loaded(sha, proof["image_config_digest"], proof, image=self.image)
        return dict(revision=sha, image=loaded["native_image_id"], binding=self.check(), identity=proof, **capabilities)

    def owned(self, records):
        """只接管本项目登记的运行实例，拒绝同名外来实例、额外挂载或公开端口。"""
        ids = run("docker", "ps", "-aq", "--no-trunc", "--filter", "name=^/" + self.image + "$").split()
        if not ids:
            return None
        require(len(ids) == 1, "multiple_instances")
        row, = json.loads(run("docker", "inspect", "--type", "container", ids[0].decode()))
        conf = row["Config"]
        registered = next((r for r in records if r and r["image"] == row["Image"]
                           and r["revision"] == conf["Labels"].get(REVISION_LABEL)), None)
        require(conf["Labels"].get(LABEL) == self.name and conf["Cmd"] == self.command
                and conf["User"] == self.user and row["Name"] == "/" + self.image
                and row["HostConfig"]["ReadonlyRootfs"] and not row["HostConfig"].get("PortBindings")
                and not row["HostConfig"]["Privileged"] and set(row["NetworkSettings"]["Networks"]) == {"parallellines_default"}
                and registered and registered.get("game_registry") == conf["Labels"].get(GAMES_LABEL),
                "unknown_instance")
        mounts = {m["Destination"]: Path(m["Source"]) for m in row["Mounts"] if m["Type"] == "bind"
                  and m["RW"] == (m["Destination"] not in self.read_only)}
        require(mounts == self.mounts_for(registered) and all(m["Destination"] in mounts or
                (m["Type"] == "tmpfs" and m["Destination"] == "/tmp") for m in row["Mounts"]), "mount_changed")
        return row

    def ready_result(self, selected):
        """业务 API 除版本外还须验证专户的单连接上限。"""
        return {"name": self.name, "revision": selected["revision"], "limit": 1}

    def socket_identity(self, info):
        """私有套接字归当前服务的固定 UID 所有，禁止清理其他用户的文件。"""
        return stat.S_ISSOCK(info.st_mode) and info.st_uid == int(self.user.partition(":")[0])

    def ready(self, selected):
        """只走本服务的 Unix 套接字核对就绪合同，不依赖主站在线。"""
        row = self.owned([selected])
        require(row and row["State"]["Running"], "not_running")
        sock = self.sock / "api.sock"
        deadline = time.monotonic() + 45
        for i in range(24):
            try:
                info = sock.lstat()
                require(self.socket_identity(info), "invalid_socket")
                data = run("curl", "-q", "--fail", "--silent", "--noproxy", "*", "--unix-socket", str(sock),
                           "--connect-timeout", "1", "--max-time", "7", "--max-filesize", "2048",
                           "http://localhost/readyz", timeout=9)
                require(json.loads(data) == self.ready_result(selected), "unexpected_version")
                require(self.owned([selected])["Id"] == row["Id"], "instance_changed")
                return
            except (FileNotFoundError, subprocess.SubprocessError):
                if i == 23 or time.monotonic() >= deadline:
                    raise
                time.sleep(1.5)

    def runtime_args(self, record):
        """API 使用原上传及备份目录；独立任务只注入自己的运行标识。"""
        return ["--env", "UPLOAD_STORAGE_PATH=/var/lib/parallellines/uploads",
                "--env", "BACKUP_STORAGE_PATH=/var/lib/parallellines/backups"]

    def select(self, record, owned):
        """先排空唯一旧实例再启动保留镜像，不并行占池；空目标只用于撤销首装失败。"""
        if record:
            tag = self.installed(record)
            mounts = self.mounts_for(record)
            if GAMES_TARGET in mounts:
                # 第一次安装可先有空目录。后台换版不依赖任何游戏上线、在用数量或健康。
                require(GAMES_DIR.parent.parent.resolve(strict=True) == GAMES_DIR.parent.parent,
                        "unsafe_registry_root")
                for directory in (GAMES_DIR.parent, GAMES_DIR):
                    try:
                        directory.mkdir(mode=0o755)
                    except FileExistsError:
                        pass  # 游戏也可以先创建，下面仍核对目录身份。
                    else:
                        directory.chmod(0o755)
                    info = directory.lstat()
                    require(stat.S_ISDIR(info.st_mode) and not info.st_mode & 0o022,
                            "unsafe_registry_directory")
                require(GAMES_DIR.stat().st_uid == 0 and stat.S_IMODE(GAMES_DIR.stat().st_mode) == 0o755,
                        "unsafe_registry_owner")
        row = self.owned(owned)
        if row:
            if record and row["Image"] == record["image"] and row["State"]["Running"]:
                self.ready(record)
                return
            if row["State"]["Status"] not in ("created", "exited"):
                run("docker", "stop", "--timeout", "-1", row["Id"], timeout=150)
            stopped = self.owned(owned)
            require(stopped and stopped["Id"] == row["Id"] and stopped["State"]["Status"] in ("created", "exited"),
                    "drain_unconfirmed")
            run("docker", "rm", row["Id"])
        sock = self.sock / "api.sock" if self.sock else None
        if sock and os.path.lexists(sock):
            info = sock.lstat()
            require(any(owned) and self.socket_identity(info) and info.st_nlink == 1, "unowned_socket")
            with socket.socket(socket.AF_UNIX) as probe:
                probe.settimeout(2)
                require(probe.connect_ex(str(sock)) == errno.ECONNREFUSED, "live_socket")
            sock.unlink()
        if not record:
            return
        options = []
        for path, src in mounts.items():
            flags = ",readonly" if path in self.read_only else ""
            options.extend(["--mount", f"type=bind,source={src},target={path}{flags}"])
        run("docker", "run", "-d", "--name", self.image, "--pull", "never", "--restart", "unless-stopped",
            "--read-only", "--network", "parallellines_default", "--cap-drop", "ALL",
            "--security-opt", "no-new-privileges:true", *self.container_options,
            "--env-file", str(self.env), *self.runtime_args(record), *options, tag, timeout=90)
        self.ready(record)

    def restore(self, state):
        """按未决回执恢复精确前像，首装失败不触及任何在用项目。"""
        self.select(state["current"], [state["current"], state["pending"]])
        self.save({**state, "pending": None})

    def inspect_switch(self, args):
        """仅核对圈子的未决版本、容器生命周期和私有就绪，不更改配置或实例。"""
        require(self.name == "community", "unexpected_inspection_project")
        state = self.state()
        current, pending = state["current"], state["pending"]
        require(current and current["revision"] == args.expected and pending
                and pending["revision"] == args.revision, "unexpected_switch_receipt")
        row = self.owned([current, pending])
        actions = ("create", "start", "stop", "die", "destroy", "restart", "kill")
        since = max(int(self.receipt.stat().st_mtime) - 1, int(time.time()) - 86400)
        events = run("docker", "events", "--since", str(since), "--until", str(int(time.time())),
                     "--filter", "type=container", "--filter", f"label={LABEL}=community",
                     *(item for action in actions for item in ("--filter", "event=" + action)),
                     "--format", '{{.Action}} {{.Actor.ID}} {{index .Actor.Attributes "name"}} {{.TimeNano}}',
                     timeout=12)
        for event in events.decode().splitlines():
            action, cid, name, stamp = event.split()
            if name == self.image and action in actions and re.fullmatch("[a-f0-9]{64}", cid) and stamp.isdecimal():
                print(f"community_event={action} instance={cid[:12]} timestamp_ns={stamp}")
        if not row:
            print("community_instance=absent ready=0")
            return
        selected = pending if row["Image"] == pending["image"] else current
        live = row["State"]
        status = live["Status"]
        require(status in ("created", "running", "paused", "restarting", "removing", "exited", "dead"),
                "unexpected_container_status")
        ready = False
        sock = self.sock / "api.sock"
        if status == "running" and os.path.lexists(sock) and self.socket_identity(sock.lstat()):
            try:
                reply = run("curl", "-q", "--fail", "--silent", "--noproxy", "*", "--unix-socket", str(sock),
                            "--connect-timeout", "1", "--max-time", "3", "--max-filesize", "2048",
                            "http://localhost/readyz", timeout=5)
                ready = json.loads(reply) == self.ready_result(selected)
            except (subprocess.SubprocessError, ValueError):
                ready = False  # 探测失败只记录未就绪，不输出响应或异常正文。
        print(f"community_instance={row['Id'][:12]} revision={selected['revision']} status={status} "
              f"restarts={int(row['RestartCount'])} exit={int(live['ExitCode'])} ready={int(ready)}")

    def apply(self, args):
        """所有版本变化均以调用者明确的当前版本为前置。路由交接是独立动作。"""
        state = self.state()
        current, pending = state["current"], state["pending"]
        actual = current["revision"] if current else "none"
        require(args.expected == actual, "unexpected_current")
        connected = self.marker is not None and os.path.lexists(self.marker)
        if connected:
            require(private(self.marker) == b"v1\n", "unexpected_marker")
        if args.operation == "recover":
            require(pending and pending["revision"] == args.revision, "wrong_pending")
            self.restore(state)
            return
        require(not pending, "recover_first")
        if current and args.operation != "disconnect":
            self.installed(current)
        if args.operation in ("connect", "verify", "disconnect"):
            require(current and args.revision == actual, "wrong_target")
            if args.operation == "disconnect":
                # 应急交还不要求故障版还在运行，但必须与原始登记及受控配置对应。
                require(connected and self.check() == current["binding"], "not_connected")
                persist(self.marker, None)
            else:
                self.ready(current)
                if args.operation == "connect":
                    require(not connected, "already_connected")
                    persist(self.marker, b"v1\n")
            return
        require(actual != args.revision, "already_current")
        if args.operation == "rollback":
            target = state["previous"]
            require(target and target["revision"] == args.revision, "unknown_rollback")
        else:
            target = self.install(args)
        self.installed(target)
        self.owned([current])
        require(current or self.sock is None or not os.path.lexists(self.sock / "api.sock"), "orphan_socket")
        armed = {**state, "pending": target}
        self.save(armed)
        try:
            self.select(target, [current])
            self.save(dict(current=target, previous=current, pending=None))
        except subprocess.TimeoutExpired:
            # Docker 命令超时不代表守护进程已完成。保留未决记录，禁止并发补启或重复停机。
            raise Refused("command_outcome_unknown_recover") from None
        except Exception:
            if self.state() == armed:
                self.restore(armed)
                raise Refused("switch_failed_restored") from None
            raise


def operator(*, jobs=False, entry=False):
    """受信操作器随调用送达，不要求主站工作树、镜像或代理在线。"""
    require(not (jobs and entry), "ambiguous_operator")
    controller = "project_release"
    folder = Path(__file__).resolve().parents[2] / ".github/scripts"
    output = io.BytesIO()
    with zipfile.ZipFile(output, "w", compression=zipfile.ZIP_DEFLATED) as archive:
        archive.writestr("project_release.py", Path(__file__).read_bytes())
        if jobs:
            archive.writestr("job_release.py", (folder.parents[1] / "deploy/project-jobs/release_jobs.py").read_bytes())
            controller = "job_release"
        if entry:
            archive.writestr("entry_release.py", (folder.parents[1] / "deploy/project-entry/release_entry.py").read_bytes())
            controller = "entry_release"
        for file in ("deploy_artifacts.py", "frontend_images.py"):
            archive.writestr(file, (folder / file).read_bytes())
    payload = base64.b64encode(output.getvalue()).decode("ascii")
    require(len(payload) < 90000, "operator_too_large")
    code = f"""import sys,os,base64,pathlib,tempfile
os.umask(0o077)
with tempfile.TemporaryDirectory() as tmp:
    file=pathlib.Path(tmp)/"op.zip"
    file.write_bytes(base64.b64decode({payload!r},validate=True))
    sys.path.insert(0,str(file))
    import {controller} as entry
    entry.main()
"""
    return shlex.join(["sudo", "-n", "python3", "-I", "-B", "-c", code])


def main():
    """固定动作入口，私有目录预置后只锁所选项目。"""
    import fcntl

    parser = argparse.ArgumentParser()
    parser.add_argument("operation", choices=ACTIONS)
    parser.add_argument("name")
    parser.add_argument("revision", type=revision)
    parser.add_argument("expected")
    parser.add_argument("digest")
    args = parser.parse_args()
    try:
        require(os.geteuid() == 0 and sys.flags.isolated and sys.dont_write_bytecode, "unsafe_operator")
        require(args.expected == "none" or revision(args.expected), "expected_required")
        require((args.operation == "publish" and re.fullmatch("[0-9a-f]{64}", args.digest))
                or (args.operation != "publish" and args.digest == "none"), "unexpected_archive")
        project = Project(args.name)
        fd = os.open(project.root, os.O_DIRECTORY | os.O_RDONLY | os.O_NOFOLLOW)
        try:
            fcntl.flock(fd, fcntl.LOCK_EX | fcntl.LOCK_NB)
            if args.operation == "inspect-switch":
                project.inspect_switch(args)
                return
            project.check()
            project.apply(args)
            current = project.state()["current"]
            print(f"project={args.name} revision={current['revision'] if current else 'none'} "
                  f"connected={int(os.path.lexists(project.marker))}")
        finally:
            os.close(fd)
    except Exception as exc:
        raise SystemExit("project_release_failed:" + (str(exc) if isinstance(exc, Refused)
                                                    else type(exc).__name__)) from None


if __name__ == "__main__":
    require(sys.argv[1:] in (["operator"], ["job-operator"], ["entry-operator"]), "operator_only")
    print(operator(jobs=sys.argv[1] == "job-operator", entry=sys.argv[1] == "entry-operator"))
