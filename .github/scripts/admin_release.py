"""只切换已启用的管理中心。首次登记和人工回退不接受自动发布入口的隐式触发。"""

import argparse
import base64
import contextlib
import io
import shlex
import stat
import zipfile
import json
import os
from pathlib import Path
import re
import runpy
import subprocess
import sys
import tempfile
import time

from deploy_artifacts import (
    ADMIN_ARCHIVE_LIMIT, ADMIN_STATE, admin_version, checksum, content_digest, read_admin_state,
    revision, running_release_containers, verify_admin_runtime,
)
from frontend_images import ADMIN, archive_identity, receipt_identity, verify_loaded, verify_web

ROOT = Path("/opt/parallellines")
LOCK_PROGRAM = "deploy/nginx/run-deploy-with-tls-lock.py"


def write_state(repo: Path, current: dict, previous: dict | None) -> None:
    """一次原子替换当前和上一可用版本；只保留 Compose 所需标签及可审计的镜像、运行号。"""
    path = repo / ADMIN_STATE
    read_admin_state(repo)
    values = []
    for prefix, item in (("ADMIN_", current), ("ADMIN_PREVIOUS_", previous)):
        if item:
            checked = admin_version(item["IMAGE_TAG"], item["IMAGE_ID"],
                                    item["CONFIG_DIGEST"], item["SOURCE_RUN_ID"])
            values.extend(f"{prefix}{key}={value}\n" for key, value in checked.items())
    if previous and current["IMAGE_TAG"] == previous["IMAGE_TAG"]:
        raise ValueError("admin_duplicate_release")
    with tempfile.NamedTemporaryFile(mode="w", encoding="ascii", dir=path.parent,
                                     delete=False) as stream:
        candidate = Path(stream.name)
        try:
            stream.writelines(values)
            stream.flush()
            os.fsync(stream.fileno())
            stream.close()
            # 非敏感的受限键值；部署账号也要在 sudo 之外读取选择器，只有 root 可以更新。
            candidate.chmod(0o644)
            candidate.replace(path)
        finally:
            candidate.unlink(missing_ok=True)


def output(*args: str, timeout: int = 20) -> str:
    """仅供固定只读检查，屏蔽 Docker 和网关错误正文，不返回容器环境。"""
    return subprocess.check_output(args, encoding="utf-8", timeout=timeout,
                                   stderr=subprocess.DEVNULL).strip()


@contextlib.contextmanager
def admin_lock():
    """只锁管理中心的回执与容器，拒绝符号链接和外部替换的锁。"""
    import fcntl

    directory = ROOT / ".deployment"
    if directory.resolve(strict=True) != directory:
        raise ValueError("invalid_admin_directory")
    path = directory / "admin-web.lock"
    fd = os.open(path, os.O_RDWR | os.O_CREAT | os.O_NOFOLLOW | os.O_NONBLOCK, 0o600)
    try:
        info = os.fstat(fd)
        if not stat.S_ISREG(info.st_mode) or info.st_uid or info.st_nlink != 1 or info.st_mode & 0o077:
            raise ValueError("unsafe_admin_lock")
        fcntl.flock(fd, fcntl.LOCK_EX | fcntl.LOCK_NB)
        if not os.path.samestat(info, path.lstat()):
            raise ValueError("admin_lock_changed")
        yield
    finally:
        os.close(fd)


def compose_files(*, register_site=False) -> list[str]:
    """只继承原项目内的 admin-web，保持容器名、网络和挂载；不解析其他站点的运行状态。"""
    if register_site:
        output("sh", "-ec", 'COMPOSE="docker compose"; . .github/scripts/select_compose_files.sh; '
               'test "$ADMIN_ENABLED" = true', timeout=60)
    return ["docker", "compose", "--project-name", "parallellines", "--project-directory", str(ROOT),
            "--env-file", "/dev/null", "-f", "-"]


def operator():
    """从受信提交封装固定操作器，镜像走 stdin；不执行服务器主站工作树中的旧脚本。"""
    package = io.BytesIO()
    with zipfile.ZipFile(package, "w", compression=zipfile.ZIP_DEFLATED) as archive:
        for name in ("admin_release.py", "deploy_artifacts.py", "frontend_images.py"):
            archive.writestr(name, Path(__file__).with_name(name).read_bytes())
    payload = base64.b64encode(package.getvalue()).decode("ascii")
    if len(payload) > 90000:
        raise ValueError("admin_operator_too_large")
    program = f"""import sys, os, tempfile, base64, pathlib
os.umask(0o077)
with tempfile.TemporaryDirectory(prefix="admin-op-") as folder:
    path = pathlib.Path(folder) / "operator.zip"
    path.write_bytes(base64.b64decode({payload!r},validate=True))
    sys.path.insert(0,str(path))
    import admin_release
    sys.exit(admin_release.main())
"""
    return shlex.join(["sudo", "-n", "python3", "-I", "-B", "-c", program])


def require_image(version: dict) -> None:
    """用本机固定标签复查旧版本，包括滚回时要用的原始 config 身份。"""
    info = verify_loaded(version["IMAGE_TAG"], version["CONFIG_DIGEST"], image=ADMIN)
    if info["native_image_id"] != version["IMAGE_ID"]:
        raise ValueError("admin_image_drift")


def check_running(version: dict) -> str:
    """只接受 Compose 主项目中唯一健康的常驻后台容器，返回当前容器 ID。"""
    container = running_release_containers().get("admin-web")
    if not container:
        raise ValueError("admin_container_missing")
    verify_admin_runtime(container, version)
    return container


def check_site(version: dict) -> None:
    """源站直连校验深链 HTML 与容器同一版本。容忍 Nginx DNS 缓存窗口，不重建或重载网关。"""
    container = check_running(version)
    expected = output("docker", "exec", container, "cat", "/usr/share/nginx/html/index.html")
    entry = re.search(r'<script\b[^>]*\bsrc="(/assets/[a-zA-Z0-9_.-]+\.js)"', expected)
    if 'id="app"' not in expected or not entry:
        raise ValueError("admin_static_entry_invalid")
    # 只等候切换中短暂的上游连接失败或上一版缓存；证书、授权和永久 HTTP 错误直接停止。
    for attempt in range(8):
        response = subprocess.run(
            ["curl", "--silent", "--noproxy", "*", "--connect-timeout", "3", "--max-time", "6",
             "--max-filesize", "65536", "--resolve", "admin.pingxingxian.space:443:127.0.0.1",
             "--write-out", "\n%{http_code}", "https://admin.pingxingxian.space/system"],
            capture_output=True, text=True, timeout=9,
        )
        body, _, status = response.stdout.rpartition("\n")
        if response.returncode == 0 and status == "200" and body.strip() == expected:
            # 页面能打开不足以说明静态入口可用；防止 JS 路径被错误回退到 index.html。
            asset = output("curl", "--fail", "--silent", "--noproxy", "*", "--connect-timeout", "3",
                           "--max-time", "10", "--resolve", "admin.pingxingxian.space:443:127.0.0.1",
                           "--output", "/dev/null", "--write-out", "%{http_code} %{content_type} %{size_download}",
                           "https://admin.pingxingxian.space" + entry[1], timeout=13)
            if not re.fullmatch(r"200 (?:application|text)/javascript(?:;[^\n]+)? [1-9][0-9]*", asset):
                raise ValueError("admin_entry_script_unavailable")
            if check_running(version) != container:
                raise ValueError("admin_container_changed")
            return
        if (response.returncode not in (0, 7, 28)
                or (response.returncode == 0 and status not in {"200", "502", "503", "504"})):
            break
        if attempt < 7:
            time.sleep(2)
    raise ValueError("admin_origin_not_ready")


def activate(compose: list[str], version: dict) -> None:
    """只替换 admin-web；本次子进程指定候选标签，原版本文件在验收之前保持不动。"""
    env = {**os.environ, "ADMIN_IMAGE_TAG": version["IMAGE_TAG"]}
    subprocess.run([*compose, "up", "-d", "--no-deps", "--no-build", "--pull", "never",
                    "--wait", "--wait-timeout", "90", "admin-web"],
                   input=b"services:\n  admin-web:\n    extends: {file: docker-compose.admin.yml, service: admin-web}\n",
                   env=env, timeout=130, check=True, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
    check_site(version)


def switch(repo: Path, expected: str, target: dict | None, *, recover: bool = False) -> str:
    """锁内自动更新或明确回退；停在原版本时不覆盖上一份可用记录。"""
    current, previous = read_admin_state(repo)
    if not current or current["IMAGE_TAG"] != revision(expected):
        raise ValueError("admin_baseline_changed")
    require_image(current)
    compose = compose_files()
    if recover:
        # 中断后按仍在盘上的已验收记录恢复，绝不把未确认的运行实例提升为成功版本。
        activate(compose, current)
        return current["IMAGE_TAG"]
    rolling_back = target is None
    if rolling_back:
        if not previous:
            raise ValueError("admin_previous_unavailable")
        container = running_release_containers().get("admin-web")
        if container:
            verify_admin_runtime(container, current, allow_unhealthy=True)
        target = previous
    require_image(target)
    if current["IMAGE_TAG"] == target["IMAGE_TAG"]:
        if current["IMAGE_ID"] != target["IMAGE_ID"]:
            raise ValueError("admin_immutable_tag_changed")
        check_site(current)
        return current["IMAGE_TAG"]
    # 预先确认恢复对象和当前入口。不写 pending 覆盖已有的最后一份可用版本。
    if not rolling_back:
        check_site(current)
    try:
        activate(compose, target)
        write_state(repo, target, current)
    except (ValueError, OSError, subprocess.SubprocessError) as failure:
        if rolling_back:
            raise ValueError("admin_rollback_unconfirmed_use_recover") from failure
        print("admin_switch_failed:" + type(failure).__name__ + "; restoring=" +
              current["IMAGE_TAG"], file=sys.stderr)
        activate(compose, current)
        raise ValueError("admin_switch_failed_restored") from failure
    return target["IMAGE_TAG"]


def receive_archive(stream, dest: Path, expected: str, tag: str, config: str) -> dict:
    """收取已验收 CI 归档，最多 128 MiB；解包前核对传输、标签、平台和配置摘要。"""
    if not re.fullmatch("[0-9a-f]{64}", expected):
        raise ValueError("invalid_admin_archive_digest")
    with dest.open("xb") as out:
        while chunk := stream.read(1024 * 1024):
            if out.tell() + len(chunk) > ADMIN_ARCHIVE_LIMIT:
                raise ValueError("admin_archive_too_large")
            out.write(chunk)
    if checksum(dest) != expected:
        raise ValueError("admin_archive_changed")
    identity = archive_identity(dest, tag, ADMIN)
    if identity["image_config_digest"] != content_digest(config):
        raise ValueError("admin_config_digest_changed")
    return identity


def install_image(path: Path, tag: str, identity: dict, run: str) -> dict:
    """保留每个完整提交号的不可变标签；同号已存在时只验证，不能覆盖回退前像。"""
    if not output("docker", "image", "ls", "--quiet", "--no-trunc", f"{ADMIN}:{tag}"):
        subprocess.run(["docker", "load", "--input", str(path)], timeout=120, check=True,
                       stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
    config = identity["image_config_digest"]
    live = verify_loaded(tag, config, identity, image=ADMIN)
    return admin_version(tag, live["native_image_id"], config, run)


def register(repo: Path, directory: Path, tag: str, run: str) -> str:
    """只登记已另行批准并通过预览的运行版本。绝不自动开站、签证书或启用旧域跳转。"""
    if read_admin_state(repo)[0]:
        raise ValueError("admin_already_enabled")
    receipt = verify_web(directory, tag, run, ADMIN)
    identity = receipt_identity(receipt, tag, run, ADMIN)
    info = verify_loaded(tag, identity["image_config_digest"], identity, image=ADMIN)
    version = admin_version(tag, info["native_image_id"], identity["image_config_digest"], run)
    check_site(version)
    # 首次登记也要验证真实选择器能接续。失败只撤本次新建的启用文件，不移除任何业务资源。
    write_state(repo, version, None)
    try:
        compose_files(register_site=True)
    except (ValueError, OSError, subprocess.SubprocessError):
        (repo / ADMIN_STATE).unlink()
        raise
    return tag


def main() -> int:
    """唯一操作入口：显式首次登记、同次制品更新、指定前像回退或按已验收记录恢复。"""
    parser = argparse.ArgumentParser(description=__doc__)
    commands = parser.add_subparsers(dest="operation", required=True)
    initial = commands.add_parser("register")
    initial.add_argument("--directory", type=Path, required=True)
    update = commands.add_parser("update")
    update.add_argument("--archive-sha256", required=True)
    update.add_argument("--config-digest", required=True)
    for command in (initial, update):
        command.add_argument("--revision", required=True, type=revision)
        command.add_argument("--run-id", required=True)
    for command in (update, commands.add_parser("rollback"), commands.add_parser("recover")):
        command.add_argument("--expected", required=True, type=revision)
    args = parser.parse_args()
    if args.operation in {"register", "update"} and not re.fullmatch("[1-9][0-9]{0,19}", args.run_id):
        parser.error("invalid_admin_source_run")
    os.chdir(ROOT)
    if args.operation == "register":
        # 仅首次安装会改变共享网关可见的站点登记，仍需要和网关写操作互斥。
        lock = runpy.run_path(LOCK_PROGRAM)
        with lock["existing_tls_lock"](lock["LOCK_FILE"]), admin_lock():
            result = register(ROOT, args.directory, args.revision, args.run_id)
        print(json.dumps({"operation": args.operation, "revision": result}))
        return 0
    try:
        # 网络传输在锁外。镜像装载、当前版本复核、切换和恢复只占用本站锁。
        if args.operation == "update":
            with tempfile.TemporaryDirectory(prefix="pl-admin-") as directory:
                path = Path(directory) / "admin.tar.gz"
                identity = receive_archive(sys.stdin.buffer, path, args.archive_sha256,
                                           args.revision, args.config_digest)
                with admin_lock():
                    current, _ = read_admin_state(ROOT)
                    if not current or current["IMAGE_TAG"] != args.expected:
                        raise ValueError("admin_baseline_changed")
                    target = install_image(path, args.revision, identity, args.run_id)
                    result = switch(ROOT, args.expected, target)
        else:
            with admin_lock():
                result = switch(ROOT, args.expected, None, recover=args.operation == "recover")
    except BlockingIOError:
        print("admin_release_busy", file=sys.stderr)
        return 75
    print(json.dumps({"operation": args.operation, "revision": result}))
    return 0


if __name__ == "__main__":
    if sys.argv[1:] == ["operator"]:
        print(operator())
    else:
        sys.exit(main())
