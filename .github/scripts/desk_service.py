"""工作台日常交付：应用版本与发布程序分别选取，服务器主站工作树只读。"""

import hashlib
import json
import os
from pathlib import Path
import re
import shlex
import subprocess
import sys
import tempfile

# 只从本次受信工作流检出的主线取操作器。应用候选只提供镜像，不决定主机执行什么代码。
SCRIPTS = (".github/scripts/deploy_artifacts.py", ".github/scripts/frontend_images.py",
           ".github/scripts/release_preflight.py")
FILES = {
    "api": ("api_profile.py", "api_host.py", "release.py"),
    "reminders": ("owner_control.py", "compose.yml", "release.py"),
}
PREFIX = {"api": "desk-api-image", "reminders": "reminders-image"}
COMMON = {"publish", "rollback-service", "recover-service", "verify"}
CONTROL = {"pause", "resume", "return-platform"}
EXTENDED = {"prepare-extended", "connect-extended", "disconnect-extended", "restore-extended",
            "connect-ai", "disconnect-ai", "connect-reader", "disconnect-reader", "restore-cache"}
BUILDS = {"publish", "prepare-extended"}


def operator_files(service, action):
    """固定清单同时限制读取与落盘，目录层级与旧版入口一致。"""
    folder = "desk-api" if service == "api" else "desk-reminders"
    files = (*SCRIPTS, *(f"deploy/{folder}/{name}" for name in FILES[service]))
    if action in EXTENDED:
        # 普通换版包不携带授权、跨服务交接和平台锁操作。
        bridge = () if action == "restore-cache" else ("deploy/nginx/run-deploy-with-tls-lock.py",)
        return (*files, "deploy/catalog-api/prepare_account.py", "apps/api/desk_api/access.py",
                *bridge, "deploy/desk-api/account_sql.py",
                "deploy/desk-api/account.py", "deploy/desk-api/extended.py")
    return files


def allowed(service, action):
    """按组件限定动作，不让提醒进程进入 API 交接流程。"""
    return service in FILES and action in COMMON | (CONTROL if service == "reminders" else EXTENDED)


def validate(service, action, sha, expected, digest):
    """服务名决定可执行动作；只有发布接受镜像，不能从业务参数拼任意命令。"""
    if (not allowed(service, action)
            or not all(re.fullmatch("[0-9a-f]{40}", value) for value in (sha, expected))
            or not re.fullmatch("[0-9a-f]{64}" if action in BUILDS else "none", digest)):
        raise ValueError("invalid_desk_operation")


def unpack(path, fingerprint, service, action, root):
    """一次读完并核实名单，杜绝归档路径、链接、外部替换和跨项目加载。"""
    fd = os.open(path, os.O_RDONLY | os.O_NOFOLLOW | os.O_NONBLOCK)
    with os.fdopen(fd, "rb") as src:
        data = src.read(512 * 1024 + 1)
    if len(data) > 512 * 1024 or hashlib.sha256(data).hexdigest() != fingerprint:
        raise ValueError("operator_changed")
    entries = json.loads(data)
    files = operator_files(service, action)
    if set(entries) != set(files):
        raise ValueError("unexpected_operator_files")
    for name in files:
        dest = root / name
        dest.parent.mkdir(parents=True, exist_ok=True)
        dest.write_text(entries[name], encoding="utf-8")
    return root / files[-1]


def apply(service, action, sha, expected, digest, fingerprint, path, archive):
    """主机受控入口。只有平台确认已交接的服务可独立操作，恢复不取新镜像。"""
    validate(service, action, sha, expected, digest)
    if os.geteuid() != 0 or Path.cwd() != Path("/opt/parallellines"):
        raise ValueError("not_deployment_host")
    os.umask(0o077)
    with tempfile.TemporaryDirectory(prefix="desk-operator-") as tmp:
        root = Path(tmp)
        entry = unpack(path, fingerprint, service, action, root)
        sys.path.insert(0, str(root / ".github/scripts"))
        import release_preflight as pre

        if service == "api":
            if pre.desk_mode() != "socket":
                raise ValueError("desk_not_active")
        elif pre.reminders_mode() != "managed":
            raise ValueError("reminders_not_managed")

        verb = action.removesuffix("-service")
        args = [sys.executable, "-I", "-B", str(entry), verb, "--revision", sha]
        if verb in ("publish", "recover", "rollback") or verb in EXTENDED:
            args.extend(("--expected", expected))
        if verb in BUILDS:
            args.extend(("--archive", archive, "--digest", digest))
        result = subprocess.run(args, text=True, stdout=subprocess.PIPE, stderr=subprocess.STDOUT, timeout=900)
        if result.returncode:
            for line in result.stdout.splitlines():
                if re.fullmatch(r"(desk_api|reminders)_release_failed:[a-zA-Z_0-9:-]{1,110}", line):
                    print(line, file=sys.stderr)
            raise ValueError("desk_operation_failed")
        if action == "restore-cache":
            valid = result.stdout.strip() == f"desk_cache_restored account={sha}"
        elif action in EXTENDED:
            connected = int(action.startswith("connect-"))
            valid = result.stdout.strip() == f"verified={sha} action={action} connected={connected}"
        elif service == "api":
            valid = result.stdout.strip() == f"verified={sha} active=1"
        else:
            owner = {"pause": "paused", "resume": "reminders", "return-platform": "platform"}.get(verb)
            valid = re.fullmatch(f"revision={sha} owner={owner or '(platform|paused|reminders)'} action={verb}",
                                 result.stdout.strip())
        if not valid:
            raise ValueError("desk_receipt_mismatch")
        print(result.stdout.strip())


def receiver(service, action, sha, expected, output, digest):
    """在干净的切换作业生成一次性传输入口。锁外只收包，不拉取、合并或切换主站提交。"""
    validate(service, action, sha, expected, digest)
    entries = {name: Path(name).read_text(encoding="utf-8") for name in operator_files(service, action)}
    data = json.dumps(entries, ensure_ascii=False).encode()
    if len(data) > 512 * 1024:
        raise ValueError("oversized_desk_operator")
    Path(output).write_bytes(data)
    fingerprint = hashlib.sha256(data).hexdigest()
    entry = shlex.join(["sudo", "-n", "python3", "-I", "-B", "-c", Path(__file__).read_text(encoding="utf-8"),
                        service, action, sha, expected, digest, fingerprint])
    # 脚本从工作流传入，临时文件名由主机 mktemp 生成，业务输入不能解释为 shell。
    script = f"""set -eu
cd /opt/parallellines
umask 077
op=$(mktemp /tmp/desk-operator.XXXXXXXXXXXX)
archive=none
trap 'rm -f -- "$op"; if [ "$archive" != none ]; then rm -f -- "$archive"; fi' EXIT
head -c {len(data)} > "$op"
if [ '{int(action in BUILDS)}' = 1 ]; then
  archive=$(mktemp /tmp/{PREFIX[service]}.XXXXXXXXXXXX)
  cat > "$archive"
  printf '%s  %s\\n' '{digest}' "$archive" | sha256sum --check --status -
fi
# 固定参数由 shlex 编码，只进入所选服务的目录锁，不执行主站工作树中的脚本。
{entry} "$op" "$archive"
"""
    return shlex.join(["sh", "-ec", script])


if __name__ == "__main__":
    if sys.argv[0] == "-c":
        try:
            apply(*sys.argv[1:])
        except Exception as exc:
            # 原始异常可能带有主机路径或运行配置，只允许受控原因出站。
            message = str(exc) if isinstance(exc, ValueError) else type(exc).__name__
            raise SystemExit(message if re.fullmatch("[a-zA-Z0-9_]{1,80}", message) else "desk_failed") from None
    else:
        print(receiver(*sys.argv[1:]))
