"""在解谜分类末尾收录站内经典扫雷，保留已有外链和人工维护资料。"""

from datetime import UTC, datetime

import sqlalchemy as sa

from alembic import op

revision = "0133_add_minesweeper"
down_revision = "0132_workspace_todos"
branch_labels = None
depends_on = None


def upgrade() -> None:
    """至多追加一条站内记录；分类缺失时停止，不创建替代分类。"""
    bind = op.get_bind()
    category_id = bind.scalar(
        sa.text("SELECT id FROM catalog_categories WHERE slug = 'puzzle'")
    )
    if category_id is None:
        raise RuntimeError("0133 requires catalog category puzzle")

    # 一次聚合同时检查全目录冲突与解谜分类尾号，包括隐藏记录和尾斜线别名。
    # 在同一语句内有冲突就不插入，不更新旧记录、评分或浏览量。
    bind.execute(
        sa.text(
            "INSERT INTO catalog_projects "
            "(category_id, slug, name, destination_url, destination_kind, description, "
            "author_name, author_url, sort_order, is_visible, created_at, updated_at) "
            "SELECT :category, :slug, :name, :url, 'internal', :description, "
            "NULL, NULL, COALESCE(MAX(CASE WHEN category_id = :category "
            "THEN sort_order END), -1) + 1, TRUE, :now, :now FROM catalog_projects "
            "HAVING COUNT(CASE WHEN slug = :slug OR destination_url IN (:url, :slash_url) "
            "THEN 1 END) = 0"
        ),
        {
            "category": category_id,
            "slug": "minesweeper",
            "name": "经典扫雷",
            "url": "/play/minesweeper",
            "slash_url": "/play/minesweeper/",
            "description": "首翻安全，按数字推断雷位。可选三档难度，支持长按插旗、数字快开和分档计时。",
            "now": datetime.now(UTC),
        },
    )


def downgrade() -> None:
    """仅回退版本号；需要撤下时单独隐藏，避免删除真实评分及浏览记录。"""
    pass
