"""主站组合入口：会话、配置、Bearer 与授权解析继续使用原依赖对象。"""

from app.api.v1.dependencies import oauth2_scheme
from app.core.config import get_settings
from app.db.session import get_session
from app.services.unified_auth import resolve_main_bearer_session
from desk_api.bridge import route_classes
from desk_api.embedded.research import WorkspaceResearchService
from desk_api.embedded.shares import MiniShareService
from desk_api.endpoints import build_routers
from desk_api.research_endpoints import build_research_router
from desk_api.share_endpoints import build_share_router

workspace_route, todo_route, share_route, research_route = route_classes()
router, todos_router = build_routers(
    get_session, get_settings, oauth2_scheme, resolve_main_bearer_session,
    route_class=workspace_route, todo_route_class=todo_route,
)
shares_router = build_share_router(
    get_session, get_settings, oauth2_scheme, resolve_main_bearer_session,
    route_class=share_route, service_factory=MiniShareService,
)

research_router = build_research_router(
    get_session, get_settings, oauth2_scheme, resolve_main_bearer_session,
    route_class=research_route, service_factory=WorkspaceResearchService,
)
