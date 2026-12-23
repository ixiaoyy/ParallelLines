"""通过固定内网入口读取 PingX 汇总；不代理任意路径或转发浏览器身份。"""

import asyncio
from datetime import datetime, timedelta
from typing import get_args
from uuid import UUID

import httpx
from pydantic import BaseModel, NonNegativeInt, TypeAdapter

from app.core.config import Settings
from app.core.exceptions import AppError
from app.db.base import as_shanghai_datetime, utcnow
from app.schemas.analytics import (
    AdminAnalyticsReport,
    AnalyticsBucket,
    AnalyticsPeriod,
    AnalyticsSite,
    AnalyticsSiteRow,
    AnalyticsTotals,
)

_DAYS = {"today": 1, "7d": 7, "30d": 30}
_SITES = get_args(AnalyticsSite)


class _TagRow(BaseModel):
    name: str
    pageviews: NonNegativeInt
    visitors: NonNegativeInt


_SITE_ROWS = TypeAdapter(list[_TagRow])


class _Point(BaseModel):
    x: datetime
    y: NonNegativeInt


class _Series(BaseModel):
    pageviews: list[_Point]
    sessions: list[_Point]


def _buckets(
    series: _Series, start: datetime, end: datetime, hourly: bool
) -> list[AnalyticsBucket]:
    """按北京时间补齐已过去的小时或日期；各桶访客分别去重，不用来推算总人数。"""
    # 3.5.1 按 timezone 分桶，返回的 x 已是当地钟面时刻，虽带 Z 也不能再加八小时。
    fmt = "%H:00" if hourly else "%m/%d"
    views = {p.x.strftime(fmt): p.y for p in series.pageviews}
    visitors = {p.x.strftime(fmt): p.y for p in series.sessions}
    step = timedelta(hours=1) if hourly else timedelta(days=1)
    labels = [(start + i * step).strftime(fmt) for i in range((end - start) // step + 1)]
    return [
        AnalyticsBucket(label=k, pageviews=views.get(k, 0), visitors=visitors.get(k, 0))
        for k in labels
    ]


async def read_report(
    settings: Settings, period: AnalyticsPeriod, site: AnalyticsSite | None
) -> AdminAnalyticsReport:
    """读取已鉴权管理员选定的时段和站点；分站对照表始终使用同一时间窗。"""
    key = settings.umami_report_api_key
    if not settings.umami_report_website_id or not key or not key.get_secret_value().strip():
        raise AppError("analytics_not_configured", "访问报表尚未配置", status_code=503)

    # 同一快照截止时刻，今天看小时，近 7/30 天含今天；全站访客直接取去重总览。
    end = as_shanghai_datetime(utcnow())
    today = end.replace(hour=0, minute=0, second=0, microsecond=0)
    start = today - timedelta(days=_DAYS[period] - 1)
    window = {
        "startAt": str(int(start.timestamp() * 1000)),
        "endAt": str(int(end.timestamp() * 1000)),
        "timezone": "Asia/Shanghai",
    }
    filters = {**window, "tag": site} if site else window
    hourly = period == "today"
    try:
        website = UUID(settings.umami_report_website_id)
        async with asyncio.timeout(8), httpx.AsyncClient(
            base_url=f"http://pingx-umami:3000/api/websites/{website}/",
            headers={"Authorization": f"Bearer {key.get_secret_value()}"},
            timeout=httpx.Timeout(4, connect=1.5),
            trust_env=False,
            follow_redirects=False,
        ) as client:
            stats = await client.get("stats", params=filters)
            totals = AnalyticsTotals.model_validate_json(stats.raise_for_status().content)
            trend = await client.get(
                "pageviews", params={**filters, "unit": "hour" if hourly else "day"}
            )
            series = _Series.model_validate_json(trend.raise_for_status().content)
            # 普通 metrics 的 y 是去重访客；expanded 才同时给出浏览量和访客数。
            tags = await client.get(
                "metrics/expanded", params={**window, "type": "tag", "limit": str(len(_SITES))}
            )
            rows = _SITE_ROWS.validate_json(tags.raise_for_status().content)
    except (TimeoutError, httpx.HTTPError, ValueError):
        # 不把上游响应、私有地址或密钥传给浏览器，也不把部分失败当作零访问。
        raise AppError("analytics_unavailable", "暂时无法读取访问统计", status_code=502) from None

    # 只在分站查询成功后补零，确保没流量的站点也可以选择。
    # 上游可能先上线新标签；未知项不应让当期整个报表失败。
    by_site = {row.name: row for row in rows if row.name in _SITES}
    sites = [
        AnalyticsSiteRow(
            name=name,
            pageviews=by_site[name].pageviews if name in by_site else 0,
            visitors=by_site[name].visitors if name in by_site else 0,
        )
        for name in _SITES
    ]
    return AdminAnalyticsReport(
        start_date=start.date(),
        updated_at=end,
        totals=totals,
        trend=_buckets(series, start, end, hourly),
        sites=sorted(sites, key=lambda row: row.pageviews, reverse=True),
    )
