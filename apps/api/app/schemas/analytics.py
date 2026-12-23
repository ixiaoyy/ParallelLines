"""管理员报表只输出固定站点和时段的汇总，不暴露 Umami 身份及访问明细。"""

from datetime import date, datetime
from typing import Literal

from pydantic import BaseModel, NonNegativeInt

AnalyticsPeriod = Literal["today", "7d", "30d"]
AnalyticsSite = Literal["desk", "forum", "games", "tools", "ai-chat", "chatroom", "model-api"]


class AnalyticsTotals(BaseModel):
    pageviews: NonNegativeInt
    visitors: NonNegativeInt
    visits: NonNegativeInt
    bounces: NonNegativeInt


class AnalyticsSiteRow(BaseModel):
    name: AnalyticsSite
    pageviews: NonNegativeInt
    visitors: NonNegativeInt


class AnalyticsBucket(BaseModel):
    label: str
    pageviews: NonNegativeInt
    visitors: NonNegativeInt


class AdminAnalyticsReport(BaseModel):
    start_date: date
    updated_at: datetime
    totals: AnalyticsTotals
    trend: list[AnalyticsBucket]
    sites: list[AnalyticsSiteRow]
