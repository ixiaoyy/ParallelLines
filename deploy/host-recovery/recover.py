#!/usr/bin/python3 -I
"""宿主机开机后的固定恢复入口：只启动确认为在用的原容器，不创建或重新发布。"""

import argparse
from concurrent.futures import ThreadPoolExecutor
from contextlib import contextmanager
from dataclasses import dataclass
import fcntl
import json
import os
from pathlib import Path
import re
import subprocess
import sys
import time

ROOT = Path("/opt/parallellines")
BASE = ROOT / ".deployment"
sys.dont_write_bytecode = True
sys.path[:0] = [str(ROOT / ".github/scripts"), str(ROOT / "deploy/project-api")]

from deploy_artifacts import read_release_state
from gateway_policy import gateway_image_locks
from release import private

AUTH_PENDING = BASE / "platform-auth/pending.json"
PLATFORM_LOCK = Path("/opt/parallellines-tools/ops/tls.lock")
ACCOUNT_LOCK = Path("/run/parallellines-account-projection.lock")
CHAT = "pl-official-candidate-20261030"
DESK_API = "parallellines-desk-api"
DESK_ROOT = BASE / "desk-api"


@dataclass(frozen=True)
class Target:
    """固定业务归属以及已登记的容器身份，不接收用户指定的容器或镜像。"""

    group: str
    name: str
    project: str = ""
    service: str = ""
    stage: int = 2
    receipt: str = ""
    slot: str = ""


def compose(group, project, roles, *, stage=2, receipt=""):
    return tuple(Target(group, f"{project}-{role}-1", project, role, stage, receipt) for role in roles)


PROJECTS = ("community", "admin", "afei", "wish-star", "dongjing", "parallel-life")
TARGETS = (
    *compose("platform", "parallellines", ("db", "redis"), stage=0, receipt="compose"),
    *compose("platform", "parallellines", ("api", "worker"), stage=1, receipt="backend"),
    *compose("platform", "parallellines", ("nginx",), stage=1, receipt="nginx"),
    *compose("platform", "parallellines", ("web",), receipt="frontend"),
    *compose("platform", "parallellines", ("certbot",), receipt="compose"),
    *compose("identity", "parallellines-chat", ("chat-oidc",), stage=1),
    *compose("chat", CHAT, ("openwebui",), stage=3), *compose("model", CHAT, ("newapi",)),
    *compose("matrix", "parallellines-entertainment", ("postgres",), stage=0),
    *compose("matrix", "parallellines-entertainment", ("synapse", "element")),
    *compose("matrix", "parallellines-role-flux-the-cat", ("role-bot",), stage=3),
    *compose("matrix", "parallellines-role-sakana", ("role-bot",), stage=3),
    *compose("games", "parallellines", ("games-web",)),
    Target("games", "parallellines-catalog-api", "parallellines-catalog", "catalog-api"),
    *compose("desk", "parallellines", ("desk-web",)),
    Target("desk", DESK_API, DESK_API, "desk-api"),
    *compose("community", "parallellines", ("forum-web",)),
    Target("community", "parallellines-community-content", "parallellines", "api"),
    *compose("admin", "parallellines", ("admin-web",)),
    *(Target(name, "parallellines-project-" + name, receipt="project-apis", slot=name) for name in PROJECTS),
    *(Target(name, "parallellines-jobs-" + name, stage=3, receipt="project-jobs", slot=name)
      for name in ("afei", "admin", "desk")),
    Target("entry", "parallellines-project-entry", stage=3, receipt="project-entry"),
    Target("tools", "parallellines-tools-static", "parallellines-tools", "tools-static"),
    *compose("tools", "pingx-resume-main", ("postgres",), stage=0),
    *compose("analytics", "pingx-umami", ("db",), stage=0),
    *compose("analytics", "pingx-umami", ("umami",)),
    *compose("monitor", "pingx-monitor", ("agent", "beszel")),
    Target("wechat", "pingx-wechat-bridge"), Target("wechat", "pingx-wechat-binding-live"),
)

FMT = ('[{{json .Name}},{{json .Id}},{{json .Image}},{{json .State.Status}},{{json .State.StartedAt}},'
       '{{with (index .State "Health")}}{{json .Status}}{{else}}null{{end}},'
       '{{json (index .Config.Labels "com.docker.compose.project")}},'
       '{{json (index .Config.Labels "com.docker.compose.service")}},'
       '{{json (index .Config.Labels "io.parallellines.project")}},'
       '{{json (index .Config.Labels "org.opencontainers.image.revision")}}]')


def trial(args, seconds=10, *, cwd=None):
    """只读/启动均有超时，Docker 原始输出仅在主机内部筛选。"""
    return subprocess.run(args, stdin=subprocess.DEVNULL, stdout=subprocess.PIPE, stderr=subprocess.DEVNULL,
                          text=True, timeout=seconds, cwd=cwd)


def inspect(targets):
    if not targets:
        return {}
    reply = trial(["docker", "inspect", "--type", "container", "--format", FMT, *(t.name for t in targets)])
    rows = [json.loads(line) for line in reply.stdout.splitlines()]
    if reply.returncode not in (0, 1) or (not rows and reply.returncode
                                           and trial(["docker", "info", "--format", "{{.ServerVersion}}"]).returncode):
        raise RuntimeError("docker_metadata_unavailable")
    return {row[0].lstrip("/"): row for row in rows}


def inspect_identity(target, row):
    """拒绝过期回执、未决发布以及已交还平台或维护停用的进程。"""
    if target.receipt in ("project-apis", "project-jobs", "project-entry"):
        if target.receipt == "project-entry":
            if not os.path.lexists(BASE / "project-entry/routes/active.map"):
                return "not_enabled"
        else:
            if target.receipt == "project-jobs":
                owner = BASE / target.receipt / "owners" / target.slot / "owner"
                if owner.is_symlink() or not owner.is_file() or owner.stat().st_uid != 0:
                    return "unknown"
                if owner.read_bytes() != b"project\n":
                    return "not_enabled"
            if target.receipt == "project-apis" and not os.path.lexists(BASE / f"project-routes/{target.slot}.active"):
                return "not_enabled"
        home = BASE / target.receipt / target.slot
        state = json.loads(private(home / "state.json"))
        if state.get("pending"):
            return "handoff_pending"
        if row and state.get("current"):
            current = state["current"]
            if row[2] != current["image"] or row[9] != current["revision"] or (target.slot and row[8] != target.slot):
                return "wrong_instance"
        elif row:
            return "wrong_instance"
    elif target.receipt:
        if any((BASE / n).exists() for n in ("backend-role-pending.json", "job-mount-pending.json")) or AUTH_PENDING.exists():
            return "handoff_pending"
        rec = read_release_state(ROOT)[target.receipt]
        if row and (not rec or row[1] != rec["containers"].get(target.service)):
            return "wrong_instance"
    elif target.name == DESK_API:
        if any(os.path.lexists(path) for path in (BASE / "desk-handoff-pending.json", DESK_ROOT / "extended-pending.json")):
            return "handoff_pending"
        marker = DESK_ROOT / "run/active"
        if not os.path.lexists(marker):
            return "not_enabled" if not os.path.lexists(BASE / "desk-handoff.json") else "wrong_instance"
        if private(marker) != b"v1\n":
            return "wrong_instance"
        state = json.loads(private(DESK_ROOT / "state.json"))
        if state.get("pending"):
            return "handoff_pending"
        current = state.get("current")
        if not current or (row and (row[2], row[9]) != (current["image"], current["revision"])):
            return "wrong_instance"
    if not row:
        return "missing"
    if target.project and (row[6], row[7]) != (target.project, target.service):
        return "wrong_instance"
    if row[3] == "running":
        return row[5] or "running_no_probe"
    return row[3] if row[3] in {"exited", "restarting", "created", "paused"} else "unknown"


@contextmanager
def lock_for(target):
    """与会改变当前容器身份的发布互斥；不同业务不等待全站恢复锁。"""
    if target.group == "model":
        with gateway_image_locks():
            yield
        return
    path = (BASE / target.receipt / target.slot if target.receipt in ("project-jobs", "project-apis", "project-entry")
            else PLATFORM_LOCK if target.receipt else ACCOUNT_LOCK if target.group == "chat"
            else DESK_ROOT if target.name == DESK_API else None)
    if path is None:
        yield
        return
    fd = os.open(path, os.O_RDONLY | os.O_NOFOLLOW | os.O_NONBLOCK)
    try:
        deadline = time.monotonic() + 12
        while True:
            try:
                fcntl.flock(fd, fcntl.LOCK_EX | fcntl.LOCK_NB)
                break
            except BlockingIOError:
                if time.monotonic() >= deadline:
                    raise
                time.sleep(0.5)  # 让同一平台的下一项取锁；不等待其他项目发版结束。
        yield
    finally:
        os.close(fd)


def observation(target, row):
    """无 Docker 健康探针时，只为可按现有合同验证的独立 API 补套接字就绪。"""
    status = inspect_identity(target, row)
    if status == "running_no_probe" and target.group == "model":
        response = trial(["curl", "-q", "--silent", "--fail", "--noproxy", "*", "--connect-timeout", "1",
                          "--max-time", "2", "-o", "/dev/null", "http://127.0.0.1:13000/api/status"], 3)
        return "ready" if response.returncode == 0 else "unready"
    if target.name == DESK_API and status in {"running_no_probe", "healthy", "starting", "unhealthy"}:
        # 核对实收版本；仅探工作台私有就绪，不读取用户的云配置。
        response = trial(["curl", "-q", "--silent", "--fail", "--noproxy", "*", "--include",
                          "--unix-socket", str(DESK_ROOT / "run/api.sock"), "--connect-timeout", "1",
                          "--max-time", "2", "--max-filesize", "2048", "http://localhost/readyz"], 3)
        if response.returncode:
            return "unready"
        headers, _, body = response.stdout.partition("\n\n")
        versions = [line.partition(":")[2].strip() for line in headers.splitlines()
                    if line.partition(":")[0].lower() == "x-desk-api-revision"]
        return ("ready" if versions == [row[9]] and json.loads(body) == {
            "status": "ready", "service": DESK_API, "revision": row[9]} else "unready")
    if status != "running_no_probe" or target.receipt != "project-apis":
        return status
    sock = BASE / "project-routes" / target.slot / "run/api.sock"
    response = trial(["curl", "-q", "--silent", "--fail", "--noproxy", "*", "--unix-socket", str(sock),
                      "--connect-timeout", "1", "--max-time", "2", "--max-filesize", "2048", "http://localhost/readyz"], 3)
    return ("ready" if response.returncode == 0 and json.loads(response.stdout) == {
        "name": target.slot, "revision": row[9], "limit": 1} else "unready")


def check(target, row):
    try:
        return observation(target, row)
    except (OSError, RuntimeError, ValueError, KeyError, subprocess.SubprocessError):
        return "unknown"


def start(target, before):
    """已有健康、启动中、暂停、缺失及未登记项目都不执行 Docker start。"""
    try:
        with lock_for(target):
            live = inspect((target,)).get(target.name)
            status = inspect_identity(target, live)
            if status != "exited":
                return status
            if not before or live[1] != before[1]:
                return "wrong_instance"
            if live[4].startswith("0001-"):
                return "not_previously_running"
            result = trial(["docker", "start", live[1]], 30)
            return "starting" if result.returncode == 0 else "unknown"
    except BlockingIOError:
        return "busy"
    except subprocess.TimeoutExpired:
        return "timeout"
    except (OSError, RuntimeError, ValueError, KeyError, subprocess.SubprocessError):
        return "unknown"


def recover_desk(target, before):
    """只为现役工作台恢复原 ACL，保留已有容器，并有界等待它真正就绪。"""
    try:
        status = inspect_identity(target, before)
        if status not in {"running_no_probe", "healthy", "starting", "unhealthy", "restarting", "exited"}:
            return status
        if before[4].startswith("0001-"):
            return "not_previously_running"
        handoff = json.loads(private(BASE / "desk-handoff.json"))
        initial, previous = handoff["platform"], handoff["previous"]
        if not all(re.fullmatch(r"[0-9a-f]{40}", sha) for sha in (initial, previous)):
            return "wrong_instance"

        # Redis 动态权限恢复沿用原先的 MySQL 授权复核，故只等待这两个必要依赖。
        deadline = time.monotonic() + 40
        while True:
            deps = trial(["docker", "inspect", "--type", "container", "--format",
                          '{{with (index .State "Health")}}{{.Status}}{{end}}',
                          "parallellines-redis-1", "parallellines-db-1"], 8)
            if deps.returncode == 0 and deps.stdout.split() == ["healthy", "healthy"]:
                break
            if time.monotonic() >= deadline:
                return "cache_dependencies_unready"
            time.sleep(2)

        result = trial([sys.executable, "-I", "-B", str(ROOT / "deploy/desk-api/extended.py"),
                        "ensure-cache", "--revision", initial, "--expected", previous], 45, cwd=ROOT)
        flag = result.stdout.strip()
        if result.returncode or flag not in {"desk_cache=present", "desk_cache=restored"}:
            reason = result.stderr.strip()
            if re.fullmatch(r"desk_api_release_failed:[a-z0-9_]{1,80}", reason):
                print(reason, flush=True)  # 只转交工作台操作器已脱敏的稳定错误码。
            return "cache_restore_failed"
        print(flag, flush=True)

        row = inspect((target,)).get(target.name)
        if not row or row[1] != before[1]:
            return "wrong_instance"
        if row[3] == "exited":
            status = start(target, before)
            if status not in {"starting", "restarting", "running_no_probe", "healthy", "unhealthy"}:
                return status
        # Docker 对连续失败的实例可能延迟一轮再启动；不要强制重启它。
        deadline = time.monotonic() + 70
        while True:
            row = inspect((target,)).get(target.name)
            if not row or row[1] != before[1]:
                return "wrong_instance"
            status = check(target, row)
            if status not in {"starting", "restarting", "unready", "unhealthy"} or time.monotonic() >= deadline:
                return status
            time.sleep(2)
    except subprocess.TimeoutExpired:
        return "timeout"
    except (OSError, RuntimeError, ValueError, KeyError, subprocess.SubprocessError):
        return "unknown"


def hold_list():
    """只允许运维人员按确切容器名显式保留维护停用状态。"""
    file = BASE / "host-recovery/disabled"
    if not os.path.lexists(file):
        return set()
    held = {line.strip() for line in private(file).decode().splitlines() if line.strip() and not line.startswith("#")}
    if not held <= {t.name for t in TARGETS}:
        raise ValueError("invalid_recovery_disabled_list")
    return held


def report(targets, statuses):
    failed = False
    for t in targets:
        status = statuses[t.name]
        print(f"{t.group:11s} {t.name:43s} {status}")
        failed |= status not in {"healthy", "ready", "running_no_probe", "disabled", "not_enabled"}
    return int(failed)


def main():
    """显式选择只读或启动；同层只启动已停的目标，并对各项分别报告。"""
    parser = argparse.ArgumentParser(prog="pingx-recover")
    action = parser.add_mutually_exclusive_group(required=True)
    action.add_argument("--status", action="store_true")
    action.add_argument("--all", action="store_true")
    action.add_argument("--project", choices=sorted({t.group for t in TARGETS}))
    args = parser.parse_args()
    if os.geteuid() or not sys.flags.isolated or not Path(BASE / "ci-release-state.json").is_file():
        raise SystemExit("pingx-recover: root_required_on_production_host")
    os.umask(0o077)
    targets = tuple(t for t in TARGETS if not args.project or t.group == args.project)
    held = hold_list()
    if trial(["findmnt", "-n", "-M", "/data"]).returncode:
        raise SystemExit("pingx-recover: data_mount_unavailable")
    if not args.status and trial(["systemctl", "is-active", "--quiet", "docker"]).returncode:
        # 只启动 Docker，不重启仍可用的守护进程；不可用就先恢复公共底座。
        if trial(["systemctl", "start", "docker"], 120).returncode:
            raise SystemExit("pingx-recover: docker_start_failed")
    if not args.status and any(t.group in ("chat", "model") for t in targets):
        # /run 会随重启清空；与现有账号投影和发布程序复用同一锁文件。
        fd = os.open(ACCOUNT_LOCK, os.O_CREAT | os.O_RDONLY | os.O_NOFOLLOW | os.O_NONBLOCK, 0o600)
        os.close(fd)
    active = tuple(t for t in targets if t.name not in held)
    rows = inspect(active)
    with ThreadPoolExecutor(max_workers=4) as pool:
        statuses = dict(zip((t.name for t in active), pool.map(lambda t: check(t, rows.get(t.name)), active)))
        if not args.status:
            # 工作台等待 Redis 恢复与容器冷启动时，其余项目仍按自己的层级继续。
            desk = next((t for t in active if t.name == DESK_API), None)
            desk_task = pool.submit(recover_desk, desk, rows.get(DESK_API)) if desk else None
            ordinary = tuple(t for t in active if t.name != DESK_API)
            for phase in sorted({t.stage for t in ordinary}):
                batch = tuple(t for t in ordinary if t.stage == phase and statuses[t.name] == "exited")
                results = dict(zip((t.name for t in batch), pool.map(lambda t: start(t, rows.get(t.name)), batch)))
                statuses.update(results)
                waiting = tuple(t for t in ordinary if t.stage == phase and statuses[t.name]
                                in ("starting", "restarting", "unready"))
                deadline = time.monotonic() + 28
                while waiting:
                    observed = inspect(waiting)
                    for t, status in zip(waiting, pool.map(lambda t: check(t, observed.get(t.name)), waiting)):
                        statuses[t.name] = status
                    waiting = tuple(t for t in waiting if statuses[t.name] in ("starting", "restarting", "unready", "unhealthy"))
                    if time.monotonic() >= deadline or not waiting:
                        break
                    time.sleep(2)
            if desk_task:
                statuses[DESK_API] = desk_task.result()
    statuses.update({name: "disabled" for name in held})
    return report(targets, statuses)


if __name__ == "__main__":
    try:
        raise SystemExit(main())
    except (OSError, RuntimeError, ValueError, subprocess.SubprocessError) as exc:
        raise SystemExit("pingx-recover: " + type(exc).__name__) from None
