"""工作台私人待办和到期索引；不读取本地清单、不启动通知。"""

import sqlalchemy as sa

from alembic import op

revision = "0132_workspace_todos"
down_revision = "0131_operation_center"
branch_labels = None
depends_on = None


def stamps():
    """与 TimestampMixin 保持相同的 UTC 创建、更新时间。"""
    return (
        sa.Column("created_at", sa.DateTime(timezone=True), nullable=False),
        sa.Column("updated_at", sa.DateTime(timezone=True), nullable=False),
    )


def upgrade() -> None:
    """仅新建账号快照与下一次执行索引，不修改原推送表和已有队列。"""
    op.create_table(
        "workspace_todos",
        sa.Column("user_id", sa.BigInteger(), sa.ForeignKey("users.id", ondelete="CASCADE"),
                  primary_key=True, autoincrement=False),
        sa.Column("revision", sa.BigInteger(), nullable=False),
        sa.Column("items", sa.JSON(), nullable=False),
        sa.Column("preferences", sa.JSON(), nullable=False),
        sa.Column("devices", sa.JSON(), nullable=False),
        *stamps(),
        comment="用户主动开启的私人待办清单；设备仅引用已订阅端点。",
    )
    op.create_table(
        "workspace_todo_reminders",
        sa.Column("id", sa.String(32), primary_key=True),
        sa.Column("user_id", sa.BigInteger(),
                  sa.ForeignKey("workspace_todos.user_id", ondelete="CASCADE"), nullable=False),
        sa.Column("task_id", sa.String(64), nullable=False),
        sa.Column("next_at", sa.DateTime(timezone=True)),
        sa.Column("occurrence", sa.String(10)),
        sa.Column("queued_at", sa.DateTime(timezone=True)),
        *stamps(),
        sa.UniqueConstraint("user_id", "task_id", name="uq_todo_owner_task"),
        comment="按事项维护下一次触发时间；计划被替换时旧队列凭证立即失效。",
    )
    op.create_index("ix_todo_next", "workspace_todo_reminders", ["next_at", "id"])


def downgrade() -> None:
    """有损回退仅限已停发、备份并另行获准后执行，先移除依赖表。"""
    op.drop_table("workspace_todo_reminders")
    op.drop_table("workspace_todos")
