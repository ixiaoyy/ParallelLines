"""主站组合入口：保留原会话、配置及账号依赖对象和覆盖方式。"""

from app.api.v1.dependencies import get_current_user
from app.core.config import get_settings
from app.db.session import get_session
from catalog_api.bridge import route_class
from catalog_api.endpoints import build_routers

router, admin_router = build_routers(
    get_session, get_settings, get_current_user, route_class=route_class()
)
