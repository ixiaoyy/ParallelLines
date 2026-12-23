"""仅验证圈子首帖渲染及默认兼容路径，不加载数据库或服务端夹具。"""

import pytest

from app.core.exceptions import ValidationError
from app.services.forum_content import ForumContent
from app.services.forum_markdown import render_markdown


def test_article_sections_and_list_do_not_absorb_code_headings() -> None:
    raw = (
        "## 从河边出发\n沿着老街慢慢走。\n\n~~~text\n\n## 案例一\n\n## 案例二\n\n~~~\n\n"
        "### 到达小店\n- 翻一本书\n- 拍一张照"
    )
    assert ForumContent(None)._render_required_markdown(raw, article=True) == (
        "<h2>从河边出发</h2><p>沿着老街慢慢走。</p>"
        "<pre><code>\n## 案例一\n\n## 案例二\n</code></pre>"
        "<h3>到达小店</h3><ul><li>翻一本书</li><li>拍一张照</li></ul>"
    )


def test_single_level_lists_close_at_block_boundaries_and_preserve_start() -> None:
    raw = (
        "开头\n另一行\n1. 甲\n2. 乙\n* 丙\n+ 丁\n正文\n\n"
        "3) 戊\n4) 己\n## 下文\n- 庚\n```python\nprint(1)\n```"
    )
    assert render_markdown(raw, article=True) == (
        "<p>开头<br />另一行</p><ol><li>甲</li><li>乙</li></ol>"
        "<ul><li>丙</li><li>丁</li></ul><p>正文</p>"
        '<ol start="3"><li>戊</li><li>己</li></ol><h2>下文</h2>'
        "<ul><li>庚</li></ul><pre><code>print(1)</code></pre>"
    )


@pytest.mark.parametrize(("mark", "other"), [("`", "~"), ("~", "`")])
def test_only_matching_unadorned_fence_can_end_indented_code(mark: str, other: str) -> None:
    raw = (
        f"  {mark * 4}python\n    print(1)\n {mark * 3}\n{other * 5}\n{mark * 4}尾注\n"
        f"    {mark * 4}\n  ## 代码行\n   {mark * 5} \t\n### 阅读"
    )
    assert render_markdown(raw, article=True) == (
        f"<pre><code>  print(1)\n{mark * 3}\n{other * 5}\n{mark * 4}尾注\n"
        f"  {mark * 4}\n## 代码行</code></pre><h3>阅读</h3>"
    )


def test_unclosed_fence_escapes_the_remaining_code_including_cards_and_links() -> None:
    raw = (
        "## 说明\n~~~html\n<script>\n:::news-card\n## 假标题\n- [链接](https://example.org)\n:::"
    )
    assert render_markdown(raw, article=True) == (
        "<h2>说明</h2><pre><code>&lt;script&gt;\n:::news-card\n## 假标题\n"
        "- [链接](https://example.org)\n:::</code></pre>"
    )


def test_inline_allowlist_and_escaping_also_apply_inside_headings_and_list_items() -> None:
    raw = (
        "## <b>标题</b> [站点](https://example.org/?a=1&b=2)\n"
        "- ![插图](/uploads/123/content)\n- [无效](/admin)\n- <img onerror=x>"
    )
    assert render_markdown(raw, article=True) == (
        '<h2>&lt;b&gt;标题&lt;/b&gt; <a href="https://example.org/?a=1&amp;b=2" '
        'target="_blank" rel="nofollow noopener noreferrer">站点</a></h2>'
        '<ul><li><img src="/uploads/123/content" alt="插图" loading="lazy" /></li>'
        "<li>[无效](/admin)</li><li>&lt;img onerror=x&gt;</li></ul>"
    )


def test_news_card_keeps_its_own_grammar_and_other_markup_stays_literal() -> None:
    card = ":::news-card\n来源：示例\n[标题](https://example.org)\n## 摘要\n- 项目\n:::"
    text = "# 标题\n#### 四级\n##无分隔\n\\## 转义\n**强调**\n1.2\n> 引用"
    assert render_markdown(f"- 条目\n{card}\n{text}", article=True) == (
        "<ul><li>条目</li></ul>"
        + render_markdown(card)
        + "<p># 标题<br />#### 四级<br />##无分隔<br />\\## 转义<br />**强调**"
        "<br />1.2<br />&gt; 引用</p>"
    )


def test_default_rendering_preserves_legacy_paragraphs_fences_and_validation() -> None:
    raw = "## 小节\n- 选项\n1. 条目\n~~~\n普通文字\n~~~\n```py\n  x < y\n```尾注\n结尾"
    legacy = (
        "<p>## 小节<br />- 选项<br />1. 条目<br />~~~<br />普通文字<br />~~~</p>"
        "<pre><code>  x &lt; y</code></pre><p>结尾</p>"
    )
    service = ForumContent(None)
    assert render_markdown(raw) == legacy
    assert service._render_required_markdown(raw) == legacy
    for article in (True, False):
        with pytest.raises(ValidationError) as error:
            service._render_required_markdown("  \n", article=article)
        assert error.value.code == "empty_post"
