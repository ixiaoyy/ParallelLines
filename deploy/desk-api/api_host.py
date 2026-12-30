"""单实例私有 API 的固定运行配方。仅在授权交接时使用，不读取或修改平台配置、账号和网关。"""

from contextlib import contextmanager
import errno
import hashlib
import json
import os
from pathlib import Path
import re
import socket
import stat
import subprocess
import time
import api_profile as profile

from deploy_artifacts import revision
from frontend_images import REVISION_LABEL, verify_loaded

ROOT = Path("/opt/parallellines/.deployment") / profile.SERVICE
RUN = ROOT / "run"
SOCKET = RUN / "api.sock"
ENV = ROOT / "runtime.env"
PROJECT = profile.PROJECT
SERVICE = profile.SERVICE
NETWORK = "parallellines_default"
USER = profile.USER
CMD = profile.CMD
BASE_ENV = {"PATH", "LANG", "GPG_KEY", "PYTHON_VERSION", "PYTHON_SHA256",
            "PYTHONDONTWRITEBYTECODE", "PYTHONUNBUFFERED"}
MAX_FILE = 65536


class ContractError(ValueError):
    """只接受本操作器内写死的校验码，不用于保存驱动异常。"""


@contextmanager
def step(name):
    """保留离失败最近的固定步骤，不改变原异常类型或恢复控制流。"""
    try:
        yield
    except Exception as exc:
        if not hasattr(exc, "desk_step"):
            exc.desk_step = name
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
    return getattr(exc, "desk_step", "operator") + "_" + kind


def require(condition, code):
    """校验条件失败时只返回固定分类，不输出配置、路径或异常上下文。"""
    if not condition:
        raise ContractError(code)


def digest(data):
    """以文件原始字节核对配方、回执和主机本地配置的一致性。"""
    return hashlib.sha256(data).hexdigest()


def encode(value):
    """固定 JSON 编码使同一版本各运行配方的摘要都可在交付前确定。"""
    return (json.dumps(value, sort_keys=True, separators=(",", ":")) + "\n").encode("ascii")


def private_file(path):
    """只读本目录内由 root 控制的普通小文件，拒绝软链接及多重硬链接。"""
    with os.fdopen(os.open(path, os.O_RDONLY | os.O_NOFOLLOW | os.O_NONBLOCK), "rb") as stream:
        info = os.fstat(stream.fileno())
        require(stat.S_ISREG(info.st_mode) and info.st_uid == info.st_gid == 0 and stat.S_IMODE(info.st_mode) == 0o600
                and info.st_nlink == 1 and 0 < info.st_size <= MAX_FILE, "invalid_private_file")
        return stream.read(MAX_FILE + 1)


def check_root():
    """必须先由运维准备受控目录，不代建挂载点或放宽权限。"""
    require(ROOT.resolve(strict=True) == ROOT and ROOT.is_dir(), "invalid_root")
    info = ROOT.stat()
    require(info.st_uid == info.st_gid == 0 and stat.S_IMODE(info.st_mode) == 0o700, "unsafe_root")
    info = RUN.lstat()
    require(stat.S_ISDIR(info.st_mode) and info.st_uid == info.st_gid == profile.UID
            and stat.S_IMODE(info.st_mode) == 0o700, "unsafe_run_directory")
    require(all(p.name in {"api.sock", "active"} for p in RUN.iterdir()), "unexpected_run_file")


def active():
    """标记仅供将来平台显式接管流量，独立操作器从不创建、删除或改写它。"""
    marker = RUN / "active"
    if not os.path.lexists(marker):
        return False
    require(private_file(marker) == b"v1\n", "invalid_handoff")
    return True


def environment(data):
    """只接受严格的 raw KEY=value 文件；数据库角色及依赖授权另由应用核实。"""
    values = {}
    for line in data.decode("utf-8").splitlines():
        key, sep, value = line.partition("=")
        require(sep and key not in values and value and value == value.strip()
                and all(ch.isprintable() for ch in value), "malformed_environment")
        values[key] = value
    profile.validate(values, require)
    return values


CONTRACT = "io.parallellines.desk-contract"
VERSION = "shares-research-v1"
EXTENDED = ROOT.parent / "project-routes/desk-extended.active"
ROUTING = "io.parallellines.desk-routing"
# 各显式交接的模块独立锁定双端协议，不能因为另一个模块仍未接管而要求联动升级。
PRIVATE_MODULES = {
    EXTENDED.with_name("desk-ai.active"): ("ai", "plan-v1"),
    EXTENDED.with_name("desk-reader.active"): ("reader", "read-v1"),
}
SWITCHES = ("WORKSPACE_TODO_CLOUD_ENABLED", "WORKSPACE_MINI_SHARE_ENABLED", "WORKSPACE_RESEARCH_ENABLED")


def enabled_flags(values):
    """与应用的布尔配置对齐；缺省关闭，不把无法解析的输入当作关闭。"""
    flags = {}
    for name, raw in values.items():
        key = name.upper()
        if key not in SWITCHES or raw is None:
            continue
        value = str(raw).lower()
        require(key not in flags and value in ("1", "true", "yes", "on", "t", "y",
                                               "0", "false", "no", "off", "f", "n"), "invalid_desk_flag")
        flags[key] = value in ("1", "true", "yes", "on", "t", "y")
    return {key for key, enabled in flags.items() if enabled}


def forwards_extended(values):
    """新协议标签只表示具备能力，主站显式选择 socket 才把分享与订阅交给工作台。"""
    if os.path.lexists(EXTENDED):
        require(private_file(EXTENDED) == (VERSION + "\n").encode()
                and values.get("PROJECT_ROUTES") == "v1" and "WORKSPACE_EXTENDED_TRANSPORT" not in values,
                "desk_route_conflict")
        return True
    mode = values.get("WORKSPACE_EXTENDED_TRANSPORT", "embedded")
    require(mode in ("embedded", "socket"), "invalid_extended_transport")
    return mode == "socket"


def service_contract(record, *, connecting=None):
    """只读工作台已安装镜像的协议；无标签仅代表首批七项旧版，不接受未知代次。"""
    labels = json.loads(command("docker", "image", "inspect", "--format",
                                "{{json .Config.Labels}}", record["image"]))
    require(labels and labels.get(REVISION_LABEL) == record["revision"]
            and labels.get(CONTRACT) in (None, VERSION), "desk_upgrade_required")
    for marker, (name, version) in PRIVATE_MODULES.items():
        if marker == connecting or os.path.lexists(marker):
            require(labels.get("io.parallellines.desk-" + name) == version, f"desk_{name}_upgrade_required")
    return labels.get(CONTRACT)


def check_pair(platform_contract, platform_env, record):
    """旧主站仍自行处理分享和订阅；新主站只能接入同代协议且开关一致的工作台。"""
    if platform_contract is None:
        return
    require(platform_contract == VERSION, "unknown_platform_contract")
    if not forwards_extended(platform_env):
        return
    require(service_contract(record) == VERSION, "desk_upgrade_required")
    require(enabled_flags(platform_env) == enabled_flags(environment(private_file(ENV))),
            "desk_switch_mismatch")


def before_platform_switch(candidate, platform_env, current_api=None):
    """主站停机前核对真实服务、开关、原始版本回执和套接字，禁止先换主站再补服务。"""
    labels = candidate["Config"]["Labels"]
    require(labels.get(CONTRACT) == VERSION, "missing_platform_contract")
    # 已生效的 AI 与网页读取只核对各自协议，不等待工作台或其他应用在线。
    for marker, (name, version) in PRIVATE_MODULES.items():
        if os.path.lexists(marker):
            require(private_file(marker) == (version + "\n").encode()
                    and labels.get("io.parallellines.desk-" + name) == version
                    and platform_env.get("PROJECT_ROUTES") == "v1"
                    and platform_env.get("WORKSPACE_TRANSPORT") == "socket",
                    f"desk_{name}_route_unsupported")
    if not forwards_extended(platform_env):
        # 现网 7 项的接口与首切前相同，不因主站先具备新版转发能力而要求旧服务提前增权。
        return
    if os.path.lexists(EXTENDED):
        require(labels.get(ROUTING) == "marker-v1", "desk_route_unsupported")
    if current_api and current_api["Labels"].get(CONTRACT) == VERSION:
        # 同代且开关完全相同的发布不需要等待独立服务恢复。
        previous = dict(item.split("=", 1) for item in current_api["Env"] if "=" in item)
        if forwards_extended(previous) and enabled_flags(previous) == enabled_flags(platform_env):
            return
    check_root()
    data = json.loads(private_file(ROOT / "state.json"))
    current = data["current"]
    require(current and not data["pending"], "desk_release_pending")
    check_pair(labels[CONTRACT], platform_env, current)
    ready(current)


def before_service_switch(record):
    """普通换版只在本组件已接管的协议内进行；协议迁移不能夹带在日常发布里。"""
    current = json.loads(private_file(ROOT / "state.json"))["current"]
    require(current and current["binding"] == record["binding"], "runtime_settings_changed")
    contract = service_contract(record)
    if current != record:
        require(contract == service_contract(current), "desk_protocol_change")
    if enabled_flags(environment(private_file(ENV))).intersection(SWITCHES[1:]):
        require(contract == VERSION, "desk_upgrade_required")


def mounts():
    """只传给工作台账号私有套接字目录，不共享上传、备份、主站配置或身份凭据。"""
    return [{"type": "bind", "source": str(RUN), "target": profile.RUNTIME,
             "bind": {"create_host_path": False}}]


def recipe(sha):
    """独立 Compose 工程只有一个进程；对外零端口，默认网络仅用于访问必要后端。"""
    service = {
        "image": profile.IMAGE + ":" + revision(sha), "container_name": profile.IMAGE,
        "pull_policy": "never", "restart": "unless-stopped", "user": USER,
        "env_file": [{"path": str(ENV), "format": "raw", "required": True}],
        "environment": profile.injected(sha),
        "command": CMD, "read_only": True, "security_opt": ["no-new-privileges:true"],
        "cap_drop": ["ALL"], "tmpfs": ["/tmp:rw,nosuid,nodev,noexec,size=64m,mode=1777"],
        "volumes": mounts(), "networks": ["db"], "stop_grace_period": "60s",
    }
    return encode({"name": PROJECT, "services": {SERVICE: service},
                   "networks": {"db": {"name": NETWORK, "external": True}}})


def command(*args, timeout=15, quiet=False):
    """限时执行固定命令。只在内存核对返回值，不把工具输出或服务配置转入日志。"""
    result = subprocess.run(
        args, timeout=timeout, check=True, stdin=subprocess.DEVNULL, stderr=subprocess.DEVNULL,
        stdout=subprocess.DEVNULL if quiet else subprocess.PIPE,
    )
    return result.stdout


def check_image(sha, identity):
    """沿用现有 classic/containerd 双存储核对；不能拿 Runner 的 ID 替代宿主机身份。"""
    result = verify_loaded(sha, identity["image_config_digest"], identity, image=profile.IMAGE)
    return result["native_image_id"]


def compose_args(sha):
    """仅执行本次版本回执固定的配方，不自动寻找工作树或用户的 .env。"""
    return ["docker", "compose", "--project-name", PROJECT, "--env-file", "/dev/null",
            "-f", str(ROOT / (revision(sha) + ".compose.json"))]


def container():
    """核对固定名称、服务和项目。拒绝额外副本、遗留同名容器和手工启动的服务实例。"""
    fields = ('{{.ID}}|{{.Image}}|{{.Names}}|{{.Label "com.docker.compose.project"}}'
              '|{{.Label "com.docker.compose.service"}}')
    ids = []
    for row in command("docker", "ps", "-a", "--no-trunc", "--format", fields).decode().splitlines():
        cid, image, name, project, service = row.split("|")
        if project == PROJECT or name == profile.IMAGE or image.startswith(profile.IMAGE + ":"):
            require(project == PROJECT and name == profile.IMAGE and service == SERVICE
                    and re.fullmatch("[0-9a-f]{64}", cid), "unexpected_container")
            ids.append(cid)
    require(len(ids) <= 1, "multiple_containers")
    return ids[0] if ids else None


def inspect_owned(cid, records):
    """仅接受当前回执或中断回执拥有的确切容器，核对进程、镜像、网络和挂载。"""
    row, = json.loads(command("docker", "inspect", "--type", "container", cid))
    conf, host = row["Config"], row["HostConfig"]
    sha = conf["Labels"].get(REVISION_LABEL)
    owned = next((r for r in records if r and r["revision"] == sha), None)
    require(owned and owned["image"] == row["Image"] and conf["Image"] == profile.IMAGE + ":" + sha
            and row["Id"] == cid and conf["User"] == USER and not conf.get("Entrypoint")
            and conf["Cmd"] == CMD and not conf.get("ExposedPorts")
            and host["ReadonlyRootfs"] and not host.get("PortBindings")
            and set(row["NetworkSettings"]["Networks"]) == {NETWORK}, "runtime_identity_drift")
    want = {(item["source"], item["target"]) for item in mounts()}
    actual = set()
    for item in row["Mounts"]:
        if item["Type"] == "tmpfs" and item["Destination"] == "/tmp":
            continue
        require(item["Type"] == "bind" and item["RW"], "unexpected_mount")
        actual.add((item["Source"], item["Destination"]))
    require(want == actual, "mount_drift")
    # 只在已核对归属的实例内比较环境；不能把额外配置或同名变量的不同值视为同一版本。
    expected = environment(private_file(ENV))
    expected.update(profile.injected(sha))
    actual = {}
    for entry in conf.get("Env", []):
        key, sep, value = entry.partition("=")
        require(sep and key not in actual and (key in BASE_ENV or key in expected), "unexpected_runtime_key")
        actual[key] = value
    require(all(actual.get(k) == v for k, v in expected.items()), "runtime_environment_changed")
    return owned, row["State"]["Status"]


def check_socket():
    """只允许本服务账号持有的常规 Unix 套接字，拒绝软链接和硬链接替代。"""
    info = SOCKET.lstat()
    require(stat.S_ISSOCK(info.st_mode) and info.st_uid == profile.UID and info.st_nlink == 1,
            "unexpected_socket")


def retire(records):
    """先停止并确认旧实例退出，再清理唯一旧 socket；不强杀、不允许两代并行占池。"""
    cid = container()
    if cid:
        with step("retire_identity"):
            _, status = inspect_owned(cid, records)
        # 中断可能留下已退出的实例。只有确实仍在运行时才请求正常退出。
        if status not in ("exited", "created"):
            with step("retire_stop"):
                command("docker", "stop", "--timeout", "-1", cid, timeout=90, quiet=True)
        with step("retire_confirm"):
            require(container() == cid, "stopped_container_changed")
            _, status = inspect_owned(cid, records)
            require(status in ("exited", "created"), "old_process_running")
        with step("retire_remove"):
            command("docker", "rm", cid, quiet=True)
    require(container() is None, "old_container_present")
    if os.path.lexists(SOCKET):
        require(any(records), "orphan_socket")
        check_socket()
        with socket.socket(socket.AF_UNIX) as conn:
            conn.settimeout(2)
            require(conn.connect_ex(str(SOCKET)) == errno.ECONNREFUSED, "socket_still_running")
        SOCKET.unlink()


def get_json(path, sha, *, expected_status=200):
    """仅从专用 socket 读取固定 GET；拒绝跳转、旧版本和异常响应。"""
    raw = command("curl", "-q", "--silent", "--show-error", "--noproxy", "*",
                  "--unix-socket", str(SOCKET), "--connect-timeout", "1", "--max-time", "5",
                  "--max-filesize", "2097152", "--include", "http://localhost" + path, timeout=7)
    headers, body = raw.split(b"\r\n\r\n", 1)
    lines = headers.decode("latin1").split("\r\n")
    versions = [line.partition(":")[2].strip() for line in lines[1:]
                if line.partition(":")[0].lower() == profile.HEADER]
    require(lines[0].split()[1] == str(expected_status) and versions == [sha], "response_revision_mismatch")
    return json.loads(body)


def weather(expected):
    """只走天气城市的本地索引查询，验证匿名实际经过了工作台服务，不读写用户配置。"""
    domain = "pingxingxian.space"
    raw = command(
        "curl", "-q", "--silent", "--show-error", "--noproxy", "*", "--resolve",
        domain + ":443:127.0.0.1", "--connect-timeout", "2", "--max-time", "8",
        "--max-filesize", "65536", "--include", "-X", "POST",
        "https://" + domain + "/api/v1/workspace/weather-city", timeout=10,
    ).decode("utf-8").replace("\r\n", "\n")
    header, body = raw.split("\n\n", 1)
    versions = [line.partition(":")[2].strip() for line in header.splitlines()[1:]
                if line.partition(":")[0].lower() == "x-desk-api-revision"]
    require(header.split()[1] == "200" and versions == ([expected] if expected else [])
            and "data" in json.loads(body), "desk_weather_route")


def ready(record):
    """只等待冷启动。readyz 核对真实 2 连接池，匿名配置只核实拒绝和版本，不读业务记录。"""
    sha = record["revision"]
    with step("start_identity"):
        cid = container()
        require(cid and inspect_owned(cid, [record])[1] == "running", "service_not_running")
    deadline = time.monotonic() + 35
    for attempt in range(24):
        try:
            with step("socket"):
                check_socket()
            with step("ready"):
                result = get_json("/readyz", sha)
            break
        except (FileNotFoundError, subprocess.SubprocessError):
            if attempt == 23 or time.monotonic() >= deadline:
                raise
            time.sleep(1.5)
    require(result == {"status": "ready", "service": profile.IMAGE, "revision": sha}, "not_ready")
    with step("anonymous_config"):
        profile.check_operation(get_json, sha, require)
    require(container() == cid, "container_changed")
