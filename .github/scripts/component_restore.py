"""只在受信主仓组装当前恢复程序；不下载其他仓库、历史业务包或服务器保存的旧脚本。"""

from contextlib import contextmanager
import http.client
import json
import os
from pathlib import Path
import re
import stat
import subprocess
import sys
import time

HERE = Path(__file__).resolve().parent
GATEWAY = "05fca593188dcfe552cd5b13460dc8e806ca8a7c"
PAIR = r"[0-9a-f]{40}-[0-9a-f]{40}"
RUN = r"[1-9][0-9]{0,19}-[1-9][0-9]{0,5}"
SLOTS = {
    **{name: r"[0-9a-f]{40}-" + RUN for name in ("issuer", "resume", "roles")},
    "element": RUN,
    "synapse": r"modules-[0-9]{15,22}",
    "chat-ui": r"release-[0-9a-f]{40}-[0-9]{15,22}",
    "chat-api": r"backend-[0-9a-f]{40}-[0-9]{15,22}",
    "gateway-api": PAIR, "gateway-web": PAIR,
    "chat-start": "existing", "gateway-start": "existing",
}


@contextmanager
def chat_start_lock():
    """沿用 Chat 发布及账号同步的主机锁；仅允许固定的锁文件。"""
    import fcntl

    fd = os.open("/run/parallellines-account-projection.lock",
                 os.O_CREAT | os.O_NOFOLLOW | os.O_NONBLOCK | os.O_RDWR, 0o600)
    try:
        if not stat.S_ISREG(os.fstat(fd).st_mode):
            raise RuntimeError("invalid_chat_lock")
        fcntl.flock(fd, fcntl.LOCK_EX | fcntl.LOCK_NB)
        yield
    finally:
        os.close(fd)


def start_docker(*args):
    """不输出 Docker 错误正文或容器配置。"""
    return subprocess.check_output(["docker", *args], text=True, timeout=30,
                                   stdin=subprocess.DEVNULL, stderr=subprocess.DEVNULL).strip()


def start_original(kind):
    """开机后只启动身份唯一且曾运行的原容器，保持原镜像、挂载和网络。"""
    service = {"chat-start": "openwebui", "gateway-start": "newapi"}[kind]
    project = "pl-official-candidate-20261030"
    lock = chat_start_lock if kind == "chat-start" else gateway_image_locks
    with lock():
        cid = start_docker("ps", "-aq", "--no-trunc", "--filter", f"label=com.docker.compose.project={project}",
                           "--filter", f"label=com.docker.compose.service={service}",
                           "--filter", "label=com.docker.compose.oneoff=False")
        if not re.fullmatch("[a-f0-9]{64}", cid):
            raise RuntimeError("original_container_not_unique")
        template = ('[{{json .Name}},{{json .Image}},{{json .State.Status}},{{json .State.StartedAt}},'
                    '{{with .State.Health}}{{json .Status}}{{else}}null{{end}}]')
        name, image, status, started, _ = json.loads(start_docker("inspect", "--format", template, cid))
        if (name != f"/{project}-{service}-1" or not re.fullmatch("sha256:[a-f0-9]{64}", image)
                or started.startswith("0001-") or status not in ("exited", "running", "restarting")):
            raise RuntimeError("unexpected_original_container")
        changed = status == "exited"
        print(f"existing_service={service} state={status} image={image}", flush=True)
        if changed:
            start_docker("start", cid)
        deadline = time.monotonic() + 65
        for _ in range(22):
            actual_name, actual_image, status, _, health = json.loads(
                start_docker("inspect", "--format", template, cid))
            if (actual_name, actual_image) != (name, image):
                raise RuntimeError("original_container_changed")
            if status == "running" and health == "healthy":
                break
            if status == "running" and health is None and kind == "gateway-start":
                # 早期网关没有 Docker 健康检查；只核同机状态接口，不发模型请求。
                conn = http.client.HTTPConnection("127.0.0.1", 13000, timeout=3)
                try:
                    conn.request("GET", "/api/status")
                    if conn.getresponse().status == 200:
                        break
                except (OSError, http.client.HTTPException):
                    pass  # 容器刚启动时端口可能尚未就绪，仍受同一个截止时间限制。
                finally:
                    conn.close()
            if status not in ("running", "restarting") or time.monotonic() >= deadline:
                raise RuntimeError("original_container_unhealthy")
            time.sleep(3)
        else:
            raise RuntimeError("original_container_unhealthy")
        print(f"existing_service={service} started={int(changed)} healthy=1 image={image}", flush=True)


def module(name, *, entry=False):
    """按固定清单读取主仓发布实现，去掉单独执行入口，保留原来的健康及前像检查。"""
    text = (HERE / name).read_text(encoding="utf8")
    if entry:
        match = list(re.finditer(r'''^if __name__ == ["']__main__["']:''', text, re.MULTILINE))
        if len(match) != 1:
            raise ValueError("missing_reviewed_entry")
        text = text[:match[0].start()]
    return text + "\n"


def program(kind):
    """每次只传目标需要的代码。所有路径来自当前主线或既有受信网关版本。"""
    if kind in ("chat-start", "gateway-start"):
        body = module("component_restore.py", entry=True)
        if kind == "gateway-start":
            body += module("gateway_policy.py")
        call = "start_original(kind)"
    elif kind in ("issuer", "roles", "resume"):
        body = module("component_release.py", entry=True)
        call = "restore_slot(kind, slot)"
    elif kind in ("element", "synapse"):
        body = module("tavern_ci_deploy.py", entry=True)
        call = "rollback_static_element(slot)" if kind == "element" else "restore_modules(slot)"
    elif kind in ("chat-ui", "chat-api"):
        body = module("chat_ops.py", entry=True) + module("chat_static_release.py", entry=True)
        if kind == "chat-ui":
            call = "deploy_static(globals(), slot, None, rollback=True)"
        else:
            body += module("chat-responses-op.py") + module("chat_component_release.py")
            call = "restore_backend(globals(), slot)"
    elif kind == "gateway-web":
        body = module("check_newapi_version.py") + module("gateway_static.py")
        call = "switch_web(slot.split('-')[1], expected=slot.split('-')[0])"
    elif kind == "gateway-api":
        source = subprocess.check_output(
            ["git", "show", GATEWAY + ":.github/scripts/life-operator.py"], timeout=30,
        ).decode()
        pinned, found, _ = source.rpartition('\nif __name__=="__main__":')
        if not found:
            raise ValueError("gateway_entry_changed")
        body = (module("check_newapi_version.py") + module("gateway_policy.py")
                + pinned + "\n" + module("gateway_restore.py"))
        call = "restore_image(*slot.split('-'))"
    else:
        raise ValueError("unknown_component")
    body += f"""
kind, slot = sys.argv[1:]
if os.geteuid() or kind != {kind!r} or not re.fullmatch({SLOTS[kind]!r}, slot):
    raise SystemExit("invalid_recovery_target")
os.umask(0o077)
try:
    {call}
except Exception as exc:
    raise SystemExit("recovery_failed:" + type(exc).__name__) from None
print("recovery_verified", kind, slot)
"""
    compile(body, "<component-restore>", "exec")
    return body


if __name__ == "__main__":
    kind, slot = sys.argv[1:]
    if kind not in SLOTS or not re.fullmatch(SLOTS[kind], slot):
        raise SystemExit("invalid_component_receipt")
    print(program(kind))
