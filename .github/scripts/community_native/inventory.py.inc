"""圈子首次上线的固定运维事务；只接受已审核应用版本和明确列出的显式操作。"""

import contextlib
import fcntl
import hashlib
import http.client
import importlib
import json
import os
from pathlib import Path
import re
import secrets
import shutil
import signal
import socket
import ssl
import subprocess
import sys
import time
import urllib.request
import urllib.error
import urllib.parse


APP = "93ca819f20f760b142cab9a320110879ff8179df"
BEFORE = "50d893772a9fe451e575b707d6e9a78cd4f4e8a9"
REMOTE = "https://github.com/ixiaoyy/ParallelLines.git"
MAIN = Path("/opt/parallellines")
ROOT = MAIN / ".deployment/community" / APP
SOURCE = ROOT / "source"
PENDING = ROOT / "pending.json"
CURRENT = ROOT / "current.json"
MAIN_CONFIG = MAIN / "deploy/nginx/default.conf"
MARKER = MAIN / ".deployment/forum-enabled"
RENEW_CRON = Path("/etc/cron.d/parallellines-community-renew")
DOMAIN = "forum.pingxingxian.space"
BASE_FILES = (MAIN / "docker-compose.yml", MAIN / "deploy/docker-compose.migration.yml")
TOOLS = Path("/opt/parallellines-tools/ops")
OLD_CONFIG = "222e0e28eb971465498ae464d8b4567fe99b650dcc46b5e0ce229ae9ecbe4ed9"
NEW_CONFIG = "39e83980ff071194e2e0711111bc4e09be28f1cd64c9197b4c13209623f308cf"
TAG = "community-" + APP
FORUM_IMAGE = "parallellines-forum-web:" + TAG
API_IMAGE = "parallellines-community-api:" + APP
API_BASE_IMAGE = "parallellines-community-api-base:" + APP
BASE_API_TREE = "593a6c62df1fe2b104468ccdbe2caa86a2d273603fa79d2f2d424555fa8d8ee7"
API_CHANGED_FILES = ("apps/api/app/api/seo.py", "apps/api/app/core/config.py",
                     "apps/api/app/services/seo.py", "apps/api/app/services/seo_renderer.py")
OPERATIONS = ("inventory", "prepare", "probe", "prepare-tls", "deploy", "health", "rollback", "check-renewal")
BODY_LIMIT = 2 * 1024 * 1024
# 按阶段交付；准备与真实切换分别完成现场及恢复审查后才能加入此列表。
READY_OPERATIONS = ("inventory", "health", "prepare", "probe", "prepare-tls", "deploy", "rollback", "check-renewal")


class OperationError(Exception):
    """只携带稳定错误码，不下发环境、配置原文、命令 stderr 或响应正文。"""


class ProbeError(OperationError):
    """保留有界 HTTP 状态/同域跳转诊断，不携带完整 URL、查询串或响应正文。"""

    def __init__(self, code, checks):
        super().__init__(code)
        self.checks = checks


class Runner:
    """固定 argv 执行器；总时限、单项时限和输出均有上限，不使用 shell。"""

    def __init__(self, seconds=150):
        self.end = time.monotonic() + seconds

    def run(self, label, args, timeout=15, accepted=(0,), binary=False, cwd=None):
        remaining = self.end - time.monotonic()
        if remaining <= 0:
            raise OperationError("operation_deadline_reached")
        try:
            result = subprocess.run(args, cwd=cwd, capture_output=True, text=not binary,
                                    timeout=min(timeout, remaining), check=False,
                                    env={**os.environ, "GIT_TERMINAL_PROMPT": "0"})
        except subprocess.TimeoutExpired:
            raise OperationError(label + ":timeout") from None
        except OSError as error:
            raise OperationError(label + ":" + type(error).__name__) from None
        if result.returncode not in accepted:
            raise OperationError(label + ":exit_" + str(result.returncode))
        if len(result.stdout) + len(result.stderr) > BODY_LIMIT:
            raise OperationError(label + ":output_limit")
        return result


def digest(value):
    """返回公开前像或受限元数据的完整摘要，用于并发校验，不用于隐藏敏感值。"""
    if not isinstance(value, bytes):
        value = json.dumps(value, sort_keys=True, separators=(",", ":")).encode()
    return hashlib.sha256(value).hexdigest()


def safe_path(path, *, root=None):
    """限定本次固定目录并拒绝任一级符号链接；不创建或读取目录外对象。"""
    root = MAIN if root is None else Path(root)
    path = Path(path)
    if path != root and root not in path.parents:
        raise OperationError("path_outside_owned_root")
    for item in (path, *path.parents):
        if item == root or root in item.parents:
            if item.is_symlink():
                raise OperationError("owned_path_symlink")
    return path


def atomic(path, data):
    """只写本任务文件；主 Nginx 配置由同 inode 的独立写入方法处理。"""
    path = safe_path(path)
    path.parent.mkdir(mode=0o750, parents=True, exist_ok=True)
    temporary = path.with_name(path.name + ".new-" + secrets.token_hex(4))
    fd = os.open(temporary, os.O_WRONLY | os.O_CREAT | os.O_EXCL, 0o600)
    with os.fdopen(fd, "wb") as stream:
        stream.write(data)
        stream.flush()
        os.fsync(stream.fileno())
    os.replace(temporary, path)


def save(path, value):
    """保存私有恢复记录，不向日志展开记录内容或真实配置。"""
    atomic(path, (json.dumps(value, sort_keys=True, indent=2) + "\n").encode())


def read(path):
    """读取固定小型事务记录；缺失返回 None，损坏明确失败。"""
    path = safe_path(path)
    if not path.exists():
        return None
    if not path.is_file() or path.stat().st_size > BODY_LIMIT:
        raise OperationError("transaction_record_invalid")
    return json.loads(path.read_text(encoding="utf-8"))


def git(runner, args, *, repository=None, binary=False, accepted=(0,)):
    """只在固定主仓库或本任务源码副本执行 Git，禁用交互和外部 diff。"""
    repository = MAIN if repository is None else repository
    return runner.run("git_" + args[0], ["git", "--no-optional-locks", "-c", "core.fsmonitor=false",
                      "-c", "credential.helper=", "-C", str(repository), *args],
                      timeout=120 if args[0] == "fetch" else 15, binary=binary, accepted=accepted)


def git_state(runner):
    """核全局 tracked/index 与非本任务未跟踪文件；不读取 .env 或工作区文件正文。"""
    head = git(runner, ["rev-parse", "--verify", "HEAD"]).stdout.strip()
    branch = git(runner, ["symbolic-ref", "--quiet", "HEAD"]).stdout.strip()
    status = git(runner, ["status", "--porcelain=v1", "--untracked-files=no", "--", ".",
                         ":(exclude).deployment/community/**", ":(exclude).deployment/forum-enabled"]).stdout
    untracked = git(runner, ["ls-files", "--others", "--exclude-standard", "--directory", "--", ".",
                            ":(exclude).deployment/community/**", ":(exclude).deployment/forum-enabled"]).stdout
    if not re.fullmatch(r"[0-9a-f]{40}", head) or branch != "refs/heads/main":
        raise OperationError("main_git_identity_invalid")
    return {"head": head, "branch": branch, "clean": not status,
            "tracked_dirty_paths": [line[3:] for line in status.splitlines()][:64],
            "untracked_directory_entries": len(untracked.splitlines())}


def compose(runner, args, override=None):
    """只用现场固定 base+migration 及本任务镜像覆盖；不展开真实环境。"""
    command = ["docker", "compose", "--project-name", "parallellines", "--project-directory", str(MAIN)]
    for file in BASE_FILES:
        if not safe_path(file).is_file():
            raise OperationError("baseline_compose_file_missing")
        command += ["--file", str(file)]
    if override:
        command += ["--file", str(safe_path(override))]
    return runner.run("compose_" + args[0], command + args, timeout=120)


def compose_hash(runner, service, override=None):
    """仅读取 Compose 原生服务摘要，不打印完整 model、env 或密钥。"""
    value = compose(runner, ["config", "--hash", service], override).stdout.strip()
    match = re.fullmatch(r"(?:[a-z-]+\s+)?([0-9a-f]{64})", value)
    if not match:
        raise OperationError("compose_hash_invalid")
    return match[1]


def container_identities(runner):
    """先取全部容器的最少身份字段，分类前不读取任何启动命令。"""
    ids = runner.run("docker_ps", ["docker", "ps", "--all", "--no-trunc", "--format", "{{.ID}}"] ).stdout.split()
    if len(ids) > 64 or not ids or any(not re.fullmatch(r"[0-9a-f]{64}", item) for item in ids):
        raise OperationError("container_inventory_bounds")
    basic = (
        '{"id":{{json .Id}},"name":{{json .Name}},"image_id":{{json .Image}},'
        '"running":{{json .State.Running}},'
        '"service":{{json (index .Config.Labels "com.docker.compose.service")}},'
        '"project":{{json (index .Config.Labels "com.docker.compose.project")}},'
        '"oneoff":{{json (index .Config.Labels "com.docker.compose.oneoff")}}}'
    )
    rows = runner.run("docker_identities", ["docker", "inspect", "--format", basic, *ids])
    records = [json.loads(line) for line in rows.stdout.splitlines()]
    if sorted(r["id"] for r in records) != sorted(ids):
        raise OperationError("container_inventory_changed")
    return records


def inspect_services(runner, records, *, read_report=None):
    """只取选中服务的固定规格；不打印未知命令或环境，保持原命令校验。"""
    fields = {"id": ".Id", "image_id": ".Image", "image": ".Config.Image", "running": ".State.Running",
              "project": '(index .Config.Labels "com.docker.compose.project")',
              "service": '(index .Config.Labels "com.docker.compose.service")',
              "hash": '(index .Config.Labels "com.docker.compose.config-hash")',
              "working_directory": '(index .Config.Labels "com.docker.compose.project.working_dir")',
              "compose_files": '(index .Config.Labels "com.docker.compose.project.config_files")',
              "mounts": ".Mounts", "restart": ".HostConfig.RestartPolicy",
              "entrypoint": ".Config.Entrypoint", "command": ".Config.Cmd",
              "port_bindings": ".HostConfig.PortBindings", "privileged": ".HostConfig.Privileged",
              "network_mode": ".HostConfig.NetworkMode", "memory": ".HostConfig.Memory",
              "nano_cpus": ".HostConfig.NanoCpus", "read_only": ".HostConfig.ReadonlyRootfs",
              "user": ".Config.User", "workdir": ".Config.WorkingDir"}
    for item in records:
        # 额外标签仅用于对象选择，不改变审批快照或已存恢复记录。
        item.pop("oneoff", None)
        if item["project"] != "parallellines" or item["service"] not in ("api", "nginx", "forum-web"):
            continue
        template = "{" + ",".join(json.dumps(key) + ":{{json " + value + "}}" for key, value in fields.items()) + "}"
        raw = runner.run("service_public_spec", ["docker", "inspect", "--format", template, item["id"]])
        spec = json.loads(raw.stdout)
        if any(spec[key] != item[key] for key in ("id", "project", "service")):
            raise OperationError("container_inventory_changed")
        item.update(spec)
        item["networks"] = sorted(runner.run("service_networks", ["docker", "inspect", "--format", "{{range $name, $network := .NetworkSettings.Networks}}{{$name}} {{end}}", item["id"]]).stdout.split())
        if item["service"] != "api":
            continue
        # 只接受原有的固定命令和 Compose 折叠空白。异常时只报告结构，绝不回显参数。
        command = item["command"]
        shell = (isinstance(command, list) and len(command) == 3
                 and command[:2] == ["sh", "-c"] and isinstance(command[2], str))
        text = " ".join(command[2].split()) if shell else ""
        if text != "alembic upgrade head && uvicorn app.main:app --host 0.0.0.0 --port 8000":
            if read_report is not None:
                read_report["api_command_check"] = {
                    "shell_shape": shell,
                    "migration_prefix": text.startswith("alembic upgrade head && "),
                    "uvicorn_suffix": text.endswith("uvicorn app.main:app --host 0.0.0.0 --port 8000"),
                }
            raise OperationError("api_command_requires_review")
    return records


def containers(runner):
    """发布、回退等事务继续核对完整容器集合，不采用只读盘点的筛选规则。"""
    return inspect_services(runner, container_identities(runner))


def inventory_services(runner, identities, report):
    """独立盘点只核对唯一在运行的常驻 API；记录排除数量，不读取被排除容器的参数。"""
    # 与 deploy_artifacts.running_release_containers 一致：运行中且 oneoff=False。
    # 同项目的历史容器与 compose run 临时容器保留在其他容器 ID 清单中。
    apis = [r for r in identities if r["project"] == "parallellines" and r["service"] == "api"]
    running = [r for r in apis if r["running"] is True]
    active = [r for r in running if r["oneoff"] == "False"]
    report["api_selection"] = {
        "stopped": len(apis) - len(running),
        "running_oneoff": sum(r["oneoff"] == "True" for r in running),
        "running_resident": len(active),
    }
    if any(r["oneoff"] not in ("False", "True") for r in running):
        raise OperationError("api_oneoff_label_unknown")
    selected = service(active, "api")
    excluded = {r["id"] for r in apis if r is not selected}
    targets = [r for r in identities if r["id"] not in excluded]
    records = inspect_services(runner, targets, read_report=report)
    if selected["running"] is not True:
        raise OperationError("inventory_api_stopped")
    return records


def service(records, name, *, optional=False):
    """从已核 project 定位唯一服务，不猜容器名，也不接管外部同名服务。"""
    selected = [item for item in records if item.get("project") == "parallellines" and item.get("service") == name]
    if optional and not selected:
        return None
    if len(selected) != 1:
        raise OperationError("service_not_unique:" + name)
    return selected[0]


def current_revision(runner, api):
    """仅用 Alembic current 读取现有版本表，不升级或创建迁移。"""
    output = runner.run("alembic_current", ["docker", "exec", api["id"], "alembic", "current"], timeout=20).stdout
    revisions = re.findall(r"^([a-zA-Z0-9_]+)(?:\s+\(head\))?\s*$", output, flags=re.MULTILINE)
    if len(revisions) != 1:
        raise OperationError("database_revision_not_unique")
    return revisions[0]


def ownership_metadata():
    """只取固定部署/Git目标的数字属主和权限，不解析用户名、不改权限或读取文件内容。"""
    paths = {"main_directory": MAIN, "git_directory": MAIN / ".git", "git_index": MAIN / ".git/index",
             "main_ref": MAIN / ".git/refs/heads/main", "default_conf": MAIN_CONFIG,
             "fetch_head": MAIN / ".git/FETCH_HEAD", "packed_refs": MAIN / ".git/packed-refs"}
    value = {}
    for label, path in paths.items():
        try:
            metadata = path.lstat()
        except FileNotFoundError:
            value[label] = {"exists": False}
            continue
        value[label] = {"exists": True, "uid": metadata.st_uid, "gid": metadata.st_gid,
                        "mode": metadata.st_mode & 0o7777, "symlink": path.is_symlink()}
    return value


def inventory(runner, *, read_report=None):
    """独立只读盘点附带筛选结果；其他操作仍按完整集合计算审批和恢复前像。"""
    if read_report is None:
        records = all_records = containers(runner)
    else:
        all_records = container_identities(runner)
        records = inventory_services(runner, all_records, read_report)
    api, gateway = service(records, "api"), service(records, "nginx")
    # 先核实所选 API 的数据库版本；其余盘点项失败仍报错，不能当作完整盘点成功。
    if read_report is not None:
        read_report["database_revision"] = current_revision(runner, api)
    config = safe_path(MAIN_CONFIG).read_bytes()
    if len(config) > BODY_LIMIT:
        raise OperationError("main_config_size_limit")
    stat = MAIN_CONFIG.stat()
    inode = runner.run("gateway_configuration_inode", ["docker", "exec", gateway["id"], "stat", "-c", "%d:%i", "/etc/nginx/conf.d/default.conf"]).stdout.strip()
    if inode != f"{stat.st_dev}:{stat.st_ino}":
        raise OperationError("gateway_configuration_inode_mismatch")
    if not any(m.get("Source") == str(MAIN_CONFIG) and m.get("Destination") == "/etc/nginx/conf.d/default.conf" and m.get("RW") is False for m in gateway["mounts"]):
        raise OperationError("gateway_configuration_mount_mismatch")
    # 资源与源码完整性只收集非敏感元数据；不执行构建或读取真实环境值。
    memory = {}
    for line in Path("/proc/meminfo").read_text(encoding="ascii").splitlines():
        key, _, text = line.partition(":")
        if key in ("MemTotal", "MemAvailable", "SwapTotal", "SwapFree"):
            memory[key] = int(text.split()[0]) * 1024
    disk = shutil.disk_usage(MAIN)
    integrity_script = ("import hashlib,json;from pathlib import Path;"
                        "r=Path('/app');p=[r/'uv.lock',r/'pyproject.toml',r/'alembic.ini']+sorted((r/'app').rglob('*.py'))+sorted((r/'alembic').rglob('*.py'));"
                        "assert len(p)<=2048 and sum(x.stat().st_size for x in p)<=67108864;"
                        "h={str(x.relative_to(r)):hashlib.sha256(x.read_bytes()).hexdigest() for x in p};"
                        "print(json.dumps({'file_count':len(h),'tree_sha256':hashlib.sha256(json.dumps(h,sort_keys=True,separators=(',',':')).encode()).hexdigest(),'uv_lock_sha256':h['uv.lock'],'pyproject_sha256':h['pyproject.toml']}))")
    integrity = json.loads(runner.run("api_public_source_integrity", ["docker", "exec", api["id"], "python", "-c", integrity_script], timeout=20).stdout) if api["running"] else None
    git_value = git_state(runner)
    untracked_count = git_value.pop("untracked_directory_entries")
    value = {"git": git_value, "config_sha256": digest(config),
             "config_identity": {"device": stat.st_dev, "inode": stat.st_ino},
             "api": api, "gateway": gateway,
             "forum": service(records, "forum-web", optional=True),
             "other_container_ids": sorted(item["id"] for item in all_records if item["id"] != api["id"]
                                           and item is not service(records, "forum-web", optional=True)),
             "api_compose_hash": compose_hash(runner, "api"),
             "gateway_compose_hash": compose_hash(runner, "nginx"),
             "database_revision": (read_report["database_revision"] if read_report is not None
                                   else current_revision(runner, api) if api["running"] else None),
             "forum_certificate_present": (MAIN / "var/letsencrypt/live" / DOMAIN / "fullchain.pem").is_file(),
             "api_public_source_integrity": integrity, "ownership": ownership_metadata()}
    value["approval_identity"] = approval_identity(value)
    value["approval_sha256"] = digest(value["approval_identity"])
    value["state_sha256"] = digest(value)
    # 容量和负载会自然变化，不把它们混入身份前像；每次只读盘点仍返回最新值供审批。
    value["resources"] = {"cpu_count": os.cpu_count(), "load_average": os.getloadavg(),
                          "memory": memory, "disk": {"path": str(MAIN), "total": disk.total, "free": disk.free}}
    value["worktree_boundaries"] = {"untracked_directory_entries": untracked_count,
                                   "historical_untracked_not_read_or_modified": True}
    return value


def approval_identity(actual):
    """外部授权仅使用已独立核实的公开任务身份；完整运行状态另作服务端并发守卫。"""
    return {"schema": 1, "application_revision": APP,
            "git": {"head": actual["git"]["head"], "tracked_index_clean": actual["git"]["clean"]},
            "configuration": {"sha256": actual["config_sha256"], "identity": actual["config_identity"]},
            "api": {"id": actual["api"]["id"], "image_id": actual["api"]["image_id"],
                    "compose_hash": actual["api_compose_hash"]},
            "gateway": {"id": actual["gateway"]["id"], "compose_hash": actual["gateway_compose_hash"]},
            "database_revision": actual["database_revision"],
            "api_public_source_tree_sha256": actual["api_public_source_integrity"]["tree_sha256"]}


def expect_snapshot(actual, expected):
    """只接受新协议的透明授权身份摘要；不猜补或换通道获取被遮蔽的完整状态摘要。"""
    if not re.fullmatch(r"[0-9a-f]{64}", expected) or digest(approval_identity(actual)) != expected:
        raise OperationError("fresh_approval_identity_mismatch")


def baseline(actual):
    """本次首次激活仅接受已核原站版本；未知规格或既有圈子服务一律停止。"""
    if (actual["git"]["head"] != BEFORE or not actual["git"]["clean"]
            or actual["config_sha256"] != OLD_CONFIG or actual["forum"] is not None):
        raise OperationError("initial_application_baseline_mismatch")
    for key in ("api", "gateway"):
        item = actual[key]
        if (not item["running"] or item["working_directory"] != str(MAIN)
                or item["compose_files"] != ",".join(map(str, BASE_FILES))
                or item["hash"] != actual[key + "_compose_hash"]):
            raise OperationError("runtime_compose_or_environment_drift:" + key)
    if "parallellines_default" not in actual["api"]["networks"] or "parallellines_default" not in actual["gateway"]["networks"]:
        raise OperationError("baseline_network_missing")
    if not actual.get("api_public_source_integrity") or actual["api_public_source_integrity"]["tree_sha256"] != BASE_API_TREE:
        raise OperationError("running_api_public_source_differs_from_reviewed_base")
