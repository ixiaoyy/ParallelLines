"""固定线上 Chat 和模型网关的开机策略，不重建、换版或启动任何容器。"""

import json
import os
from pathlib import Path
import re
import stat
import subprocess
import sys
import tempfile

ROOT = Path("/opt/parallellines")
RECIPE = Path("/opt/pl-official-candidate-20261030/compose.yaml")
SCOPE = "pl-official-candidate-20261030"
SERVICES = ("openwebui", "newapi")
sys.path.insert(0, str(ROOT / ".github/scripts"))

from gateway_policy import gateway_image_locks


def docker(*args):
    """不展开环境或 Docker 的原始异常正文。"""
    return subprocess.check_output(["docker", *args], timeout=15, text=True, stderr=subprocess.DEVNULL).strip()


def binding(role):
    """同时核对固定项目名、服务、唯一常驻身份和实际生效的基础配置文件。"""
    cid = docker("ps", "-aq", "--no-trunc", "--filter", f"label=com.docker.compose.project={SCOPE}",
                 "--filter", f"label=com.docker.compose.service={role}",
                 "--filter", "label=com.docker.compose.oneoff=False")
    if not re.fullmatch(r"[a-f0-9]{64}", cid):
        raise ValueError("service_not_unique")
    fmt = ('[{{json .Name}},{{json .Image}},{{json .HostConfig.RestartPolicy.Name}},'
           '{{json (index .Config.Labels "com.docker.compose.project.config_files")}},{{json .State.StartedAt}}]')
    name, image, policy, files, started = json.loads(docker("inspect", "--format", fmt, cid))
    if name != f"/{SCOPE}-{role}-1" or files.split(",")[0] != str(RECIPE) or policy not in ("no", "unless-stopped"):
        raise ValueError("startup_policy_target_changed")
    return cid, image, policy, started


def update_recipe():
    """只改两个服务的 `restart` 行并原子保存，其他原始字节与权限不变。"""
    info = RECIPE.lstat()
    if RECIPE.resolve(strict=True) != RECIPE or not stat.S_ISREG(info.st_mode) or info.st_size > 131072:
        raise ValueError("startup_recipe_changed")
    original = RECIPE.read_bytes()
    updated = original
    for role in SERVICES:
        block = re.compile(rb"(?m)^  " + role.encode() + rb":[ \t]*\r?\n(?:(?: {4,}[^\n]*|[ \t]*\r?)\n)+")
        matches = list(block.finditer(updated))
        if len(matches) != 1:
            raise ValueError("startup_service_recipe_not_unique")
        match = matches[0]
        replacement, count = re.subn(rb'(?m)^(    restart:[ \t]*)(?:"no"|\'no\'|no|unless-stopped)(?=[ \t]*(?:#|\r?$))',
                                     rb"\g<1>unless-stopped", match[0])
        if count != 1:
            raise ValueError("startup_policy_recipe_not_unique")
        updated = updated[:match.start()] + replacement + updated[match.end():]
    if updated == original:
        return
    # 明确保留旧生产配方的私有前像，不将整份配置写进版本库。
    backup = ROOT / ".deployment/host-recovery"
    if not os.path.lexists(backup):
        backup.mkdir(mode=0o700)
    saved = backup.lstat()
    if backup.resolve(strict=True) != backup or saved.st_uid or stat.S_IMODE(saved.st_mode) != 0o700:
        raise ValueError("unsafe_recovery_backup_directory")
    before = backup / "official-compose.before-restart.yaml"
    if not os.path.lexists(before):
        with before.open("xb") as stream:
            stream.write(original)
            stream.flush()
            os.fsync(stream.fileno())
    with tempfile.TemporaryDirectory(dir=RECIPE.parent) as tmp:
        path = Path(tmp) / "compose.yaml"
        with path.open("xb") as stream:
            os.fchown(stream.fileno(), info.st_uid, info.st_gid)
            os.fchmod(stream.fileno(), stat.S_IMODE(info.st_mode))
            stream.write(updated)
            stream.flush()
            os.fsync(stream.fileno())
        if RECIPE.read_bytes() != original:
            raise ValueError("startup_recipe_concurrently_modified")
        os.replace(path, RECIPE)


def main():
    """持既有发布互斥，仅修改策略；确认容器 ID、镜像和启动时间均不变。"""
    if os.geteuid() or len(sys.argv) != 1 or not sys.flags.isolated:
        raise ValueError("unexpected_startup_policy_host")
    os.umask(0o077)
    with gateway_image_locks():
        before = {role: binding(role) for role in SERVICES}
        update_recipe()
        for role in SERVICES:
            cid, image, old, started = before[role]
            if old != "unless-stopped":
                docker("update", "--restart=unless-stopped", cid)
            if binding(role) != (cid, image, "unless-stopped", started):
                raise ValueError("startup_policy_container_changed")
            print(f"service={role} restart=unless-stopped instance_unchanged=1", flush=True)


if __name__ == "__main__":
    try:
        main()
    except Exception as exc:
        raise SystemExit("startup_policy_failed:" + type(exc).__name__) from None
