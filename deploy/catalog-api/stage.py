"""目录首装通道。宿主机只接受经核准的单一候选，不能发布、切流或替换主站。"""

import hashlib
import json
import os
from pathlib import Path
import re
import shutil
import stat
import subprocess
import sys
import tempfile

ROOT = Path("/opt/parallellines/.deployment/catalog-api")
OPERATOR = "catalog-api.pyz"
RECEIPT = "catalog-api.json"
ARCHIVE = "catalog-api.tar.gz"
LIMITS = {OPERATOR: 1024 * 1024, RECEIPT: 65536, ARCHIVE: 512 * 1024 * 1024}
FIELDS = {
    "REVISION": r"[0-9a-f]{40}",
    "SOURCE_RUN": r"[1-9][0-9]{0,19}",
    "SOURCE_ATTEMPT": r"[1-9][0-9]{0,8}",
    "RECEIPT_SHA256": r"[0-9a-f]{64}",
    "OPERATOR_SHA256": r"[0-9a-f]{64}",
}


class Refused(Exception):
    """只允许固定拒绝原因离开主机。"""


def require(valid, reason):
    """任何校验失败都阻断操作，不重试不明确的切换。"""
    if not valid:
        raise Refused(reason)


def validate(action, approval):
    """两端都限定可选操作和全部身份字段；不接收主机路径、用户命令或容器名。"""
    require(action in ("prepare", "verify", "recover"), "operation")
    require(set(approval) == set(FIELDS) and all(
        re.fullmatch(pattern, approval[name]) for name, pattern in FIELDS.items()
    ), "approval")


def private(path, limit):
    """读取已封存的私有普通文件，避免通过链接或特殊文件借用其他发布记录。"""
    with os.fdopen(os.open(path, os.O_RDONLY | os.O_NOFOLLOW | os.O_NONBLOCK), "rb") as source:
        info = os.fstat(source.fileno())
        require(stat.S_ISREG(info.st_mode) and info.st_uid == 0 and info.st_nlink == 1
                and not info.st_mode & 0o077 and 0 < info.st_size <= limit, "private_file")
        result = source.read(limit + 1)
        require(len(result) == info.st_size, "file_changed")
        return result


def guard():
    """只允许未激活的空接口或候选。服务目录不接收任何长期对象存储凭据。"""
    require(ROOT.resolve(strict=True) == ROOT, "unsafe_slot")
    for path, uid in ((ROOT, 0), (ROOT / "run", 10001)):
        info = path.lstat()
        require(stat.S_ISDIR(info.st_mode) and info.st_uid == info.st_gid == uid
                and stat.S_IMODE(info.st_mode) == 0o700, "directory")
    require(not os.path.lexists(ROOT / "run/active"), "live_traffic")
    fields = private(ROOT / "runtime.env", 65536).splitlines()
    require(len(fields) == 1 and fields[0].startswith(b"CATALOG_DATABASE_URL="), "runtime")


def match_state(action, approval):
    """恢复只针对首次预置的确切中断记录；核验不能借用其他构建或已换版的服务。"""
    path = ROOT / "state.json"
    if action == "prepare":
        require(not os.path.lexists(path), "occupied")
        return
    state = json.loads(private(path, 65536))
    require(set(state) == {"current", "previous", "pending"} and state["previous"] is None, "state")
    if action == "recover":
        pending = state["pending"]
        require(state["current"] is None and pending and pending["active"] is False, "not_initial")
        record = pending["target"]
    else:
        require(state["pending"] is None, "recovery_required")
        record = state["current"]
    require(record and record["revision"] == approval["REVISION"]
            and record["receipt"] == approval["RECEIPT_SHA256"]
            and record["storage"] == "r2-scoped", "identity")
    data = private(ROOT / (record["revision"] + ".receipt.json"), LIMITS[RECEIPT])
    require(hashlib.sha256(data).hexdigest() == approval["RECEIPT_SHA256"]
            and json.loads(data)["operator_sha256"] == approval["OPERATOR_SHA256"], "receipt")


def copy_bundle(folder):
    """按固定顺序和有界长度收取三个文件，不在主机解压归档或信任来路文件名。"""
    for name, limit in LIMITS.items():
        remaining = int.from_bytes(sys.stdin.buffer.read(8), "big")
        require(0 < remaining <= limit, "bundle_size")
        with (folder / name).open("xb") as output:
            while remaining:
                block = sys.stdin.buffer.read(min(remaining, 1024 * 1024))
                require(block, "truncated")
                remaining -= len(block)
                output.write(block)


def bundle_args(folder, approval):
    """在执行 pyz 前独立验证操作器和回执摘要，归档及配方由已核准的操作器复核。"""
    for name, field in ((OPERATOR, "OPERATOR_SHA256"), (RECEIPT, "RECEIPT_SHA256")):
        data = (folder / name).read_bytes()
        require(hashlib.sha256(data).hexdigest() == approval[field], "artifact_digest")
    receipt = json.loads((folder / RECEIPT).read_bytes())
    require(receipt["service"] == "parallellines-catalog-api"
            and receipt["revision"] == approval["REVISION"]
            and receipt["operator_sha256"] == approval["OPERATOR_SHA256"]
            and "r2-scoped" in receipt["recipes"], "artifact_identity")
    return ["--archive", str(folder / ARCHIVE), "--receipt", str(folder / RECEIPT),
            "--receipt-sha256", approval["RECEIPT_SHA256"]]


def retained_operator(folder, approval, *, install):
    """首装前持久保留审批记录及已校验的独立操作器，制品过期后仍可核验与恢复。"""
    saved = ROOT / (approval["REVISION"] + ".stage")
    if install and not os.path.lexists(saved):
        staged = folder / "recovery"
        staged.mkdir()
        shutil.copyfile(folder / OPERATOR, staged / OPERATOR)
        (staged / "approval.json").write_text(json.dumps(approval, sort_keys=True), encoding="ascii")
        staged.rename(saved)
    info = saved.lstat()
    require(stat.S_ISDIR(info.st_mode) and info.st_uid == 0 and not info.st_mode & 0o077, "stage_dir")
    require(json.loads(private(saved / "approval.json", 2048)) == approval, "different_build")
    operator = saved / OPERATOR
    require(hashlib.sha256(private(operator, LIMITS[OPERATOR])).hexdigest()
            == approval["OPERATOR_SHA256"], "saved_operator")
    return operator


def receive(lock, lock_path):
    """在主机私有临时目录接收，通过原 TLS 锁与主站部署互斥；操作器另持目录锁。"""
    require(os.geteuid() == 0 and sys.flags.isolated and sys.dont_write_bytecode, "root_required")
    os.umask(0o077)
    os.environ.clear()
    os.environ.update(PATH="/usr/local/sbin:/usr/local/bin:/usr/sbin:/usr/bin:/sbin:/bin", HOME="/root")
    action, approval = json.loads(sys.stdin.buffer.readline(1024))
    validate(action, approval)
    sha = approval["REVISION"]
    guard()
    with tempfile.TemporaryDirectory(dir=ROOT) as temp:
        folder = Path(temp)
        args = []
        if action == "prepare":
            copy_bundle(folder)
            args = bundle_args(folder, approval)
        elif action == "recover":
            args = ["--expected", sha]
        require(not sys.stdin.buffer.read(1), "trailing_input")
        with lock(lock_path):
            guard()
            match_state(action, approval)
            operator = retained_operator(folder, approval, install=action == "prepare")
            result = subprocess.run(
                [sys.executable, "-I", "-B", str(operator), action, "--revision", sha, *args],
                timeout=750, stdin=subprocess.DEVNULL, capture_output=True, encoding="ascii",
            )
            require(result.returncode == 0 and result.stdout.strip() == "verified=" + sha + " active=0",
                    "operator_unconfirmed")
            guard()
            match_state("verify", approval)
    print(f"catalog_stage_verified operation={action} revision={sha} active=0")


# RUNNER_ONLY
def receiver_command():
    """只使用同一受信 main 签出的受控接收器与原锁实现；业务输入不进入命令文本。"""
    import shlex

    runner = Path("deploy/nginx/run-deploy-with-tls-lock.py").read_text(encoding="utf8")
    shared, found, _ = runner.partition("\ndef main(")
    receiver = Path(__file__).read_text(encoding="utf8").split("\n# RUNNER_ONLY\n")[0]
    require(found and "def existing_tls_lock(" in shared, "missing_lock")
    program = shared + "\n" + receiver + """
try:
    receive(existing_tls_lock, LOCK_FILE)
except Exception as error:
    code = str(error) if isinstance(error, Refused) else "unconfirmed"
    print("catalog_stage_failed:" + code, file=sys.stderr)
    raise SystemExit(1) from None
"""
    compile(program, "<stage>", "exec")
    return shlex.join(["sudo", "-n", "python3", "-I", "-B", "-c", program])


def main(mode):
    """在 Runner 上校验独立三件套；核验/恢复只发送原审批身份。"""
    action = os.environ["OPERATION"]
    approval = {key: os.environ[key] for key in FIELDS}
    validate(action, approval)
    if mode == "validate":
        return
    if mode == "command":
        print(receiver_command())
        return
    folder = Path(os.environ["RUNNER_TEMP"]) / "catalog-stage"
    if action == "prepare":
        require({p.name for p in folder.iterdir()} == set(LIMITS), "unexpected_artifact")
        for name, limit in LIMITS.items():
            info = (folder / name).lstat()
            require(stat.S_ISREG(info.st_mode) and 0 < info.st_size <= limit, "artifact_size")
    if mode == "check":
        require(action == "prepare", "operation")
        bundle_args(folder, approval)
        # 从本次审批的源码和下载的原始归档独立封装，不执行制品内未经对照的操作器。
        with tempfile.TemporaryDirectory(dir=folder.parent) as temp:
            output = Path(temp)
            subprocess.run(
                [sys.executable, "-I", "-B", "deploy/catalog-api/release.py", "seal",
                 "--revision", approval["REVISION"], "--archive", str(folder / ARCHIVE),
                 "--operator", str(output / OPERATOR), "--output", str(output / RECEIPT)],
                check=True, timeout=150, stdout=subprocess.DEVNULL,
            )
            for name in (OPERATOR, RECEIPT):
                require((folder / name).read_bytes() == (output / name).read_bytes(), "source_mismatch")
        return
    require(mode == "stream", "unknown_mode")
    output = sys.stdout.buffer
    output.write(json.dumps([action, approval]).encode("ascii") + b"\n")
    if action == "prepare":
        for name in LIMITS:
            with (folder / name).open("rb") as data:
                output.write(os.fstat(data.fileno()).st_size.to_bytes(8, "big"))
                shutil.copyfileobj(data, output)


if __name__ == "__main__":
    main(*sys.argv[1:])
