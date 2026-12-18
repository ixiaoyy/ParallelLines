"""在现有内容服务镜像上挂载 GitHub 发布的只读 Python 文件，保留原容器供恢复。"""
import copy
import hashlib
import json
import os
from pathlib import Path
import re
import sys
import time

import rollout as r

ROOT = Path(__file__).resolve().parent
BASE = "sha256:18583c4e39dd8900f80a89dd208c69c5708325de7f2c38df7b74cabca5c9501f"
LABEL = r.PREFIX + "root"


def require(value, code):
    """校验失败立即停止，不打印容器配置。"""
    if not value:
        raise r.RolloutError(code)


def docker(*args, timeout=45):
    """以容器 ID 操作，不向其他进程输出配置。"""
    return r.run(args[0], ["docker", *args], timeout=timeout).strip()


def wait(cid):
    """容器心跳来自新实例首次完整轮询；不额外触发内容任务。"""
    deadline = time.monotonic() + 150
    while time.monotonic() < deadline:
        info = r.inspect(r.NAME)
        require(info and info["Id"] == cid and info["State"]["Running"], "worker_not_running")
        if info["State"]["Health"]["Status"] == "healthy":
            docker("exec", cid, "python", "-B", "-m", "app.workers.community_content_health")
            return
        time.sleep(4)
    raise r.RolloutError("heartbeat_timeout")


def restore(record):
    """只恢复本轮容器，不覆盖后续发布，不回滚队列数据。"""
    old, new = record["old_id"], record["new_id"]
    current = r.inspect(r.NAME)
    require(not current or current["Id"] in (old, new), "newer_release")
    if current and current["Id"] == new:
        docker("update", "--restart=no", new)
        docker("stop", "--time", "30", new)
        docker("rename", new, r.FAILED)
    if not current or current["Id"] != old:
        require(r.inspect(r.BACKUP)["Id"] == old, "backup_changed")
        docker("rename", old, r.NAME)
    docker("update", "--restart=unless-stopped", old)
    if not r.inspect(r.NAME)["State"]["Running"]:
        docker("start", old)
    wait(old)
    record["phase"] = "restored"
    r.save(record)


def apply(files):
    """校验挂载和导入，保留上传及运行参数，只在内容队列空闲时切换。"""
    old = r.inspect(r.NAME)
    require(old and old["Image"] == BASE and old["HostConfig"]["RestartPolicy"]["Name"] == "unless-stopped"
            and old["Config"]["Cmd"] == ["python", "-m", "app.workers.community_content"], "base_drift")
    wait(old["Id"])
    expected = {"/app/" + f: hashlib.sha256((ROOT / f).read_bytes()).hexdigest() for f in files}
    previous = Path(old["Config"]["Labels"].get(LABEL, ""))
    planned = copy.deepcopy(old)
    mounts = planned["HostConfig"]["Mounts"]
    for item in list(mounts):
        target = item["Target"]
        if target == "/app/var":
            continue
        require(target in expected and item["Source"] == str(previous / target[5:])
                and item.get("ReadOnly"), "unexpected_mount")
        mounts.remove(item)
    require(len(mounts) == 1, "var_mount_missing")
    if previous.parent == r.RELEASE_BASE and previous.name.startswith("ci-"):
        prior = json.loads((previous / "rollout.json").read_text())
        require(prior["phase"] == "active" and prior["new_id"] == old["Id"], "receipt_drift")
        if prior["files"] == expected:
            print("community unchanged")
            return
    else:
        require(old["Id"] == "bf540a9de23094cff62c9dc6be14621b10c2f9d90fd039979fc55f903bb2872e", "initial_drift")
    # 临时检查进程不带线上环境、网络和数据挂载；只导入，不运行消费循环。
    flags = []
    for f in files:
        path = str(ROOT / f)
        flags.extend(["--mount", f"type=bind,src={path},dst=/app/{f},readonly"])
        mounts.append({"Type": "bind", "Source": path, "Target": "/app/" + f, "ReadOnly": True})
    docker("run", "--rm", "--network=none", "--read-only", "--tmpfs", "/tmp", *flags, BASE,
           "python", "-B", "-c", "from app.services.account_commands import build_provisioned_user;"
           "import app.services.living_forum, app.services.scheduled_content, app.workers.community_content",
           timeout=75)
    record = {"transaction": ROOT.name, "old_id": old["Id"], "new_image": BASE,
              "phase": "prepared", "files": expected}
    record["new_id"] = r.create(planned, BASE, r.CANDIDATE, record)
    r.save(record)
    candidate = r.require_owned(r.inspect(r.CANDIDATE), record, "new")
    r.validate_config(planned, candidate)
    require(r.inspect(r.NAME)["Id"] == old["Id"], "old_changed")
    r.require_idle(old["Id"])
    try:
        docker("update", "--restart=no", old["Id"])
        docker("stop", "--time", "30", old["Id"])
        docker("rename", old["Id"], r.BACKUP)
        docker("rename", record["new_id"], r.NAME)
        docker("start", record["new_id"])
        wait(record["new_id"])
        actual = docker("exec", record["new_id"], "sha256sum", *expected)
        require({p: h for h, p in (line.split() for line in actual.splitlines())} == expected, "files_drift")
        record["phase"] = "active"
        r.save(record)
    except Exception:
        restore(record)
        raise
    print("community active", ROOT.name)


if __name__ == "__main__":
    os.umask(0o077)
    require(ROOT.parent == r.RELEASE_BASE and re.fullmatch(r"ci-[a-f0-9]{40}-[0-9]+-[0-9]+", ROOT.name),
            "unexpected_release_directory")
    files = re.findall(r"^COPY (\S+) /app/\1$", (ROOT / "Dockerfile").read_text(), re.M)
    require(len(files) == 13 and len(set(files)) == 13, "incomplete_content_package")
    r.RELEASES[ROOT.name] = (tuple(files), "previous_release_restored")
    r.select_release(ROOT)
    with r.mutation_lock():
        if sys.argv[1:] == ["recover"]:
            restore(json.loads(r.RECORD.read_text()))
        elif not sys.argv[1:] and not r.RECORD.exists():
            apply(files)
        else:
            raise r.RolloutError("invalid_release_request")
