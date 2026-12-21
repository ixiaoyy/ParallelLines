"""管理中心只读采样。仅访问已登记的服务或手选的公开目录项目，不回访候选提交的网址。"""

import asyncio
import json
import re
import time
from typing import get_args
from urllib.parse import parse_qsl, urljoin, urlsplit

import httpx
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.config import Settings
from app.core.exceptions import AppError, ValidationError
from app.models.catalog import CatalogCategory, CatalogProject
from app.schemas.automation_workflows import (
    SelectionEntry,
    Source,
    WorkflowCapabilities,
    WorkflowSource,
)
from app.services import automation_runs, workspace_hot_lists
from app.services.automation_origins import Origin, check_origins
from app.services.community_schedule import CONTENT_QUEUE, CONTENT_TASK

MAX_ROWS = 2000
MAX_BYTES = 2 * 1024 * 1024
NETWORK = {"sites", "toolbox", "project_versions", "game_origins", "project_licenses"}
TOOL_ORIGIN = "https://tools.pingxingxian.space"
SITES = {
    "desk": "https://pingxingxian.space/",
    "games": "https://games.pingxingxian.space/",
    "forum": "https://forum.pingxingxian.space/",
    "tools": TOOL_ORIGIN + "/",
    "chat": "https://chat.pingxingxian.space/",
    "tavern": "https://tavern.pingxingxian.space/",
}
UPSTREAM = {
    "OmniTools": "iib0011/omni-tools",
    "Open WebUI": "open-webui/open-webui",
    "New API": "QuantumNous/new-api",
    "Element Web": "element-hq/element-web",
    "Synapse": "element-hq/synapse",
}
Row = dict[str, str]


def capabilities(settings: Settings) -> WorkflowCapabilities:
    """返回配置可用性，不为显示目录访问来源，不声称站点已通过实际连接检查。"""
    sources = []
    for key in get_args(Source):
        mode = "database"
        reason = None
        if key in NETWORK:
            mode = "network"
            if not settings.admin_automation_network_enabled:
                reason = "network_disabled"
        elif key == "selection":
            mode = "local"
        elif key == "hot_lists":
            mode = "cache"
            if not settings.redis_url:
                reason = "cache_unconfigured"
        sources.append(WorkflowSource(code=key, mode=mode, available=reason is None, reason=reason))
    return WorkflowCapabilities(
        enabled=settings.admin_automation_enabled,
        assistant_enabled=settings.admin_automation_enabled
        and settings.admin_automation_ai_enabled,
        sources=sources,
    )


def check_source(settings: Settings, source: Source) -> None:
    """入队和消费分别复核开关；失效的来源不能隐式改用其他数据。"""
    selected = next(s for s in capabilities(settings).sources if s.code == source)
    if not settings.admin_automation_enabled or not selected.available:
        raise ValidationError("automation_unavailable", "流程或所选数据源尚未启用")


def public_link(url: str) -> str:
    """仅接受可显示的公开链接；站内相对地址保留语义，不收录带用户信息或签名参数的地址。"""
    if not url or len(url) > 2048 or "\\" in url or any(ord(ch) < 33 for ch in url):
        return ""
    if url.startswith("/") and not url.startswith("//"):
        url = urljoin(SITES["games"], url)
    try:
        parsed = urlsplit(url)
        if (
            parsed.scheme not in ("http", "https")
            or not parsed.hostname
            or parsed.username is not None
            or parsed.password is not None
            or parsed.port not in (None, 80, 443)
        ):
            return ""
        params = parse_qsl(parsed.query, keep_blank_values=True, max_num_fields=40)
    except ValueError:
        return ""
    sensitive = ("token", "secret", "sign", "credential", "password", "api_key", "session", "auth")
    if any(any(part in key.lower() for part in sensitive) for key, _ in params):
        return ""
    return url


def selection_rows(selection: list[SelectionEntry]) -> list[Row]:
    """只处理已选批次的公开线索，选片结论不代表站内使用许可。"""
    if not selection:
        raise ValidationError("selection_missing", "请先选取这次要复核的线索")
    rows = []
    for item in selection:
        url = public_link(item.url)
        if not url or url != item.url:
            raise ValidationError("selection_invalid_link", "线索只允许不带登录信息的完整公开链接")
        rows.append(
            {
                "key": url,
                "url": url,
                "title": item.title,
                "category": item.category,
                "state": item.state,
                "permission": "unverified",
            }
        )
    return rows


async def game_rows(db: AsyncSession, source: Source) -> list[Row]:
    """只查目录必要字段。未上传不代表没有正式封面，静态映射由后台共用的前端模块解析。"""
    stmt = (
        select(
            CatalogProject.id,
            CatalogProject.slug,
            CatalogProject.name,
            CatalogCategory.name,
            CatalogProject.destination_url,
            CatalogProject.icon_upload_id,
            CatalogProject.is_visible,
            CatalogCategory.is_visible,
            CatalogProject.destination_kind,
        )
        .join(CatalogCategory, CatalogProject.category_id == CatalogCategory.id)
        .order_by(CatalogProject.id.asc())
        .limit(MAX_ROWS + 1)
    )
    rows = []
    for (
        ident,
        slug,
        title,
        category,
        destination,
        upload,
        visible,
        active,
        kind,
    ) in await db.execute(stmt):
        item = {"key": ident, "slug": slug, "title": title, "category": category}
        if source == "covers":
            item.update(upload_id=upload or "", state="uploaded" if upload else "manifest")
        else:
            link = public_link(destination)
            item.update(url=link, kind=kind, state="visible" if visible and active else "hidden")
            if not link:
                item["state"] = "check_link"
        rows.append(item)
    return rows


async def community_rows(db: AsyncSession) -> list[Row]:
    """只观察最近 100 次内容任务的实际回执；不恢复历史栏目、不调用发布器。"""
    result = await automation_runs.list_runs(
        db,
        queue=CONTENT_QUEUE,
        task=CONTENT_TASK,
        status=None,
        before=None,
        limit=100,
    )
    return [
        {
            "key": run.id,
            "title": run.channel or run.task,
            "state": run.status,
            "category": run.outcome or "",
            "topic_id": run.topic_id or "",
        }
        for run in result.items
    ]


async def cached_rows(settings: Settings) -> list[Row]:
    """仅从现有 Redis 快照读热榜；不刷新上游，不将未知的缓存或连接问题计作零条采集。"""
    rows = []
    for code, spec in workspace_hot_lists.HOT_SOURCES.items():
        snapshot = await workspace_hot_lists._read_redis_snapshot(settings, code)
        row = {"key": code, "title": spec.label, "state": "unavailable"}
        if snapshot:
            stamp, data = snapshot
            row.update(
                state="fresh"
                if time.time() - stamp < workspace_hot_lists.FRESH_TTL_SECONDS
                else "stale",
                count=str(len(data.items)),
                updated_at=data.updated_at.isoformat(),
            )
        rows.append(row)
    return rows


async def _json(client: httpx.AsyncClient, url: str) -> dict:
    """只读固定来源的 JSON；流式限制解压后的实际体积，不能把部分响应伪装成空清单。"""
    data = bytearray()
    async with client.stream("GET", url) as response:
        response.raise_for_status()
        async for chunk in response.aiter_bytes():
            if len(data) + len(chunk) > MAX_BYTES:
                raise ValueError("source_too_large")
            data.extend(chunk)
    value = json.loads(data)
    if not isinstance(value, dict):
        raise ValueError("invalid_document")
    return value


async def project_license(client: httpx.AsyncClient, name: str, repository: str) -> Row:
    """核对登记仓库默认分支的许可文件。只保留可比对的元数据，不存正文或信任上游跳转。"""
    page = "https://github.com/" + repository
    row = {"key": repository, "title": name, "url": page}
    try:
        document = await _json(client, "https://api.github.com/repos/" + repository + "/license")
    except httpx.HTTPStatusError as exc:
        # 404 仅说明本次未取得许可文件；拒绝、限流或服务异常不应覆盖上次复核基线。
        if exc.response.status_code == 404:
            return {**row, "state": "license_missing"}
        if exc.response.status_code in (403, 429):
            raise AppError(
                "license_request_denied", "上游拒绝请求或已限流，请稍后再试", status_code=502
            ) from exc
        raise
    path = document.get("path")
    revision = document.get("sha")
    if (
        not isinstance(path, str)
        or not path.isprintable()
        or not 1 <= len(path) <= 256
        or not isinstance(revision, str)
        or not re.fullmatch(r"[0-9a-f]{40}(?:[0-9a-f]{24})?", revision)
    ):
        raise ValueError("invalid_license_document")
    row.update(state="license_unrecognized", license_file=path, file_revision=revision)
    info = document.get("license")
    if info is not None and not isinstance(info, dict):
        raise ValueError("invalid_license_metadata")
    identifier = (info or {}).get("spdx_id")
    if identifier not in (None, "", "NOASSERTION", "NONE"):
        if not isinstance(identifier, str) or not re.fullmatch(
            r"[A-Za-z0-9.+-]{1,128}", identifier
        ):
            raise ValueError("invalid_spdx_identifier")
        row.update(state="license_identified", spdx=identifier)
    # 仅提供同仓库文件的人工核对入口，不跟随响应中的下载链接。
    link = document.get("html_url")
    if isinstance(link, str) and link.startswith(page + "/blob/") and public_link(link):
        row["url"] = link
    return row


async def external_rows(source: Source) -> list[Row]:
    """按登记站点读取公开摘要；不接受客户端自传主机、Cookie 或授权头，禁止跟随重定向。"""
    rows: list[Row] = []
    async with httpx.AsyncClient(
        timeout=httpx.Timeout(6.0, connect=3.0),
        follow_redirects=False,
        trust_env=False,
        headers={"User-Agent": "ParallelLines-Admin/1.0"},
    ) as client:
        if source == "toolbox":
            payload = await _json(client, TOOL_ORIGIN + "/search-index.json")
            entries = payload.get("tools")
            if payload.get("version") != 1 or not isinstance(entries, list) or not entries:
                raise ValueError("invalid_toolbox")
            for entry in entries:
                if not isinstance(entry, dict) or not isinstance(entry.get("url"), str):
                    raise ValueError("invalid_tool")
                title = entry.get("title")
                url = public_link(urljoin(TOOL_ORIGIN, entry["url"]))
                if (
                    not isinstance(title, str)
                    or not title.strip()
                    or len(title) > 250
                    or not url
                    or len(url) > 512
                ):
                    raise ValueError("invalid_tool")
                rows.append(
                    {
                        "key": url,
                        "title": title,
                        "url": url,
                        "category": "builtin"
                        if urlsplit(url).hostname == "tools.pingxingxian.space"
                        else "external",
                    }
                )
        elif source == "sites":
            for name, url in SITES.items():
                try:
                    response = await client.head(url)
                    status = str(response.status_code)
                except httpx.TransportError:
                    # 单站不可达是巡检结果，不据此删除站点或将其余各站判为不可用。
                    status = "unreachable"
                rows.append({"key": name, "title": name, "url": url, "state": status})
        elif source == "project_licenses":
            # 独立于版本任务；旧计划不会增加上游请求，也不会改变版本候选的字段。
            for name, repository in UPSTREAM.items():
                rows.append(await project_license(client, name, repository))
        elif source == "project_versions":
            for name, repository in UPSTREAM.items():
                payload = await _json(
                    client, "https://api.github.com/repos/" + repository + "/releases/latest"
                )
                tag = payload.get("tag_name")
                if not isinstance(tag, str) or not tag.strip() or len(tag) > 128:
                    raise ValueError("invalid_release")
                rows.append(
                    {
                        "key": repository,
                        "title": name,
                        "version": tag,
                        "url": "https://github.com/" + repository + "/releases/latest",
                    }
                )
        else:
            raise ValueError("unknown_source")
    return rows


async def collect(
    db: AsyncSession,
    settings: Settings,
    source: Source,
    selection: list[SelectionEntry],
    *,
    origins: list[Origin] | None = None,
) -> list[Row]:
    """执行一次有界采样。外部调用总限时 25 秒，数据过多明确停止，不取前半批冒充成功。"""
    check_source(settings, source)
    if selection and source != "selection":
        raise ValidationError("selection_not_allowed", "当前来源不接受本地线索")
    if source == "selection":
        return selection_rows(selection)
    if source in ("games", "covers"):
        rows = await game_rows(db, source)
    elif source == "community":
        rows = await community_rows(db)
    else:
        try:
            async with asyncio.timeout(25):
                if source == "hot_lists":
                    rows = await cached_rows(settings)
                elif source == "game_origins":
                    if not origins:
                        raise ValidationError("origin_selection_required", "请先选择巡检项目")
                    rows = await check_origins(origins)
                else:
                    rows = await external_rows(source)
        except (TimeoutError, httpx.HTTPError, ValueError) as exc:
            raise AppError(
                "automation_source_failed",
                "来源读取失败，请检查来源状态或数据格式",
                status_code=502,
            ) from exc
    if len(rows) > MAX_ROWS:
        raise ValidationError("automation_source_too_large", "单次来源超过 2000 条，本次未创建候选")
    return rows
