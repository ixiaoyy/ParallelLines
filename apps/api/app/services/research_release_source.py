"""只读公开版本。不依赖管理员开关、工作台身份令牌或模型网关。"""

import asyncio
import re
from datetime import UTC, datetime
from typing import Any
from urllib.parse import quote, unquote, urlsplit

import httpx

from app.schemas.workspace_research import repository_key
from app.services.public_json import PublicJsonTooLarge, read_public_json
from app.services.research_subscription_policy import ResearchRelease, UnreadRelease

MAX_RESPONSE_BYTES = 512 * 1024
MAX_READ_SECONDS = 10
_TAG = re.compile(r"[A-Za-z0-9][A-Za-z0-9._+/-]{0,99}")
_DATE = re.compile(r"[0-9]{4}-[0-9]{2}-[0-9]{2}T[0-9]{2}:[0-9]{2}:[0-9]{2}Z")


def release_snapshot(value: ResearchRelease) -> dict[str, Any]:
    """仅保留幂等编号和原文出处，不保存发布正文。"""
    return {
        "release_id": value.release_id,
        "tag": value.tag,
        "published_at": value.published_at.isoformat(),
        "url": value.url,
    }


def restore_release(value: dict[str, Any] | None) -> ResearchRelease | None:
    """还原由公开源解析器验证后保存的版本记录。"""
    if value is None:
        return None
    return ResearchRelease(
        value["release_id"], value["tag"],
        datetime.fromisoformat(value["published_at"]), value["url"],
    )


def parse_public_release(repository: str, data: dict[str, object]) -> ResearchRelease:
    """把同一个公开仓库的有效正式发布变成可比对记录，拒绝外跳转和代填日期。"""
    repository = repository_key(repository)
    release_id = data.get("id")
    tag = data.get("tag_name")
    raw_url = data.get("html_url")
    published = data.get("published_at")
    if (
        type(release_id) is not int
        or not 0 < release_id < 2**63
        or not isinstance(tag, str)
        or not _TAG.fullmatch(tag)
        or any(part in {"", ".", ".."} for part in tag.split("/"))
        or not isinstance(raw_url, str)
        or len(raw_url) > 500
        or not isinstance(published, str)
        or not _DATE.fullmatch(published)
        or data.get("draft") is not False
        or data.get("prerelease") is not False
    ):
        raise ValueError("invalid_release")
    link = urlsplit(raw_url)
    parts = link.path.split("/", 5)
    if (
        link.scheme != "https"
        or link.netloc.lower() != "github.com"
        or link.query
        or link.fragment
        or len(parts) != 6
        or "/".join(parts[1:3]).lower() != repository
        or parts[3:5] != ["releases", "tag"]
        or unquote(parts[5]) != tag
    ):
        raise ValueError("invalid_release_link")
    date = datetime.strptime(published, "%Y-%m-%dT%H:%M:%SZ").replace(tzinfo=UTC)
    return ResearchRelease(
        release_id=release_id,
        tag=tag,
        published_at=date,
        url="https://github.com/" + repository + "/releases/tag/" + quote(tag, safe=""),
    )


async def fetch_latest_public_release(
    repository: str, *, transport: httpx.AsyncBaseTransport | None = None
) -> ResearchRelease | UnreadRelease:
    """一次只读 GET，限定公开 GitHub API；不重试、不跟随、不使用代理或登录态。"""
    repository = repository_key(repository)
    url = "https://api.github.com/repos/" + repository + "/releases/latest"
    try:
        async with asyncio.timeout(MAX_READ_SECONDS):
            async with httpx.AsyncClient(
                timeout=httpx.Timeout(6.0, connect=3.0),
                follow_redirects=False,
                trust_env=False,
                headers={"Accept": "application/vnd.github+json", "Accept-Encoding": "identity"},
                transport=transport,
            ) as client:
                data = await read_public_json(client, url, max_bytes=MAX_RESPONSE_BYTES)
            return parse_public_release(repository, data)
    except httpx.HTTPStatusError as error:
        status = error.response.status_code
        if 300 <= status < 400:
            return UnreadRelease("redirect")
        if status in (404, 410):
            return UnreadRelease("missing")
        if status == 429 or (
            status == 403 and error.response.headers.get("x-ratelimit-remaining") == "0"
        ):
            return UnreadRelease("rate_limited")
        if status in (401, 403):
            return UnreadRelease("restricted")
        return UnreadRelease("unreachable")
    except (TimeoutError, httpx.TimeoutException):
        return UnreadRelease("timed_out")
    except httpx.TransportError:
        return UnreadRelease("unreachable")
    except PublicJsonTooLarge:
        return UnreadRelease("oversize")
    except (ValueError, httpx.DecodingError):
        return UnreadRelease("invalid_release")
