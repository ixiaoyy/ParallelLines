"""个人空间的专属账号只核对现有授权，不开户、改权限或执行迁移。"""

from sqlalchemy.ext.asyncio import AsyncConnection

from community_api.grants import verify_service_grants

# 只列现有 ORM 查询和条件使用的列，不从模型反射自动放行新字段。
SELECT = {
    # 简介仅在成员主页返回，评论作者另外需要公开身份标记。
    "users": set(
        "id username display_name avatar_url level bio is_persona persona_kind status".split()
    ),
    "user_relationships": {"id", "actor_user_id", "target_user_id", "relationship_type"},
    # 只核对配图归属和时效，文件、存储键与原始文件名不属于空间服务。
    "uploads": set(
        "id user_id space_journal_id kind is_image deleted_at status expires_at".split()
    ),
    "space_settings": set((
        "id user_id space_title space_subtitle cover_preset monthly_budget_cents "
        "current_status created_at updated_at"
    ).split()),
    "space_journal_entries": set((
        "id user_id entry_date title content mood weather location visibility is_pinned "
        "card_theme tags media_urls checklist ledger_snapshot likes_count unlock_at "
        "reactions created_at updated_at"
    ).split()),
    "space_journal_comments": set("id entry_id user_id content created_at updated_at".split()),
    "space_ledger_entries": set((
        "id user_id entry_date kind amount_cents category note payment_method "
        "created_at updated_at"
    ).split()),
}

# 四张业务表均由数据库分配主键，时间戳、默认值和空值由 ORM 随新增记录写入。
INSERT = {
    "space_settings": set((
        "user_id space_title space_subtitle cover_preset monthly_budget_cents "
        "current_status created_at updated_at"
    ).split()),
    "space_journal_entries": set((
        "user_id entry_date title content mood weather location visibility is_pinned "
        "card_theme tags media_urls checklist ledger_snapshot likes_count unlock_at "
        "reactions created_at updated_at"
    ).split()),
    "space_journal_comments": set("entry_id user_id content created_at updated_at".split()),
    "space_ledger_entries": set((
        "user_id entry_date kind amount_cents category note payment_method "
        "created_at updated_at"
    ).split()),
}

# 不修改作者、创建时间、评论或账单；更新图片时仅维护绑定和过期回收状态。
UPDATE = {
    "space_settings": set((
        "space_title space_subtitle cover_preset monthly_budget_cents "
        "current_status updated_at"
    ).split()),
    "space_journal_entries": set((
        "entry_date title content mood weather location visibility is_pinned card_theme "
        "tags media_urls checklist ledger_snapshot likes_count unlock_at reactions updated_at"
    ).split()),
    "uploads": {"space_journal_id", "status", "expires_at", "updated_at"},
}

EXPECTED = {
    "SELECT": SELECT,
    "INSERT": INSERT,
    "UPDATE": UPDATE,
    # 删除只允许三个原有业务入口对应的表；照片实体仍由主站回收。
    "DELETE": {
        "space_journal_entries": None,
        "space_journal_comments": None,
        "space_ledger_entries": None,
    },
}


async def verify_access(conn: AsyncConnection) -> None:
    """用独立进程的连接核对当前身份和完整授权集合；缺少或多出任一权限均拒绝。"""
    await verify_service_grants(conn, "pl_space", EXPECTED)
