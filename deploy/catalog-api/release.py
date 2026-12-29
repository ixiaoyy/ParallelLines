"""只在独立构建中封装；只有已复核的自包含操作器可在主机显式选版、恢复或只读验收。"""

import argparse
import json
import os
from pathlib import Path
import shutil
import stat
import sys
import tempfile
from zipfile import ZIP_STORED, ZipFile, ZipInfo

# 直调源码仅用于封装。交付后的 pyz 从自身导入所有模块，不执行服务器检出目录中的代码。
SOURCE = Path(__file__).resolve()
PACKAGED = SOURCE.name == "__main__.py"
if not PACKAGED:
    SCRIPTS = SOURCE.parents[2] / ".github" / "scripts"
    sys.path[:0] = [str(SOURCE.parent), str(SCRIPTS)]

import catalog_host as host
from catalog_host import digest, encode, private_file, require
from deploy_artifacts import checksum, revision
from frontend_images import CATALOG_API, archive_identity

MAX_ARCHIVE = 512 * 1024 * 1024
STATE = host.ROOT / "state.json"


def image_contract(config):
    """归档不得带平台配置、其他入口、卷或宿主端口；运行环境只由交接时提供。"""
    keys = [entry.partition("=")[0] for entry in config.get("Env", [])]
    require(config.get("Cmd") == host.CMD and config.get("User") == host.USER
            and not config.get("Entrypoint") and not config.get("ExposedPorts")
            and not config.get("Volumes") and not config.get("Healthcheck")
            and set(keys) <= host.BASE_ENV and len(set(keys)) == len(keys), "image_contract")


def check_regular(path, maximum):
    """输入必须是普通文件，既不跟随软链接，也不接收无限流。"""
    info = path.lstat()
    require(stat.S_ISREG(info.st_mode) and 0 < info.st_size <= maximum, "invalid_input_file")


def receipt(sha, archive, operator):
    """绑定精确提交标签、交接归档、操作器和全部许可配方；不包含任何运行环境。"""
    check_regular(archive, MAX_ARCHIVE)
    check_regular(operator, 1024 * 1024)
    identity = archive_identity(archive, sha, image=CATALOG_API, check_config=image_contract)
    return {
        "version": 1, "service": CATALOG_API, "revision": sha,
        "archive_sha256": checksum(archive), "operator_sha256": checksum(operator),
        "recipes": {mode: digest(host.recipe(sha, mode)) for mode in host.STORAGE_MODES},
        "identity": identity,
    }


def seal(args):
    """只从当前受信源码封装标准库操作器，排除仓库中其他文件，绝不启动容器。"""
    require(not PACKAGED, "source_required")
    components = {
        "__main__.py": SOURCE, "catalog_host.py": SOURCE.with_name("catalog_host.py"),
        "frontend_images.py": SCRIPTS / "frontend_images.py",
        "deploy_artifacts.py": SCRIPTS / "deploy_artifacts.py",
    }
    with ZipFile(args.operator, "x", compression=ZIP_STORED) as bundle:
        for name, path in components.items():
            check_regular(path, host.MAX_FILE)
            data = path.read_bytes()
            compile(data, name, "exec")
            bundle.writestr(ZipInfo(name), data)
    manifest = receipt(args.revision, args.archive, args.operator)
    data = encode(manifest)
    with args.output.open("xb") as stream:
        stream.write(data)
    return {"revision": args.revision, "receipt_sha256": digest(data),
            "operator_sha256": manifest["operator_sha256"], "archive_sha256": manifest["archive_sha256"]}


def check_bundle(args, archive):
    """对照独立核准的回执摘要重新验收三件套，不能只相信归档附带的声明。"""
    check_regular(args.receipt, host.MAX_FILE)
    data = args.receipt.read_bytes()
    require(digest(data) == args.receipt_sha256, "receipt_digest")
    manifest = receipt(args.revision, archive, Path(sys.argv[0]))
    require(encode(manifest) == data, "bundle_drift")
    return manifest


def atomic(path, data):
    """先同步临时文件，再原子替换同目录回执；不能经软链接改写已有记录。"""
    with tempfile.TemporaryDirectory(dir=host.ROOT) as temp:
        staged = Path(temp) / "new"
        with staged.open("xb") as stream:
            stream.write(data)
            stream.flush()
            os.fsync(stream.fileno())
        staged.replace(path)
        fd = os.open(host.ROOT, os.O_DIRECTORY | os.O_RDONLY)
        try:
            os.fsync(fd)
        finally:
            os.close(fd)


def immutable(path, data):
    """已安装提交的配方和回执只能原样复用。"""
    if os.path.lexists(path):
        require(private_file(path) == data, "release_conflict")
    else:
        atomic(path, data)


def runtime(*, installed=None):
    """核验受控环境文件及存储路径；只保留本机的整体摘要，不导出账号或字段。"""
    data = private_file(host.ENV)
    mode = host.storage_mode(host.environment(data), installed=installed)
    for item in host.mounts(mode):
        source = Path(item["source"])
        require(source.resolve(strict=True) == source and source.is_dir(), "unsafe_mount")
        if mode == "private-covers" and source != host.RUN:
            info = source.stat()
            require(info.st_uid == info.st_gid == 10001 and stat.S_IMODE(info.st_mode) == 0o700,
                    "unsafe_cover_mount")
    return mode, digest(data)


def install(args):
    """验收后才允许加载镜像；已存在的版本标签必须与批准的交付身份一致。"""
    mode, binding = runtime()
    require(mode == "private-covers", "private_cover_storage_required")
    sha = args.revision
    check_regular(args.archive, MAX_ARCHIVE)
    with tempfile.TemporaryDirectory(dir=host.ROOT) as temp:
        archive = Path(temp) / "api.tar.gz"
        shutil.copyfile(args.archive, archive)
        manifest = check_bundle(args, archive)
        tag = CATALOG_API + ":" + sha
        if not host.command("docker", "image", "ls", "--quiet", tag).strip():
            host.command("docker", "load", "-i", str(archive), timeout=240, quiet=True)
    image_id = host.check_image(sha, manifest["identity"])
    immutable(host.ROOT / (sha + ".receipt.json"), encode(manifest))
    immutable(host.ROOT / (sha + ".compose.json"), host.recipe(sha, mode))
    return {"revision": sha, "image": image_id, "receipt": args.receipt_sha256,
            "storage": mode, "binding": binding}


def validate(record):
    """切换或恢复之前，原版和目标都必须能以原有配方、环境和镜像重新启动。"""
    sha = revision(record["revision"])
    mode, binding = runtime(installed=record["storage"])
    require(mode == record["storage"] and binding == record["binding"], "runtime_settings_changed")
    data = private_file(host.ROOT / (sha + ".receipt.json"))
    require(digest(data) == record["receipt"], "installed_receipt_changed")
    manifest = json.loads(data)
    recipe = private_file(host.ROOT / (sha + ".compose.json"))
    require(manifest["revision"] == sha and manifest["service"] == CATALOG_API
            and digest(recipe) == manifest["recipes"][mode]
            and recipe == host.recipe(sha, mode), "installed_recipe_changed")
    require(host.check_image(sha, manifest["identity"]) == record["image"], "installed_image_changed")
    host.command(*host.compose_args(sha), "config", "--quiet", timeout=20, quiet=True)


def read_state():
    """旧版、当前版及中断记录由一个私有文件原子维护；损坏或缺少已登记的回执不能猜测。"""
    if not os.path.lexists(STATE):
        return {"current": None, "previous": None, "pending": None}
    data = json.loads(private_file(STATE))
    require(set(data) == {"current", "previous", "pending"}, "invalid_state")
    return data


def activate(record, owned, enabled):
    """停止前复核对端标记，确认旧实例完全退出才创建唯一实例，成功后再核对标记。"""
    validate(record)
    # 旧版只可恢复为私有待命，不能让它接收新投稿。
    require(not enabled or record["storage"] == "private-covers", "unsafe_live_storage")
    require(host.active() == enabled, "handoff_changed")
    with host.step("retire"):
        host.retire(owned)
    require(host.active() == enabled, "handoff_changed")
    with host.step("compose_up"):
        host.command(*host.compose_args(record["revision"]), "up", "-d", "--no-deps", "--no-build",
                     "--pull", "never", host.SERVICE, timeout=90, quiet=True)
    with host.step("start"):
        host.ready(record)
    require(host.active() == enabled, "handoff_changed")


def restore(state):
    """恢复上次成功版本；首次预置中断没有旧版时只允许清理本次残留并重新预置同版。"""
    pending = state["pending"]
    before, target = state["current"], pending["target"]
    selected = before or target
    # 若旧版从未退出或恢复后只差写回执，核对完整运行身份和健康，不再次停止健康实例。
    with host.step("restore_preimage"):
        validate(selected)
        require(host.active() == pending["active"], "handoff_changed")
        cid = host.container()
        owned = [before, target]
        existing = host.inspect_owned(cid, owned) if cid else None
    if before and existing == (before, "running"):
        with host.step("restore_health"):
            host.ready(before)
            require(host.container() == cid and host.active() == pending["active"], "handoff_changed")
    else:
        with host.step("restore_start"):
            activate(selected, owned, pending["active"])
    atomic(STATE, encode({"current": selected, "previous": state["previous"], "pending": None}))
    return selected["revision"]


def switch(args):
    """所有对比在目录专属锁内完成。不写 active、不改主站配置、不执行迁移或绕过审批。"""
    state, enabled = read_state(), host.active()
    current, pending = state["current"], state["pending"]
    sha = args.revision
    if args.action == "recover":
        require(pending and args.expected == pending["target"]["revision"]
                and sha == (current or pending["target"])["revision"]
                and enabled == pending["active"], "recovery_mismatch")
        return restore(state)
    require(not pending, "recovery_required")
    if args.action == "verify":
        require(current and current["revision"] == sha, "active_revision_mismatch")
        validate(current)
        host.ready(current)
        return sha
    if args.action == "prepare":
        require(not enabled and not current and not host.container() and not os.path.lexists(host.SOCKET),
                "prepare_requires_empty_slot")
        target = install(args)
    else:
        require(current and current["revision"] == args.expected and sha != args.expected,
                "current_revision_mismatch")
        with host.step("check_previous"):
            validate(current)
        cid = host.container()
        require(cid and host.inspect_owned(cid, [current])[0] == current, "preimage_missing")
        if args.action == "rollback":
            target = state["previous"]
            require(target and target["revision"] == sha, "rollback_unavailable")
        else:
            with host.step("previous_health"):
                host.ready(current)
            with host.step("install"):
                target = install(args)

    if enabled:
        require(current and current["storage"] == target["storage"] == "private-covers",
                "unsafe_live_storage")
    # 先确认目标制品可用，才允许保存切换意图并停旧实例。
    with host.step("check_target"):
        validate(target)
    state["pending"] = {"target": target, "active": enabled}
    atomic(STATE, encode(state))
    try:
        activate(target, [current] if current else [], enabled)
        atomic(STATE, encode({"current": target, "previous": current, "pending": None}))
    except Exception as original:
        # 回执已落盘但最后一次目录同步失败时，不猜测当前所有权或重复切换。
        if read_state() == state:
            if current:
                failure = host.reason(original)
                try:
                    restore(state)
                except Exception as recovery:
                    recovery.catalog_initial_failure = failure
                    raise
                error = RuntimeError("restored_previous")
                error.catalog_initial_failure = failure
                raise error from None
            host.retire([target])
        raise
    return sha


def main():
    """只开放固定操作，不能指定主机路径、服务名、网络或执行命令。"""
    parser = argparse.ArgumentParser()
    commands = parser.add_subparsers(dest="action", required=True)
    for name in ("seal", "check", "prepare", "publish", "rollback", "recover", "verify"):
        cmd = commands.add_parser(name)
        cmd.add_argument("--revision", required=True, type=revision)
        if name in ("seal", "check", "prepare", "publish"):
            cmd.add_argument("--archive", type=Path, required=True)
        if name == "seal":
            cmd.add_argument("--operator", type=Path, required=True)
            cmd.add_argument("--output", type=Path, required=True)
        elif name in ("check", "prepare", "publish"):
            cmd.add_argument("--receipt", type=Path, required=True)
            cmd.add_argument("--receipt-sha256", required=True)
        if name in ("publish", "rollback", "recover"):
            cmd.add_argument("--expected", required=True, type=revision)
    args = parser.parse_args()
    if args.action == "seal":
        print(encode(seal(args)).decode().strip())
        return
    require(PACKAGED, "operator_required")
    if args.action == "check":
        check_bundle(args, args.archive)
        print("verified=" + args.revision)
        return

    import fcntl
    require(os.geteuid() == 0 and sys.flags.isolated and sys.dont_write_bytecode, "isolated_root_required")
    os.umask(0o077)
    os.environ.clear()
    os.environ.update(PATH="/usr/local/sbin:/usr/local/bin:/usr/sbin:/usr/bin:/sbin:/bin", HOME="/root")
    host.check_root()
    fd = os.open(host.ROOT, os.O_DIRECTORY | os.O_RDONLY | os.O_NOFOLLOW)
    try:
        fcntl.flock(fd, fcntl.LOCK_EX | fcntl.LOCK_NB)
        host.check_root()
        selected = switch(args)
        print(f"verified={selected} active={int(host.active())}")
    finally:
        os.close(fd)


if __name__ == "__main__":
    try:
        main()
    except Exception as exc:
        # 恢复失败保留原始失败阶段。只发布约定代码，绝不输出原始异常或底层命令。
        initial = getattr(exc, "catalog_initial_failure", None)
        reason = host.reason(exc)
        if initial:
            restored = type(exc) is RuntimeError and exc.args == ("restored_previous",)
            reason = initial + ("_previous_restored" if restored else "_recovery_" + reason)
        raise SystemExit("catalog_release_failed:" + reason) from None
