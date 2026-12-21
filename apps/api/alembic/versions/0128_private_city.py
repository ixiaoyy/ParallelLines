"""主站账号私有城市偏好，与个人简介中的所在地分开。"""

import sqlalchemy as sa
from sqlalchemy.dialects import mysql

from alembic import op

revision = "0128_private_city"
down_revision = "0127_site_feedback"
branch_labels = None
depends_on = None


def upgrade() -> None:
    """只新增可空列；既有账号默认关闭，不从个人资料、会话或历史地址回填。"""
    with op.batch_alter_table("users") as batch:
        batch.add_column(sa.Column("city_id", sa.Integer, comment="私有 GeoNames 城市编号。"))
        batch.add_column(sa.Column("city_name", sa.String(200), comment="城市名称。"))
        batch.add_column(sa.Column("province", sa.String(200), comment="省或一级行政区。"))
        batch.add_column(sa.Column("country", sa.String(120), comment="国家或地区。"))
        batch.add_column(sa.Column("location_source", sa.String(16), comment="城市选择来源。"))
        batch.add_column(
            sa.Column("location_updated_at", mysql.DATETIME(fsp=6), comment="城市更新时间 UTC。")
        )


def downgrade() -> None:
    """应用回退无需回退表结构；禁止在仍有用户偏好时丢弃数据。"""
    check = sa.text("SELECT 1 FROM users WHERE city_id IS NOT NULL LIMIT 1")
    if op.get_bind().execute(check).first():
        raise RuntimeError("账号仍有城市偏好，请保留新增列")
    with op.batch_alter_table("users") as batch:
        for name in (
            "location_updated_at", "location_source", "country", "province", "city_name", "city_id"
        ):
            batch.drop_column(name)
