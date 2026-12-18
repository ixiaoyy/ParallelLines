"""固定服务的单实例镜像发布；只替换镜像，保留原 Compose 链与独立恢复入口。"""
import fcntl
import hashlib
import json
import os
from pathlib import Path
import re
import shutil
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
              "cwd": data["project.working_dir"], "project": data["project"], "vars": variables,
              "files": data["project.config_files"].split(","), "env": data["project.environment_file"].split(",")}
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
    for record in reversed(receipt["attempted"]):
        name = record["name"]
        seen = run("docker", "ps", "-aq", "--no-trunc", "--filter", "name=^/" + name + "$")
        if seen:
            active = inspect(name)
            require(active["Image"] == receipt["candidate"] or active["Id"] == record["id"], "later_release")
        switch(record, receipt["kind"], record["old"], True)
    (ROOT / "restored").touch()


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
    receipt = {"kind": kind, "candidate": image_id(tag), "attempted": []}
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
            if kind != "resume":
                data = next(v for v in old["Mounts"] if v["Destination"] == "/data")
                require(data["Type"] == "bind" and data["RW"], "data_mount_changed")
                run("docker", "stop", "--time", "45", record["id"], timeout=70)
                require(not inspect(name)["State"]["Running"], "still_running")
                shutil.copytree(data["Source"], ROOT / (name + "-backup"), symlinks=True)
            switch(record, kind, receipt["candidate"])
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
    with (HOME / (component + ".lock")).open("a+") as lock:
        fcntl.flock(lock, fcntl.LOCK_EX | fcntl.LOCK_NB)
        if sys.argv[1] == "recover":
            recover(json.loads((ROOT / "receipt.json").read_text()))
        else:
            release(component, sha, sys.argv[1])
