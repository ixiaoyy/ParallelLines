"""私有业务进程启动时核实当前连接自己的 MySQL 权限，不执行用户或授权变更。"""

import re

from sqlalchemy.ext.asyncio import AsyncConnection

GrantSet = dict[str, dict[str, set[str] | None]]


def validate_service_grants(rows: list[str], account: str, expected: GrantSet) -> None:
    """对照业务显式声明的操作、表和列，拒绝全库、额外角色、转授权和重复授权。"""
    actual: GrantSet = {key: {} for key in expected}
    for line in rows:
        grants, sep, subject = line.partition(" TO ")
        if not sep or not re.fullmatch(
            r"[`']" + re.escape(account) + r"[`']@[`'][^`']+[`']", subject
        ):
            raise ValueError("service_grant_identity")
        if grants == "GRANT USAGE ON *.*":
            continue
        match = re.fullmatch(r"GRANT (.+) ON `?parallellines`?[.]`?([a-z_]+)`?", grants)
        if not match:
            raise ValueError("service_grant_scope")
        clauses, table = match.groups()
        # 只在下一段操作前拆分，不能拆散同一组列或吞掉未知授权。
        for part in re.split(r",\s*(?=[A-Z])", clauses):
            grant = re.fullmatch(
                r"(SELECT|INSERT|UPDATE|DELETE)(?:\s*\(([`a-z0-9_, ]+)\))?", part
            )
            if not grant or grant[1] not in actual or table in actual[grant[1]]:
                raise ValueError("service_grant_operation")
            columns = grant[2]
            actual[grant[1]][table] = (
                {c.strip().strip("`") for c in columns.split(",")} if columns else None
            )
    if actual != expected:
        raise ValueError("service_grant_set")


async def verify_service_grants(conn: AsyncConnection, account: str, expected: GrantSet) -> None:
    """只查当前主体与授权；额外激活的角色即使未显示在直接表权限中也不放行。"""
    identity = (await conn.exec_driver_sql("SELECT CURRENT_USER(), CURRENT_ROLE()")).one()
    if not identity[0].startswith(account + "@") or identity[1] != "NONE":
        raise ValueError("service_identity_invalid")
    rows = (await conn.exec_driver_sql("SHOW GRANTS")).scalars()
    validate_service_grants(list(rows), account, expected)
