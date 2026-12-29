"""只接管唯一通用 worker；从旧版空闲窗口进入托管版，既不打断在途也不重放。"""

import json
import os
from pathlib import Path
import re
import signal
import subprocess
import sys
import time

import catalog_host
import handoff_host as host
import release_preflight as pre
from backend_pool_release import image_id
from deploy_artifacts import running_release_containers
from handoff_host import BACKEND, HASH, ROOT, WORKER_TAG, require, run

# 查询不读负载、不触发领取。暂停旧进程后复查，消除首次空闲判断到实际停止的竞态。
IDLE = """
import asyncio
from sqlalchemy import text
from app.db.session import engine
async def main():
    async with engine.connect() as db:
        sql = text("SELECT /*+ MAX_EXECUTION_TIME(1200) */ 1 FROM background_jobs "
                   "WHERE status='running' LIMIT 1")
        if await db.scalar(sql) is not None:
            raise RuntimeError("busy")
    await engine.dispose()
asyncio.run(main())
print("idle")
"""


def worker_id():
    """包括已退出的容器，拒绝并存的同名角色或临时任务。"""
    cid = run("docker", "ps", "-a", "-q", "--no-trunc",
              "--filter", "label=com.docker.compose.project=parallellines",
              "--filter", "label=com.docker.compose.oneoff=False",
              "--filter", "label=com.docker.compose.service=worker")
    require(not cid or re.fullmatch("[a-f0-9]{64}", cid), "ambiguous_worker")
    return cid


def other_services():
    """切换前后必须是同一组主服务和两项已接管的独立 API。"""
    others = [line for line in host.members() if not line.endswith(" worker")]
    # 目录的 Compose 项目名不含 -api，不能用服务名推导项目名。
    for name, project in ((catalog_host.SERVICE, catalog_host.PROJECT), ("desk-api", "parallellines-desk-api")):
        cid = run("docker", "ps", "-q", "--no-trunc", "--filter",
                  "label=com.docker.compose.project=" + project, "--filter",
                  "label=com.docker.compose.service=" + name, "--filter", "label=com.docker.compose.oneoff=False")
        require(re.fullmatch("[a-f0-9]{64}", cid), name.replace("-", "_") + "_not_unique")
        others.append(cid + " " + name)
    return others


def retained(state):
    """回退只依赖旧镜像及真实服务归属，不要求故障候选可用。"""
    api = host.inspect(state["api"])
    require(host.api_id() == state["api"] and api["Image"] == state["api_image"]
            and api["State"]["Health"]["Status"] == "healthy", "api_changed")
    require(other_services() == state["others"], "other_services_changed")
    require(image_id(BACKEND + state["previous"], state["previous"]) == state["worker_before"]["image"],
            "missing_original_image")


def compose_base():
    """只在主机排他锁内重取没有提醒控制的链，前两项交接必须保持。"""
    raw = run("sh", "-ec", 'export DEPLOY_JOB=reminders-handoff-base; COMPOSE="docker compose"; '
              '. .github/scripts/select_compose_files.sh; printf "%s" "$COMPOSE_FILES"', seconds=60)
    base = ["docker", "compose", *raw.split()]
    require(base.count(pre.CATALOG_OVERLAY) == base.count(pre.DESK_OVERLAY) == 1
            and pre.REMINDERS_OVERLAY not in base, "platform_not_ready")
    return base


def recipe(compose, image, managed):
    """核对工作进程入口、API 不变和专属只读控制挂载，返回 worker 配方标识。"""
    services = json.loads(run(*compose, "config", "--format", "json"))["services"]
    require(not services["worker"].get("image") and services["worker"]["restart"] == "unless-stopped"
            and services["worker"]["build"]["context"] == str(ROOT / "apps/api"), "unexpected_worker_recipe")
    pre.check_recipe(services, pre.runtime_env(image["Config"]["Env"]))
    pre.check_catalog_recipe(services, enabled=True)
    pre.desk_recipe(services, True)
    pre.reminders_recipe(services, managed, image)
    return run(*compose, "config", "--hash", "worker").split()[-1]


def owned(state, cid, managed):
    """只认应用版本、配方、实际镜像和 Compose 项目全部匹配的实例。"""
    record = state["candidate" if managed else "worker_before"]
    row = host.inspect(cid)
    labels = row["Config"]["Labels"]
    require(cid == worker_id() and row["Image"] == record["image"]
            and labels[pre.REVISION_LABEL] == record["revision"] and labels[HASH] == record["config"]
            and row["Config"]["Image"] == state["reference"], "foreign_worker")
    pre.reminders_live("worker", row, managed)
    return row


def verify(state, compose, cid, managed):
    """复核 API、队列进程、真实环境与池预算，不能以运行标签代替在用版本。"""
    retained(state)
    row = owned(state, cid, managed)
    record = state["candidate" if managed else "worker_before"]
    require(row["HostConfig"]["RestartPolicy"]["Name"] == "unless-stopped"
            and image_id(WORKER_TAG, record["revision"]) == record["image"], "wrong_worker_alias")
    live = running_release_containers()
    require(live["api"] == state["api"] and live["worker"] == cid
            and not pre.check_backend(live, compose), "worker_drift")
    pre.verify_pool("worker", cid)


def idle(state):
    """单次检查无 running 任务，在已有平台 API 内执行，不新增常驻连接。"""
    require(run("docker", "exec", "-i", state["api"], "python", "-B", "-",
                data=IDLE, seconds=20) == "idle", "worker_in_flight")


def status(pid):
    """只读取内核提供的进程状态和信号处理位，不读取命令行或环境。"""
    fields = dict(line.split(":", 1) for line in Path(f"/proc/{pid}/status").read_text().splitlines())
    return fields["State"].strip()[0], int(fields["SigCgt"], 16)


def stop(state, cid, managed):
    """旧 asyncio 进程只在轮询间隙正常中断，新版使用其批次排空入口；任何情况都不强杀。"""
    row = owned(state, cid, managed)
    if row["State"]["Status"] in ("created", "exited"):
        idle(state)
        return
    pid = row["State"]["Pid"]
    require(pid > 1 and row["State"]["Running"], "worker_not_running")
    fd = os.pidfd_open(pid)
    try:
        require(host.inspect(cid)["State"]["Pid"] == pid, "worker_restarted")
        if status(pid)[0] == "T":
            # 只可在恢复本次已登记的旧进程时解除中断留下的暂停。
            require(state.get("draining") and not managed, "unexpected_stop")
            signal.pidfd_send_signal(fd, signal.SIGCONT)
        pre.check_running_role("worker", cid, row)
        sig = signal.SIGTERM if managed else signal.SIGINT
        require(status(pid)[1] & (1 << (sig - 1)), "no_graceful_handler")
        if managed:
            run("docker", "exec", cid, "python", "-B", "-m", "app.workers.worker_state",
                "idle", "platform", seconds=12)
            idle(state)
        else:
            # 旧版无排空接口。先按现有发布规则等空闲，再在睡眠中的唯一进程上封住领取窗口。
            run(sys.executable, "-B", "deploy/admin/idle.py", seconds=138)
            require(host.inspect(cid)["State"]["Pid"] == pid, "worker_pid_changed")
            signal.pidfd_send_signal(fd, signal.SIGSTOP)
            for _ in range(50):
                if status(pid)[0] == "T":
                    break
                time.sleep(0.02)
            require(status(pid)[0] == "T", "worker_not_quiescent")
            idle(state)
        run("docker", "update", "--restart=no", cid)
        signal.pidfd_send_signal(fd, sig)
    finally:
        try:
            if not managed and Path(f"/proc/{pid}").exists() and status(pid)[0] == "T":
                signal.pidfd_send_signal(fd, signal.SIGCONT)
        finally:
            os.close(fd)
    run("docker", "wait", cid, seconds=135)
    ended = host.inspect(cid)["State"]
    require(ended["Status"] == "exited" and not ended["OOMKilled"]
            and ended["ExitCode"] in (0, 130, 143), "worker_drain_unknown")
    idle(state)


def start(state, compose, managed):
    """只更新 worker 的本机别名并精确创建此角色；不启动依赖或执行迁移。"""
    record = state["candidate" if managed else "worker_before"]
    require(image_id(BACKEND + record["revision"], record["revision"]) == record["image"], "image_changed")
    run("docker", "tag", record["image"], WORKER_TAG)
    run(*compose, "up", "-d", "--no-deps", "--no-build", "--pull", "never", "--force-recreate",
        "--wait", "--wait-timeout", "90", "worker", seconds=115)
    cid = worker_id()
    require(cid, "worker_missing")
    owned(state, cid, managed)
    return cid
