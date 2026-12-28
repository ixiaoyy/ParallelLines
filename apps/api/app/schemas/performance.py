"""管理站公开的有限指标；不传主机地址、镜像、容器 ID、日志或账号信息。"""

from datetime import datetime
from typing import Literal

from pydantic import BaseModel

PerformancePeriod = Literal["1h", "6h", "24h", "7d", "30d"]
Project = Literal["main", "tools", "chat", "newapi", "tavern", "shared"]


class HostPoint(BaseModel):
    at: datetime
    cpu: float
    memory_pct: float
    disk_pct: float
    sent_bps: int | None
    received_bps: int | None
    read_bps: int | None
    write_bps: int | None


class ContainerUsage(BaseModel):
    project: Project
    name: str
    cpu: float
    memory_mb: float


class LiveContainer(ContainerUsage):
    updated_at: datetime
    state: Literal["unhealthy", "healthy", "starting", "running", "unknown", "stale"]


class ContainerPoint(BaseModel):
    at: datetime
    containers: list[ContainerUsage]


class PerformanceAlert(BaseModel):
    name: str
    triggered: bool
    value: float
    min: int


class PerformanceReport(BaseModel):
    checked_at: datetime
    status: Literal["up", "down", "pending", "paused"]
    stale: bool
    latest: HostPoint | None
    containers: list[LiveContainer]
    unmapped: int
    alerts: list[PerformanceAlert]
    interval_minutes: int
    host_trend: list[HostPoint]
    container_trend: list[ContainerPoint]
