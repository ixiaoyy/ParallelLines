"""目录只有一份 HTTP 操作声明。由主站和独立进程分别装配依赖，不创建第二套业务路由。"""

from collections.abc import Callable
from typing import Annotated, Any

from fastapi import APIRouter, Depends, File, Form, Query, Request, Response, UploadFile, status
from fastapi.routing import APIRoute
from pydantic import ValidationError as PydanticValidationError
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.exceptions import AppError
from app.schemas.catalog import (
    AdminCatalogCategoryResponse,
    AdminCatalogProjectResponse,
    AdminCatalogResponse,
    AdminCatalogSubmissionResponse,
    CatalogCategoryCreateRequest,
    CatalogCategoryProjectsResponse,
    CatalogCategoryUpdateRequest,
    CatalogOverviewResponse,
    CatalogProjectCreateRequest,
    CatalogProjectUpdateRequest,
    CatalogRatingCreateRequest,
    CatalogRatingStateResponse,
    CatalogResponse,
    CatalogReviewEvidence,
    CatalogSubmissionCreateRequest,
    CatalogSubmissionCreateResponse,
    CatalogSubmissionReviewRequest,
    CatalogViewStateResponse,
)
from app.schemas.common import ApiResponse
from catalog_api.cache import (
    PublicCatalogPayload,
    public_catalog_json_response,
    read_public_catalog_cache,
    store_public_catalog_cache,
)
from catalog_api.service import CatalogService, parse_catalog_slug_list
from catalog_api.submissions import CatalogSubmissionError, CatalogSubmissionService
from catalog_api.visitor import CatalogPrincipal, DigestProvider, rating_digest, submission_digest


def build_routers(
    get_session: Callable,
    get_settings: Callable,
    get_current_user: Callable,
    *,
    route_class: type[APIRoute] = APIRoute,
    rating_source: DigestProvider = rating_digest,
    submission_source: DigestProvider = submission_digest,
) -> tuple[APIRouter, APIRouter]:
    """保留调用方的依赖对象与覆盖关系；摘要来源在装配时固定，不能由请求指定。"""
    SessionDep = Annotated[AsyncSession, Depends(get_session)]
    SettingsDep = Annotated[Any, Depends(get_settings)]
    CurrentUserDep = Annotated[CatalogPrincipal, Depends(get_current_user)]

    router = APIRouter(prefix="/catalog", tags=["catalog"], route_class=route_class)
    admin_router = APIRouter(prefix="/admin/catalog", tags=["admin"], route_class=route_class)

    @router.get("", response_model=ApiResponse[CatalogResponse])
    async def get_catalog(
        request: Request, response: Response, session: SessionDep, settings: SettingsDep
    ) -> ApiResponse[CatalogResponse]:
        """公开可见目录及当前访客的历史评分；响应不得由共享缓存保存。"""

        response.headers["Cache-Control"] = "private, no-store"
        service = CatalogService(session, settings, rating_source=rating_source)
        return ApiResponse(data=await service.public_catalog(request))

    @router.get("/overview", response_model=ApiResponse[CatalogOverviewResponse])
    async def get_catalog_overview(
        request: Request, session: SessionDep, settings: SettingsDep,
        hero_slugs: Annotated[str | None, Query(max_length=8192)] = None,
        hero_offset: Annotated[int, Query(ge=0, le=1_000_000)] = 0,
    ) -> Response:
        """读取公开分类与六张推荐；省略候选代表全部，显式空串代表没有推荐候选。"""

        slugs = parse_catalog_slug_list(hero_slugs)
        # Hero 名单仅表示成员，规范化集合避免同一请求因排列不同占用额外缓存。
        slugs = tuple(sorted(slugs)) if slugs is not None else None
        key = ("overview", slugs, hero_offset)
        cached, generation = read_public_catalog_cache(key)
        if cached is not None:
            return public_catalog_json_response(
                cached, if_none_match=request.headers.get("if-none-match"), cache_status="hit",
            )
        data = await CatalogService(session, settings).public_overview(
            hero_slugs=slugs, hero_offset=hero_offset,
        )
        content = PublicCatalogPayload.from_json(ApiResponse(data=data).model_dump_json())
        store_public_catalog_cache(key, content, generation)
        return public_catalog_json_response(
            content, if_none_match=request.headers.get("if-none-match"), cache_status="miss",
        )

    @router.get(
        "/categories/{slug}/projects", response_model=ApiResponse[CatalogCategoryProjectsResponse],
    )
    async def get_catalog_category_projects(
        slug: str, request: Request, session: SessionDep, settings: SettingsDep,
        limit: Annotated[int, Query(ge=1, le=60)] = 24,
        cursor: Annotated[str | None, Query(min_length=1, max_length=2048)] = None,
        priority_slugs: Annotated[str | None, Query(max_length=8192)] = None,
    ) -> Response:
        """按可视区所需数量读取分类卡片；游标与顺序条件均进入公开缓存键。"""

        priorities = parse_catalog_slug_list(priority_slugs) or ()
        key = ("category", slug, limit, cursor, priorities)
        cached, generation = read_public_catalog_cache(key)
        if cached is not None:
            return public_catalog_json_response(
                cached, if_none_match=request.headers.get("if-none-match"), cache_status="hit",
            )
        data = await CatalogService(session, settings).public_category_projects(
            slug, limit=limit, cursor=cursor, priority_slugs=priorities,
        )
        content = PublicCatalogPayload.from_json(ApiResponse(data=data).model_dump_json())
        store_public_catalog_cache(key, content, generation)
        return public_catalog_json_response(
            content, if_none_match=request.headers.get("if-none-match"), cache_status="miss",
        )

    @router.post(
        "/projects/{project_id}/views",
        response_model=ApiResponse[CatalogViewStateResponse],
    )
    async def record_catalog_project_view(
        project_id: str,
        response: Response,
        session: SessionDep,
        settings: SettingsDep,
    ) -> ApiResponse[CatalogViewStateResponse]:
        """为公开项目的一次打开累计计数，返回提交后的总次数。"""

        response.headers["Cache-Control"] = "private, no-store"
        state = await CatalogService(session, settings).record_view(project_id)
        return ApiResponse(data=state)

    @router.post(
        "/projects/{project_id}/ratings",
        response_model=ApiResponse[CatalogRatingStateResponse],
    )
    async def rate_catalog_project(
        project_id: str,
        payload: CatalogRatingCreateRequest,
        request: Request,
        response: Response,
        session: SessionDep,
        settings: SettingsDep,
    ) -> ApiResponse[CatalogRatingStateResponse]:
        """保存访客对可见项目的首次评分，重复提交只返回原分数。"""

        response.headers["Cache-Control"] = "private, no-store"
        service = CatalogService(session, settings, rating_source=rating_source)
        state = await service.rate_project(project_id, payload.score, request)
        return ApiResponse(data=state)

    @router.post(
        "/submissions",
        response_model=ApiResponse[CatalogSubmissionCreateResponse],
        status_code=status.HTTP_201_CREATED,
    )
    async def submit_catalog_project(
        category_name: Annotated[str, Form(min_length=1, max_length=120)],
        project_name: Annotated[str, Form(min_length=1, max_length=120)],
        url: Annotated[str, Form(min_length=9, max_length=2048)],
        request: Request,
        response: Response,
        session: SessionDep,
        settings: SettingsDep,
        author_name: Annotated[str | None, Form(max_length=120)] = None,
        contact: Annotated[str | None, Form(max_length=200)] = None,
        cover: Annotated[UploadFile | None, File()] = None,
    ) -> ApiResponse[CatalogSubmissionCreateResponse]:
        """游客提交待审目录项目；可选封面与投稿记录在同一事务绑定。"""

        response.headers["Cache-Control"] = "private, no-store"
        try:
            payload = CatalogSubmissionCreateRequest(
                category_name=category_name,
                project_name=project_name,
                url=url,
                author_name=author_name,
                contact=contact,
            )
        except PydanticValidationError as exc:
            raise AppError(
                "validation_error", "Request validation failed", status_code=422
            ) from exc
        try:
            service = CatalogSubmissionService(
                session, settings, submission_source=submission_source
            )
            result = await service.create_submission(payload, request, cover)
        except CatalogSubmissionError as exc:
            raise _submission_api_error(exc) from exc
        return ApiResponse(data=result)

    @admin_router.get("", response_model=ApiResponse[AdminCatalogResponse])
    async def get_admin_catalog(
        response: Response,
        session: SessionDep,
        settings: SettingsDep,
        current_user: CurrentUserDep,
    ) -> ApiResponse[AdminCatalogResponse]:
        """仅管理员可查看含隐藏内容的完整目录。"""

        response.headers["Cache-Control"] = "private, no-store"
        return ApiResponse(data=await CatalogService(session, settings).admin_catalog(current_user))

    @admin_router.post(
        "/categories",
        response_model=ApiResponse[AdminCatalogCategoryResponse],
        status_code=status.HTTP_201_CREATED,
    )
    async def create_catalog_category(
        payload: CatalogCategoryCreateRequest,
        session: SessionDep,
        settings: SettingsDep,
        current_user: CurrentUserDep,
    ) -> ApiResponse[AdminCatalogCategoryResponse]:
        """新增目录分类。"""

        data = await CatalogService(session, settings).create_category(payload, current_user)
        return ApiResponse(data=data)

    @admin_router.put(
        "/categories/{category_id}", response_model=ApiResponse[AdminCatalogCategoryResponse]
    )
    async def update_catalog_category(
        category_id: str,
        payload: CatalogCategoryUpdateRequest,
        session: SessionDep,
        settings: SettingsDep,
        current_user: CurrentUserDep,
    ) -> ApiResponse[AdminCatalogCategoryResponse]:
        """编辑或隐藏目录分类。"""

        data = await CatalogService(session, settings).update_category(
            category_id, payload, current_user
        )
        return ApiResponse(data=data)

    @admin_router.post(
        "/projects",
        response_model=ApiResponse[AdminCatalogProjectResponse],
        status_code=status.HTTP_201_CREATED,
    )
    async def create_catalog_project(
        payload: CatalogProjectCreateRequest,
        session: SessionDep,
        settings: SettingsDep,
        current_user: CurrentUserDep,
    ) -> ApiResponse[AdminCatalogProjectResponse]:
        """新增目录项目。"""

        data = await CatalogService(session, settings).create_project(payload, current_user)
        return ApiResponse(data=data)

    @admin_router.put(
        "/projects/{project_id}", response_model=ApiResponse[AdminCatalogProjectResponse]
    )
    async def update_catalog_project(
        project_id: str,
        payload: CatalogProjectUpdateRequest,
        session: SessionDep,
        settings: SettingsDep,
        current_user: CurrentUserDep,
    ) -> ApiResponse[AdminCatalogProjectResponse]:
        """编辑或隐藏目录项目。"""

        data = await CatalogService(session, settings).update_project(
            project_id, payload, current_user
        )
        return ApiResponse(data=data)

    @admin_router.get(
        "/submissions",
        response_model=ApiResponse[list[AdminCatalogSubmissionResponse]],
    )
    async def get_pending_catalog_submissions(
        response: Response,
        session: SessionDep,
        settings: SettingsDep,
        current_user: CurrentUserDep,
    ) -> ApiResponse[list[AdminCatalogSubmissionResponse]]:
        """仅管理员读取待审投稿及封面预览地址。"""

        response.headers["Cache-Control"] = "private, no-store"
        try:
            data = await CatalogSubmissionService(session, settings).list_pending(current_user)
        except CatalogSubmissionError as exc:
            raise _submission_api_error(exc) from exc
        return ApiResponse(data=data)

    @admin_router.get("/submissions/{submission_id}/evidence")
    async def get_catalog_review_evidence(
        submission_id: str,
        response: Response,
        session: SessionDep,
        settings: SettingsDep,
        current_user: CurrentUserDep,
    ) -> ApiResponse[CatalogReviewEvidence]:
        """管理员按需查看单条待审投稿的比对依据，不触发审核、计费或外站请求。"""
        response.headers["Cache-Control"] = "private, no-store"
        try:
            data = await CatalogSubmissionService(session, settings).review_evidence(
                submission_id, current_user
            )
        except CatalogSubmissionError as exc:
            raise _submission_api_error(exc) from exc
        return ApiResponse(data=data)

    @admin_router.get("/submissions/{submission_id}/cover")
    async def get_catalog_submission_cover(
        submission_id: str,
        session: SessionDep,
        settings: SettingsDep,
        current_user: CurrentUserDep,
    ) -> Response:
        """管理员从 API 读取待审封面字节，不暴露未批准的 CDN 地址。"""

        try:
            content = await CatalogSubmissionService(session, settings).get_cover(
                submission_id, current_user
            )
        except CatalogSubmissionError as exc:
            raise _submission_api_error(exc) from exc
        return Response(
            content=content.content,
            media_type=content.upload.media_type,
            headers={"Cache-Control": "private, no-store", "X-Content-Type-Options": "nosniff"},
        )

    @admin_router.post(
        "/submissions/{submission_id}/review",
        response_model=ApiResponse[AdminCatalogSubmissionResponse],
    )
    async def review_catalog_submission(
        submission_id: str,
        payload: CatalogSubmissionReviewRequest,
        response: Response,
        session: SessionDep,
        settings: SettingsDep,
        current_user: CurrentUserDep,
    ) -> ApiResponse[AdminCatalogSubmissionResponse]:
        """管理员审核；通过时创建可见目录项目并公开已压缩封面。"""

        response.headers["Cache-Control"] = "private, no-store"
        try:
            data = await CatalogSubmissionService(session, settings).review_submission(
                submission_id, payload.decision, current_user
            )
        except CatalogSubmissionError as exc:
            raise _submission_api_error(exc) from exc
        return ApiResponse(data=data)

    return router, admin_router


def _submission_api_error(exc: CatalogSubmissionError) -> AppError:
    """将审核服务的内部结果映射为现有通用文案和稳定 HTTP 状态。"""

    status_codes = {
        "invalid": 422,
        "duplicate": 409,
        "conflict": 409,
        "hidden_category": 409,
        "rate_limited": 429,
        "not_found": 404,
        "forbidden": 403,
        "unavailable": 503,
    }
    messages = {
        "not_found": "Resource not found",
        "forbidden": "Permission denied",
        "rate_limited": "Too many requests",
        "unavailable": "保存失败，请稍后重试。",
    }
    return AppError(
        f"catalog_submission_{exc.code}",
        messages.get(exc.code, "Validation failed"),
        status_code=status_codes.get(exc.code, 503),
    )
