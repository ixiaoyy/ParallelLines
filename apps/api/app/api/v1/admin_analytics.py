from fastapi import APIRouter, Response

from app.api.v1.dependencies import CurrentUserDep, SessionDep, SettingsDep
from app.core.exceptions import PermissionDeniedError
from app.core.permissions import is_admin
from app.schemas.analytics import AdminAnalyticsReport, AnalyticsPeriod, AnalyticsSite
from app.schemas.common import ApiResponse
from app.services.umami_reports import read_report

router = APIRouter(prefix="/admin/analytics", tags=["admin"])


@router.get("/overview", response_model=ApiResponse[AdminAnalyticsReport])
async def admin_analytics_overview(
    current_user: CurrentUserDep,
    session: SessionDep,
    settings: SettingsDep,
    response: Response,
    period: AnalyticsPeriod = "today",
    site: AnalyticsSite | None = None,
) -> ApiResponse[AdminAnalyticsReport]:
    """管理员读取固定站点的聚合统计；不传 site 表示全站，非管理员不得访问。"""
    if not is_admin(current_user):
        raise PermissionDeniedError("admin_required", "Admin role required")
    # 身份和会话已按主站规则校验，等待独立统计服务时不占用主站数据库连接。
    await session.close()
    response.headers["Cache-Control"] = "private, no-store"
    return ApiResponse(data=await read_report(settings, period, site))
