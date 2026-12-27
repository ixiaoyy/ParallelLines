"""一次只读容量快照。主站 API 只开一个探针连接；mysql_connected 包含该连接，不减一。

实例数按运行容器而非进程数。应用合计仅含主站 api、worker、db 和独立内容执行器；
CPU 为单核 100%，主机忙碌率为整机 100%。内存按 MiB 向上取整，应用先求和再取整。
"""

import json
import math
import re
import subprocess
from decimal import Decimal
from pathlib import Path

ROLES = ("api", "worker", "db", "content")
CONTAINER_ID = re.compile(r"[a-f0-9]{64}")
NUMBER = r"[0-9]{1,12}(?:\.[0-9]{1,12})?"
SIZE = re.compile(rf"({NUMBER})\s*([KMGTPE]iB|B)")
UNITS = ("B", "KiB", "MiB", "GiB", "TiB", "PiB", "EiB")

# 只在已核实的 API 容器中使用自身引擎，不解析或传递其配置。父进程还会限制整个 exec。
MYSQL_PROBE = r"""
import asyncio
import signal

signal.alarm(11)
from app.db.session import engine


async def measure():
    async with engine.connect() as conn:
        limit = (await conn.exec_driver_sql("SELECT @@GLOBAL.max_connections")).scalar_one()
        rows = (await conn.exec_driver_sql(
            "SHOW GLOBAL STATUS WHERE Variable_name IN ('Threads_connected', 'Max_used_connections')"
        )).all()
        if len(rows) != 2:
            raise ValueError
        status = dict(rows)
        result = limit, status["Threads_connected"], status["Max_used_connections"]
    await engine.dispose()
    return result


print(*asyncio.run(asyncio.wait_for(measure(), timeout=8)))
"""


def docker(*args, data=None, timeout=3):
    """只捕获调用方选定的字段；命令失败和超时交给最外层统一终止，禁止打印诊断。"""
    return subprocess.run(
        ["docker", *args], input=data, stdout=subprocess.PIPE, stderr=subprocess.DEVNULL,
        check=True, timeout=timeout, encoding="ascii",
    ).stdout


def instances():
    """按固定服务身份读取运行实例，排除一次性容器；内容执行器可未启用。"""
    groups = {}
    for role in ROLES:
        if role == "content":
            filters = ["--filter", "name=^/parallellines-community-content$"]
        else:
            filters = [
                "--filter", "label=com.docker.compose.project=parallellines",
                "--filter", "label=com.docker.compose.oneoff=False",
                "--filter", "label=com.docker.compose.service=" + role,
            ]
        ids = docker("ps", "--no-trunc", *filters, "--format", "{{.ID}}").splitlines()
        if any(not CONTAINER_ID.fullmatch(item) for item in ids):
            raise ValueError
        groups[role] = sorted(ids)
    if len(groups["api"]) != 1 or len(groups["db"]) != 1 or len(groups["content"]) > 1:
        raise ValueError
    if not groups["worker"]:
        raise ValueError
    all_ids = [item for ids in groups.values() for item in ids]
    if len(set(all_ids)) != len(all_ids):
        raise ValueError
    return groups


def mysql(api):
    """仅读上限、探针在内的当前连接数和历史峰值，拒绝附带其他输出的响应。"""
    raw = docker("exec", "-i", api, "python", "-B", "-", data=MYSQL_PROBE, timeout=14)
    match = re.fullmatch(r"([1-9][0-9]*) ([1-9][0-9]*) ([1-9][0-9]*)\n?", raw)
    if not match:
        raise ValueError
    return tuple(map(int, match.groups()))


def cpu_sample():
    """取主机总计的前八个计时器与在线逻辑 CPU 集合，guest 时间已包含在 user/nice。"""
    totals = []
    cpus = set()
    for line in Path("/proc/stat").read_text(encoding="ascii").splitlines():
        if not line.startswith("cpu"):
            continue
        key, *values = line.split()
        if key == "cpu":
            if totals or len(values) < 8 or not all(v.isdecimal() for v in values[:8]):
                raise ValueError
            totals = list(map(int, values[:8]))
        elif re.fullmatch(r"cpu[0-9]+", key) and key not in cpus:
            cpus.add(key)
        else:
            raise ValueError
    if not totals or not cpus:
        raise ValueError
    return totals, cpus


def host_memory():
    """Linux meminfo 的 kB 按 1024 字节换算，仅读总量及可用量。"""
    text = Path("/proc/meminfo").read_text(encoding="ascii")
    result = []
    for key in ("MemTotal", "MemAvailable"):
        value, = re.findall(rf"^{key}:[ \t]+([0-9]+)[ \t]+kB$", text, re.MULTILINE)
        result.append(int(value))
    if not result[0] or result[1] > result[0]:
        raise ValueError
    return [(value + 1023) // 1024 for value in result]


def memory_bytes(raw):
    """严格识别 Docker 的二进制内存单位，不把未知格式当作零。"""
    match = SIZE.fullmatch(raw.strip())
    if not match:
        raise ValueError
    return Decimal(match[1]) * 1024 ** UNITS.index(match[2])


def application_usage(ids):
    """仅对选定实例采样一次；每个完整 ID 须恰好出现一次，不获取容器环境和日志。"""
    rows = docker(
        "stats", "--no-stream", "--no-trunc", "--format", "{{.ID}}|{{.CPUPerc}}|{{.MemUsage}}",
        *ids, timeout=10,
    ).splitlines()
    waiting = set(ids)
    total = cpu = Decimal(0)
    for line in rows:
        container, percent, usage = line.split("|")
        # 不同 CLI 在统计模板里可能只给 12 位前缀；必须在原完整集合中唯一匹配。
        if re.fullmatch(r"[0-9a-f]{12}", container):
            container, = (item for item in ids if item.startswith(container))
        waiting.remove(container)
        if not re.fullmatch(NUMBER + "%", percent):
            raise ValueError
        used, cap = map(memory_bytes, usage.split("/"))
        if used <= 0 or cap <= 0:
            raise ValueError
        cpu += Decimal(percent[:-1])
        total += used
    if waiting:
        raise ValueError
    return math.ceil(total / 1024**2), float(round(cpu, 2))


def snapshot():
    """以容器统计为 CPU 采样区间；探针不计入采样，主机或容器身份变化则整次作废。"""
    groups = instances()
    limit, connected, peak = mysql(groups["api"][0])
    ids = [item for values in groups.values() for item in values]
    before, cores = cpu_sample()
    app_mem, app_cpu = application_usage(ids)
    after, current = cpu_sample()
    total, available = host_memory()
    if current != cores or instances() != groups:
        raise ValueError
    delta = [end - start for start, end in zip(before, after)]
    elapsed = sum(delta)
    if min(delta) < 0 or not elapsed:
        raise ValueError
    # idle 与 iowait 均不计为忙碌。应用 CPU 则直接汇总 Docker 单核百分比。
    busy = round(100 * (elapsed - delta[3] - delta[4]) / elapsed, 2)
    return {
        "mysql_limit": limit, "mysql_connected": connected, "mysql_peak": peak,
        "host_cpus": len(cores), "host_mem_total_mib": total, "host_mem_available_mib": available,
        "host_cpu_busy_pct": busy,
        **{role + "_instances": len(groups[role]) for role in ROLES},
        "app_mem_mib": app_mem, "app_cpu_pct": app_cpu,
    }


if __name__ == "__main__":
    try:
        payload = json.dumps(snapshot(), separators=(",", ":"), allow_nan=False)
        if len(payload) >= 440:
            raise ValueError
        print(payload)
    except Exception:
        # 所有失败仅返回非零退出码；绝不转发原始异常、命令输出或不完整的容量数据。
        raise SystemExit(1) from None
