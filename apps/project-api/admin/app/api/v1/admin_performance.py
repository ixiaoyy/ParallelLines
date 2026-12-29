"""独立管理站的性能报表。没有通用 Beszel 转发或写入入口。"""

from fastapi import APIRouter, Response

from app.api.v1.dependencies import CurrentUserDep, SessionDep, SettingsDep
from app.core.exceptions import PermissionDeniedError
from app.core.permissions import is_admin
from app.schemas.common import ApiResponse
from app.schemas.performance import PerformancePeriod, PerformanceReport
from app.services.beszel import read_performance

router = APIRouter(prefix="/admin", tags=["admin"])


@router.get("/performance", response_model=ApiResponse[PerformanceReport])
async def performance(
    current_user: CurrentUserDep,
    session: SessionDep,
    settings: SettingsDep,
    response: Response,
    period: PerformancePeriod = "1h",
) -> ApiResponse[PerformanceReport]:
    """仅管理员按预设时段查询，等待监控服务前释放主库连接。"""
    if not is_admin(current_user):
        raise PermissionDeniedError("admin_required", "Admin role required")
    await session.close()
    response.headers["Cache-Control"] = "private, no-store"
    return ApiResponse(data=await read_performance(settings, period))
