"""只发布多人微信桥；单人桥、房间登记和加密状态不混用。"""
import copy
import http.client
import json
import os
from pathlib import Path
import re
import shutil
import socket
import subprocess
import sys
import time

NAME = "pingx-wechat-binding-live"
HOME = Path("/data/services/pingx-wechat-production")
ROOT = Path(__file__).resolve().parent
APP = ROOT / "app"
IMAGE = "sha256:f3690d9da7fcdea20facb2f14f08cbd0f6e442164d8b4bae44f11e850597b48f"


def require(ok, code):
    """只记录稳定错误，不打印配置、绑定或令牌。"""
    if not ok:
        raise RuntimeError(code)


def docker(*args, timeout=45):
    """限定本机运行时间，inspect 结果只在进程内消费。"""
    return subprocess.check_output(["docker", *args], timeout=timeout, stderr=subprocess.PIPE).decode().strip()


def inspect(name):
    """按精确名称或容器 ID 获取运行状态。"""
    return json.loads(docker("inspect", "--type=container", name))[0]


def ready(cid):
    """确认容器未循环重启，网关解析新实例后由绑定接口返回未登录。"""
    for _ in range(18):
        info = inspect(NAME)
        require(info["Id"] == cid and info["State"]["Running"] and not info["RestartCount"], "bridge_unstable")
        response = subprocess.run(["curl", "-sS", "--connect-timeout", "3", "--max-time", "5",
            "--resolve", "matrix.pingxingxian.space:443:127.0.0.1", "-w", "\n%{http_code}",
            "https://matrix.pingxingxian.space/_pingx/wechat/v1"], capture_output=True, timeout=8)
        if response.returncode == 0 and response.stdout.strip() == b'{"code":"SIGN_IN"}\n401':
            return
        time.sleep(3)
    raise RuntimeError("bridge_not_ready")


class Engine(http.client.HTTPConnection):
    """只使用本机套接字，避免将线上环境变量写入参数和回执。"""
    def connect(self):
        self.sock = socket.socket(socket.AF_UNIX, socket.SOCK_STREAM)
        self.sock.settimeout(30)
        self.sock.connect("/var/run/docker.sock")


def prepare(old):
    """仅替换现有只读 /app 来源，校验状态目录、网络、运行参数和权限不变。"""
    config = copy.deepcopy(old["Config"])
    host = copy.deepcopy(old["HostConfig"])
    mounts = {m["Target"]: m for m in host["Mounts"]}
    require(set(mounts) == {"/state", "/app"} and mounts["/app"]["ReadOnly"]
            and mounts["/state"]["Source"] == str(HOME / "state")
            and host["NetworkMode"] == "pl-official-candidate-20261030_default"
            and host["RestartPolicy"]["Name"] == "unless-stopped"
            and old["Image"] == IMAGE and config["Cmd"] == ["node", "run-v4.mjs"], "bridge_drift")
    prior = Path(mounts["/app"]["Source"])
    require(prior.parent.parent == HOME / "releases" and prior.resolve() == prior, "app_path_changed")
    # 代码与锁文件完全等价则不打断轮询，也不丢失仅存在内存的待发事件。
    def material(path):
        return ({f.name: f.read_bytes().replace(b"\r\n", b"\n") for f in path.glob("*.mjs")
                 if not f.name.endswith(".test.mjs")},
                [json.loads((path / f).read_text()) for f in ("package.json", "package-lock.json")])
    if material(prior) == material(APP):
        return None
    mounts["/app"]["Source"] = str(APP)
    config["Hostname"] = ""
    with Engine("localhost") as conn:
        conn.request("POST", "/containers/create?name=wechat-" + ROOT.name,
                     json.dumps(dict(config, HostConfig=host)).encode(), {"Content-Type": "application/json"})
        response = conn.getresponse()
        require(response.status == 201, "candidate_create_failed")
        cid = json.loads(response.read(65536))["Id"]
    candidate = inspect(cid)
    config["Hostname"] = candidate["Config"]["Hostname"]
    require(candidate["Config"] == config and candidate["HostConfig"] == host
            and not candidate["State"]["Running"], "candidate_changed")
    return cid


def restore(old, new):
    """只恢复本次切换前的程序，不覆盖用户的绑定数据。"""
    current = docker("ps", "-aq", "--no-trunc", "--filter", "name=^/" + NAME + "$")
    require(current in ("", old, new), "newer_bridge")
    if current == new:
        docker("update", "--restart=no", new)
        docker("stop", "--time", "45", new, timeout=65)
        docker("rename", new, "failed-" + ROOT.name)
    if current != old:
        docker("rename", old, NAME)
    docker("update", "--restart=unless-stopped", old)
    if not inspect(old)["State"]["Running"]:
        docker("start", old)
    ready(old)


def release():
    """先验证原生依赖与入口，再停稳唯一写入者，备份状态后启动新版。"""
    old = inspect(NAME)
    cid = old["Id"]
    ready(cid)
    docker("run", "--rm", "--network=none", "--read-only", "--user", "65532:65532",
           "--mount", f"type=bind,src={APP},dst=/app,readonly", "-w", "/app",
           "--entrypoint", "node", IMAGE, "-e", "require('@vector-im/matrix-bot-sdk');require('qrcode')", timeout=80)
    new = prepare(old)
    if not new:
        print("wechat-v4 unchanged; imports and route verified")
        return
    record = ROOT / "containers.json"
    record.write_text(json.dumps([cid, new]))
    require(inspect(NAME)["Id"] == cid, "bridge_changed")
    try:
        docker("update", "--restart=no", cid)
        docker("stop", "--time", "45", cid, timeout=65)
        require(not inspect(cid)["State"]["Running"], "bridge_still_running")
        shutil.copytree(HOME / "state", ROOT / "before", symlinks=True)
        docker("rename", cid, "before-" + ROOT.name)
        docker("rename", new, NAME)
        docker("start", new)
        time.sleep(6)
        ready(new)
    except Exception:
        restore(cid, new)
        raise
    print("wechat-v4 active", ROOT.name)


if __name__ == "__main__":
    os.umask(0o077)
    require(ROOT.parent == HOME / "releases" and re.fullmatch(r"ci-[a-f0-9]{40}-[0-9]+-[0-9]+", ROOT.name),
            "wrong_directory")
    if sys.argv[1:] == ["recover"]:
        restore(*json.loads((ROOT / "containers.json").read_text()))
    elif not sys.argv[1:]:
        release()
    else:
        raise RuntimeError("unknown_action")
