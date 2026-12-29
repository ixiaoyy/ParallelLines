"""目录交接的主机边界：只替换主站 api，不移动任务、网关或其他站点。"""

import ast
import hashlib
import json
import os
from pathlib import Path
import re
import shutil
import signal
import stat
import subprocess
import sys
import tempfile
import time

import catalog_host as host
import release_preflight as pre
import stage
from backend_pool_release import image_id
from deploy_artifacts import checksum
from frontend_images import BACKEND as IMAGE_FAMILY
from frontend_images import archive_identity, verify_loaded
from release_preflight import CATALOG_OVERLAY, ROOT, run

DEPLOYMENT = ROOT / ".deployment"
API_TAG = "parallellines-api:latest"
WORKER_TAG = "parallellines-worker:latest"
HASH = "com.docker.compose.config-hash"
BACKEND = IMAGE_FAMILY + ":"
UPLOADS = Path("/data/uploads/parallellines")
COVER_POLICY = "apps/api/catalog_api/uploads.py"


class Refused(Exception):
    """仅允许把约定的阶段码发往工作流。"""


def require(ok, code):
    """在任何不匹配处停止，不打印容器、网络、数据库或进程参数。"""
    if not ok:
        raise Refused(code)


def load_bridge(platform, source, digest):
    """锁内复核本轮归档；已有同名镜像只核对不重载，内容不一致时不移动任何运行标签。"""
    require(re.fullmatch(r"/tmp/catalog-api-image[.][a-zA-Z0-9]{12}", source)
            and re.fullmatch("[0-9a-f]{64}", digest), "invalid_transfer")
    path = Path(source)
    # 归档由部署用户接收；复核及实际加载均使用同一份私有副本，不再依赖外部临时文件。
    with tempfile.TemporaryDirectory(dir=DEPLOYMENT) as folder:
        archive = Path(folder) / "bridge.tar.gz"
        with os.fdopen(os.open(path, os.O_RDONLY | os.O_NOFOLLOW | os.O_NONBLOCK), "rb") as src:
            info = os.fstat(src.fileno())
            require(stat.S_ISREG(info.st_mode) and info.st_nlink == 1
                    and info.st_uid == int(os.environ["SUDO_UID"]) and not info.st_mode & 0o077
                    and info.st_size > 0, "unsafe_transfer")
            with archive.open("xb") as output:
                shutil.copyfileobj(src, output, length=1024 * 1024)
        require(checksum(archive) == digest, "transfer_changed")
        identity = archive_identity(archive, platform, image=IMAGE_FAMILY)
        tag = BACKEND + platform
        if not run("docker", "image", "ls", "-q", "--no-trunc", tag):
            run("docker", "load", "-i", str(archive), seconds=240)
        proof = verify_loaded(platform, identity["image_config_digest"], identity, image=IMAGE_FAMILY)
    image = pre.candidate_image(platform)
    require(image["Id"] == proof["native_image_id"], "bridge_identity_changed")
    return image


def catalog_inputs(platform, catalog):
    """对照实际 COPY 依赖及完整目录包，不接受静态上传、临时授权或回退实现漂移。"""
    recipe_path = "apps/api/Dockerfile.catalog"
    paths = {"apps/api/.dockerignore", recipe_path, "apps/api/catalog_api/"}
    dockerfile = run("git", "show", catalog + ":" + recipe_path)
    for line in dockerfile.replace(chr(92) + "\n", " ").splitlines():
        fields = line.split()
        if not fields or fields[0].startswith("#"):
            continue
        require(fields[0].upper() != "ADD", "unexpected_catalog_add")
        if fields[0].upper() != "COPY" or fields[1] == "--from=dependencies":
            continue
        for source in fields[1:-1]:
            require(re.fullmatch("[A-Za-z0-9_./-]+", source) and not source.startswith(("/", "-"))
                    and ".." not in source.split("/"), "unknown_copy_input")
            paths.add("apps/api/" + source)
    # 新私有卷版本必须重新预置，不再接受旧 R2 候选与主站依赖不一致的例外。
    run("git", "diff", "--quiet", "--no-renames", catalog, platform, "--", *sorted(paths))


def private_source(previous, *, legacy=False):
    """旧组合镜像须已交付强制私有写入的源码；回退只能恢复这份已验证的版本。"""
    data = subprocess.check_output(
        ["git", "show", previous + ":" + COVER_POLICY], stderr=subprocess.DEVNULL, timeout=15
    )
    # 仅允许在取代原有旧版前读取其真实源码身份。备用版与新版本都不能走这条分支。
    if legacy:
        return hashlib.sha256(data).hexdigest()
    require(any(
        isinstance(node, ast.Assign) and len(node.targets) == 1
        and isinstance(node.targets[0], ast.Name) and node.targets[0].id == "PRIVATE_SUBMISSION_COVERS"
        and isinstance(node.value, ast.Constant) and node.value.value is True
        for node in ast.parse(data).body
    ), "unprotected_rollback_source")
    return hashlib.sha256(data).hexdigest()


def sources(platform, catalog, previous):
    """主站、可回退组合版与目录必须使用同一套投稿策略；禁止搭载其他应用更新。"""
    run("git", "merge-base", "--is-ancestor", previous, platform)
    run("git", "merge-base", "--is-ancestor", catalog, platform)
    run("git", "diff", "--quiet", "--no-renames", previous, platform, "--", "apps/api",
        ":(exclude)apps/api/tests/", ":(exclude)apps/api/Dockerfile.catalog",
        "docker-compose.yml", "deploy/docker-compose.worker-isolation.yml",
        "deploy/docker-compose.migration.yml")
    catalog_inputs(platform, catalog)
    # 主站 Dockerfile 必须与旧版完全一致，桥接能力由受控构建标签与运行时单独核验。
    chain = pre.migration_chain(platform)
    require(chain == pre.migration_chain(previous), "migration_change")
    return chain[-1]


def compose_base(*, pending=False):
    """复用当前主站完整选择链，仅在中断窗口取不带目录的原链。"""
    if pending:
        raw = run("sh", "-ec", 'export DEPLOY_JOB=catalog-handoff-base; COMPOSE="docker compose"; '
                  '. .github/scripts/select_compose_files.sh; printf "%s" "$COMPOSE_FILES"', seconds=60)
        base = ["docker", "compose", *raw.split()]
    else:
        base = pre.compose_args()
    require(CATALOG_OVERLAY not in base, "unexpected_overlay")
    return base


def recipe(compose, image, *, enabled):
    """在内存复核服务配方与最终环境，不把环境数据写入持久化交接记录。"""
    config = json.loads(run(*compose, "config", "--format", "json"))
    services = config["services"]
    require(config["name"] == "parallellines", "compose_project")
    for role in ("api", "worker"):
        spec = services[role]
        require(not spec.get("image") and spec["build"]["context"] == str(ROOT / "apps/api")
                and spec["build"].get("dockerfile", "Dockerfile") == "Dockerfile"
                and spec["restart"] == "unless-stopped", "unknown_build")
    pre.check_recipe(services, pre.runtime_env(image["Config"]["Env"]))
    pre.check_catalog_recipe(services, enabled=enabled, image=image)
    name = run(*compose, "config", "--hash", "api").split()[-1]
    require(re.fullmatch("[a-f0-9]{64}", name), "invalid_api_hash")
    return name


def members():
    """固定主项目的其他容器身份；排除唯一允许替换的 api，不排除 worker 或已启用子站。"""
    lines = run("docker", "ps", "--no-trunc", "--filter", "label=com.docker.compose.project=parallellines",
                "--filter", "label=com.docker.compose.oneoff=False",
                "--format", '{{.ID}} {{.Label "com.docker.compose.service"}}')
    return sorted(line for line in lines.splitlines() if not line.endswith(" api"))


def api_id():
    """停止和创建阶段也检查非运行实例，拒绝覆盖其他操作人建立的容器。"""
    cid = run("docker", "ps", "-a", "--no-trunc", "-q", "--filter",
              "label=com.docker.compose.project=parallellines",
              "--filter", "label=com.docker.compose.oneoff=False",
              "--filter", "label=com.docker.compose.service=api")
    require(not cid or re.fullmatch("[a-f0-9]{64}", cid), "multiple_api")
    return cid


def inspect(cid):
    """按完整 ID 读取单个容器，仅供本机对照。"""
    row, = json.loads(run("docker", "inspect", "--type", "container", cid))
    require(row["Id"] == cid, "container_changed")
    return row


def api_owned(state, cid, enabled):
    """确认 API 标签、不可变镜像、来源、挂载和配方；恢复故障实例不要求其健康。"""
    row = inspect(cid)
    identity = state["bridge" if enabled else "original"]
    sha = state["platform" if enabled else "previous"]
    labels = row["Config"]["Labels"]
    require(row["Image"] == identity["image"] and row["Config"]["Image"] == state["reference"]
            and labels[HASH] == identity["config"] and labels[pre.REVISION_LABEL] == sha
            and labels["com.docker.compose.project"] == "parallellines"
            and labels["com.docker.compose.service"] == "api", "unknown_api")
    pre.check_catalog_runtime("api", row, enabled=enabled)
    return row


def worker_preimage(previous, baseline):
    """清理任务可以保留原版，但其入口、依赖、上传清理逻辑和配方必须与当前主站一致。"""
    run("git", "merge-base", "--is-ancestor", baseline, previous)
    # 只容许目录应用和测试独立前进。清理按 uploads.storage_backend 处理，不调用投稿写入。
    run("git", "diff", "--quiet", "--no-renames", baseline, previous, "--", "apps/api",
        ":(exclude)apps/api/tests/", ":(exclude)apps/api/catalog_api/",
        "docker-compose.yml", "deploy/docker-compose.worker-isolation.yml",
        "deploy/docker-compose.migration.yml")
    data = subprocess.check_output(
        ["git", "show", baseline + ":apps/api/app/services/uploads.py"],
        stderr=subprocess.DEVNULL, timeout=15,
    )
    return {"revision": baseline, "image": image_id(BACKEND + baseline, baseline),
            "cleanup": hashlib.sha256(data).hexdigest()}


def worker_unchanged(state):
    """新 API 和旧 worker 必须分别核实，不允许主站回执替 worker 冒领新版本。"""
    require(members() == state["others"], "other_container_changed")
    cid = state["worker"]
    row = inspect(cid)
    worker = state["worker_before"]
    require(row["Image"] == worker["image"] == image_id(WORKER_TAG, worker["revision"])
            and row["Config"]["Labels"][pre.REVISION_LABEL] == worker["revision"]
            and row["Config"]["Labels"][HASH] == state["worker_config"], "worker_changed")
    pre.check_running_role("worker", cid, row)
    pre.check_catalog_runtime("worker", row, enabled=False)


def cover_snapshot(previous):
    """记录备用镜像源码及实际原图和缩略图目录身份，不读取上传内容或凭据。"""
    require("private-covers" in host.STORAGE_MODES, "private_recipe_missing")
    identities = []
    for path in [UPLOADS, *(UPLOADS / folder for folder in host.PRIVATE)]:
        info = path.lstat()
        require(path.resolve(strict=True) == path and stat.S_ISDIR(info.st_mode)
                and not os.statvfs(path).f_flag & os.ST_RDONLY, "unsafe_private_directory")
        if path != UPLOADS:
            require(info.st_uid == info.st_gid == 10001 and stat.S_IMODE(info.st_mode) == 0o700,
                    "private_directory_permissions")
        identities.append([info.st_dev, info.st_ino])
    require(len(identities) == 3 and len(set(map(tuple, identities))) == 3,
            "private_directory_overlap")
    return {"source": private_source(previous), "dirs": identities}


def check_volumes(items, *, catalog):
    """主站与清理任务需要同一可写根；独立目录只能得到两个精确子挂载。"""
    root = Path(host.STORAGE)
    paths = host.PRIVATE if catalog else ("",)
    expected = {(UPLOADS / sub, root / sub) for sub in paths}
    for item in items:
        dest = Path(item["Destination"])
        source = Path(item.get("Source") or "")
        if not (dest == root or root in dest.parents or dest in root.parents
                or source == UPLOADS or UPLOADS in source.parents or source in UPLOADS.parents):
            continue
        require(item["Type"] == "bind" and item["RW"] is True and (source, dest) in expected,
                "unexpected_upload_mount")
        expected.remove((source, dest))
    require(not expected, "missing_upload_mount")


# 用各容器本身的默认运行身份读取目录元数据；不列目录、不读取或创建图片。
VOLUME_PROBE = """
import hashlib
import json
import os
from pathlib import Path
if worker:
    from app.services import uploads
else:
    from catalog_api import uploads

base = Path(os.environ["UPLOAD_STORAGE_PATH"])
if str(base) != "/var/lib/parallellines/uploads" or (not worker and not legacy and uploads.PRIVATE_SUBMISSION_COVERS is not True):
    raise ValueError
if catalog and (os.environ.get("UPLOAD_STORAGE_BACKEND") != "local"
                or os.environ.get("CATALOG_R2_SCOPED") != "true"):
    raise ValueError
dirs = []
for sub in folders:
    path = base / sub
    info = path.stat()
    if (not path.is_dir() or path.resolve(strict=True) != path
            or os.statvfs(path).f_flag & os.ST_RDONLY
            or not os.access(path, os.R_OK | os.W_OK | os.X_OK)):
        raise ValueError
    dirs.append([info.st_dev, info.st_ino])
print(json.dumps({"source": hashlib.sha256(Path(uploads.__file__).read_bytes()).hexdigest(),
                  "dirs": dirs}))
"""


def check_covers(state, cid, *, catalog=False, legacy=False):
    """确认镜像中的实际私有策略、目录来源、读写权限和 inode，与交接前核准身份一致。"""
    check_volumes(inspect(cid)["Mounts"], catalog=catalog)
    folders = host.PRIVATE if catalog else ("", *host.PRIVATE)
    worker = cid == state["worker"]
    require(not legacy or (not catalog and not worker and cid == state["original"]["cid"]),
            "legacy_probe_forbidden")
    program = (f"catalog = {catalog!r}\nworker = {worker!r}\nlegacy = {legacy!r}\n"
               f"folders = {folders!r}\n" + VOLUME_PROBE)
    result = json.loads(run("docker", "exec", "-i", cid, "python", "-B", "-", data=program))
    expected = state["covers"]
    source = state["worker_before"]["cleanup"] if worker else expected["source"]
    if legacy:
        source = private_source(state["previous"], legacy=True)
    require(result["source"] == source
            and result["dirs"] == expected["dirs"][int(catalog):], "private_storage_drift")


def stop_catalog(state):
    """只等待本次预置容器退出；回退不能依赖新服务、其私有配置或健康探针仍然可用。"""
    cid = host.container()
    if not cid:
        # 已不存在且无其他同项目实例，没有进程能再接收目录写请求。
        return
    require(cid == state["catalog_id"], "catalog_replaced")
    row = inspect(cid)
    require(row["Image"] == state["catalog_image"]
            and row["Config"]["Labels"][pre.REVISION_LABEL] == state["catalog"], "catalog_identity")
    if row["State"]["Status"] != "exited":
        run("docker", "stop", "--timeout", "-1", cid, seconds=155)
    require(host.container() == cid and inspect(cid)["State"]["Status"] == "exited",
            "catalog_still_serving")


def catalog_identity(state):
    """只按预置回执确认实例和镜像；不要求回退中的目录进程能响应请求。"""
    sha = state["catalog"]
    record = json.loads(stage.private(stage.ROOT / "state.json", 65536))["current"]
    cid = host.container()
    require(cid and cid == state["catalog_id"] and record["revision"] == sha
            and record["receipt"] == state["catalog_receipt"] and record["storage"] == "private-covers",
            "catalog_changed")
    _, status = host.inspect_owned(cid, [record])
    return status


def catalog_ready(sha, *, active):
    """复用首次封存的操作器验收专属账号、只读概览、私有版本和连接上限。"""
    host.check_root()
    require(host.active() == active, "active_mismatch")
    saved = stage.ROOT / (sha + ".stage")
    approval = json.loads(stage.private(saved / "approval.json", 2048))
    stage.validate("verify", approval)
    require(approval["REVISION"] == sha, "wrong_approval")
    stage.match_state("verify", approval)
    record = json.loads(stage.private(stage.ROOT / "state.json", 65536))["current"]
    require(record["storage"] == "private-covers", "wrong_catalog_storage")
    operator = stage.retained_operator(None, approval, install=False)
    result = run(sys.executable, "-I", "-B", str(operator), "verify", "--revision", sha, seconds=150)
    require(result == f"verified={sha} active={int(active)}", "catalog_not_ready")
    return approval["RECEIPT_SHA256"]


def graceful_api_stop(state, cid, *, enabled, failed_candidate=False):
    """只终止已核准的单一 Uvicorn；不向等待子进程的 sh 发送终止信号，不升级为强杀。"""
    row = api_owned(state, cid, enabled)
    # 故障组合版和故障桥接版都可能已经退出，不能为排空而重启它们。
    recovering = enabled or failed_candidate
    if row["State"]["Status"] in ("created", "exited"):
        require(recovering, "old_process_disappeared")
        return
    if recovering and row["State"]["Status"] == "restarting":
        run("docker", "stop", "--timeout", "-1", cid, seconds=130)
        require(inspect(cid)["State"]["Status"] == "exited", "bridge_still_running")
        return
    require(row["HostConfig"]["RestartPolicy"]["Name"] in ("unless-stopped", "no"),
            "unexpected_restart_policy")
    # sh -c 可能留作 PID 1。pidfd 锚定宿主进程，避免 PID 被回收后误伤其他容器。
    listing = run("docker", "top", cid, "-eo", "pid,ppid,stat,args", "-ww")
    init = row["State"]["Pid"]
    try:
        pre.verify_process("api", init, listing)
    except ValueError:
        # 已验证的故障桥接容器可能尚未启动 Uvicorn；只允许 Docker 正常停止，绝不强杀。
        if not recovering:
            raise
        run("docker", "stop", "--timeout", "-1", cid, seconds=130)
        require(inspect(cid)["State"]["Status"] == "exited", "bridge_still_running")
        return
    matches = []
    for line in listing.splitlines()[1:]:
        pid, parent, status, command = line.split(None, 3)
        words = command.split()
        if status.startswith(("Z", "X")) or init not in (int(pid), int(parent)):
            continue
        if len(words) > 1 and Path(words[0]).name.startswith("python"):
            words = words[2:] if words[1] == "-m" else words[1:]
        if words and Path(words[0]).name == "uvicorn" and words[1:] == pre.API_COMMAND[1:]:
            matches.append(int(pid))
    require(len(matches) == 1, "unverified_server_process")
    pid, = matches
    fd = os.pidfd_open(pid)
    changed = False
    try:
        require(inspect(cid)["State"]["Pid"] == init and any(
            line.split()[0] == str(pid) for line in run(
                "docker", "top", cid, "-eo", "pid,ppid,stat,args", "-ww"
            ).splitlines()[1:]
        ), "server_process_changed")
        # 命名 tag 与停止意图此前已落盘；不让手工排空的 API 自动恢复写入。
        run("docker", "update", "--restart=no", cid)
        changed = True
        signal.pidfd_send_signal(fd, signal.SIGTERM)
        run("docker", "wait", cid, seconds=130)
        ended = inspect(cid)["State"]
        require(ended["Status"] == "exited" and ended["ExitCode"] in (0, 143)
                and not ended["OOMKilled"], "api_not_drained")
    except BaseException:
        if changed and inspect(cid)["State"]["Running"]:
            run("docker", "update", "--restart=unless-stopped", cid)
        raise
    finally:
        os.close(fd)


def up(state, compose, *, enabled):
    """只用已保留的本机镜像创建单一 api；不携带 worker、网关或任何依赖。"""
    worker_unchanged(state)
    run(*compose, "up", "-d", "--no-deps", "--no-build", "--pull", "never", "--force-recreate",
        "--wait", "--wait-timeout", "240", "api", seconds=280)
    cid = api_id()
    api_owned(state, cid, enabled)
    return cid


def probe(hostname, path):
    """直接访问本机正式 HTTPS 首响应，不能使用公网缓存、重定向或转发凭据。"""
    raw = run("curl", "-q", "--silent", "--show-error", "--noproxy", "*",
              "--resolve", hostname + ":443:127.0.0.1", "--connect-timeout", "2",
              "--max-time", "5", "--max-filesize", "2097152", "--include",
              "https://" + hostname + path, seconds=8)
    headers, body = raw.split("\n\n", 1)
    lines = headers.splitlines()
    versions = [line.partition(":")[2].strip() for line in lines
                if line.partition(":")[0].lower() == "x-catalog-revision"]
    return int(lines[0].split()[1]), versions, json.loads(body)


def public_ready(revision):
    """所有已启用域核对同一交接结果；只读 GET 不触发项目访问、评分和投稿。"""
    domain = "pingxingxian.space"
    sites = [domain] + [name + "." + domain for name in ("games", "forum")
                        if (DEPLOYMENT / (name + "-enabled")).is_file()]
    for attempt in range(6):
        try:
            status, _, health = probe(domain, "/healthz")
            require(status == 200 and health["status"] == "ok", "health_unavailable")
            for site in sites:
                code, versions, data = probe(site, "/api/v1/catalog/overview?hero_slugs=")
                require(code == 200 and versions == ([revision] if revision else [])
                        and isinstance(data["data"]["categories"], list)
                        and data["data"]["hero"] == {"projects": [], "total": 0, "next_offset": None},
                        "wrong_public_catalog")
            if (DEPLOYMENT / "admin-enabled").is_file():
                status, _, _ = probe("admin." + domain, "/api/v1/admin/catalog/submissions/1/evidence")
                require(status == 401, "admin_auth_missing")
            return
        except (OSError, ValueError, KeyError, Refused, subprocess.SubprocessError):
            # 网关 DNS 最长保留旧地址 10 秒，不重载网关或重复发送任何业务写请求。
            if attempt == 5:
                raise
            time.sleep(3)
