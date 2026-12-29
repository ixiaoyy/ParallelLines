"""仅校验当前工作台账号，不建用户、不授权、不读取任务、令牌或真实用户数据。"""

from __future__ import annotations

import re
from typing import TYPE_CHECKING

if TYPE_CHECKING:
    from sqlalchemy.ext.asyncio import AsyncConnection

# 设备登记需要写入订阅密钥，但禁止反向读取其他设备凭据；队列只检查已有幂等键。
SELECT = {
    "users": set("id status role updated_at".split()),
    "user_sessions": set("id user_id created_at revoked_at".split()),
    "user_email_preferences": set("user_id email_enabled delivery_status".split()),
    "user_workspace_configs": None,
    "workspace_todos": None,
    "workspace_todo_reminders": {"user_id", "task_id"},
    "push_subscriptions": set("id user_id endpoint enabled".split()),
    "background_jobs": {"id", "idempotency_key"},
}

# 仅允许 ORM 实际写入的列，包括其显式写入的时间戳与空值；自增主键不授权。
INSERT = {
    "user_workspace_configs": set(
        "user_id schema_version revision config_json created_at updated_at".split()
    ),
    "workspace_todos": set(
        "user_id revision items preferences devices created_at updated_at".split()
    ),
    "workspace_todo_reminders": set(
        "id user_id task_id next_at occurrence queued_at created_at updated_at".split()
    ),
    "push_subscriptions": set((
        "user_id endpoint p256dh auth_secret user_agent enabled last_sent_at disabled_at "
        "created_at updated_at"
    ).split()),
    "background_jobs": set((
        "queue task_name payload status idempotency_key priority run_at attempts max_attempts "
        "locked_at locked_by last_error result finished_at created_at updated_at"
    ).split()),
    "background_job_logs": set("job_id event message data created_at".split()),
}
UPDATE = {
    "user_workspace_configs": set("schema_version revision config_json updated_at".split()),
    "workspace_todos": set("revision items preferences devices updated_at".split()),
    "push_subscriptions": set(
        "p256dh auth_secret user_agent enabled disabled_at updated_at".split()
    ),
}
# 清单保存事务只清除变更事项的旧计划；不允许删除队列任务或账号。
EXPECTED = {
    "SELECT": SELECT, "INSERT": INSERT, "UPDATE": UPDATE,
    "DELETE": {"workspace_todo_reminders": None},
}


def validate_privileges(rows: list[str]) -> None:
    """核对 SHOW GRANTS 的完整表和列集合，防止全库、角色、转授权或意外增权。"""
    actual: dict[str, dict[str, set[str] | None]] = {key: {} for key in EXPECTED}
    routine = False
    for line in rows:
        grants, _, subject = line.partition(" TO ")
        if not re.fullmatch(r"[`']pl_desk[`']@[`'][^`']+[`']", subject):
            raise ValueError("desk_grant_identity")
        if grants == "GRANT USAGE ON *.*":
            continue
        if re.fullmatch(r"GRANT EXECUTE ON PROCEDURE `?parallellines`?[.]`?pl_desk_lock`?", grants):
            if routine:
                raise ValueError("desk_grant_routine")
            routine = True
            continue
        match = re.fullmatch(r"GRANT (.+) ON `?parallellines`?[.]`?([a-z_]+)`?", grants)
        if not match:
            raise ValueError("desk_grant_scope")
        clauses, table = match.groups()
        for part in re.split(r",\s*(?=[A-Z])", clauses):
            grant = re.fullmatch(
                r"(SELECT|INSERT|UPDATE|DELETE)(?:\s*\(([`a-z0-9_, ]+)\))?", part
            )
            if not grant or table in actual[grant[1]]:
                raise ValueError("desk_grant_operation")
            columns = grant[2]
            actual[grant[1]][table] = (
                {c.strip().strip("`") for c in columns.split(",")} if columns else None
            )
    if actual != EXPECTED or not routine:
        raise ValueError("desk_grant_set")


async def verify_access(conn: AsyncConnection) -> None:
    """核对实际账号、权限及原写入锁的可用性；零行探测不锁定业务记录。"""
    identity = (await conn.exec_driver_sql("SELECT CURRENT_USER(), CURRENT_ROLE()")).one()
    if not identity[0].startswith("pl_desk@") or identity[1] != "NONE":
        raise ValueError("desk_identity_invalid")
    validate_privileges(list((await conn.exec_driver_sql("SHOW GRANTS")).scalars()))
    # NULL 不可能命中主键。验证调用者的执行权与定义者的加锁权限，不读取或锁住业务行。
    await conn.exec_driver_sql("CALL parallellines.pl_desk_lock(NULL, NULL)")


async def verify_cache(url: str) -> None:
    """只核验热榜连接的实际身份；键前缀与 GET/SET 授权须由运维独立核对。"""
    # 让受信主机脚本同样能加载固定权限清单，无需安装应用依赖。
    from redis.asyncio import Redis

    async with Redis.from_url(
        url, decode_responses=True, socket_connect_timeout=2, socket_timeout=2
    ) as cache:
        if await cache.acl_whoami() != "pl_desk":
            raise ValueError("desk_cache_identity_invalid")
