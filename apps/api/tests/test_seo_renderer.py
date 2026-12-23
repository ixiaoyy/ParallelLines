from __future__ import annotations

import json
import re
from datetime import UTC, datetime
from types import SimpleNamespace
from typing import cast

import pytest
from pydantic import ValidationError
from sqlalchemy.dialects import mysql
from sqlalchemy.ext.asyncio import AsyncSession
from starlette.requests import Request

from app.api.seo import base_url, robots_txt
from app.core.config import Settings
from app.core.exceptions import AppError
from app.models.user import User
from app.schemas.seo import SeoMetaResponse, SitemapUrl
from app.services.seo import (
    SeoPageDocument,
    SeoPageLink,
    SeoService,
    SeoSiteIdentity,
    site_alternate_names,
    site_brand_name,
    truncate_text,
)
from app.services.seo_renderer import (
    SEO_BODY_MARKER,
    SEO_HEAD_END_MARKER,
    SEO_HEAD_START_MARKER,
    SEO_PAGE_STRUCTURED_DATA_ID,
    render_link_section,
    render_seo_document,
    validate_app_shell,
)


def app_shell() -> str:
    return (
        "<!doctype html><html><head>"
        '<meta name="applicable-device" content="pc,mobile">'
        f"{SEO_HEAD_START_MARKER}<title>default</title>{SEO_HEAD_END_MARKER}"
        "<link rel=\"stylesheet\" href=\"/assets/app.hash.css\"></head>"
        f"<body><div id=\"app\">{SEO_BODY_MARKER}</div>"
        "<script src=\"/assets/app.hash.js\"></script></body></html>"
    )


def page_document(*, robots: str = "index,follow") -> SeoPageDocument:
    meta = SeoMetaResponse(
        title='标题 </title><script>alert("x")</script>',
        description='描述 "><script>alert(1)</script>',
        canonical_url="https://pingxingxian.space/topics/1/topic",
        robots=robots,
        og_type="article",
        og_title="公开主题",
        og_description="公开描述",
        og_url="https://pingxingxian.space/topics/1/topic",
    )
    return SeoPageDocument(
        kind="topic",
        status_code=200,
        site=SeoSiteIdentity(
            title="平行线",
            tagline="让答案可追溯",
            logo_url="/logo-lines-mark.png",
        ),
        meta=meta,
        heading="公开 <主题>",
        intro="公开简介",
        links=(
            SeoPageLink(
                path='/b/public\" onclick=\"alert(1)',
                label="公开 & 版块",
                description="可见内容",
            ),
        ),
        page_structured_data={
            "@context": "https://schema.org",
            "@type": "DiscussionForumPosting",
            "headline": "中文主题",
            "text": "</script><script>alert('json')</script> & 正文",
        },
    )


def test_renderer_preserves_vite_assets_and_escapes_dynamic_html() -> None:
    rendered = render_seo_document(app_shell(), page_document())

    assert "/assets/app.hash.css" in rendered
    assert "/assets/app.hash.js" in rendered
    assert "<title>标题 &lt;/title&gt;&lt;script&gt;" in rendered
    assert "<h1>公开 &lt;主题&gt;</h1>" in rendered
    assert 'onclick="alert(1)' not in rendered
    assert "公开 &amp; 版块" in rendered
    assert rendered.count('rel="canonical"') == 1
    assert rendered.count('name="applicable-device" content="pc,mobile"') == 1
    assert '<meta property="og:site_name" content="平行线 ParallelLines" />' in rendered


def test_catalog_fallback_keeps_external_and_internal_links_distinct() -> None:
    rendered = "\n".join(
        render_link_section(
            (
                SeoPageLink(path="https://example.com/?a=1&b=2", label="站外游戏"),
                SeoPageLink(path="/play/generals-soldiers", label="站内游戏"),
            )
        )
    )

    assert (
        'href="https://example.com/?a=1&amp;b=2" target="_blank" rel="noopener noreferrer"'
        in rendered
    )
    assert 'href="/play/generals-soldiers">站内游戏</a>' in rendered


def test_site_schema_uses_unique_bilingual_name_and_legitimate_aliases() -> None:
    service = SeoService(cast(AsyncSession, object()))
    identity = SeoSiteIdentity(
        title="平行线",
        tagline="让答案可追溯",
        logo_url="/logo-lines-mark.png",
    )

    assert site_brand_name(identity.title) == "平行线 ParallelLines"
    assert site_brand_name("平行线 ParallelLines") == "平行线 ParallelLines"
    assert site_alternate_names(identity.title, "https://pingxingxian.space") == [
        "平行线",
        "ParallelLines",
        "pingxingxian",
        "pingxingxian.space",
    ]

    schema = service._site_structured_data(  # noqa: SLF001
        identity,
        "https://pingxingxian.space",
    )
    graph = cast(list[dict[str, object]], schema["@graph"])
    for entity in graph:
        assert entity["name"] == "平行线 ParallelLines"
        assert entity["alternateName"] == [
            "平行线",
            "ParallelLines",
            "pingxingxian",
            "pingxingxian.space",
        ]


@pytest.mark.parametrize("title", ["", "平行线 ParallelLines", "平行线 parallellines"])
def test_brand_aliases_preserve_custom_names_and_case_insensitive_deduplication(title: str) -> None:
    aliases = site_alternate_names(title, "https://PINGXINGXIAN.space")
    assert "平行线" in aliases
    assert "pingxingxian" in aliases
    assert "pingxingxian.space" in aliases
    assert len({alias.casefold() for alias in aliases}) == len(aliases)
    assert site_brand_name(title).casefold() not in {alias.casefold() for alias in aliases}
    assert site_brand_name(title).casefold().count("parallellines") == 1


def test_empty_page_copy_uses_general_site_description_without_changing_existing_text() -> None:
    assert truncate_text(" \n ", 180) == "发现游戏、实用工具与创意内容。"
    assert truncate_text("公开简介", 180) == "公开简介"


def test_renderer_escapes_optional_baidu_site_verification() -> None:
    rendered = render_seo_document(
        app_shell(),
        page_document(),
        baidu_site_verification='codeva-token"><script>alert(1)</script>',
    )

    assert rendered.count('name="baidu-site-verification"') == 1
    assert (
        'content="codeva-token&quot;&gt;&lt;script&gt;alert(1)&lt;/script&gt;"'
        in rendered
    )
    assert "<script>alert(1)</script>" not in rendered


def test_renderer_omits_baidu_site_verification_without_configuration() -> None:
    rendered = render_seo_document(app_shell(), page_document())

    assert 'name="baidu-site-verification"' not in rendered


def test_renderer_keeps_json_ld_parseable_and_script_safe() -> None:
    rendered = render_seo_document(app_shell(), page_document())
    pattern = re.compile(
        rf'<script id="{SEO_PAGE_STRUCTURED_DATA_ID}" type="application/ld\+json">(.*?)</script>'
    )
    match = pattern.search(rendered)

    assert match is not None
    payload = match.group(1)
    assert "</script>" not in payload.lower()
    assert "\\u003c/script\\u003e" in payload.lower()
    parsed = json.loads(payload)
    assert parsed["headline"] == "中文主题"
    assert parsed["text"].startswith("</script>")


@pytest.mark.parametrize(
    "broken_shell",
    [
        "<html><head></head><body></body></html>",
        app_shell().replace(SEO_BODY_MARKER, SEO_BODY_MARKER * 2),
        app_shell().replace(SEO_HEAD_START_MARKER, "").replace(
            SEO_HEAD_END_MARKER,
            f"{SEO_HEAD_END_MARKER}{SEO_HEAD_START_MARKER}",
        ),
    ],
)
def test_shell_marker_mismatch_is_a_typed_503(broken_shell: str) -> None:
    with pytest.raises(AppError) as error:
        validate_app_shell(broken_shell)

    assert error.value.code == "seo_shell_marker_mismatch"
    assert error.value.status_code == 503


def test_sitemap_serialization_omits_ignored_priority_and_change_frequency() -> None:
    service = SeoService(cast(AsyncSession, object()))
    xml = service.build_sitemap_xml(
        [
            SitemapUrl(
                loc="https://pingxingxian.space/topics/1/topic?a=1&b=2",
                lastmod=datetime(2026, 8, 6, 12, 30, tzinfo=UTC),
            )
        ]
    )

    assert "<changefreq>" not in xml
    assert "<priority>" not in xml
    assert "2026-08-06T12:30:00Z" in xml
    assert "?a=1&amp;b=2" in xml


def test_configured_canonical_origin_ignores_request_host_and_forwarded_headers() -> None:
    request = Request(
        {
            "type": "http",
            "http_version": "1.1",
            "method": "GET",
            "scheme": "http",
            "path": "/sitemap.xml",
            "raw_path": b"/sitemap.xml",
            "query_string": b"",
            "server": ("attacker.invalid", 80),
            "client": ("127.0.0.1", 12345),
            "headers": [
                (b"host", b"attacker.invalid"),
                (b"x-forwarded-proto", b"http"),
            ],
        }
    )
    settings = Settings(public_site_url="https://pingxingxian.space/")

    assert base_url(request, settings) == "https://pingxingxian.space"


@pytest.mark.asyncio
@pytest.mark.parametrize(
    ("hostname", "include_experiences"),
    [("pingxingxian.space", True), ("games.pingxingxian.space", False)],
)
async def test_public_experiences_sitemap_is_advertised_on_main_host_only(
    hostname: str, include_experiences: bool
) -> None:
    request = Request(
        {
            "type": "http",
            "method": "GET",
            "scheme": "https",
            "path": "/robots.txt",
            "server": (hostname, 443),
            "headers": [(b"host", hostname.encode("ascii"))],
        }
    )

    response = await robots_txt(request, cast(AsyncSession, object()))
    declaration = b"Sitemap: https://pingxingxian.space/sitemap-experiences.xml\n"

    assert (declaration in response.body) is include_experiences
    assert b"/sitemap.xml" in response.body


def test_canonical_config_rejects_paths_and_non_http_schemes() -> None:
    with pytest.raises(ValidationError):
        Settings(public_site_url="https://pingxingxian.space/forum")
    with pytest.raises(ValidationError):
        Settings(web_app_shell_url="file:///tmp/index.html")


def test_baidu_verification_config_normalizes_and_validates_meta_content() -> None:
    assert (
        Settings(baidu_site_verification="  codeva-example  ").baidu_site_verification
        == "codeva-example"
    )
    assert Settings(baidu_site_verification="   ").baidu_site_verification is None
    with pytest.raises(ValidationError):
        Settings(baidu_site_verification="codeva-example\ninvalid")
    with pytest.raises(ValidationError):
        Settings(baidu_site_verification="x" * 257)


@pytest.mark.asyncio
async def test_content_activity_queries_compile_without_database_access() -> None:
    """Compile content-activity SQL through the production MySQL dialect only."""

    class CompilingSession:
        """Compile read statements and return empty rows without opening a connection."""

        async def execute(self, statement: object) -> list[object]:
            """Compile ``statement`` for MySQL and return an empty iterable result."""

            statement.compile(dialect=mysql.dialect())  # type: ignore[attr-defined]
            return []

    service = SeoService(cast(AsyncSession, CompilingSession()))

    assert await service._public_user_activity() == {}  # noqa: SLF001
    assert await service._public_topic_content_activity() == {}  # noqa: SLF001
    assert await service._post_revision_activity(("1", "2")) == {}  # noqa: SLF001


def test_public_profile_counts_are_person_actions():
    profile = cast(User, SimpleNamespace(
        id="sample", username="author", display_name="Author", bio=None,
        avatar_url=None, created_at=datetime(2026, 12, 8, tzinfo=UTC), is_persona=False,
    ))
    service = SeoService(cast(AsyncSession, object()))
    result = service._profile_structured_data(
        profile, post_count=3, base_url="https://forum.pingxingxian.space"
    )
    assert result is not None
    assert "interactionStatistic" not in result
    assert result["mainEntity"]["agentInteractionStatistic"]["userInteractionCount"] == 3
    assert result["mainEntity"]["agentInteractionStatistic"]["interactionType"] == "https://schema.org/WriteAction"
    profile.is_persona = True
    assert service._profile_structured_data(
        profile, post_count=3, base_url="https://forum.pingxingxian.space"
    ) is None
