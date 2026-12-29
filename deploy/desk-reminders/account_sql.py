"""提醒单独配额和行级边界。只创建受限账号、视图、日志过程，不更改存量表和队列。"""

from pathlib import Path
import re
import sys

REPO = Path(__file__).resolve().parents[2]
sys.path.insert(0, str(REPO / "deploy/catalog-api"))
from prepare_account import Stop, database, docker, mysql, require

GUARD = "'pl_reminders_guard'@'localhost'"
USERS = " FROM mysql.user WHERE User IN ('pl_reminders','pl_reminders_guard')"
OBJECTS = (
    " FROM information_schema.TABLES WHERE TABLE_SCHEMA='parallellines' AND TABLE_NAME IN "
    "('pl_reminders_jobs','pl_reminders_email','pl_reminders_push')"
)
PROCEDURES = (
    " FROM information_schema.ROUTINES WHERE ROUTINE_SCHEMA='parallellines' "
    "AND ROUTINE_NAME IN ('pl_reminders_enqueue','pl_reminders_claim','pl_reminders_finish',"
    "'pl_reminders_push_result','pl_reminders_log','pl_reminders_email','pl_reminders_push')"
)

JOB_FIELDS = (
    "queue task_name payload status idempotency_key priority run_at attempts max_attempts locked_at "
    "locked_by last_error result finished_at created_at updated_at"
)
JOB_UPDATE = "status attempts locked_at locked_by updated_at last_error run_at finished_at result"
PUSH_FIELDS = "id user_id endpoint p256dh auth_secret enabled updated_at"
PUSH_UPDATE = "enabled disabled_at last_sent_at updated_at"
JOBS = "queue='notifications' AND task_name='workspace_todo_send'"

# 业务账号不接触通用队列、日志表、验证码、令牌、用户邮箱或未绑定的推送密钥。
SERVICE_RIGHTS = {
    "SELECT": {
        "pl_reminders_jobs": None,
        "users": "id status",
        "user_email_preferences": "user_id email_enabled delivery_status quiet_hours_start quiet_hours_end",
        "workspace_todos": "user_id items preferences devices", "workspace_todo_reminders": None,
    },
    "UPDATE": {
        "workspace_todo_reminders": "queued_at next_at occurrence updated_at",
    },
    "DELETE": {"workspace_todo_reminders": None},
}

# 定义者始终锁定，只有固定的视图与过程以此身份执行。不得获得账号或令牌的写权。
GUARD_RIGHTS = {
    "SELECT": {
        "background_jobs": "id " + JOB_FIELDS,
        "user_sessions": "id user_id revoked_at created_at",
        "push_subscriptions": PUSH_FIELDS + " disabled_at last_sent_at",
        "workspace_todos": "user_id devices preferences", "users": "id status role email",
        "email_verification_codes": "user_id email consumed_at expires_at",
        "user_security_tokens": "user_id email consumed_at expires_at purpose payload",
    },
    "INSERT": {
        "background_jobs": JOB_FIELDS,
        "background_job_logs": "job_id event message data created_at",
    },
    "UPDATE": {"background_jobs": JOB_UPDATE, "push_subscriptions": PUSH_UPDATE},
}

# 原证明约束来自 SqlChatSsoRepository.get_user 和 verified_email_change。
# 无效 JSON、非布尔 true、旧地址及已过期核销均不能证明当前地址。禁邮与静默时段仍由投递端核对。
EMAIL = """
SELECT LOWER(u.email) AS email
FROM parallellines.users AS u
JOIN parallellines.workspace_todos AS w ON w.user_id = u.id
WHERE u.id=p_uid AND CAST(u.status AS BINARY)='active' AND CAST(u.role AS BINARY) IN ('admin','user','moderator')
AND u.email IS NOT NULL AND LENGTH(u.email)>0
AND JSON_TYPE(JSON_EXTRACT(w.preferences, '$.email'))='BOOLEAN'
AND JSON_UNQUOTE(JSON_EXTRACT(w.preferences,'$.email'))='true'
AND (
    EXISTS (
        SELECT c.user_id FROM parallellines.email_verification_codes AS c
        WHERE c.user_id=u.id AND LOWER(c.email)=LOWER(u.email)
        AND c.consumed_at IS NOT NULL AND c.consumed_at<=c.expires_at
    ) OR EXISTS (
        SELECT t.user_id FROM parallellines.user_security_tokens AS t
        WHERE t.user_id=u.id AND t.purpose='email_change' AND LOWER(t.email)=LOWER(u.email)
        AND t.consumed_at IS NOT NULL AND t.consumed_at<=t.expires_at
        AND CASE WHEN JSON_VALID(t.payload) THEN
            JSON_TYPE(JSON_EXTRACT(t.payload,'$.email_verified'))='BOOLEAN'
            AND JSON_UNQUOTE(JSON_EXTRACT(t.payload,'$.email_verified'))='true'
            AND JSON_TYPE(JSON_EXTRACT(t.payload,'$.new_email'))='STRING'
            AND CAST(LOWER(JSON_UNQUOTE(JSON_EXTRACT(t.payload,'$.new_email'))) AS BINARY)
                =CAST(LOWER(u.email) AS BINARY)
        ELSE FALSE END
    )
)
"""

# 绑定以同一 user_id 下的 devices.*.sub 为准。仅暴露本人的待办设备，不扩大到普通推送订阅。
PUSH = """
SELECT p.id,p.user_id,p.endpoint,p.p256dh,p.auth_secret,p.enabled,p.updated_at
FROM parallellines.push_subscriptions AS p
JOIN parallellines.workspace_todos AS w ON w.user_id=p.user_id
JOIN parallellines.user_sessions AS s ON s.user_id=p.user_id
WHERE p.user_id=p_uid AND p.id=p_sub AND p.enabled=1 AND s.id=p_sid
AND s.revoked_at IS NULL AND s.created_at>p_since
AND JSON_CONTAINS(JSON_EXTRACT(w.devices,'$.*.sub'), JSON_QUOTE(CAST(p.id AS CHAR)))=1
"""

# 行范围通过只读视图和专属写过程隔离。写过程必须和调度权在同一物理连接，
# 无 COMMIT 或重放；任务、日志和下一次提醒时间仍由应用在同一事务提交。
LOCK_CHECK = """IF NOT (IS_USED_LOCK('parallellines:workspace-todo:v1') <=> CONNECTION_ID()) THEN
    SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT='reminder_lock_lost';
END IF;"""

# 按主键固定投递目标，执行器不能枚举整份已验证邮箱或推送端点。
READ_ONLY = {"pl_reminders_email", "pl_reminders_push"}
PROCS = {
    "pl_reminders_email": ("IN p_uid BIGINT", EMAIL.strip() + ";"),
    "pl_reminders_push": ("IN p_uid BIGINT, IN p_sub BIGINT, IN p_sid BIGINT, IN p_since DATETIME(6)",
                          PUSH.strip() + ";"),
    "pl_reminders_enqueue": (
        "IN p_payload JSON, IN p_key VARCHAR(255), IN p_priority INT, IN p_max INT, IN p_time DATETIME",
        """IF p_key IS NULL OR p_key NOT LIKE 'todo:%' OR p_priority<>35 OR p_max NOT IN (1,3) THEN
    SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT='reminder_enqueue_scope';
END IF;
INSERT INTO parallellines.background_jobs
    (queue,task_name,payload,status,idempotency_key,priority,run_at,attempts,max_attempts,created_at,updated_at)
VALUES ('notifications','workspace_todo_send',p_payload,'queued',p_key,p_priority,p_time,0,p_max,p_time,p_time);
SELECT LAST_INSERT_ID() AS id;""",
    ),
    "pl_reminders_claim": (
        "IN p_id BIGINT, IN p_worker VARCHAR(128), IN p_time DATETIME",
        f"""UPDATE parallellines.background_jobs
SET status='running',locked_at=p_time,locked_by=p_worker,attempts=attempts+1,updated_at=p_time
WHERE id=p_id AND {JOBS} AND p_worker='desk-reminders' AND status='queued' AND run_at<=p_time;
SELECT ROW_COUNT() AS affected;""",
    ),
    "pl_reminders_finish": (
        "IN p_id BIGINT, IN p_worker VARCHAR(128), IN p_status VARCHAR(32), IN p_result JSON, "
        "IN p_error TEXT, IN p_run_at DATETIME, IN p_time DATETIME",
        f"""UPDATE parallellines.background_jobs
SET status=p_status,locked_at=NULL,locked_by=NULL,updated_at=p_time,
    run_at=IF(p_status='queued',p_run_at,run_at),finished_at=IF(p_status='queued',NULL,p_time),
    result=IF(p_status='succeeded',p_result,NULL),last_error=IF(p_status='succeeded',NULL,p_error)
WHERE id=p_id AND {JOBS} AND status='running' AND locked_by=p_worker AND p_worker='desk-reminders'
AND (p_status='succeeded' OR (p_status='dead' AND attempts>=max_attempts)
     OR (p_status='queued' AND attempts<max_attempts AND p_run_at IS NOT NULL));
SELECT ROW_COUNT() AS affected;""",
    ),
    "pl_reminders_log": (
        "IN p_id BIGINT, IN p_event VARCHAR(64), IN p_message TEXT, IN p_data JSON, IN p_time DATETIME",
        f"""INSERT INTO parallellines.background_job_logs (job_id,event,message,data,created_at)
SELECT id,p_event,p_message,p_data,p_time FROM parallellines.background_jobs
WHERE id=p_id AND {JOBS};
IF ROW_COUNT() <> 1 THEN
    SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT='reminder_log_scope';
END IF;""",
    ),
    "pl_reminders_push_result": (
        "IN p_id BIGINT, IN p_uid BIGINT, IN p_version DATETIME, IN p_disabled TINYINT, IN p_time DATETIME",
        """UPDATE parallellines.push_subscriptions AS p
JOIN parallellines.workspace_todos AS w ON w.user_id=p.user_id
SET p.disabled_at=IF(p_disabled=1,p_time,p.disabled_at),p.enabled=IF(p_disabled=1,0,p.enabled),
    p.last_sent_at=IF(p_disabled=0,p_time,p.last_sent_at),p.updated_at=p_time
WHERE p.id=p_id AND p.user_id=p_uid AND p.updated_at=p_version AND p_disabled IN (0,1)
AND JSON_CONTAINS(JSON_EXTRACT(w.devices,'$.*.sub'), JSON_QUOTE(CAST(p.id AS CHAR)))=1;""",
    ),
}


def body(name):
    """为每个受限过程装入同一个所有权检查，并用于后续逐字核对。"""
    # 启动只用 NULL 复核权限，主键不可能命中；实际目标必须持有本轮调度锁。
    guard = ("IF p_uid IS NOT NULL THEN\n" + LOCK_CHECK + "\nEND IF;") if name in READ_ONLY else LOCK_CHECK
    return f"BEGIN\n{guard}\n{PROCS[name][1]}\nEND"


def user(network):
    """仅按已核验的单个私有网段限制登录来源，不接受通配符。"""
    require(re.fullmatch(r"[0-9.]+/[0-9]+", network), "network")
    return "'pl_reminders'@'" + network + "'"


def vacant(cid):
    """同名账号、同名视图/表或同名过程均拒绝覆盖。"""
    require(mysql(cid, "SELECT @@version LIKE '8.4.%', @@global.mandatory_roles=''") == "1\t1",
            "unsupported_mysql")
    for query, reason in ((USERS, "account_exists"), (OBJECTS, "view_exists"), (PROCEDURES, "routine_exists")):
        require(mysql(cid, "SELECT COUNT(*)" + query) == "0", reason)


def rights_sql(policy, account):
    """仅从固定清单构造表、列级权限，不接受外部对象名或凭据。"""
    rows = []
    for table in sorted(set().union(*policy.values())):
        clauses = []
        for verb, tables in policy.items():
            if table in tables:
                names = tables[table]
                suffix = "" if names is None else " (" + ", ".join("`" + n + "`" for n in names.split()) + ")"
                clauses.append(verb + suffix)
        rows.append("GRANT " + ", ".join(clauses) + " ON `parallellines`.`" + table + "` TO " + account)
    return ";\n".join(rows)


def check_grants(lines, policy, account):
    """SHOW GRANTS 的行序和列序可变，权限集合与授权对象必须精确相同。"""
    expect = {(op, name): set(fields.split()) if fields else None
              for op, items in policy.items() for name, fields in items.items()}
    for name in PROCS:
        expect["EXECUTE", name] = None
    actual = {}
    for line in lines.splitlines():
        grants, _, subject = line.replace("`", "").replace("'", "").partition(" TO ")
        require(subject == account.replace("'", ""), "grantee")
        if grants == "GRANT USAGE ON *.*":
            continue
        proc = re.fullmatch(r"GRANT EXECUTE ON PROCEDURE parallellines[.]([a-z_]+)", grants)
        if proc:
            actual["EXECUTE", proc[1]] = None
            continue
        match = re.fullmatch(r"GRANT (.+) ON parallellines[.]([a-z_]+)", grants)
        require(match, "unexpected_scope")
        for clause in re.split(r",\s*(?=[A-Z])", match[1]):
            part = re.fullmatch(r"(SELECT|INSERT|UPDATE|DELETE)(?:\s*\(([a-z0-9_, ]+)\))?", clause)
            require(part and (part[1], match[2]) not in actual, "unexpected_grant")
            actual[part[1], match[2]] = set(part[2].replace(",", " ").split()) if part[2] else None
    require(actual == expect, "grant_mismatch")


def owns_user(cid, name, host, marker):
    """真实账号来源及本轮随机标记必须同时符合。"""
    return mysql(cid, "SELECT COUNT(*) FROM information_schema.USER_ATTRIBUTES "
                 f"WHERE USER='{name}' AND HOST='{host}' AND "
                 f"JSON_UNQUOTE(JSON_EXTRACT(ATTRIBUTE,'$.comment'))='{marker}'") == "1"


def owned_views(cid, marker):
    """检查定义者和视图正文中的随机归属标记，业务账号只有 SELECT。"""
    rows = mysql(cid, "SELECT TABLE_NAME FROM information_schema.VIEWS "
                 "WHERE TABLE_SCHEMA='parallellines' AND TABLE_NAME IN "
                 "('pl_reminders_jobs','pl_reminders_email','pl_reminders_push') "
                 "AND SECURITY_TYPE='DEFINER' AND DEFINER='pl_reminders_guard@localhost' "
                 f"AND INSTR(VIEW_DEFINITION,'{marker}')>0")
    return set(rows.splitlines())


def owned_procs(cid, marker):
    """仅认本次创建的固定过程，并与受信的原程序逐字比对。"""
    rows = mysql(cid, "SELECT ROUTINE_NAME, HEX(ROUTINE_DEFINITION)" + PROCEDURES + (
        " AND ROUTINE_TYPE='PROCEDURE' AND DEFINER='pl_reminders_guard@localhost' "
        f"AND SECURITY_TYPE='DEFINER' AND ROUTINE_COMMENT='{marker}'"
    ))
    found = set()
    for row in rows.splitlines():
        name, content = row.split("\t")
        require(name in PROCS and body(name).encode().hex().upper() == content, "routine_drift")
        found.add(name)
    return found


def install(cid, statement, phase):
    """只上报已审阶段，禁止泄露授权命令或 SQL 错误。"""
    try:
        mysql(cid, statement)
    except Exception:
        raise Stop(phase + "_failed") from None


def create(cid, network, marker):
    """先锁定两账号，再以专属定义者限定队列、邮箱和订阅；执行器验收前不解锁。"""
    account = user(network)
    result = mysql(cid, f"CREATE USER {account} IDENTIFIED BY RANDOM PASSWORD "
                   f"WITH MAX_USER_CONNECTIONS 1 ACCOUNT LOCK COMMENT '{marker}'")
    fields = result.split("\t")
    require(len(fields) == 4 and fields[:2] == ["pl_reminders", network] and fields[3] == "1"
            and len(fields[2]) >= 20 and fields[2].isprintable(), "password_generation")
    install(cid, f"CREATE USER {GUARD} IDENTIFIED BY RANDOM PASSWORD ACCOUNT LOCK COMMENT '{marker}'",
            "guard_create")
    require(owns_user(cid, "pl_reminders", network, marker)
            and owns_user(cid, "pl_reminders_guard", "localhost", marker), "created_identity")
    install(cid, rights_sql(GUARD_RIGHTS, GUARD), "guard_grants")
    columns = "id," + ",".join("`" + n + "`" for n in JOB_FIELDS.split())
    jobs = f"SELECT {columns} FROM parallellines.background_jobs WHERE {JOBS}"
    # 仅队列保留行级只读视图，凭据读取走定参过程。
    install(cid, f"CREATE DEFINER={GUARD} SQL SECURITY DEFINER VIEW parallellines.pl_reminders_jobs "
            f"AS {jobs} AND '{marker}'='{marker}'", "pl_reminders_jobs")
    install(cid, rights_sql(SERVICE_RIGHTS, account), "service_grants")
    for name, (params, _) in PROCS.items():
        routine = f"`parallellines`.`{name}`"
        access = "READS SQL DATA" if name in READ_ONLY else "MODIFIES SQL DATA"
        install(cid, f"DELIMITER //\nCREATE DEFINER={GUARD} PROCEDURE {routine}({params})\n"
                f"{access} SQL SECURITY DEFINER COMMENT '{marker}'\n{body(name)}//\nDELIMITER ;\n"
                f"GRANT EXECUTE ON PROCEDURE {routine} TO {GUARD};\n"
                f"GRANT EXECUTE ON PROCEDURE {routine} TO {account}", name)
    return fields[2]


def verify(cid, network, marker, *, locked=False):
    """同时验证两方原始归属、完整权限、受限过程及 1 个连接上限，不触发实际投递。"""
    require(owns_user(cid, "pl_reminders_guard", "localhost", marker)
            and owns_user(cid, "pl_reminders", network, marker) and owned_procs(cid, marker) == PROCS.keys(),
            "mysql_owner")
    views = owned_views(cid, marker)
    require(views == {"pl_reminders_jobs"},
            "view_contract")
    require(mysql(cid, "SELECT max_user_connections,account_locked FROM mysql.user "
                  f"WHERE User='pl_reminders' AND Host='{network}'") == ("1\tY" if locked else "1\tN"),
            "reminder_limit")
    require(mysql(cid, "SELECT account_locked FROM mysql.user WHERE User='pl_reminders_guard' "
                  "AND Host='localhost'") == "Y", "guard_unlocked")
    require(mysql(cid, "SELECT @@global.mandatory_roles=''") == "1", "mandatory_roles")
    for target, policy in ((GUARD, GUARD_RIGHTS), (user(network), SERVICE_RIGHTS)):
        check_grants(mysql(cid, "SHOW GRANTS FOR " + target), policy, target)


def cleanup(cid, network, marker):
    """按依赖逆序仅撤本次已核实的对象；任一同名对象无法证明归属即停止。"""
    account = user(network)
    service = owns_user(cid, "pl_reminders", network, marker)
    guard = owns_user(cid, "pl_reminders_guard", "localhost", marker)
    procedures = owned_procs(cid, marker)
    views = owned_views(cid, marker)
    for query, count in ((USERS, int(service) + int(guard)), (PROCEDURES, len(procedures)), (OBJECTS, len(views))):
        require(mysql(cid, "SELECT COUNT(*)" + query) == str(count), "unknown_object")
    if service:
        require(mysql(cid, "SELECT COUNT(*) FROM performance_schema.threads "
                      "WHERE PROCESSLIST_USER='pl_reminders'") == "0", "reminders_connected")
        mysql(cid, "DROP USER " + account)
    for name in PROCS:
        if name in procedures:
            mysql(cid, f"DROP PROCEDURE `parallellines`.`{name}`")
    if "pl_reminders_jobs" in views:
        mysql(cid, "DROP VIEW parallellines.pl_reminders_jobs")
    if guard:
        mysql(cid, "DROP USER " + GUARD)
    vacant(cid)
