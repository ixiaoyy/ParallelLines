"""目录专用 MySQL 账号的启动核对。只查自身权限，不创建账号、不执行授权。"""

import re

from sqlalchemy.ext.asyncio import AsyncConnection

from app.models.catalog import CatalogCategory, CatalogProject, CatalogRating, CatalogSubmission
from app.models.upload import Upload

# 新增时 ORM 会显式写入默认值及空外键，不能授予自增主键或其他表的写权。
INSERT = {
    model.__tablename__: {
        column.name for column in model.__table__.columns if not column.primary_key
    }
    for model in (CatalogCategory, CatalogProject, CatalogSubmission, CatalogRating, Upload)
}
UPDATE = {
    "catalog_categories": set("slug name icon_upload_id sort_order is_visible updated_at".split()),
    "catalog_projects": set((
        "category_id slug name destination_url destination_kind description author_name "
        "author_url icon_upload_id sort_order is_visible view_count updated_at"
    ).split()),
    "catalog_submissions": set((
        "status contact pending_url_digest reviewed_by_id reviewed_at project_id updated_at"
    ).split()),
    "uploads": set("storage_key user_id kind status expires_at updated_at".split()),
}
# None 表示 ORM 读取全行。附件只读目录归属判断、审批和封面读取所需列。
SELECT = {
    "catalog_categories": None, "catalog_projects": None,
    "catalog_ratings": None, "catalog_submissions": None,
    "catalog_ai_rating_rules": None, "catalog_ai_rating_weight_schemes": None,
    "catalog_ai_game_assessments": set((
        "id game_id rule_version batch_id evaluated_at reported_review_date reported_timezone "
        "game_version play_scope limitations created_at"
    ).split()),
    "catalog_ai_rating_batches": {"id", "source_kind"},
    "catalog_ai_assessment_dimensions": {"assessment_id", "dimension_key", "score"},
    "uploads": set((
        "id user_id board_id topic_id post_id space_journal_id kind status is_image "
        "deleted_at storage_backend storage_key media_type expires_at"
    ).split()),
}
EXPECTED = {"SELECT": SELECT, "INSERT": INSERT, "UPDATE": UPDATE}


def validate_privileges(rows: list[str]) -> None:
    """核实 SHOW GRANTS 当前主体的精确表、列集合；未知权限、角色或转授权均拒绝。"""
    actual: dict[str, dict[str, set[str] | None]] = {key: {} for key in EXPECTED}
    for line in rows:
        grants, sep, subject = line.partition(" TO ")
        if not sep or not re.fullmatch(r"[`']pl_catalog[`']@[`'][^`']+[`']", subject):
            raise ValueError("catalog_grant_identity")
        if grants == "GRANT USAGE ON *.*":
            continue
        match = re.fullmatch(r"GRANT (.+) ON `?parallellines`?[.]`?([a-z_]+)`?", grants)
        if not match:
            raise ValueError("catalog_grant_scope")
        clauses, table = match.groups()
        # 列名仅允许现有 ORM 标识符；逗号不能把未知权限吞进上一个列表。
        for part in re.split(r",\s*(?=[A-Z])", clauses):
            grant = re.fullmatch(r"(SELECT|INSERT|UPDATE)(?:\s*\(([`a-z0-9_, ]+)\))?", part)
            if not grant or table in actual[grant[1]]:
                raise ValueError("catalog_grant_operation")
            columns = grant[2]
            actual[grant[1]][table] = (
                {c.strip().strip("`") for c in columns.split(",")} if columns else None
            )
    if actual != EXPECTED:
        raise ValueError("catalog_grant_set")


async def verify_access(conn: AsyncConnection) -> None:
    """在首次接收请求前核自身有效角色与授权，禁止通过额外角色获得账号表等权限。"""
    identity = (await conn.exec_driver_sql("SELECT CURRENT_USER(), CURRENT_ROLE()")).one()
    if not identity[0].startswith("pl_catalog@") or identity[1] != "NONE":
        raise ValueError("catalog_identity_invalid")
    validate_privileges(list((await conn.exec_driver_sql("SHOW GRANTS")).scalars()))
