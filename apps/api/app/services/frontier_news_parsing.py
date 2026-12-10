"""Parsers and normalization for frontier news source payloads."""

from __future__ import annotations

import html
import json
import re
import urllib.parse
import xml.etree.ElementTree as ET
from datetime import datetime
from email.utils import parsedate_to_datetime
from typing import Any

from app.db.base import utcnow


def _local_name(tag: str) -> str:
    """Return an XML tag's local name without namespace braces."""

    return tag.rsplit("}", 1)[-1] if "}" in tag else tag


def _child_text(node: ET.Element, name: str) -> str:
    """Find the first direct child with matching local name and return its text."""

    for child in node:
        if _local_name(child.tag) == name:
            return child.text or ""
    return ""


def _entry_link(node: ET.Element) -> str:
    """Extract a link from RSS text nodes or Atom link href attributes."""

    text_link = _clean_text(_child_text(node, "link"))
    if text_link:
        return text_link
    for child in node:
        if _local_name(child.tag) == "link" and child.attrib.get("href"):
            return child.attrib["href"]
    return ""


def _entry_image_url(node: ET.Element) -> str | None:
    """Extract an image URL from common RSS/Atom media, enclosure, or image children."""

    for child in node:
        name = _local_name(child.tag)
        attributes = child.attrib
        if name in {"thumbnail", "image"}:
            raw_url = (
                attributes.get("url")
                or attributes.get("href")
                or attributes.get("src")
                or child.text
            )
            image_url = _safe_image_url(
                raw_url
            )
            if image_url:
                return image_url
        if name in {"content", "enclosure"}:
            media_type = str(attributes.get("type") or "").lower()
            medium = str(attributes.get("medium") or "").lower()
            if media_type.startswith("image/") or medium == "image":
                image_url = _safe_image_url(
                    attributes.get("url") or attributes.get("href") or attributes.get("src")
                )
                if image_url:
                    return image_url
    return None


def _html_attr(tag: str, attr: str) -> str:
    """Return one HTML tag attribute value with entity decoding and no DOM dependency."""

    match = re.search(
        rf"\b{re.escape(attr)}\s*=\s*(['\"])(.*?)\1",
        tag,
        flags=re.IGNORECASE | re.DOTALL,
    )
    return html.unescape(match.group(2).strip()) if match else ""


def _html_meta_raw_content(page_html: str, names: tuple[str, ...]) -> str:
    """Extract a meta content value for any requested property/name key."""

    wanted = {name.lower() for name in names}
    for tag in re.findall(r"<meta\b[^>]*>", page_html, flags=re.IGNORECASE | re.DOTALL):
        key = (_html_attr(tag, "property") or _html_attr(tag, "name")).lower()
        if key in wanted:
            return _html_attr(tag, "content")
    if "title" in wanted:
        match = re.search(
            r"<title\b[^>]*>(.*?)</title>",
            page_html,
            flags=re.IGNORECASE | re.DOTALL,
        )
        if match:
            return html.unescape(match.group(1).strip())
    return ""


def _html_meta_content(page_html: str, names: tuple[str, ...]) -> str:
    """Extract and clean a human-readable meta content value from an HTML page."""

    return _clean_text(_html_meta_raw_content(page_html, names))


def _html_heading(page_html: str) -> str:
    """Extract the first heading text as a fallback when metadata is missing."""

    match = re.search(
        r"<h1\b[^>]*>(.*?)</h1>",
        page_html,
        flags=re.IGNORECASE | re.DOTALL,
    )
    return _clean_text(match.group(1)) if match else ""


def _html_first_date(page_html: str) -> str:
    """Find the first readable publication date in metadata, time tags, or visible text."""

    for key in ("datetime", "content"):
        for tag in re.findall(
            r"<(?:time|meta)\b[^>]*>",
            page_html,
            flags=re.IGNORECASE | re.DOTALL,
        ):
            value = _html_attr(tag, key)
            if _parse_datetime(value):
                return value
    cleaned = _clean_text(page_html)
    match = re.search(
        r"\b(?:Jan|Feb|Mar|Apr|May|Jun|Jul|Aug|Sep|Sept|Oct|Nov|Dec)"
        r"\.?\s+\d{1,2},\s+20\d{2}\b",
        cleaned,
        flags=re.IGNORECASE,
    )
    if match:
        return match.group(0)
    numeric_match = re.search(
        r"\b20\d{2}(?:[-/.]\d{1,2}[-/.]\d{1,2}|年\d{1,2}月\d{1,2}日)"
        r"(?:\s+\d{1,2}:\d{2}(?::\d{2})?)?\b",
        cleaned,
    )
    return numeric_match.group(0) if numeric_match else ""


def _extract_xai_news_urls(page_html: str, base_url: str) -> list[str]:
    """Extract stable xAI announcement URLs from the public news index HTML."""

    normalized = page_html.replace("\\/", "/").replace("\\u002F", "/")
    urls: list[str] = []
    seen: set[str] = set()
    for match in re.finditer(
        r"(?:href\s*=\s*['\"]|['\"])(/news/[a-z0-9][a-z0-9-]*)(?:['\"?#])",
        normalized,
        flags=re.IGNORECASE,
    ):
        url = urllib.parse.urljoin(base_url, match.group(1))
        canonical = _canonicalize_url(url)
        if canonical not in seen:
            seen.add(canonical)
            urls.append(url)
    return urls


def _extract_arena_leaderboard_rows(
    page_html: str,
    source_url: str,
    limit: int,
) -> list[dict[str, str]]:
    """Extract ranked model rows from Arena.ai leaderboard HTML."""

    rows: list[dict[str, str]] = []
    seen_titles: set[str] = set()
    rank = 1
    for match in re.finditer(r"<a\b[^>]*>", page_html, flags=re.IGNORECASE | re.DOTALL):
        tag = match.group(0)
        title = _clean_text(_html_attr(tag, "title"))
        if not title or title in seen_titles:
            continue
        href = _html_attr(tag, "href")
        if not href or "leaderboard" in title.lower():
            continue
        lookahead = _clean_text(page_html[match.end() : match.end() + 4000])
        score_area = lookahead
        license_match = re.search(r"\b(?:Proprietary|Open Source)\b(.*)", lookahead)
        if license_match:
            score_area = license_match.group(1)
        score_match = re.search(
            r"\b(\d{3,4})(?:\s*(±|\+/-|&plusmn;)\s*(\d{1,2}))?",
            score_area,
        )
        provider_match = re.search(
            r"\b([A-Za-z][A-Za-z0-9 ._\-]{1,40})\s*·\s*(?:Proprietary|Open Source)\b",
            lookahead,
        )
        provider = _clean_text(provider_match.group(1)) if provider_match else ""
        if provider.lower().startswith(title.lower()):
            provider = provider[len(title) :].strip()
        if score_match and score_match.group(2) and score_match.group(3):
            score = f"{score_match.group(1)}{score_match.group(2)}{score_match.group(3)}"
        else:
            score = score_match.group(1) if score_match else ""
        rows.append(
            {
                "rank": str(rank),
                "title": title,
                "url": urllib.parse.urljoin(source_url, href),
                "score": score,
                "provider": provider,
            }
        )
        seen_titles.add(title)
        rank += 1
        if len(rows) >= limit:
            break
    return rows


def _extract_news_html_index_urls(
    page_html: str,
    base_url: str,
    *,
    limit: int,
    allowed_hosts: list[str],
    link_contains: list[str],
) -> list[str]:
    """Extract article URLs from a restricted HTML news index."""

    normalized = page_html.replace("\\/", "/").replace("\\u002F", "/")
    allowed = {host.lower() for host in allowed_hosts}
    urls: list[str] = []
    seen: set[str] = set()
    for match in re.finditer(
        r"<a\b[^>]*\bhref\s*=\s*(['\"])(.*?)\1[^>]*>",
        normalized,
        flags=re.IGNORECASE | re.DOTALL,
    ):
        href = html.unescape(match.group(2).strip())
        if not href or href.startswith(("javascript:", "mailto:", "tel:", "#")):
            continue
        url = urllib.parse.urljoin(base_url, href)
        parsed = urllib.parse.urlsplit(url)
        if parsed.scheme not in {"http", "https"} or not parsed.netloc:
            continue
        host = parsed.netloc.lower()
        if allowed and host not in allowed:
            continue
        if link_contains and not any(fragment in url for fragment in link_contains):
            continue
        canonical = _canonicalize_url(url)
        if canonical in seen:
            continue
        seen.add(canonical)
        urls.append(url)
        if len(urls) >= limit:
            break
    return urls


def _strip_news_site_suffix(title: str) -> str:
    """Remove common media-site suffixes while preserving the article title."""

    cleaned = _clean_text(title)
    return re.sub(
        r"\s*[_\-|｜]\s*(?:东方财富网|财闻网|财闻|Eastmoney|East Money)\s*$",
        "",
        cleaned,
        flags=re.IGNORECASE,
    ).strip()


def _html_first_paragraph(page_html: str) -> str:
    """Extract the first useful visible paragraph when article metadata is sparse."""

    for tag in ("p", "h2", "h3"):
        for match in re.finditer(
            rf"<{tag}\b[^>]*>(.*?)</{tag}>",
            page_html,
            flags=re.IGNORECASE | re.DOTALL,
        ):
            text = _clean_text(match.group(1))
            if len(text) >= 20 and not _looks_like_navigation_text(text):
                return text
    return ""


def _looks_like_navigation_text(value: str) -> bool:
    """Return true for boilerplate fragments that should not become news summaries."""

    lowered = value.lower()
    return any(
        marker in lowered
        for marker in (
            "copyright",
            "免责声明",
            "扫码",
            "登录",
            "注册",
            "首页",
            "刷新",
            "行情中心",
        )
    )


def _html_image_url(value: str | None) -> str | None:
    """Extract the first safe image source from an HTML summary string."""

    if not value:
        return None
    match = re.search(r"<img\b[^>]*\bsrc=['\"]([^'\"]+)['\"]", value, flags=re.IGNORECASE)
    return _safe_image_url(match.group(1)) if match else None


def _url_uses_host(url: str, allowed_hosts: tuple[str, ...]) -> bool:
    """Return whether a URL uses an allowed host or one of its subdomains."""

    hostname = (urllib.parse.urlsplit(url).hostname or "").lower().rstrip(".")
    return any(
        hostname == allowed_host or hostname.endswith(f".{allowed_host}")
        for allowed_host in allowed_hosts
    )


def _safe_image_url(value: object) -> str | None:
    """Validate an upstream image URL before putting it into generated Markdown."""

    url = str(value or "").strip()
    if not url.startswith(("http://", "https://")):
        return None
    parsed = urllib.parse.urlsplit(url)
    if not parsed.netloc:
        return None
    return urllib.parse.urlunsplit(
        (
            parsed.scheme.lower(),
            parsed.netloc.lower(),
            parsed.path,
            parsed.query,
            "",
        )
    )


def _first_image_candidate(
    payload: dict[str, object],
    *,
    keys: tuple[str, ...] = ("image_url", "image", "thumbnail", "thumbnail_url", "url", "href"),
) -> str:
    """Find a safe image URL in a shallow payload dictionary or nested attributes block."""

    for key in keys:
        value = payload.get(key)
        if isinstance(value, str):
            image_url = _safe_image_url(value)
            if image_url:
                return image_url
        if isinstance(value, dict):
            nested = _first_image_candidate(value)
            if nested:
                return nested
    attributes = payload.get("attributes")
    if isinstance(attributes, dict):
        nested = _first_image_candidate(attributes)
        if nested:
            return nested
    return ""


def _element_to_dict(node: ET.Element) -> dict[str, object]:
    """Convert shallow XML children into a serializable diagnostic payload."""

    payload: dict[str, object] = {}
    for child in node:
        name = _local_name(child.tag)
        if child.attrib:
            payload[name] = {"text": child.text or "", "attributes": dict(child.attrib)}
        elif child.text:
            payload[name] = child.text
    return payload


def _safe_payload(value: Any) -> dict[str, object]:
    """Truncate arbitrary upstream payload data before storing it in JSON columns."""

    try:
        encoded = json.dumps(value, ensure_ascii=False, default=str)
    except TypeError:
        encoded = json.dumps(str(value), ensure_ascii=False)
    truncated = encoded[:8000]
    try:
        decoded = json.loads(truncated)
    except json.JSONDecodeError:
        return {"raw": truncated}
    return decoded if isinstance(decoded, dict) else {"items": decoded}


def _clean_text(value: str | None) -> str:
    """Normalize whitespace, strip HTML tags, and decode HTML entities."""

    if not value:
        return ""
    decoded = html.unescape(value)
    without_tags = re.sub(r"<[^>]+>", " ", decoded)
    return re.sub(r"\s+", " ", without_tags).strip()


def _canonicalize_url(url: str) -> str:
    """Normalize URL fragments and noisy tracking query parameters for deduplication."""

    parsed = urllib.parse.urlsplit(url.strip())
    query_items = [
        (key, value)
        for key, value in urllib.parse.parse_qsl(parsed.query, keep_blank_values=True)
        if not key.lower().startswith("utm_") and key.lower() not in {"ref", "fbclid", "gclid"}
    ]
    query = urllib.parse.urlencode(sorted(query_items), doseq=True)
    return urllib.parse.urlunsplit(
        (
            parsed.scheme.lower() or "https",
            parsed.netloc.lower(),
            parsed.path or "/",
            query,
            "",
        )
    )


def _parse_datetime(value: str | None) -> datetime | None:
    """Parse common RSS, Atom, and JSON datetime strings into aware datetimes."""

    if not value:
        return None
    text = value.strip()
    cjk_match = re.search(
        r"(20\d{2})[年/-](\d{1,2})[月/-](\d{1,2})日?"
        r"(?:\s+(\d{1,2}):(\d{2})(?::(\d{2}))?)?",
        text,
    )
    if cjk_match:
        try:
            return datetime(
                int(cjk_match.group(1)),
                int(cjk_match.group(2)),
                int(cjk_match.group(3)),
                int(cjk_match.group(4) or 0),
                int(cjk_match.group(5) or 0),
                int(cjk_match.group(6) or 0),
                tzinfo=utcnow().tzinfo,
            )
        except ValueError:
            pass
    try:
        return datetime.fromisoformat(text.replace("Z", "+00:00"))
    except ValueError:
        pass
    try:
        parsed = parsedate_to_datetime(text)
        return parsed if parsed.tzinfo else parsed.replace(tzinfo=utcnow().tzinfo)
    except (TypeError, ValueError):
        return None
