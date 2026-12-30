"""固定服务的单实例镜像发布；只替换镜像，保留原 Compose 链与独立恢复入口。"""
import contextlib
import fcntl
import hashlib
import json
import os
from pathlib import Path
import re
import shutil
import stat
import subprocess
import sys
import time

ROOT = Path(__file__).resolve().parent
HOME = Path("/data/deployment/component-images")
TARGETS = {
    "roles": ("parallellines-role-flux-the-cat-role-bot-1", "parallellines-role-sakana-role-bot-1"),
    "issuer": ("parallellines-chat-chat-oidc-1",),
    "resume": ("pingx-resume-main-resume-1",),
}
BASE = {
    "roles": "63b4d523702fdffba87974d4c6299c86eb3849a7288940358358d47f68222cfa",
    "issuer": "aadfc40f622b65ed48e82f13688d87ceb79dc7cf35f808a94c96eae013982f46",
    "resume": "6edf8a86bfe5b7ca222fa7005ab3c026459eedda276e8275435b314bf9360017",
}


def require(ok, code):
    """校验不通过即停止，不向日志写入服务配置。"""
    if not ok:
        raise RuntimeError(code)


@contextlib.contextmanager
def component_lock(kind):
    """保留原组件锁；仅发行方还要与统一登录、聊天室的身份桥交接入口互斥。"""
    paths = [HOME / (kind + ".lock")]
    if kind == "issuer":
        paths.insert(0, Path("/data/deployment/parallellines-identity-bridge.lock"))
    with contextlib.ExitStack() as stack:
        for path in paths:
            fd = os.open(path, os.O_WRONLY | os.O_NOFOLLOW | os.O_CREAT | os.O_NONBLOCK, 0o600)
            stack.callback(os.close, fd)
            meta = os.fstat(fd)
            require(stat.S_ISREG(meta.st_mode) and not meta.st_uid and not meta.st_mode & 0o077, "unsafe_lock")
            fcntl.flock(fd, fcntl.LOCK_EX | fcntl.LOCK_NB)
        yield


def run(*args, timeout=35, env=None):
    """所有 Compose 参数取自目标实例；环境与配置输出只在内存核验。"""
    result = subprocess.run(args, capture_output=True, timeout=timeout, env=env)
    require(not result.returncode, "command_failed:" + args[0])
    return result.stdout.decode().strip()


def inspect(name):
    """按固定容器名读取镜像、网络和健康状态。"""
    return json.loads(run("docker", "inspect", "--type=container", name))[0]


def image_id(tag):
    """按实际加载的镜像解析身份，避免把 manifest 当作 config ID。"""
    return run("docker", "image", "inspect", "-f", "{{.Id}}", tag)


def probe(kind, name, expected):
    """不登录、不发消息、不计费，核验实例、入口及实际运行版本。"""
    deadline = time.monotonic() + 150
    while time.monotonic() < deadline:
        info = inspect(name)
        state = info["State"]
        require(info["Image"] == expected and state["Running"] and not info["RestartCount"], "unstable:" + name)
        if kind == "roles":
            text = run("docker", "exec", name, "/app/baibot", "--version")
            require(text.startswith("baibot ") and info["HostConfig"]["ReadonlyRootfs"], "bot_invalid")
            return
        if state["Health"]["Status"] == "healthy":
            curl = ["curl", "-sS", "--connect-timeout", "4", "--max-time", "10"]
            if kind == "issuer":
                issuer = "https://pingxingxian.space/auth/oidc"
                meta = json.loads(run(*curl, "-f", issuer + "/.well-known/openid-configuration"))
                require(meta["issuer"] == issuer and meta["jwks_uri"].startswith(issuer + "/"), "issuer_changed")
                require(json.loads(run(*curl, "-f", meta["jwks_uri"]))["keys"], "no_public_signing_keys")
            else:
                status = run(*curl, "-o", "/dev/null", "-w", "%{http_code} %{redirect_url}",
                             "https://pingxingxian.space/resume/")
                require(status.split("?")[0] == "303 https://pingxingxian.space/auth", "resume_login_failed")
            return
        time.sleep(4)
    raise RuntimeError("health_timeout:" + name)


def compose(record, *args):
    """重放当前容器使用的参数，显式恢复非持久镜像变量；不读取私有 env 内容。"""
    cmd = ["docker", "compose", "--project-directory", record["cwd"], "-p", record["project"]]
    for path in record["env"]:
        cmd.extend(["--env-file", path])
    for path in record["files"]:
        cmd.extend(["-f", path])
    return run(*cmd, *args, env={**os.environ, **record["vars"]}, timeout=180)


def prepare(kind, name, candidate):
    """预检 Compose 哈希和现用镜像，新增覆盖只允许镜像引用变化。"""
    old = inspect(name)
    config = old["Config"]
    labels = config["Labels"]
    data = {k.removeprefix("com.docker.compose."): v for k, v in labels.items()
            if k.startswith("com.docker.compose.")}
    image = config["Image"]
    require(image_id(image) == old["Image"], "original_tag_changed")
    probe(kind, name, old["Image"])
    variables = {}
    if kind == "roles":
        uid, gid = config["User"].split(":")
        variables.update(TAVERN_BOT_IMAGE=image, TAVERN_BOT_UID=uid, TAVERN_BOT_GID=gid,
                         TAVERN_ROLE_ID=name.removeprefix("parallellines-role-").removesuffix("-role-bot-1"))
    elif kind == "resume":
        variables["RESUME_IMAGE"] = image
    service = data["service"]
    record = {"name": name, "old": old["Image"], "id": old["Id"], "service": service,
              "compose_hash": data["config-hash"],
              "cwd": data["project.working_dir"], "project": data["project"], "vars": variables,
              "files": data["project.config_files"].split(","),
              "env": [path for path in data.get("project.environment_file", "").split(",") if path]}
    require(compose(record, "config", "--hash", service).split()[-1] == data["config-hash"], "config_drift")
    current = json.loads(compose(record, "config", "--format", "json"))
    require(current["services"][service]["image"] == image, "image_drift")
    if Path(record["files"][-1]).parent.parent != HOME:
        require(old["Image"] == "sha256:" + BASE[kind], "initial_image_changed")
    overlay = ROOT / (name + ".json")
    overlay.write_text(json.dumps({"services": {service: {"image": candidate}}}))
    # 不累积历次 CI 覆盖文件；恢复仍使用上一轮完整链。
    base = list(record["files"])
    if Path(base[-1]).parent.parent == HOME and Path(base[-1]).name == overlay.name:
        base.pop()
    record["next"] = base + [str(overlay)]
    current["services"][service]["image"] = candidate
    require(json.loads(compose(dict(record, files=record["next"]), "config", "--format", "json"))
            == current, "unexpected_config_change")
    return record


def switch(record, kind, expected, undo=False):
    """单服务替换，不构建、不拉取、不启动依赖，回退不覆盖业务数据。"""
    target = record if undo else dict(record, files=record["next"])
    compose(target, "up", "-d", "--no-build", "--pull", "never", "--no-deps",
            "--force-recreate", record["service"])
    if kind == "roles":
        time.sleep(20)
    probe(kind, record["name"], expected)


def recover(receipt):
    """只撤回属于当前回执的目标，禁止覆盖后续上线版本。"""
    # 先验证整批前像。任一机器人版本已改变时，不能先撤另一个再发现冲突。
    kind = receipt["kind"]
    records = receipt["attempted"]
    require(kind in TARGETS and 0 < len(records) <= len(TARGETS[kind])
            and tuple(item["name"] for item in records) == TARGETS[kind][:len(records)], "invalid_targets")
    current = HOME / (kind + ".current")
    if current.exists():
        require(current.read_text() == ROOT.name, "later_release")
    for record in records:
        name = record["name"]
        old_spec = json.loads(compose(record, "config", "--format", "json"))
        require(image_id(old_spec["services"][record["service"]]["image"]) == record["old"],
                "recovery_image_changed")
        if "compose_hash" in record:
            require(compose(record, "config", "--hash", record["service"]).split()[-1] == record["compose_hash"],
                    "recovery_recipe_changed")
        if run("docker", "ps", "-aq", "--filter", "name=^/" + name + "$"):
            active = inspect(name)
            files = active["Config"]["Labels"]["com.docker.compose.project.config_files"].split(",")
            require((active["Image"] == receipt["candidate"] and files == record["next"])
                    or (active["Image"] == record["old"] and files == record["files"]), "later_release")
            # 早期回执未单存旧哈希。必须从在用链验证其余配置和服务完全未变。
            if not record.get("compose_hash"):
                actual = dict(record, files=files)
                service = record["service"]
                require(compose(actual, "config", "--hash", service).split()[-1] ==
                        active["Config"]["Labels"]["com.docker.compose.config-hash"], "active_recipe_changed")
                old_spec["services"][service]["image"] = active["Config"]["Image"]
                require(json.loads(compose(actual, "config", "--format", "json")) == old_spec, "non_image_change")
        else:
            require(current.exists() and record.get("compose_hash"), "missing_legacy_preimage")
    for record in reversed(receipt["attempted"]):
        name = record["name"]
        seen = run("docker", "ps", "-aq", "--no-trunc", "--filter", "name=^/" + name + "$")
        if seen:
            active = inspect(name)
            if active["Image"] == record["old"]:
                require(active["Config"]["Labels"]["com.docker.compose.project.config_files"].split(",")
                        == record["files"], "later_release")
                if active["State"]["Running"]:
                    probe(kind, name, record["old"])
                    continue
            else:
                require(active["Image"] == receipt["candidate"]
                        and active["Config"]["Labels"]["com.docker.compose.project.config_files"].split(",")
                        == record["next"], "later_release")
        switch(record, receipt["kind"], record["old"], True)
    (ROOT / "restored").touch()
    if current.exists():
        previous = receipt.get("previous")
        if previous:
            write_slot(kind, previous)
        else:
            current.unlink()


def write_slot(kind, slot):
    """在项目锁内将最新操作绑定到唯一运行目录，容器缺失时也不得选用更早回执。"""
    require(re.fullmatch(kind + r"-[a-f0-9]{40}-[0-9]+-[0-9]+", slot), "unknown_release_slot")
    tmp = ROOT / "next-slot"
    tmp.write_text(slot)
    tmp.replace(HOME / (kind + ".current"))


def restore_slot(kind, slot):
    """按目标提交和原始运行号恢复，绝不执行历史目录中的脚本或回灌 SQLite。"""
    global ROOT
    require(kind in TARGETS and re.fullmatch(r"[0-9a-f]{40}-[1-9][0-9]{0,19}-[1-9][0-9]{0,5}", slot),
            "invalid_slot")
    ROOT = HOME / (kind + "-" + slot)
    require(ROOT.resolve(strict=True) == ROOT and ROOT.stat().st_uid == 0
            and not ROOT.stat().st_mode & 0o077, "unsafe_slot")
    with component_lock(kind):
        path = ROOT / "receipt.json"
        require(path.resolve(strict=True) == path and path.stat().st_uid == 0 and 0 < path.stat().st_size < 131072
                and not (ROOT / "restored").exists(), "invalid_receipt")
        receipt = json.loads(path.read_bytes())
        require(receipt["kind"] == kind and receipt["candidate"] == image_id("pingx-" + kind + ":" + slot[:40]),
                "wrong_candidate")
        # 历史标签失配或已有其他版本接管时拒绝，旧回执另核在用 Compose 链。
        for record in receipt["attempted"]:
            require(record["next"][-1] == str(ROOT / (record["name"] + ".json")),
                    "incomplete_preimage")
        recover(receipt)
    print("restored", kind, slot)


def release(kind, revision, checksum):
    """同一角色镜像分实例顺序验收；第二实例失败时连同第一实例一起恢复。"""
    archive = ROOT / "image.tar.gz"
    with archive.open("rb") as stream:
        require(hashlib.file_digest(stream, "sha256").hexdigest() == checksum, "bad_archive")
    tag = "pingx-" + kind + ":" + revision
    require(not run("docker", "image", "ls", "-q", tag), "tag_already_exists")
    run("docker", "load", "-i", str(archive), timeout=480)
    meta = json.loads(run("docker", "image", "inspect", tag))[0]
    require(meta["Config"]["Labels"]["space.pingxingxian.component.revision"] == revision
            and meta["Architecture"] == "amd64" and meta["Os"] == "linux", "image_identity")
    records = [prepare(kind, name, tag) for name in TARGETS[kind]]
    current = HOME / (kind + ".current")
    receipt = {"kind": kind, "candidate": image_id(tag), "attempted": [],
               "previous": current.read_text() if current.exists() else None}
    try:
        for record in records:
            name = record["name"]
            old = inspect(name)
            require(old["Id"] == record["id"], "instance_changed")
            # 旧实例停稳后再备份本地状态；绝不并行运行两个写入者。
            receipt["attempted"].append(record)
            tmp = ROOT / "pending.json"
            tmp.write_text(json.dumps(receipt))
            tmp.replace(ROOT / "receipt.json")
            if len(receipt["attempted"]) == 1:
                write_slot(kind, ROOT.name)
                print("recovery_slot", ROOT.name.removeprefix(kind + "-"), flush=True)
            if kind != "resume":
                data = next(v for v in old["Mounts"] if v["Destination"] == "/data")
                require(data["Type"] == "bind" and data["RW"], "data_mount_changed")
                run("docker", "stop", "--timeout", "-1", record["id"], timeout=70)
                require(not inspect(name)["State"]["Running"], "still_running")
                shutil.copytree(data["Source"], ROOT / (name + "-backup"), symlinks=True)
            switch(record, kind, receipt["candidate"])
    except subprocess.TimeoutExpired:
        # Docker 后台操作可能仍然在途；回执保留，查明实际状态后再明确恢复。
        raise RuntimeError("component_switch_unconfirmed") from None
    except Exception:
        if receipt["attempted"]:
            recover(receipt)
        raise
    print("active", kind, revision)


if __name__ == "__main__":
    os.umask(0o077)
    require(ROOT.parent == HOME and re.fullmatch(r"(issuer|roles|resume)-[a-f0-9]{40}-[0-9]+-[0-9]+", ROOT.name),
            "bad_directory")
    component, sha, _, _ = ROOT.name.split("-")
    with component_lock(component):
        if sys.argv[1] == "recover":
            recover(json.loads((ROOT / "receipt.json").read_text()))
        else:
            release(component, sha, sys.argv[1])
