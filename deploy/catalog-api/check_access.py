"""只读接入核对。只输出有限的版本、配置就绪位、挂载一致性和角色池上限。"""

import hashlib
import json
from pathlib import Path
import re
import stat
import subprocess
import sys

ROOT = Path("/opt/parallellines")
CATALOG = ROOT / ".deployment/catalog-api"
UPLOADS = Path("/data/uploads/parallellines")
GATEWAY = {
    "main": ("default.conf", "/etc/nginx/conf.d/default.conf"),
    "games": ("games.conf", "/etc/nginx/conf.d/games.conf"),
    "forum": ("forum.conf", "/etc/nginx/conf.d/forum.conf"),
    "admin": ("admin.conf", "/etc/nginx/sites.d/admin.conf"),
}
POOL = """
import sys
from app.db.capacity import verify_role_engine
role = sys.argv[1]
if role == "worker":
    from app.workers.background_jobs import AsyncSessionLocal, engine
else:
    from app.db.session import AsyncSessionLocal, engine
if AsyncSessionLocal.kw["bind"] is not engine:
    raise ValueError
print(verify_role_engine(engine, role)["limit"])
if role == "api":
    from app.core.config import get_settings
    print(get_settings().upload_storage_backend)
"""


def docker(*args, program=None, timeout=6):
    """固定 CLI 参数，不转发 stderr，不输出 inspect 的配置或环境。"""
    return subprocess.run(
        ["docker", *args], check=True, capture_output=True, timeout=timeout,
        input=program, encoding="utf8",
    ).stdout.strip()


def instances():
    """只选择该 Compose 项目的运行实例和单独管理的内容任务。"""
    ids = {}
    for role in ("api", "worker", "nginx", "community-content"):
        filters = (["--filter", "name=^/parallellines-community-content$"]
                   if role == "community-content" else [
                       "--filter", "label=com.docker.compose.project=parallellines",
                       "--filter", "label=com.docker.compose.oneoff=False",
                       "--filter", "label=com.docker.compose.service=" + role,
                   ])
        cid = docker("ps", "--no-trunc", *filters, "--format", "{{.ID}}")
        if not re.fullmatch("[a-f0-9]{64}", cid) or cid in ids.values():
            raise ValueError
        ids[role] = cid
    return ids


def mounts(cid):
    """仅核对 Docker 报告的挂载集合，不记录绝对路径或其他字段。"""
    items = json.loads(docker("inspect", "--format", "{{json .Mounts}}", cid))
    return {item["Destination"]: item for item in items if item["Type"] == "bind"}


def writable_upload_mount(item):
    """主站 API 与清理任务都需要可写绑定；缺少 RW 字段不能推断为可写。"""
    return (item.get("Type") == "bind" and item.get("Source") == str(UPLOADS)
            and item.get("RW") is True)


def gateway_state(cid, expected):
    """核对挂载类型、实际文件身份和本次审批版本内容，不以仓库文件代替生效文件。"""
    bound = mounts(cid)
    result = {}
    for site, (source, target) in GATEWAY.items():
        directory = site == "admin"
        item = bound.get(str(Path(target).parent) if directory else target)
        path = ROOT / "deploy/nginx" / source
        if directory:
            path = ROOT / "nginx/sites.d" / source
        wanted = str(path.parent if directory else path)
        if not item or item["Source"] != wanted or item["RW"]:
            result[site] = "mount"
            continue
        if path.is_symlink() or not path.is_file() or path.stat().st_size > 256 * 1024:
            result[site] = "source"
            continue
        meta = path.stat()
        identity = docker("exec", cid, "stat", "-c", "%d:%i", target)
        actual = docker("exec", cid, "sha256sum", target).split()[0]
        if identity != f"{meta.st_dev}:{meta.st_ino}":
            result[site] = "inode"
        elif actual != expected[site] or actual != hashlib.sha256(path.read_bytes()).hexdigest():
            result[site] = "revision"
        else:
            result[site] = "match"
    return result


def directory_ok(path):
    """目录本身与各层路径均不可跳转。"""
    return path.is_dir() and path.resolve(strict=True) == path


def state(expected):
    """不取数据库连接，不读取专用环境文件内容，只判断文件是否已私有配置。"""
    ids = instances()
    flags = gateway_state(ids["nginx"], expected)
    private = CATALOG / "runtime.env"
    protected = False
    if directory_ok(CATALOG) and private.exists():
        info = private.lstat()
        protected = bool(stat.S_ISREG(info.st_mode) and info.st_uid == 0 and
                         not info.st_mode & 0o077 and info.st_nlink == 1 and 0 < info.st_size < 65536)
    run = CATALOG / "run"
    flags.update(config=protected, socket_dir=directory_ok(run), activated=(run / "active").is_file())
    flags["upload_dirs"] = all(directory_ok(UPLOADS / folder) for folder in (
        "catalog-submissions", "_thumbnails/catalog-submissions",
    ))
    for role, cid in ids.items():
        if role == "nginx":
            continue
        key = "content" if role == "community-content" else role
        label = ("io.parallellines.community-content.pool-revision" if key == "content"
                 else "org.opencontainers.image.revision")
        version = docker("inspect", "--format", '{{index .Config.Labels "' + label + '"}}', cid)
        if not re.fullmatch("[a-f0-9]{40}", version):
            raise ValueError
        flags[key] = version
        values = docker("exec", "-i", cid, "python", "-B", "-", role, program=POOL, timeout=20).split()
        flags[key + "_limit"] = int(values[0])
        if key == "api":
            if len(values) != 2 or values[1] not in ("local", "s3"):
                raise ValueError
            flags["storage"] = values[1]
        if key != "content":
            upload = mounts(cid).get("/var/lib/parallellines/uploads", {})
            flags[key + "_mount"] = writable_upload_mount(upload)
    if ids != instances():
        raise ValueError
    return flags


def inspect_once(expected):
    """失败不回显主机诊断，也不重新读取一轮。"""
    try:
        data = json.dumps(state(expected), separators=(",", ":"))
        if len(data.encode()) > 440:
            raise ValueError
        print(data)
    except Exception:
        raise SystemExit("catalog_access_unconfirmed") from None


# RUNNER_ONLY
if __name__ == "__main__":
    if sys.argv[1:] != ["pack"]:
        raise SystemExit(2)
    recipes = {
        site: hashlib.sha256((Path("deploy/nginx") / name).read_bytes()).hexdigest()
        for site, (name, _) in GATEWAY.items()
    }
    body = Path(__file__).read_text(encoding="utf8").split("\n# RUNNER_ONLY\n")[0]
    sys.stdout.buffer.write((body + "\ninspect_once(" + repr(recipes) + ")\n").encode("utf8"))
