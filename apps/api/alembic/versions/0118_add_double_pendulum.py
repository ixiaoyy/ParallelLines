"""收录原创双摆光迹画室，不修改既有目录资料或评分。"""

from __future__ import annotations

from collections.abc import Sequence
from datetime import UTC, datetime

import sqlalchemy as sa

from alembic import op

revision: str = "0118_add_double_pendulum"
down_revision: str = "0117_add_browser_game_links"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None

SLUG = "double-pendulum"
URL = "/games/double-pendulum/index.html"
BASE_PATH = "/games/double-pendulum"


def upgrade() -> None:
    bind = op.get_bind()
    paths = (URL, f"{URL}/", BASE_PATH, f"{BASE_PATH}/")
    equivalent_urls = tuple(
        f"{origin}{path}"
        for origin in ("", "https://pingxingxian.space", "https://games.pingxingxian.space")
        for path in paths
    )
    existing = bind.scalar(
        sa.text(
            "SELECT id FROM catalog_projects WHERE slug = :slug "
            "OR destination_url IN :urls LIMIT 1"
        ).bindparams(sa.bindparam("urls", expanding=True)),
        {"slug": SLUG, "urls": equivalent_urls},
    )
    if existing is not None:
        return

    category_id = bind.scalar(
        sa.text("SELECT id FROM catalog_categories WHERE slug = :slug"),
        {"slug": "simulation"},
    )
    if category_id is None:
        raise RuntimeError("0118 requires catalog category simulation")

    next_order = int(
        bind.scalar(
            sa.text(
                "SELECT COALESCE(MAX(sort_order), -1) FROM catalog_projects "
                "WHERE category_id = :category_id"
            ),
            {"category_id": category_id},
        )
    ) + 1
    bind.execute(
        sa.text(
            "INSERT INTO catalog_projects "
            "(category_id, slug, name, destination_url, destination_kind, description, "
            "author_name, author_url, sort_order, is_visible, created_at, updated_at) "
            "VALUES (:category_id, :slug, :name, :url, 'internal', :description, "
            ":author_name, NULL, :sort_order, TRUE, :now, :now)"
        ),
        {
            "category_id": category_id,
            "slug": SLUG,
            "name": "双摆：光迹画室",
            "url": URL,
            "description": "拖动任一颗摆锤并松手，看双摆留下每次不同的光迹。支持触屏、暂停和重置。",
            "author_name": "平行线",
            "sort_order": next_order,
            "now": datetime.now(UTC),
        },
    )


def downgrade() -> None:
    """保留已产生的浏览、评分与人工修改；如需下架，通过目录后台隐藏。"""
