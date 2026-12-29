"""目录服务交付。显式区分待命预置和已接管的日常换版；不修改主站或流量标记。"""

import contextlib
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


LIVE = ("live-publish", "live-verify", "live-rollback", "live-recover")
INSTALL = ("prepare", "replace", "live-publish")
LEGACY = "r2-scoped"
PRIVATE = "private-covers"


class Refused(Exception):
    """只允许固定拒绝原因离开主机。"""


def require(valid, reason):
    """任何校验失败都阻断操作，不重试不明确的切换。"""
    if not valid:
        raise Refused(reason)


def validate(action, approval, expected=""):
    """换版相关操作的五项审批字段始终属于新候选；expected 只能指向原版本。"""
    require(action in (*LIVE, "prepare", "replace", "verify", "recover", "rollback"), "operation")
    require(set(approval) == set(FIELDS) and all(
        re.fullmatch(pattern, approval[name]) for name, pattern in FIELDS.items()
    ), "approval")
    if expected:
        require(action in ("replace", "rollback", "recover", "live-publish", "live-rollback", "live-recover")
                and re.fullmatch(FIELDS["REVISION"], expected)
                and expected != approval["REVISION"], "invalid_preimage")
    else:
        require(action in ("verify", "prepare", "recover", "live-verify"), "missing_preimage")


def private(path, limit):
    """读取已封存的私有普通文件，避免通过链接或特殊文件借用其他发布记录。"""
    with os.fdopen(os.open(path, os.O_RDONLY | os.O_NOFOLLOW | os.O_NONBLOCK), "rb") as source:
        info = os.fstat(source.fileno())
        require(stat.S_ISREG(info.st_mode) and info.st_uid == 0 and info.st_nlink == 1
                and not info.st_mode & 0o077 and 0 < info.st_size <= limit, "private_file")
        result = source.read(limit + 1)
        require(len(result) == info.st_size, "file_changed")
        return result


def guard(live=False):
    """待命与正式接管互斥。交接不完整时，两种操作都不能改变实例。"""
    require(ROOT.resolve(strict=True) == ROOT, "unsafe_slot")
    for path, uid in ((ROOT, 0), (ROOT / "run", 10001)):
        info = path.lstat()
        require(stat.S_ISDIR(info.st_mode) and info.st_uid == info.st_gid == uid
                and stat.S_IMODE(info.st_mode) == 0o700, "directory")
    for marker in ("catalog-handoff-pending.json", "catalog-api-upgrade-pending.json"):
        require(not os.path.lexists(ROOT.parent / marker), "platform_handoff")
    active = ROOT / "run/active"
    enabled = ROOT.parent / "catalog-handoff-enabled"
    receipt = ROOT.parent / "catalog-handoff.json"
    if live:
        # 首切记录只证明接管完成。换版后容器和版本以目录自己的 state.json 为准。
        for path, mode in ((enabled, 0o644), (active, 0o600), (receipt, 0o600)):
            info = path.lstat()
            require(stat.S_ISREG(info.st_mode) and info.st_nlink == 1
                    and info.st_uid == info.st_gid == 0 and stat.S_IMODE(info.st_mode) == mode,
                    "registration")
            if path != receipt:
                require(info.st_size == 3 and path.read_bytes() == b"v1\n", "registration")
        first = json.loads(private(receipt, 65536))
        require(first["catalog_exposed"] is True and re.fullmatch(FIELDS["REVISION"], first["catalog"])
                and re.fullmatch(FIELDS["RECEIPT_SHA256"], first["catalog_receipt"]), "handoff")
    else:
        require(not os.path.lexists(active), "live_traffic")
        require(not os.path.lexists(enabled) and not os.path.lexists(receipt), "platform_handoff")
    fields = private(ROOT / "runtime.env", 65536).splitlines()
    require(len(fields) == 1 and fields[0].startswith(b"CATALOG_DATABASE_URL="), "runtime")


def saved_approval(record, sha, mode):
    """核对指定版本的已封存审批、操作器与原收据；不从新工作树重签旧版本。"""
    require(record and record["revision"] == sha and record["storage"] == mode, "identity")
    require(re.fullmatch(FIELDS["REVISION"], sha) and mode in (PRIVATE, LEGACY), "unknown_recipe")
    saved = ROOT / (sha + ".stage")
    approval = json.loads(private(saved / "approval.json", 2048))
    validate("verify", approval)
    require(approval["REVISION"] == sha and approval["RECEIPT_SHA256"] == record["receipt"],
            "wrong_build")
    retained_operator(None, approval, install=False)
    data = private(ROOT / (sha + ".receipt.json"), LIMITS[RECEIPT])
    receipt = json.loads(data)
    require(hashlib.sha256(data).hexdigest() == record["receipt"]
            and receipt["service"] == "parallellines-catalog-api" and receipt["revision"] == sha
            and mode in receipt["recipes"] and receipt["operator_sha256"] == approval["OPERATOR_SHA256"],
            "receipt")
    return approval


def live_operation(action, approval, expected, state):
    """已接管后只切换两个私有卷版本。返回操作器命令、应生效的审批和命令前像。"""
    sha = approval["REVISION"]
    current, previous, pending = state["current"], state["previous"], state["pending"]
    if action == "live-recover":
        # 只从持久化的方向恢复；新版本审批不变，恢复目标永远是最近一次成功版。
        require(pending and pending["active"] is True, "not_live_pending")
        target = pending["target"]
        if current["revision"] == expected:
            old = saved_approval(current, expected, PRIVATE)
            require(saved_approval(target, sha, PRIVATE) == approval, "wrong_target")
            return "recover", old, ["--expected", sha]
        require(target == previous, "wrong_pending_rollback")
        require(saved_approval(current, sha, PRIVATE) == approval, "wrong_current")
        saved_approval(target, expected, PRIVATE)
        return "recover", approval, ["--expected", expected]

    require(pending is None, "recovery_required")
    if action == "live-publish":
        # 首次独立发布前可能留有旧 R2 待命历史；绝不以它作为本轮回退目标。
        saved_approval(current, expected, PRIVATE)
        return "publish", approval, ["--expected", expected]
    require(saved_approval(current, sha, PRIVATE) == approval, "wrong_current")
    if action == "live-verify":
        return "verify", approval, []
    require(action == "live-rollback", "operation")
    old = saved_approval(previous, expected, PRIVATE)
    return "rollback", old, ["--expected", sha]


def match_state(action, approval, expected=""):
    """推导唯一允许执行的 pyz 动作、成功后的审批身份及命令行前像，禁止猜测中断方向。"""
    validate(action, approval, expected)
    sha = approval["REVISION"]
    path = ROOT / "state.json"
    if action == "prepare":
        require(not os.path.lexists(path), "occupied")
        return action, approval, []
    state = json.loads(private(path, 65536))
    require(set(state) == {"current", "previous", "pending"}, "state")
    if action in LIVE:
        return live_operation(action, approval, expected, state)
    current, previous, pending = state["current"], state["previous"], state["pending"]
    if action == "recover":
        require(pending and pending["active"] is False, "not_pending")
        target = pending["target"]
        if not expected:
            # 原首装中断，恢复同一个候选；兼容早期 R2 封存操作器。
            require(current is None and previous is None, "not_initial")
            require(saved_approval(target, sha, target["storage"]) == approval, "different_build")
            return action, approval, ["--expected", sha]
    else:
        require(pending is None, "recovery_required")
    if action == "verify":
        require(current and saved_approval(current, sha, current["storage"]) == approval,
                "different_build")
        if previous is not None:
            # 已换版和已回退都保留对端前像，禁止混入第三种存储或同一提交。
            other = LEGACY if current["storage"] == PRIVATE else PRIVATE
            require(previous["revision"] != sha, "duplicate_revision")
            saved_approval(previous, previous["revision"], other)
        return action, approval, []

    if action == "replace" or (action == "recover" and previous is None):
        require(previous is None, "unexpected_history")
        old = saved_approval(current, expected, LEGACY)
        if action == "replace":
            # publish 在主机目录锁内再核实原实例镜像、挂载、健康，才允许停该实例。
            return "publish", approval, ["--expected", expected]
        require(saved_approval(target, sha, PRIVATE) == approval, "wrong_target")
        return action, old, ["--expected", sha]

    # 仅允许私有候选退回它自己的 R2 前像。回退中断时只能恢复最近成功的私有候选。
    require(saved_approval(current, sha, PRIVATE) == approval, "wrong_current")
    old = saved_approval(previous, expected, LEGACY)
    if action == "rollback":
        return action, old, ["--expected", sha]
    require(action == "recover" and target == previous, "wrong_pending_rollback")
    return action, approval, ["--expected", expected]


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
            and PRIVATE in receipt["recipes"], "artifact_identity")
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


@contextlib.contextmanager
def catalog_lease():
    """串行化目录预检、安装和回执提交；不占用网关证书锁。"""
    import fcntl

    fd = os.open(ROOT.parent / "catalog-release.lock", os.O_RDWR | os.O_CREAT | os.O_NOFOLLOW, 0o600)
    try:
        info = os.fstat(fd)
        require(stat.S_ISREG(info.st_mode) and info.st_uid == 0 and info.st_nlink == 1
                and not info.st_mode & 0o077, "unsafe_catalog_lock")
        fcntl.flock(fd, fcntl.LOCK_EX | fcntl.LOCK_NB)
        yield
    finally:
        os.close(fd)


def receive(lock, lock_path):
    """在主机私有临时目录接收，已接管时只锁目录服务，首切仍与平台互斥。"""
    require(os.geteuid() == 0 and sys.flags.isolated and sys.dont_write_bytecode, "root_required")
    os.umask(0o077)
    os.environ.clear()
    os.environ.update(PATH="/usr/local/sbin:/usr/local/bin:/usr/sbin:/usr/bin:/sbin:/bin", HOME="/root")
    action, approval, expected = json.loads(sys.stdin.buffer.readline(1024))
    validate(action, approval, expected)
    live = action in LIVE
    guard(live)
    with tempfile.TemporaryDirectory(dir=ROOT) as temp:
        folder = Path(temp)
        args = []
        if action in INSTALL:
            copy_bundle(folder)
            args = bundle_args(folder, approval)
        require(not sys.stdin.buffer.read(1), "trailing_input")
        with catalog_lease() if live else lock(lock_path):
            guard(live)
            command, selected, extra = match_state(action, approval, expected)
            sha = selected["REVISION"]
            # 换版、回退及其恢复都使用识别两代配方的新操作器，不能由旧 pyz 操作新容器。
            operator = retained_operator(folder, approval, install=action in INSTALL)
            result = subprocess.run(
                [sys.executable, "-I", "-B", str(operator), command, "--revision", sha, *extra, *args],
                timeout=750, stdin=subprocess.DEVNULL, capture_output=True, encoding="ascii",
            )
            if result.returncode:
                # 仅接受封存操作器的单行受控码。绝不转发 stderr、配置、日志或参数。
                detail = re.fullmatch(r"catalog_release_failed:([a-z_]{1,155})", result.stderr.strip())
                raise Refused(detail[1] if detail else "operator_unconfirmed")
            require(result.stdout.strip() == f"verified={sha} active={int(live)}", "operator_unconfirmed")
            guard(live)
            match_state("live-verify" if live else "verify", selected)
    print(f"catalog_stage_verified operation={action} revision={sha} active={int(live)}")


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


def current_inputs(sha, expected):
    """Runner 用当前主干核对候选祖先、目录构建输入和交付程序；不要求无关提交重建。"""
    here = Path(__file__).resolve().parent
    sys.path[:0] = [str(here), str(here.parents[1] / ".github/scripts")]
    from handoff_host import catalog_inputs, run

    head = os.environ["GITHUB_SHA"]
    require(re.fullmatch(FIELDS["REVISION"], head) and run("git", "rev-parse", "HEAD") == head,
            "checkout_mismatch")
    run("git", "merge-base", "--is-ancestor", sha, head)
    # 日常发布不能单方面改写主站仍在使用的路由、身份头与请求模型。
    run("git", "diff", "--quiet", "--no-renames", expected, sha, "--",
        "apps/api/catalog_api/bridge.py", "apps/api/catalog_api/routes.py",
        "apps/api/catalog_api/endpoints.py", "apps/api/catalog_api/dependencies.py",
        "apps/api/catalog_api/visitor.py", "apps/api/app/schemas/catalog.py",
        "apps/api/app/schemas/catalog_ai_ratings.py", "apps/api/app/schemas/common.py")
    catalog_inputs(head, sha)
    run("git", "diff", "--quiet", "--no-renames", sha, head, "--", "deploy/catalog-api/",
        ".github/scripts/frontend_images.py", ".github/scripts/deploy_artifacts.py",
        ".github/workflows/catalog-api.yml", ".github/workflows/catalog-stage.yml")


def main(mode, latest=None):
    """在 Runner 上校验三件套；核验、回退、恢复只发送原审批身份和前像。"""
    action = os.environ["OPERATION"]
    approval = {key: os.environ[key] for key in FIELDS}
    expected = os.environ.get("EXPECTED", "")
    validate(action, approval, expected)
    if mode == "newer":
        # 排队后只比较同一份 Dockerfile 实际输入，不能只比目录私有文件而漏掉共享合同。
        require(action == "live-publish" and re.fullmatch(FIELDS["REVISION"], latest), "latest")
        here = Path(__file__).resolve().parent
        sys.path[:0] = [str(here), str(here.parents[1] / ".github/scripts")]
        from handoff_host import catalog_inputs

        catalog_inputs(latest, approval["REVISION"])
        return
    if mode == "validate":
        if action == "live-publish":
            current_inputs(approval["REVISION"], expected)
        return
    if mode == "command":
        print(receiver_command())
        return
    folder = Path(os.environ["RUNNER_TEMP"]) / "catalog-stage"
    if action in INSTALL:
        require({p.name for p in folder.iterdir()} == set(LIMITS), "unexpected_artifact")
        for name, limit in LIMITS.items():
            info = (folder / name).lstat()
            require(stat.S_ISREG(info.st_mode) and 0 < info.st_size <= limit, "artifact_size")
    if mode == "check":
        require(action in INSTALL, "operation")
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
    output.write(json.dumps([action, approval, expected]).encode("ascii") + b"\n")
    if action in INSTALL:
        for name in LIMITS:
            with (folder / name).open("rb") as data:
                output.write(os.fstat(data.fileno()).st_size.to_bytes(8, "big"))
                shutil.copyfileobj(data, output)


if __name__ == "__main__":
    main(*sys.argv[1:])
