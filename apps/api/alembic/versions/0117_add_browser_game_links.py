"""追加三款网页游戏外链，不修改既有目录资料和评分。

Revision ID: 0117_add_browser_game_links
Revises: 0116_user_workspace_configs
Create Date: 2026-11-29
"""

from __future__ import annotations

from collections.abc import Sequence
from datetime import UTC, datetime
from urllib.parse import urlsplit, urlunsplit

import sqlalchemy as sa

from alembic import op

revision: str = "0117_add_browser_game_links"
down_revision: str | None = "0116_user_workspace_configs"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None


def upgrade() -> None:
    """在现有分类末尾追加三款游戏；跳过已存在的标识或入口。"""

    bind = op.get_bind()
    projects = (
        (
            "puzzle",
            "clear-field",
            "ClearField 扫雷",
            "https://kereszteszsolt.net/clear-field/",
            "从 5×5 到 10×10 选择棋盘，按数字找出地雷。"
            "首格安全，手机可用揭开、插旗切换或长按插旗。界面为英文。",
            "Keresztes Zsolt",
            "https://github.com/kereszteszsolt/clear-field",
        ),
        (
            "simulation",
            "crowd-wisdom",
            "群体的智慧与愚蠢",
            "https://ncase.me/crowds/zh-CN.html",
            "画出人物之间的连线，运行模拟，观察消息怎样在群体里传开。"
            "简体中文版，完整流程约 30 分钟；手机建议横屏。",
            "Nicky Case（原作） / olOwOlo、foxiee、lxdlam、ekse、antfu（简中翻译）",
            "https://ncase.me/crowds/",
        ),
        (
            "puzzle",
            "untangle",
            "Untangle 解开线团",
            "https://www.chiark.greenend.org.uk/~sgtatham/puzzles/js/untangle.html",
            "拖动圆点，直到所有连线都互不交叉。每次新开一局都会生成新棋盘。"
            "界面为英文，手机建议横屏或放大棋盘。",
            "Simon Tatham",
            "https://www.chiark.greenend.org.uk/~sgtatham/puzzles/",
        ),
    )
    categories = dict(
        bind.execute(
            sa.text(
                "SELECT slug, id FROM catalog_categories WHERE slug IN ('simulation', 'puzzle')"
            )
        ).all()
    )
    if set(categories) != {"simulation", "puzzle"}:
        raise RuntimeError("0117 requires catalog categories simulation and puzzle")

    # 同批写入使用保存点，避免中途失败后留下部分新记录。
    with bind.begin_nested():
        now = datetime.now(UTC)
        for category_slug, slug, name, url, description, author_name, author_url in projects:
            # 查重包含隐藏项目；只折叠路径尾斜线，不去掉参数或片段。
            parts = urlsplit(url)
            path = parts.path.rstrip("/")
            existing_id = bind.scalar(
                sa.text(
                    "SELECT id FROM catalog_projects WHERE slug = :slug "
                    "OR destination_url IN (:url_without_slash, :url_with_slash) LIMIT 1"
                ),
                {
                    "slug": slug,
                    "url_without_slash": urlunsplit(parts._replace(path=path)),
                    "url_with_slash": urlunsplit(parts._replace(path=f"{path}/")),
                },
            )
            if existing_id is not None:
                continue

            category_id = categories[category_slug]
            # 隐藏项目也占原排序；新条目沿用零浏览默认值，不写评分表。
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
                    "VALUES (:category_id, :slug, :name, :url, 'external', :description, "
                    ":author_name, :author_url, :sort_order, TRUE, :now, :now)"
                ),
                {
                    "category_id": category_id,
                    "slug": slug,
                    "name": name,
                    "url": url,
                    "description": description,
                    "author_name": author_name,
                    "author_url": author_url,
                    "sort_order": next_order,
                    "now": now,
                },
            )


def downgrade() -> None:
    """仅回退迁移版本；需要下架时经授权在目录后台隐藏。"""

    # 不删除已开始累积的浏览、评分或人工维护数据。
    pass
