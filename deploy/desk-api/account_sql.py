"""工作台账号、锁定过程和回收条件。只处理受信固定表列、核准的私网及本次随机标记。"""

from pathlib import Path
import re
import sys

REPO = Path(__file__).resolve().parents[2]
sys.path[:0] = [str(REPO / "deploy/catalog-api"), str(REPO / "apps/api/desk_api")]

try:
    from access import expected_privileges, parse_privileges, validate_privileges
    from prepare_account import Stop as Stop, database as database, docker as docker, mysql, require
finally:
    del sys.path[:2]

GUARD = "'pl_desk_guard'@'localhost'"
ROUTINE = "`parallellines`.`pl_desk_lock`"
FIND_ROUTINE = (
    " FROM information_schema.ROUTINES WHERE ROUTINE_SCHEMA='parallellines' "
    "AND ROUTINE_NAME='pl_desk_lock'"
)

# 过程只取得两个主键上的排他锁；不写数据，不改变调用者事务，不向驱动返回额外结果集。
BODY = """BEGIN
    DECLARE locked_id BIGINT;
    DECLARE CONTINUE HANDLER FOR NOT FOUND SET locked_id = NULL;
    SELECT id INTO locked_id FROM parallellines.user_sessions WHERE id = p_sid FOR UPDATE;
    SELECT id INTO locked_id FROM parallellines.users WHERE id = p_uid FOR UPDATE;
END"""


def vacant(cid):
    """任何来源的同名用户、同名函数/过程或强制角色都会阻止安装。"""
    require(mysql(cid, "SELECT @@version LIKE '8.4.%', @@global.mandatory_roles = ''") == "1\t1",
            "unsupported_mysql")
    require(mysql(cid, "SELECT COUNT(*) FROM mysql.user WHERE User IN ('pl_desk','pl_desk_guard')")
            == "0", "account_exists")
    require(mysql(cid, "SELECT COUNT(*)" + FIND_ROUTINE) == "0", "routine_exists")


def user(network):
    """数据库来源由受控容器网络探测取得，不允许通配主机或工作流提供的 SQL。"""
    require(re.fullmatch(r"[0-9.]+/[0-9]+", network), "invalid_network")
    return "'pl_desk'@'" + network + "'"


def table_grants(expected):
    """按进程内固定白名单生成每张表的授权子句，不从数据库返回值生成 SQL。"""
    for table in sorted(set().union(*expected.values())):
        parts = []
        for verb, policy in expected.items():
            if table in policy:
                cols = policy[table]
                suffix = "" if cols is None else " (" + ", ".join(
                    "`" + col + "`" for col in sorted(cols)
                ) + ")"
                parts.append(verb + suffix)
        yield table, ", ".join(parts) + " ON `parallellines`.`" + table + "`"


def grant_sql(network, *, mini_share_enabled=False, research_enabled=False):
    """首次开户使用完整授权，包括只写入队日志表及固定锁过程。"""
    account = user(network)
    expected = expected_privileges(mini_share_enabled=mini_share_enabled, research_enabled=research_enabled)
    grants = ["GRANT " + clause + " TO " + account for _, clause in table_grants(expected)]
    grants.append(f"GRANT EXECUTE ON PROCEDURE {ROUTINE} TO {account}")
    return ";\n".join(grants)


def change_extended(cid, network, marker, original, features, *, restore):
    """停机后逐表交接；中断时只收回已完整增加的表列，不碰本项目原有权限和共享锁过程。"""
    account = user(network)
    require(owns_user(cid, "pl_desk", network, marker) and owns_procedure(cid, marker), "mysql_owner")
    require(mysql(cid, "SELECT COUNT(*) FROM performance_schema.threads WHERE PROCESSLIST_USER='pl_desk'")
            == "0", "desk_in_use")
    before = expected_privileges(**original)
    after = expected_privileges(**features)
    require(all(features.get(key) is value for key, value in original.items()), "original_policy_changed")
    actual = parse_privileges(mysql(cid, "SHOW GRANTS FOR " + account).splitlines())
    base = set().union(*before.values())
    granted = set().union(*actual.values()) - base
    # 每条 GRANT 只含一张表，失败可能只完成前几张；不接受额外权限或缺失的原权限。
    allowed = {verb: {**before[verb], **{k: v for k, v in policy.items() if k in granted}}
               for verb, policy in after.items()}
    require(actual == allowed and (restore or not granted), "unexpected_desk_grants")
    for table, clause in table_grants(after):
        if table in base:
            continue
        if not restore:
            install(cid, "GRANT " + clause + " TO " + account, "extend")
        elif table in granted:
            install(cid, "REVOKE " + clause + " FROM " + account, "restore")
    verify(cid, network, marker, **(original if restore else features))


def owns_user(cid, name, host, marker):
    """同名或同网段不足以认领：必须有本次创建的随机注释。"""
    return mysql(cid, (
        "SELECT COUNT(*) FROM information_schema.USER_ATTRIBUTES "
        f"WHERE USER='{name}' AND HOST='{host}' AND JSON_UNQUOTE(JSON_EXTRACT(ATTRIBUTE,'$.comment'))='{marker}'"
    )) == "1"


def owns_procedure(cid, marker):
    """核准本次定义者、标记和固定加锁体，拒绝操作同名或被替换的过程。"""
    return mysql(cid, "SELECT COUNT(*)" + FIND_ROUTINE + (
        " AND ROUTINE_TYPE='PROCEDURE' AND DEFINER='pl_desk_guard@localhost' "
        f"AND SECURITY_TYPE='DEFINER' AND ROUTINE_COMMENT='{marker}' "
        f"AND HEX(ROUTINE_DEFINITION)='{BODY.encode().hex().upper()}'"
    )) == "1"


def install(cid, statement, stage):
    """将授权和过程装入错误映射为固定阶段，不暴露 SQL 或驱动回显。"""
    try:
        mysql(cid, statement)
    except Exception:
        raise Stop(stage + "_failed") from None


def create(cid, network, marker, *, mini_share_enabled=False, research_enabled=False):
    """先建两个锁定账号；只有业务账号通过完整核对后才会解锁，定义者永不登录。"""
    account = user(network)
    result = mysql(cid, f"CREATE USER {account} IDENTIFIED BY RANDOM PASSWORD "
                   f"WITH MAX_USER_CONNECTIONS 2 ACCOUNT LOCK COMMENT '{marker}'")
    fields = result.split("\t")
    require(len(fields) == 4 and fields[:2] == ["pl_desk", network]
            and fields[3] == "1" and len(fields[2]) >= 20 and fields[2].isprintable(),
            "generation_failed")
    install(cid, f"CREATE USER {GUARD} IDENTIFIED BY RANDOM PASSWORD ACCOUNT LOCK COMMENT '{marker}'", "guard_create")
    require(owns_user(cid, "pl_desk_guard", "localhost", marker)
            and owns_user(cid, "pl_desk", network, marker), "created_identity")
    # LOCK TABLES 只能在库级授予。仅限不可登录的定义者，另外只授两张表的 id 列。
    install(cid, f"GRANT LOCK TABLES ON `parallellines`.* TO {GUARD};\n"
          f"GRANT SELECT (id) ON `parallellines`.`users` TO {GUARD};\n"
          f"GRANT SELECT (id) ON `parallellines`.`user_sessions` TO {GUARD}", "guard_rights")
    install(cid, f"DELIMITER //\nCREATE DEFINER={GUARD} PROCEDURE {ROUTINE}(IN p_sid BIGINT, IN p_uid BIGINT)\n"
          f"READS SQL DATA SQL SECURITY DEFINER COMMENT '{marker}'\n{BODY}//\nDELIMITER ;\n"
          f"GRANT EXECUTE ON PROCEDURE {ROUTINE} TO {GUARD}", "procedure_install")
    grants = grant_sql(network, mini_share_enabled=mini_share_enabled, research_enabled=research_enabled)
    install(cid, grants, "service_grants")
    return fields[2]


def verify(cid, network, marker, *, locked=False, mini_share_enabled=False, research_enabled=False):
    """对照完整授权、账号上限和定义者；仅用空参数验证固定过程，不锁业务数据。"""
    account = user(network)
    require(owns_user(cid, "pl_desk_guard", "localhost", marker)
            and owns_user(cid, "pl_desk", network, marker)
            and owns_procedure(cid, marker), "mysql_owner")
    require(mysql(cid, "SELECT max_user_connections,account_locked FROM mysql.user "
                  f"WHERE User='pl_desk' AND Host='{network}'") == ("2\tY" if locked else "2\tN"),
            "desk_limit")
    require(mysql(cid, "SELECT account_locked FROM mysql.user WHERE User='pl_desk_guard' "
                  "AND Host='localhost'") == "Y", "guard_unlocked")
    require(mysql(cid, "SELECT @@global.mandatory_roles = ''") == "1", "mandatory_roles")
    grants = mysql(cid, "SHOW GRANTS FOR " + GUARD)
    actual = {line.replace("`", "").replace("'", "").partition(" TO ")[0] for line in grants.splitlines()}
    require(actual == {
        "GRANT USAGE ON *.*", "GRANT LOCK TABLES ON parallellines.*",
        "GRANT EXECUTE ON PROCEDURE parallellines.pl_desk_lock",
        "GRANT SELECT (id) ON parallellines.users", "GRANT SELECT (id) ON parallellines.user_sessions",
    }, "guard_grants")
    validate_privileges(mysql(cid, "SHOW GRANTS FOR " + account).splitlines(),
                        mini_share_enabled=mini_share_enabled, research_enabled=research_enabled)
    install(cid, f"CALL {ROUTINE}(NULL, NULL)", "routine_call")


def require_exclusive_lock(cid):
    """首装撤销前和回收时均按实际授权检查锁过程，不能通过其他应用的文件名推断。"""
    require(mysql(cid, "SELECT COUNT(*) FROM mysql.procs_priv WHERE Db='parallellines' "
                  "AND Routine_type='PROCEDURE' AND Routine_name='pl_desk_lock' "
                  "AND User NOT IN ('pl_desk','pl_desk_guard') AND CONCAT(User,'@',Host)<>CURRENT_USER()")
            == "0", "routine_in_use")


def cleanup(cid, network, marker):
    """仅回收成功认领且没有在用连接的本批次对象，不清空表或更改存量用户。"""
    account = user(network)
    service = owns_user(cid, "pl_desk", network, marker)
    guard = owns_user(cid, "pl_desk_guard", "localhost", marker)
    procedure = owns_procedure(cid, marker)
    require(mysql(cid, "SELECT COUNT(*) FROM mysql.user WHERE User IN ('pl_desk','pl_desk_guard')")
            == str(int(service) + int(guard)), "unowned_user")
    require(mysql(cid, "SELECT COUNT(*)" + FIND_ROUTINE) == str(int(procedure)), "unowned_routine")
    if procedure:
        # 许愿星也使用该过程锁建树人；存在其他受托账号时不能连同工作台首装一起清除。
        require_exclusive_lock(cid)
    if service:
        require(mysql(cid, "SELECT COUNT(*) FROM performance_schema.threads "
                      "WHERE PROCESSLIST_USER='pl_desk'") == "0", "desk_in_use")
        mysql(cid, "DROP USER " + account)
    if procedure:
        mysql(cid, "DROP PROCEDURE " + ROUTINE)
    if guard:
        mysql(cid, "DROP USER " + GUARD)
    vacant(cid)
