"""扩展云翻译入口：本机联调与主站正式入口分开控制。"""

import asyncio
import re
from collections.abc import AsyncIterator
from typing import Annotated
from urllib.parse import urlsplit

import httpx
from fastapi import APIRouter, Depends, HTTPException, Request, Response
from pydantic import ValidationError
from redis.exceptions import RedisError
from sqlalchemy.exc import SQLAlchemyError

from app.api.v1.dependencies import FunctionSessionDep, OptionalTokenDep, SettingsDep
from app.services.ai_gateway import read_json_body
from app.services.cloud_translate import (
    LIBRETRANSLATE_DOCKER_URL,
    TEXT_LIMIT_BYTES,
    CloudTranslateInput,
    CloudTranslateOutput,
    Engine,
    configured_engines,
    translate_cloud,
    uses_project_translation_key,
)
from app.services.cloud_translate_limits import (
    allow_cloud_translation_source,
    reserve_daily_translation,
)
from app.services.ext_translate_auth import verify_ext_translate_claims

router = APIRouter(prefix="/cloud-translate", include_in_schema=False)
_LOOPBACK = {"127.0.0.1", "::1", "localhost"}
_EXT_ORIGIN = re.compile(r"chrome-extension://[a-p]{32}")


def require_cloud_translate(request: Request, settings: SettingsDep) -> None:
    """正式仅走主站 HTTPS；仍拒绝普通网页跨源，来源头不作为登录凭据。"""
    origin = request.headers.get("origin")
    if origin is not None and not _EXT_ORIGIN.fullmatch(origin):
        raise HTTPException(status_code=404)

    if (
        settings.environment in {"local", "test"}
        and settings.cloud_translate_local_enabled
        and request.client and request.client.host in _LOOPBACK
        and request.url.hostname in _LOOPBACK
    ):
        return
    if settings.environment == "production" and settings.cloud_translate_server_enabled:
        try:
            public = urlsplit(settings.public_site_url or "")
        except ValueError:
            raise HTTPException(status_code=404) from None
        tls = request.url.scheme == "https" or request.headers.get("x-forwarded-proto") == "https"
        if (
            public.scheme == "https" and public.hostname
            and public.hostname == request.url.hostname and tls
        ):
            return
    raise HTTPException(status_code=404)


async def cloud_client() -> AsyncIterator[httpx.AsyncClient]:
    """使用固定超时，不跟随重定向，凭据只发给选定的服务主机。"""
    async with httpx.AsyncClient(
        timeout=httpx.Timeout(8, connect=3), follow_redirects=False,
        # 内网请求直接使用默认传输，禁止把原文和 Key 送往环境代理。
        mounts={LIBRETRANSLATE_DOCKER_URL: None},
    ) as client:
        yield client


def _enabled_engines(settings: SettingsDep) -> list[Engine]:
    configured = configured_engines(settings)
    if settings.environment != "production":
        return configured
    return [engine for engine in configured if engine in settings.cloud_translate_daily_limits]


@router.get("/providers", dependencies=[Depends(require_cloud_translate)])
async def cloud_providers(settings: SettingsDep, response: Response) -> list[Engine]:
    response.headers["Cache-Control"] = "no-store"
    return _enabled_engines(settings)


@router.post(
    "", dependencies=[Depends(require_cloud_translate)], response_model=CloudTranslateOutput
)
async def cloud_translate(
    request: Request,
    response: Response,
    settings: SettingsDep,
    session: FunctionSessionDep,
    token: OptionalTokenDep,
    client: Annotated[httpx.AsyncClient, Depends(cloud_client)],
) -> CloudTranslateOutput:
    """接受一次已确认的选区；失败不回传原文或上游诊断，不自动重发。"""
    if request.headers.get("content-type", "").partition(";")[0].strip() != "application/json":
        raise HTTPException(status_code=415)
    body = await read_json_body(request, 24 * 1024)
    try:
        data = CloudTranslateInput.model_validate_json(body)
        text_bytes = len(data.text.encode("utf-8"))
    except (ValidationError, UnicodeEncodeError):
        raise HTTPException(status_code=422) from None
    if (
        not data.text.strip()
        or data.source_lang == data.target_lang
        or (data.engine == "rapidapi" and data.source_lang == "auto")
    ):
        raise HTTPException(status_code=422)
    # 百度通用版按 UTF-8 字节，其余厂商按字符；预扣前拒绝超限请求，不拆分、不截断。
    if (
        text_bytes > TEXT_LIMIT_BYTES
        or (data.engine == "baidu" and text_bytes > 6000)
        or (data.engine in {"aliyun", "youdao"} and len(data.text) > 5000)
    ):
        raise HTTPException(status_code=413)
    if data.engine not in _enabled_engines(settings):
        raise HTTPException(status_code=503)
    # 普通免密引擎不需要账号；项目 Key 只允许现有扩展授权的登录人请求。
    requires_login = uses_project_translation_key(data.engine)
    if requires_login and token is None:
        raise HTTPException(status_code=401, headers={"WWW-Authenticate": "Bearer"})
    # 自建实例只加载中英模型；不支持的语种在日额度预扣前拒绝。
    if (
        data.engine == "libretranslate"
        and settings.cloud_translate_libretranslate_url == LIBRETRANSLATE_DOCKER_URL
        and (data.source_lang not in {"auto", "en", "zh-CN"} or data.target_lang not in {"en", "zh-CN"})
    ):
        raise HTTPException(status_code=422)
    try:
        if settings.environment == "production":
            # 先限频再打开数据库事务。真实来源由主站 Nginx 覆盖；公网不可直连应用端口。
            if not await allow_cloud_translation_source(settings, request):
                raise HTTPException(status_code=429)
        if requires_login and token is not None:
            await verify_ext_translate_claims(session, settings, token)
        if settings.environment == "production":
            # 在外部调用前提交日计数，即使之后超时也不自动重发或退回用量。
            async with asyncio.timeout(4):
                reserved = await reserve_daily_translation(
                    session, data.engine, settings.cloud_translate_daily_limits[data.engine],
                    text_bytes,
                )
            if not reserved:
                raise HTTPException(status_code=429)
    except (TimeoutError, RedisError, SQLAlchemyError, ValueError):
        raise HTTPException(status_code=503) from None
    # 不持有登录或限额数据库连接等待厂商。
    await session.close()
    try:
        result = await translate_cloud(client, settings, data)
    except (
        TimeoutError, httpx.HTTPError, ValueError, TypeError, KeyError, IndexError, AttributeError
    ):
        # 不透传厂商报错正文，其中可能含原文、凭据或服务细节。
        raise HTTPException(status_code=502) from None
    response.headers["Cache-Control"] = "no-store"
    return result
