"""Beszel 0.21.2 字段与服务归属。只识别登记名和经确认的 Compose 副本。"""

import re
from datetime import UTC, datetime, timedelta
from typing import Annotated

from pydantic import AwareDatetime, BaseModel, Field, NonNegativeInt

from app.operation_registry import SERVICES
from app.schemas.performance import (
    ContainerPoint,
    ContainerUsage,
    HostPoint,
    LiveContainer,
    Project,
)

Metric = Annotated[float, Field(ge=0, allow_inf_nan=False, strict=True)]
_GROUPS: dict[Project, tuple[str, ...]] = {
    "main": ("api", "worker", "community", "web", "forum", "games", "desk", "admin"),
    "tools": ("tools", "resume"),
    "chat": ("chat",),
    "newapi": ("newapi",),
    "tavern": ("tavern", "matrix", "role_flux", "role_sakana"),
    "shared": ("bridge", "nginx", "stats", "wechat", "wechat_binding"),
}
_NAMES = {SERVICES[key][1]: group for group, keys in _GROUPS.items() for key in keys}
_NAMES.update(
    {
        "parallellines-entertainment-postgres-1": "tavern",
        "pingx-resume-main-postgres-1": "tools",
        "pingx-umami-db-1": "shared",
        "parallellines-db-1": "main",
        "parallellines-redis-1": "main",
        "pingx-monitor-beszel-1": "shared",
        "pingx-monitor-agent-1": "shared",
    }
)


def project_for(name: str) -> Project | None:
    """按精确容器身份分组；其他项目不能仅因名称含 chat/api 被错误纳入。"""
    if name in _NAMES:
        return _NAMES[name]
    if re.fullmatch(r"parallellines-(?:api|worker|email-worker|account-api)-[1-9]\d*", name):
        return "main"
    candidate = re.fullmatch(r"pl-official-candidate-\d{8}-(openwebui|newapi)-[1-9]\d*", name)
    if candidate:
        return "chat" if candidate[1] == "openwebui" else "newapi"
    return None


class _HostStats(BaseModel):
    cpu: Metric
    mp: Metric
    dp: Metric
    b: tuple[NonNegativeInt, NonNegativeInt] | None = None
    dio: tuple[NonNegativeInt, NonNegativeInt] | None = None


class _HostRecord(BaseModel):
    created: AwareDatetime
    stats: _HostStats


def host_point(row: dict) -> HostPoint:
    """带宽顺序为发送、接收，磁盘为读、写，均为字节/秒；缺失不补零。"""
    record = _HostRecord.model_validate(row)
    stats = record.stats
    sent, received = stats.b or (None, None)
    read, write = stats.dio or (None, None)
    return HostPoint(
        at=record.created,
        cpu=stats.cpu,
        memory_pct=stats.mp,
        disk_pct=stats.dp,
        sent_bps=sent,
        received_bps=received,
        read_bps=read,
        write_bps=write,
    )


class _Usage(BaseModel):
    n: str
    c: Metric
    m: Metric


class _ContainerRecord(BaseModel):
    created: AwareDatetime
    stats: list[_Usage]


def container_point(row: dict) -> ContainerPoint:
    """保留单个容器的历史样本，前端切换项目、容器不需重新读取 Hub。"""
    record = _ContainerRecord.model_validate(row)
    containers = [
        ContainerUsage(project=project, name=item.n, cpu=item.c, memory_mb=item.m)
        for item in record.stats
        if (project := project_for(item.n))
    ]
    if len({item.name for item in containers}) != len(containers):
        raise ValueError("ambiguous container sample")
    return ContainerPoint(at=record.created, containers=containers)


class _Live(BaseModel):
    name: str
    status: str
    health: int
    cpu: Metric
    memory: Metric
    updated: int


def outdated(at: datetime, now: datetime) -> bool:
    """分钟采样超过三分钟或时钟明显超前，禁止继续显示为当前健康值。"""
    return not -timedelta(seconds=30) <= now - at <= timedelta(minutes=3)


def live_containers(rows: list[dict], now: datetime, stale: bool) -> list[LiveContainer]:
    """实时表的 updated 是毫秒时间戳。重建交接时同名只认最新一条，不重复累计。"""
    latest: dict[str, LiveContainer] = {}
    for raw in rows:
        item = _Live.model_validate(raw)
        project = project_for(item.name)
        if not project:
            continue
        at = datetime.fromtimestamp(item.updated / 1000, UTC)
        old = latest.get(item.name)
        if old and old.updated_at >= at:
            continue
        state = "unknown"
        if stale or outdated(at, now):
            state = "stale"
        elif item.status.startswith("Up ") and "Paused" not in item.status:
            state = {0: "running", 1: "starting", 2: "healthy", 3: "unhealthy"}.get(
                item.health, "unknown"
            )
        latest[item.name] = LiveContainer(
            project=project,
            name=item.name,
            cpu=item.cpu,
            memory_mb=item.memory,
            updated_at=at,
            state=state,
        )
    return sorted(latest.values(), key=lambda row: (-row.cpu, row.name))
