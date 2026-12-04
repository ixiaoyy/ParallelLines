"""在恋爱分类中新增两款原站外链，不覆盖目录或评分。

Revision ID: 0119_romance_links
Revises: 0118_add_double_pendulum
"""

from __future__ import annotations

from collections.abc import Sequence
from datetime import UTC, datetime

import sqlalchemy as sa
from alembic import op

revision: str = "0119_romance_links"
down_revision: str | None = "0118_add_double_pendulum"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None

PROJECTS = (
    {
        "slug": "open-late",
        "name": "雨夜不打烊",
        "url": "https://keith5140.itch.io/open-late",
        "description": (
            "错过末班车后走进雨夜里的一家咖啡店。拉花、接歌词与对话选择"
            "会影响关系。普通话配音、中文字幕，单周目约 5–10 分钟。"
        ),
        "author_name": "keith5140",
        "author_url": "https://keith5140.itch.io/",
    },
    {
        "slug": "speeddating",
        "name": "speeddating.",
        "url": "https://dreszer.itch.io/speeddating",
        "description": (
            "一轮十场速配。听完三个古怪的秘密，再决定左滑还是右滑。"
            "支持英文和匈牙利文，无中文。"
        ),
        "author_name": "dreszer",
        "author_url": "https://dreszer.itch.io/",
    },
)


def upgrade() -> None:
    """只往既有恋爱分类末尾追加；同批失败不留下半批数据。"""
    bind = op.get_bind()
    category_id = bind.scalar(
        sa.text("SELECT id FROM catalog_categories WHERE slug = :slug"),
        {"slug": "romance"},
    )
    if category_id is None:
        raise RuntimeError("0119 requires the existing romance catalog category")

    with bind.begin_nested():
        now = datetime.now(UTC)
        for project in PROJECTS:
            # 隐藏记录也参与查重，不重开旧条目或覆盖人工资料。
            existing = bind.scalar(
                sa.text(
                    "SELECT id FROM catalog_projects WHERE slug = :slug "
                    "OR destination_url IN (:url, :url_slash) LIMIT 1"
                ),
                {
                    "slug": project["slug"],
                    "url": project["url"],
                    "url_slash": f'{project["url"]}/',
                },
            )
            if existing is not None:
                continue
            next_order = int(
                bind.scalar(
                    sa.text(
                        "SELECT COALESCE(MAX(sort_order), -1) FROM catalog_projects "
                        "WHERE category_id = :category_id"
                    ),
                    {"category_id": category_id},
                )
            ) + 1
            # 新条目沿用零浏览默认值，不触碰评分表。
            bind.execute(
                sa.text(
                    "INSERT INTO catalog_projects "
                    "(category_id, slug, name, destination_url, destination_kind, description, "
                    "author_name, author_url, sort_order, is_visible, created_at, updated_at) "
                    "VALUES (:category_id, :slug, :name, :url, 'external', :description, "
                    ":author_name, :author_url, :sort_order, TRUE, :now, :now)"
                ),
                {**project, "category_id": category_id, "sort_order": next_order, "now": now},
            )


def downgrade() -> None:
    """降级不删除目录项目及用户记录；撤下单款须单独隐藏对应条目。"""
    pass
