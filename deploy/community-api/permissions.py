"""圈子运行账号的固定授权。只生成语句，执行环境由调用入口单独限定。"""

import re
from ipaddress import IPv4Network

from community_api.access import EXPECTED


def grant_statements(network: IPv4Network) -> list[str]:
    """限定到受控私网，按应用清单逐表生成授权；不允许任意表名、整库或转授。"""
    if not network.is_private or network.is_loopback or network.prefixlen < 16:
        raise ValueError("invalid_network")
    result = []
    for table in sorted(set().union(*EXPECTED.values())):
        if not re.fullmatch("[a-z_]+", table):
            raise ValueError("invalid_table")
        clauses = []
        for verb, tables in EXPECTED.items():
            if table not in tables:
                continue
            if verb == "DELETE" and tables[table] is None:
                clauses.append(verb)
                continue
            columns = tables[table]
            if verb not in ("INSERT", "UPDATE", "SELECT") or not columns or not all(
                re.fullmatch("[a-z_]+", col) for col in columns
            ):
                raise ValueError("invalid_column_grant")
            names = ", ".join(f"`{col}`" for col in sorted(columns))
            clauses.append(f"{verb} ({names})")
        result.append(
            f"GRANT {', '.join(clauses)} ON `parallellines`.`{table}` TO 'pl_space'@'{network}'"
        )
    return result
