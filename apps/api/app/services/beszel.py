"""只在管理员查看时查询固定 Beszel Hub；不轮询主机，不另存样本或告警。"""

import asyncio
import re
from datetime import datetime, timedelta
from time import monotonic
from typing import Literal

import httpx
from pydantic import BaseModel, Field, StrictBool

from app.core.config import Settings
from app.core.exceptions import AppError
from app.db.base import utcnow
from app.schemas.performance import PerformanceAlert, PerformancePeriod, PerformanceReport
from app.services.beszel_metrics import (
    container_point,
    host_point,
    live_containers,
    outdated,
    project_for,
)

# Beszel 0.21.2 原生聚合桶：时窗（小时）、每点分钟数。最长 30 天共 90 点。
_WINDOWS = {"1h": (1, 1), "6h": (6, 10), "24h": (24, 20), "7d": (168, 120), "30d": (720, 480)}
_BASE = "http://pingx-beszel:8090/api/collections/"


class _Account(BaseModel):
    role: Literal["readonly"]


class _Auth(BaseModel):
    token: str = Field(min_length=1, max_length=4096)
    record: _Account


class _Records(BaseModel):
    items: list[dict] = Field(max_length=256)


class _Alert(BaseModel):
    name: str = Field(pattern=r"^[A-Za-z0-9_]{1,64}$")
    triggered: StrictBool
    value: float = Field(allow_inf_nan=False)
    min: int


async def _body(response: httpx.Response, limit: int) -> bytes:
    """限制解压后的单次响应大小；错误内容不进入日志或浏览器。"""
    response.raise_for_status()
    data = bytearray()
    async for chunk in response.aiter_bytes(chunk_size=65536):
        if len(data) + len(chunk) > limit:
            raise ValueError("oversized monitor response")
        data.extend(chunk)
    return bytes(data)


# 仅复用同一配置对象的短期登录凭据；不会缓存管理员报表或浏览器身份。
_auth_lock = asyncio.Lock()
_session: tuple[Settings, float, str] | None = None


async def _authorize(client: httpx.AsyncClient, settings: Settings) -> None:
    """专用普通只读用户登录，复用十分钟，拒绝意外配置的高权限账号。"""
    global _session
    async with _auth_lock:
        if _session is None or _session[0] is not settings or _session[1] <= monotonic():
            password = settings.beszel_password
            if not password:
                raise ValueError("missing reader password")
            async with client.stream(
                "POST",
                "users/auth-with-password",
                json={"identity": settings.beszel_reader, "password": password.get_secret_value()},
            ) as response:
                auth = _Auth.model_validate_json(await _body(response, 16384))
            _session = (settings, monotonic() + 600, auth.token)
        client.headers["Authorization"] = _session[2]


async def _rows(
    client: httpx.AsyncClient,
    collection: str,
    where: str,
    fields: str,
    limit: int = 128,
    sort: str = "",
) -> list[dict]:
    """只请求允许的字段；完整集合多读一条检查截断，最新一条查询除外。"""
    params = {
        "fields": fields,
        "filter": where,
        "skipTotal": "1",
        "perPage": str(1 if limit == 1 else limit + 1),
    }
    if sort:
        params["sort"] = sort
    async with client.stream("GET", collection + "/records", params=params) as response:
        rows = _Records.model_validate_json(await _body(response, 2 * 1024 * 1024)).items
    if len(rows) > limit:
        raise ValueError("monitor row limit exceeded")
    return rows


async def _report(
    client: httpx.AsyncClient,
    system: str,
    period: PerformancePeriod,
    now: datetime,
) -> PerformanceReport:
    """当前读数始终取分钟样本，历史按 Hub 原始时间戳展示，禁止拿旧聚合冒充实时。"""
    hours, interval = _WINDOWS[period]
    scope = f'system="{system}"'
    start = (now - timedelta(hours=hours)).strftime("%Y-%m-%d %H:%M:%S.%f")[:-3] + "Z"
    end = now.strftime("%Y-%m-%d %H:%M:%S.%f")[:-3] + "Z"
    where = f'{scope} && type="{interval}m" && created>="{start}" && created<="{end}"'
    (host,) = await _rows(client, "systems", f'id="{system}"', "status", 1)
    hosts = await _rows(client, "system_stats", where, "created,stats", sort="created")
    trend = [host_point(row) for row in hosts]
    newest = trend[-1] if interval == 1 and trend else None
    if interval != 1:
        minute = await _rows(
            client, "system_stats", scope + ' && type="1m"', "created,stats", 1, "-created"
        )
        newest = host_point(minute[0]) if minute else None
    stale = host["status"] != "up" or newest is None or outdated(newest.at, now)

    # 各集合单次批读，不按项目、容器逐一访问。仅暴露专用账号自己的告警规则。
    rows = await _rows(client, "containers", scope, "name,status,health,cpu,memory,updated", 255)
    history = await _rows(client, "container_stats", where, "created,stats", sort="created")
    rules = await _rows(client, "alerts", scope, "name,triggered,value,min", 64)
    return PerformanceReport(
        checked_at=now,
        status=host["status"],
        stale=stale,
        latest=newest,
        interval_minutes=interval,
        host_trend=trend,
        containers=live_containers(rows, now, stale),
        unmapped=len({row["name"] for row in rows if not project_for(row["name"])}),
        container_trend=[container_point(row) for row in history],
        alerts=[PerformanceAlert(**_Alert.model_validate(row).model_dump()) for row in rules],
    )


async def read_performance(settings: Settings, period: PerformancePeriod) -> PerformanceReport:
    """固定内网地址与系统 ID；认证失效清除对应凭据，下一次查看重新登录。"""
    global _session
    system = settings.beszel_system_id
    if not (
        system
        and re.fullmatch(r"[a-z0-9]{15}", system)
        and settings.beszel_reader
        and settings.beszel_password
    ):
        raise AppError("monitor_not_configured", "性能监控尚未配置", status_code=503)
    try:
        async with (
            asyncio.timeout(7),
            httpx.AsyncClient(
                base_url=_BASE,
                timeout=httpx.Timeout(3, connect=1),
                trust_env=False,
                follow_redirects=False,
            ) as client,
        ):
            await _authorize(client, settings)
            return await _report(client, system, period, utcnow())
    except httpx.HTTPStatusError as exc:
        if exc.response.status_code in (401, 403) or (
            exc.response.status_code == 400 and exc.request.method == "POST"
        ):
            # 只清理这次请求实际使用的旧会话，不让并发失败撤掉新登录。
            if _session and _session[0] is settings and (
                exc.request.headers.get("Authorization") == _session[2]
            ):
                _session = None
            raise AppError("monitor_access_denied", "监控账号访问被拒绝", status_code=502) from None
        raise AppError("monitor_unavailable", "监控服务请求失败", status_code=502) from None
    except (TimeoutError, httpx.HTTPError, ValueError, KeyError, OverflowError, OSError):
        # 不暴露上游认证失败内容、私有地址或部分数据。
        raise AppError("monitor_unavailable", "暂时无法读取监控数据", status_code=502) from None
