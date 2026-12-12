"""Render forum Markdown and build plain-text topic excerpts."""

from __future__ import annotations

import html
import re

NEWS_CARD_START = ":::news-card"
NEWS_CARD_END = ":::"
# 只扩展首帖的块级语法：至多三个前导空格、有序列表一至九位十进制序号。
ARTICLE_FENCE_PATTERN = re.compile(r"( {0,3})(`{3,}|~{3,})(.*)")
ARTICLE_HEADING_PATTERN = re.compile(r" {0,3}(#{2,3})[ \t]+(\S.*)")
ARTICLE_LIST_PATTERN = re.compile(r" {0,3}(?:[-+*]|([0-9]{1,9})[.)])[ \t]+(\S.*)")
INLINE_MARKDOWN_LINK_PATTERN = re.compile(
    r"(!?)\[([^\]\n]{0,160})\]\("
    r"(https?://[^)\s]+|/[^\s)]+)"
    r"(?:\s+['\"][^'\"\n)]{0,255}['\"])?"
    r"\)"
)
SAFE_UPLOAD_PATH_PATTERN = re.compile(
    r"^/(?:api/v1/)?uploads/(?:"
    r"[1-9][0-9]*|"
    r"[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-"
    r"[0-9a-fA-F]{4}-[0-9a-fA-F]{12}"
    r")/content(?:\?[^<>\"]*)?$"
)


def render_markdown(raw_md: str, *, article: bool = False) -> str:
    """将正文转成已转义的 HTML；仅 article 首帖启用小节、单层列表和配对围栏。"""

    lines = (raw_md if article else raw_md.strip()).splitlines()
    html_parts: list[str] = []
    paragraph_lines: list[str] = []
    code_lines: list[str] = []
    news_card_lines: list[str] = []
    list_tag = ""
    fence = ""
    fence_indent = 0
    in_news_card = False

    def flush_text() -> None:
        """切换块或到达文末时结束当前列表或段落，不混用两种行内结构。"""
        nonlocal list_tag
        if list_tag:
            html_parts.append(f"</{list_tag}>")
            list_tag = ""
        if not paragraph_lines:
            return
        escaped = "<br />".join(
            render_inline_markdown(line.strip()) for line in paragraph_lines if line.strip()
        )
        if escaped:
            html_parts.append(f"<p>{escaped}</p>")
        paragraph_lines.clear()

    def flush_code() -> None:
        if not code_lines and not article:
            return
        escaped = html.escape("\n".join(code_lines))
        html_parts.append(f"<pre><code>{escaped}</code></pre>")
        code_lines.clear()

    def flush_news_card() -> None:
        """Append the accumulated news-card block as sanitized HTML and clear its buffer."""

        if not news_card_lines:
            return
        html_parts.append(render_news_card(news_card_lines))
        news_card_lines.clear()

    for line in lines:
        stripped = line.strip()
        if in_news_card:
            if stripped == NEWS_CARD_END:
                flush_news_card()
                in_news_card = False
            else:
                news_card_lines.append(line)
            continue

        # 旧调用保留三反引号前缀切换；首帖只接受同符号、长度足够且没有尾注的结束行。
        marker = ARTICLE_FENCE_PATTERN.fullmatch(line) if article else None
        legacy_fence = not article and stripped.startswith("```")
        if fence:
            if legacy_fence or (marker and marker[2].startswith(fence) and not marker[3].strip()):
                flush_code()
                fence = ""
            else:
                # 仅扣除开围栏的前导空格，其余缩进、空行和类似标题的内容原样交给代码转义。
                code_lines.append(line[:fence_indent].lstrip(" ") + line[fence_indent:])
            continue

        # 语言提示不进入 HTML；反引号围栏的提示中不能再出现反引号。
        if legacy_fence or (marker and (marker[2][0] == "~" or "`" not in marker[3])):
            flush_text()
            fence = marker[2] if marker else "```"
            fence_indent = len(marker[1]) if marker else 0
            continue

        if stripped == NEWS_CARD_START:
            flush_text()
            in_news_card = True
            news_card_lines.clear()
            continue

        if article:
            # 不要求标题或列表前后额外空行；继续复用原来的链接、图片白名单与文本转义。
            heading = ARTICLE_HEADING_PATTERN.fullmatch(line)
            if heading:
                flush_text()
                level = len(heading[1])
                title = render_inline_markdown(heading[2].rstrip())
                html_parts.append(f"<h{level}>{title}</h{level}>")
                continue
            item = ARTICLE_LIST_PATTERN.fullmatch(line)
            if item:
                tag = "ol" if item[1] else "ul"
                if tag != list_tag:
                    flush_text()
                    list_tag = tag
                    start = int(item[1]) if item[1] else 1
                    attr = f' start="{start}"' if start != 1 else ""
                    html_parts.append(f"<{tag}{attr}>")
                html_parts.append(f"<li>{render_inline_markdown(item[2].rstrip())}</li>")
                continue
            if list_tag:
                flush_text()

        if stripped:
            paragraph_lines.append(line)
        else:
            flush_text()

    if fence:
        flush_code()
    if in_news_card:
        flush_news_card()
    flush_text()

    return "".join(html_parts) or "<p></p>"


def _topic_list_excerpt(raw_md: str) -> str:
    """Return the compact plain-text excerpt used by topic-list responses.

    Key parameter `raw_md` is the first-post Markdown. Return value is a
    user-facing summary string, with internal source-card directives and image
    Markdown removed. The function has no side effects.
    """

    source = _extract_news_card_excerpt(raw_md) or _strip_news_card_blocks(raw_md)
    cleaned = " ".join(_markdown_line_to_excerpt_text(source).split())
    if len(cleaned) > 140:
        return cleaned[:140].rstrip() + "..."
    return cleaned


def _extract_news_card_excerpt(raw_md: str) -> str:
    """Return the best readable line from the first internal news-card block.

    Key parameter `raw_md` may contain a controlled `:::news-card` block.
    Return value prefers the card summary, then the linked title, then the
    source line; an empty string means no complete card was found. The function
    has no side effects.
    """

    card_match = re.search(r"(?ms)^:::news-card\s*\n(?P<body>.*?)\n:::\s*", raw_md.strip())
    if not card_match:
        return ""

    source_line = ""
    title_line = ""
    summary_lines: list[str] = []
    for raw_line in card_match.group("body").splitlines():
        line = raw_line.strip()
        if not line:
            continue
        link_match = INLINE_MARKDOWN_LINK_PATTERN.fullmatch(line)
        if link_match:
            marker, label, _url = link_match.groups()
            if marker:
                continue
            if not title_line:
                title_line = label.strip()
            continue
        if line.startswith("来源：") and not source_line:
            source_line = line
            continue
        summary_lines.append(line)

    summary = " ".join(_markdown_line_to_excerpt_text(line) for line in summary_lines).strip()
    if summary:
        return summary
    return title_line or source_line


def _strip_news_card_blocks(raw_md: str) -> str:
    """Remove internal news-card blocks before plain-text excerpt extraction.

    Key parameter `raw_md` is arbitrary Markdown. Return value preserves normal
    Markdown outside `:::news-card` blocks, while dropping incomplete card blocks
    too. The function has no side effects.
    """

    lines: list[str] = []
    in_news_card = False
    for raw_line in raw_md.splitlines():
        stripped = raw_line.strip()
        if stripped == NEWS_CARD_START:
            in_news_card = True
            continue
        if in_news_card:
            if stripped == NEWS_CARD_END:
                in_news_card = False
            continue
        lines.append(raw_line)
    return "\n".join(lines)


def _markdown_line_to_excerpt_text(value: str) -> str:
    """Convert a small Markdown line to safe plain text for list excerpts.

    Key parameter `value` is one Markdown line or short fragment. Return value
    keeps link labels, drops image-only links, and removes lightweight markup.
    The function has no side effects.
    """

    def replace_inline_link(match: re.Match[str]) -> str:
        """Return the visible label for links and no text for image embeds."""

        marker, label, _url = match.groups()
        return "" if marker else label

    without_links = INLINE_MARKDOWN_LINK_PATTERN.sub(replace_inline_link, value)
    without_code = re.sub(r"`{1,3}([^`]+)`{1,3}", r"\1", without_links)
    without_markup = re.sub(r"[*_>#~\[\]()`]", " ", without_code)
    without_list_marker = re.sub(r"^\s*(?:[-+*]|\d+[.)])\s+", "", without_markup)
    return html.unescape(" ".join(without_list_marker.split()))


def render_news_card(lines: list[str]) -> str:
    """Render a safe source-card block with optional image, title link, and summary text."""

    source = ""
    image_src = ""
    image_alt = ""
    title_html = ""
    summary_lines: list[str] = []

    cleaned_lines = [line.strip() for line in lines if line.strip()]
    for line in cleaned_lines:
        link_match = INLINE_MARKDOWN_LINK_PATTERN.fullmatch(line)
        if link_match:
            marker, label, url = link_match.groups()
            if not is_safe_markdown_url(url):
                summary_lines.append(line)
                continue
            if marker and not image_src:
                image_src = html.escape(url, quote=True)
                image_alt = html.escape(label or "news image", quote=True)
                continue
            if not marker and not title_html:
                title_html = render_inline_markdown(line)
                continue
        if not source:
            source = line
        else:
            summary_lines.append(line)

    source_html = (
        f'<div class="markdown-news-card__source">{html.escape(source)}</div>' if source else ""
    )
    image_html = (
        '<a class="markdown-news-card__thumb" '
        f'href="{image_src}" target="_blank" rel="nofollow noopener noreferrer">'
        f'<img src="{image_src}" alt="{image_alt}" loading="lazy" /></a>'
        if image_src
        else ""
    )
    title_block = (
        f'<div class="markdown-news-card__title">{title_html}</div>' if title_html else ""
    )
    summary_html = " ".join(render_inline_markdown(line) for line in summary_lines)
    summary_block = (
        f'<p class="markdown-news-card__summary">{summary_html}</p>' if summary_html else ""
    )
    body_modifier = "" if image_html else " markdown-news-card__body--text-only"
    return (
        '<aside class="markdown-news-card">'
        f"{source_html}"
        f'<div class="markdown-news-card__body{body_modifier}">'
        f"{image_html}"
        '<div class="markdown-news-card__copy">'
        f"{title_block}{summary_block}"
        "</div></div></aside>"
    )


def render_inline_markdown(line: str) -> str:
    """Render safe inline links/images while escaping all other Markdown text."""

    rendered: list[str] = []
    cursor = 0
    for match in INLINE_MARKDOWN_LINK_PATTERN.finditer(line):
        rendered.append(html.escape(line[cursor : match.start()]))
        marker, label, url = match.groups()
        if is_safe_markdown_url(url):
            safe_url = html.escape(url, quote=True)
            safe_label = html.escape(label or "upload", quote=True)
            if marker:
                rendered.append(f'<img src="{safe_url}" alt="{safe_label}" loading="lazy" />')
            else:
                rendered.append(
                    f'<a href="{safe_url}" target="_blank" rel="nofollow noopener noreferrer">'
                    f"{safe_label}</a>"
                )
        else:
            rendered.append(html.escape(match.group(0)))
        cursor = match.end()
    rendered.append(html.escape(line[cursor:]))
    return "".join(rendered)


def is_safe_markdown_url(url: str) -> bool:
    """Allow public HTTP(S) URLs and first-party upload content paths in Markdown links."""

    if url.startswith(("http://", "https://")):
        return True
    return SAFE_UPLOAD_PATH_PATTERN.match(url) is not None
