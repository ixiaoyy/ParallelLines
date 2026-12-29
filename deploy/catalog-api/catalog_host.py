"""目录实例的固定运行配方。仅在授权交接时使用，不读取或修改平台配置、账号和网关。"""

from contextlib import contextmanager
import errno
import hashlib
import json
import math
import os
from pathlib import Path
import re
import socket
import stat
import subprocess
import time
from urllib.parse import urlsplit

from deploy_artifacts import revision
from frontend_images import CATALOG_API, REVISION_LABEL, verify_loaded

ROOT = Path("/opt/parallellines/.deployment/catalog-api")
RUN = ROOT / "run"
SOCKET = RUN / "api.sock"
ENV = ROOT / "runtime.env"
PROJECT = "parallellines-catalog"
SERVICE = "catalog-api"
NETWORK = "parallellines_default"
USER = "10001:10001"
RUNTIME = "/run/parallellines-catalog"
STORAGE = "/var/lib/parallellines/uploads"
PRIVATE = ("catalog-submissions", "_thumbnails/catalog-submissions")
CMD = ["uvicorn", "catalog_api.runtime:create_catalog_app", "--factory", "--workers", "1",
       "--uds", RUNTIME + "/api.sock", "--no-proxy-headers", "--no-access-log"]
BASE_ENV = {"PATH", "LANG", "GPG_KEY", "PYTHON_VERSION", "PYTHON_SHA256",
            "PYTHONDONTWRITEBYTECODE", "PYTHONUNBUFFERED"}
REQUIRED_S3 = {"UPLOAD_S3_BUCKET", "UPLOAD_S3_ENDPOINT_URL", "UPLOAD_S3_ACCESS_KEY_ID",
               "UPLOAD_S3_SECRET_ACCESS_KEY"}
OPTIONAL_S3 = {"UPLOAD_S3_REGION", "UPLOAD_S3_REQUEST_TIMEOUT_SECONDS"}
STORAGE_MODES = ("local", "s3", "r2-scoped", "private-covers")
MAX_FILE = 65536


class ContractError(ValueError):
    """只接受本操作器内写死的校验码，不用于保存驱动异常。"""


@contextmanager
def step(name):
    """保留离失败最近的固定步骤，不改变原异常类型或恢复控制流。"""
    try:
        yield
    except Exception as exc:
        if not hasattr(exc, "catalog_step"):
            exc.catalog_step = name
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
    return getattr(exc, "catalog_step", "operator") + "_" + kind


def require(condition, code):
    """校验条件失败时只返回固定分类，不输出配置、路径或异常上下文。"""
    if not condition:
        raise ContractError(code)


def digest(data):
    """以文件原始字节核对配方、回执和主机本地配置的一致性。"""
    return hashlib.sha256(data).hexdigest()


def encode(value):
    """固定 JSON 编码使同一版本各项存储配方的摘要都可在交付前确定。"""
    return (json.dumps(value, sort_keys=True, separators=(",", ":")) + "\n").encode("ascii")


def private_file(path):
    """只读本目录内由 root 控制的普通小文件，拒绝软链接及多重硬链接。"""
    with os.fdopen(os.open(path, os.O_RDONLY | os.O_NOFOLLOW | os.O_NONBLOCK), "rb") as stream:
        info = os.fstat(stream.fileno())
        require(stat.S_ISREG(info.st_mode) and info.st_uid == 0 and not info.st_mode & 0o077
                and info.st_nlink == 1 and 0 < info.st_size <= MAX_FILE, "invalid_private_file")
        return stream.read(MAX_FILE + 1)


def check_root():
    """必须先由运维准备受控目录，不代建挂载点或放宽权限。"""
    require(ROOT.resolve(strict=True) == ROOT and ROOT.is_dir(), "invalid_root")
    info = ROOT.stat()
    require(info.st_uid == 0 and not info.st_mode & 0o077, "unsafe_root")
    info = RUN.lstat()
    require(stat.S_ISDIR(info.st_mode) and info.st_uid == info.st_gid == 10001
            and stat.S_IMODE(info.st_mode) == 0o700, "unsafe_run_directory")
    require(all(p.name in {"api.sock", "active"} for p in RUN.iterdir()), "unexpected_run_file")


def active():
    """标记仅供将来平台显式接管流量，目录操作器从不创建、删除或改写它。"""
    marker = RUN / "active"
    if not os.path.lexists(marker):
        return False
    require(private_file(marker) in (b"v1", b"v1\n"), "invalid_handoff")
    return True


def environment(data):
    """只接受严格的 raw KEY=value 文件；数据库角色、实际授权与 S3 范围另由应用核实。"""
    values = {}
    for line in data.decode("utf-8").splitlines():
        key, sep, value = line.partition("=")
        require(sep and key not in values and value and value == value.strip()
                and all(ch.isprintable() for ch in value), "malformed_environment")
        values[key] = value
    url = values.get("CATALOG_DATABASE_URL", "")
    require(re.fullmatch(
        r"mysql\+asyncmy://pl_catalog:(?:[A-Za-z0-9._~-]|%[a-fA-F0-9]{2})+"
        r"@db(?::3306)?/parallellines(?:\?charset=utf8mb4)?", url,
    ), "unexpected_database")
    # 新配方的主机文件只保留专属数据库连接。旧 S3 仍按原完整字段核验，残缺配置不能降级。
    if set(values) == {"CATALOG_DATABASE_URL"}:
        return values
    keys = set(values) - {"CATALOG_DATABASE_URL", "UPLOAD_STORAGE_BACKEND"}
    mode = values.get("UPLOAD_STORAGE_BACKEND")
    if mode == "local":
        require(not keys, "unexpected_local_settings")
    else:
        require(mode == "s3" and REQUIRED_S3 <= keys <= REQUIRED_S3 | OPTIONAL_S3,
                "unexpected_s3_settings")
        endpoint = urlsplit(values["UPLOAD_S3_ENDPOINT_URL"])
        require(endpoint.scheme == "https" and endpoint.hostname and endpoint.username is None
                and not endpoint.query and not endpoint.fragment, "invalid_s3_endpoint")
        timeout = float(values.get("UPLOAD_S3_REQUEST_TIMEOUT_SECONDS", "10"))
        require(math.isfinite(timeout) and 0 < timeout <= 15, "invalid_s3_timeout")
    return values


def storage_mode(values, *, installed=None):
    """数据库单行文件新装一律选私有卷；只有核验旧回执时才能重现原待命配方。"""
    if set(values) == {"CATALOG_DATABASE_URL"}:
        return "r2-scoped" if installed == "r2-scoped" else "private-covers"
    return values["UPLOAD_STORAGE_BACKEND"]


def injected(sha, mode):
    """固定容器内的版本和路径；临时授权只在每次请求中提供，不从环境传入。"""
    values = {"CATALOG_REVISION": sha, "UPLOAD_STORAGE_PATH": STORAGE}
    if mode == "private-covers":
        # 新投稿写入本地，R2 能力仅供管理员读取历史图片。
        values.update(UPLOAD_STORAGE_BACKEND="local", CATALOG_R2_SCOPED="true")
    elif mode == "r2-scoped":
        values.update(UPLOAD_STORAGE_BACKEND="s3", CATALOG_R2_SCOPED="true")
    return values


def mounts(mode):
    """只挂目录套接字和两条私有文件子树，不能挂整个上传卷或平台根目录。"""
    require(mode in STORAGE_MODES, "unknown_storage")
    pairs = [(str(RUN), RUNTIME)]
    if mode in ("local", "private-covers"):
        pairs += [("/data/uploads/parallellines/" + sub, STORAGE + "/" + sub) for sub in PRIVATE]
    return [{"type": "bind", "source": src, "target": dst, "bind": {"create_host_path": False}}
            for src, dst in pairs]


def recipe(sha, mode):
    """独立 Compose 工程只有一个进程；对外零端口，默认网络仅用于访问必要后端。"""
    service = {
        "image": CATALOG_API + ":" + revision(sha), "container_name": CATALOG_API,
        "pull_policy": "never", "restart": "unless-stopped", "user": USER,
        "env_file": [{"path": str(ENV), "format": "raw", "required": True}],
        "environment": injected(sha, mode),
        "command": CMD, "read_only": True, "security_opt": ["no-new-privileges:true"],
        "cap_drop": ["ALL"], "tmpfs": ["/tmp:rw,nosuid,nodev,noexec,size=64m,mode=1777"],
        "volumes": mounts(mode), "networks": ["db"], "stop_grace_period": "60s",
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
    result = verify_loaded(sha, identity["image_config_digest"], identity, image=CATALOG_API)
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
        if project == PROJECT or name == CATALOG_API or image.startswith(CATALOG_API + ":"):
            require(project == PROJECT and name == CATALOG_API and service == SERVICE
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
    require(owned and owned["image"] == row["Image"] and conf["Image"] == CATALOG_API + ":" + sha
            and row["Id"] == cid and conf["User"] == USER and not conf.get("Entrypoint")
            and conf["Cmd"] == CMD and not conf.get("ExposedPorts")
            and host["ReadonlyRootfs"] and not host.get("PortBindings")
            and set(row["NetworkSettings"]["Networks"]) == {NETWORK}, "runtime_identity_drift")
    want = {(item["source"], item["target"]) for item in mounts(owned["storage"])}
    actual = set()
    for item in row["Mounts"]:
        if item["Type"] == "tmpfs" and item["Destination"] == "/tmp":
            continue
        require(item["Type"] == "bind" and item["RW"], "unexpected_mount")
        actual.add((item["Source"], item["Destination"]))
    require(want == actual, "mount_drift")
    # 只在已核对归属的实例内比较环境；不能把额外配置或同名变量的不同值视为同一版本。
    expected = environment(private_file(ENV))
    require(storage_mode(expected, installed=owned["storage"]) == owned["storage"], "storage_mode_changed")
    expected.update(injected(sha, owned["storage"]))
    actual = {}
    for entry in conf.get("Env", []):
        key, sep, value = entry.partition("=")
        require(sep and key not in actual and (key in BASE_ENV or key in expected), "unexpected_runtime_key")
        actual[key] = value
    require(all(actual.get(k) == v for k, v in expected.items()), "runtime_environment_changed")
    return owned, row["State"]["Status"]


def check_socket():
    """只允许服务账号持有的常规 Unix 套接字，拒绝软链接和硬链接替代。"""
    info = SOCKET.lstat()
    require(stat.S_ISSOCK(info.st_mode) and info.st_uid == 10001 and info.st_nlink == 1,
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


def get_json(path, sha):
    """仅从专用 socket 读取两个无凭据的固定 GET；拒绝跳转、旧版本和异常响应。"""
    raw = command("curl", "-q", "--silent", "--show-error", "--fail", "--noproxy", "*",
                  "--unix-socket", str(SOCKET), "--connect-timeout", "1", "--max-time", "5",
                  "--max-filesize", "2097152", "--include", "http://localhost" + path, timeout=7)
    headers, body = raw.split(b"\r\n\r\n", 1)
    lines = headers.decode("latin1").split("\r\n")
    versions = [line.partition(":")[2].strip() for line in lines[1:]
                if line.partition(":")[0].lower() == "x-catalog-revision"]
    require(lines[0].split()[1] == "200" and versions == [sha], "response_revision_mismatch")
    return json.loads(body)


def probe(hostname, path):
    """直接访问本机正式 HTTPS 首响应，不能使用公网缓存、重定向或转发凭据。"""
    raw = command("curl", "-q", "--silent", "--show-error", "--noproxy", "*",
                  "--resolve", hostname + ":443:127.0.0.1", "--connect-timeout", "2",
                  "--max-time", "5", "--max-filesize", "2097152", "--include",
                  "https://" + hostname + path, timeout=8).decode("utf-8").replace("\r\n", "\n")
    headers, body = raw.split("\n\n", 1)
    lines = headers.splitlines()
    versions = [line.partition(":")[2].strip() for line in lines
                if line.partition(":")[0].lower() == "x-catalog-revision"]
    return int(lines[0].split()[1]), versions, json.loads(body)


def public_overview(revision):
    """通过本机正式域核对目录概览；仅首次回退到内置目录时允许没有版本头。"""
    domain = "pingxingxian.space"
    sites = [domain] + [name + "." + domain for name in ("games", "forum")
                        if (ROOT.parent / (name + "-enabled")).is_file()]
    for site in sites:
        code, versions, data = probe(site, "/api/v1/catalog/overview?hero_slugs=")
        require(code == 200 and versions == ([revision] if revision else [])
                and isinstance(data["data"]["categories"], list)
                and data["data"]["hero"] == {"projects": [], "total": 0, "next_offset": None},
                "wrong_public_catalog")


def ready(record):
    """限时等待可用性，再核对空推荐概览和容器实际角色；不写入评分、浏览量或投稿。"""
    sha = record["revision"]
    with step("start_identity"):
        cid = container()
        require(cid and inspect_owned(cid, [record])[1] == "running", "catalog_not_running")
    # 只等待套接字就绪，读请求有总时限；不重跑 up，不重试版本、权限或身份不符。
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
    require(result == {"status": "ready", "service": CATALOG_API, "revision": sha}, "not_ready")
    with step("overview"):
        data = get_json("/api/v1/catalog/overview?hero_slugs=", sha)["data"]
        require(isinstance(data["categories"], list)
                and data["hero"] == {"projects": [], "total": 0, "next_offset": None}, "wrong_overview")
    probe = ("from app.db.capacity import POOLS, validate_budget; validate_budget(30); "
             "print(POOLS['catalog-api'])")
    with step("pool"):
        require(command("docker", "exec", cid, "python", "-B", "-c", probe).strip() == b"(2, 0)",
                "catalog_budget_changed")
        require(container() == cid, "container_changed")
    # 已接管后必须验证主站到真实目录的转发。提交回执前失败，仍能由原切换事务回退。
    if active():
        with step("public_overview"):
            public_overview(sha)
