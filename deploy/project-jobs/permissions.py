"""只生成固定的 MySQL 8.4 专户授权脚本，不连数据库、不建表、不处理密码。"""

import argparse
from ipaddress import IPv4Network

TASKS = {"afei": "afei_life_tick", "admin": "automation_run", "desk": "workspace_research_check"}
FIELDS = (
    "queue,task_name,payload,status,idempotency_key,priority,run_at,attempts,max_attempts,"
    "locked_at,locked_by,last_error,result,finished_at,created_at,updated_at"
)
UPDATE = "status,attempts,locked_at,locked_by,updated_at,last_error,run_at,finished_at,result"
LOG = "job_id,event,message,data,created_at"


def rights(project):
    """专户固定权限，生成 SQL 和镜像启动清单使用同一份；空列串表示整表操作。"""
    if project not in TASKS:
        raise ValueError("invalid_job_role")
    # 自动化入队必须在取得自增号后把 job_id 回填载荷，其他角色不授 UPDATE(payload)。
    queue = f"pl_{project}_jobs_queue"
    update = UPDATE + (",payload" if project == "admin" else "")
    policy = {
        queue: {"SELECT": "", "INSERT": FIELDS, "UPDATE": update},
        f"pl_{project}_jobs_log": {"EXECUTE": ""},
    }
    if project == "admin":
        policy.update({
            "pl_admin_content_runs": {"SELECT": ""},
            "users": {"SELECT": "id,status,role"},
            "automation_workflows": {"SELECT": "", "UPDATE": "last_job_id,next_run_at,updated_at"},
            "automation_revisions": {"SELECT": ""},
            "automation_candidates": {"SELECT": "", "INSERT": ""},
            "audit_logs": {"INSERT": ""},
            "catalog_categories": {"SELECT": "id,name,is_visible"},
            "catalog_projects": {"SELECT": "id,slug,name,category_id,destination_url,icon_upload_id,is_visible,destination_kind"},
        })
    elif project == "desk":
        policy.update({
            "pl_research_lock": {"EXECUTE": ""},
            "pl_research_mail": {"EXECUTE": ""},
            "workspace_research_subscriptions": {
                "SELECT": "", "UPDATE": "next_at,usage_month,checks_used,latest,updated_at",
            },
            "workspace_research_events": {
                "SELECT": "", "INSERT": "",
                "UPDATE": "finding,checked_at,source_issue,registered_release_id,previous,release,updated_at",
            },
        })
    else:
        # 阿废原互动时间窗使用 FOR UPDATE，沿用现有 expires_at 单列加锁授权。
        policy.update({
            "afei_world": {"SELECT": "", "UPDATE": ""},
            "afei_interactions": {"SELECT": "action_type,expires_at,created_at", "UPDATE": "expires_at"},
            "afei_events": {"INSERT": ""},
        })
    return policy


def queue(project, guard, marker):
    """每个定义者单独锁定。限制可见和可写行、任务类型、队列与幂等键前缀。"""
    prefix = {"afei": "scheduled:afei_life_tick:", "admin": "automation:", "desk": "research:check:"}[project]
    view = f"pl_{project}_jobs_queue"
    update = rights(project)[view]["UPDATE"]
    comment = f" COMMENT '{marker}'" if marker else ""
    yield f"CREATE USER {guard} ACCOUNT LOCK{comment};"
    yield f"GRANT SELECT (id,{FIELDS}), INSERT ({FIELDS}), UPDATE ({update}) ON parallellines.background_jobs TO {guard};"
    # 视图显式包含自增 id，便于 INSERT 后 ORM 获取真实任务号；业务账号不能自行指定 id。
    scope = f"queue='maintenance' AND task_name='{TASKS[project]}' AND LEFT(idempotency_key,{len(prefix)})='{prefix}'"
    yield f"""CREATE ALGORITHM=MERGE DEFINER={guard} SQL SECURITY DEFINER VIEW parallellines.{view} AS
SELECT id,{FIELDS} FROM parallellines.background_jobs
WHERE {scope}
WITH CASCADED CHECK OPTION;"""
    # 不能让调用者凭其他业务的任务号写入伪造日志。过程只做条件插入，不自行提交。
    yield f"GRANT INSERT ({LOG}) ON parallellines.background_job_logs TO {guard};"
    proc = f"parallellines.pl_{project}_jobs_log"
    yield f"""DELIMITER //
CREATE DEFINER={guard} PROCEDURE {proc}(
    IN p_id BIGINT, IN p_event VARCHAR(64), IN p_message TEXT, IN p_data JSON, IN p_time DATETIME)
MODIFIES SQL DATA SQL SECURITY DEFINER
BEGIN
    INSERT INTO parallellines.background_job_logs ({LOG})
    SELECT id,p_event,p_message,p_data,p_time FROM parallellines.background_jobs
    WHERE id=p_id AND {scope} AND p_event IN ('enqueued','started','retry','dead','succeeded');
    IF ROW_COUNT()<>1 THEN
        SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT='job_log_scope';
    END IF;
END//
DELIMITER ;
GRANT EXECUTE ON PROCEDURE {proc} TO {guard};"""


def admin(guard):
    """自动化只读内容任务的回执，不暴露原始 payload、错误正文、幂等键和执行人。"""
    yield f"""CREATE ALGORITHM=MERGE DEFINER={guard} SQL SECURITY DEFINER VIEW parallellines.pl_admin_content_runs AS
SELECT id,queue,task_name,status,attempts,max_attempts,created_at,run_at,locked_at,finished_at,
       JSON_OBJECT('channel',payload->'$.channel') AS payload,
       JSON_OBJECT('channel',result->'$.channel','status',result->'$.status','skipped',result->'$.skipped',
                   'topic_id',result->'$.topic_id','count',result->'$.count','dry_run',result->'$.dry_run',
                   'publish_mode',result->'$.publish_mode','results',
                   IF(JSON_LENGTH(result->'$.results')=1,
                      JSON_ARRAY(JSON_OBJECT('status',result->'$.results[0].status',
                                             'topic_id',result->'$.results[0].topic_id')),NULL)) AS result,
       NULL AS last_error
FROM parallellines.background_jobs WHERE queue='community_content' AND task_name='community_content_slot';"""


def research(guard):
    """检查器只写检查结果；邮件登记必须命中本次事件，沿用原投递幂等键和单次尝试。"""
    yield f"GRANT SELECT (id,status,role) ON parallellines.users TO {guard};"
    yield f"GRANT LOCK TABLES ON parallellines.* TO {guard};"
    yield f"""GRANT SELECT (id,email,finding,registered_release_id), UPDATE (email,updated_at)
ON parallellines.workspace_research_events TO {guard};"""
    yield f"""DELIMITER //
CREATE DEFINER={guard} PROCEDURE parallellines.pl_research_lock(IN p_user BIGINT)
READS SQL DATA SQL SECURITY DEFINER
BEGIN
    SELECT CAST(id AS CHAR) AS id,status,role FROM parallellines.users WHERE id=p_user FOR UPDATE;
END//
CREATE DEFINER={guard} PROCEDURE parallellines.pl_research_mail(IN p_event BIGINT, IN p_now DATETIME)
MODIFIES SQL DATA SQL SECURITY DEFINER
BEGIN
    DECLARE job BIGINT;
    UPDATE parallellines.workspace_research_events SET email='queued',updated_at=p_now
    WHERE id=p_event AND email='not_requested' AND finding='changed' AND registered_release_id IS NOT NULL;
    IF ROW_COUNT()<>1 THEN
        SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT='research_mail_not_eligible';
    END IF;
    INSERT INTO parallellines.background_jobs
        (queue,task_name,payload,status,idempotency_key,priority,run_at,attempts,max_attempts,created_at,updated_at)
    VALUES ('mail','workspace_research_mail',JSON_OBJECT('event_id',CAST(p_event AS CHAR)),
            'queued',CONCAT('research:mail:',p_event),100,p_now,0,1,p_now,p_now);
    SET job=LAST_INSERT_ID();
    INSERT INTO parallellines.background_job_logs (job_id,event,message,data,created_at)
    VALUES (job,'enqueued','Job queued',JSON_OBJECT('queue','mail','task_name','workspace_research_mail'),p_now);
END//
DELIMITER ;"""
    for routine in ("pl_research_lock", "pl_research_mail"):
        yield f"GRANT EXECUTE ON PROCEDURE parallellines.{routine} TO {guard};"


def statements(project, network, marker=None):
    """输入固定项目与已确认私有 IPv4 网段。目标专户须先独立建好并保持锁定。"""
    subnet = IPv4Network(network)
    if project not in TASKS or not subnet.is_private or subnet.prefixlen < 8:
        raise ValueError("invalid_job_grant_target")
    if marker is not None:
        import re

        if not re.fullmatch("jobs-[0-9a-f]{32}", marker):
            raise ValueError("invalid_job_account_marker")
    account = f"'pl_{project}_jobs'@'{subnet}'"
    guard = f"'pl_{project}_jobs_guard'@'localhost'"
    yield from queue(project, guard, marker)
    if project == "admin":
        yield from admin(guard)
    elif project == "desk":
        yield from research(guard)
    for name, rules in rights(project).items():
        if "EXECUTE" in rules:
            yield f"GRANT EXECUTE ON PROCEDURE parallellines.{name} TO {account};"
            continue
        clauses = []
        for op, fields in rules.items():
            columns = ",".join(f"`{column}`" for column in fields.split(","))
            clauses.append(f"{op} ({columns})" if fields else op)
        yield f"GRANT {', '.join(clauses)} ON parallellines.{name} TO {account};"


if __name__ == "__main__":
    parser = argparse.ArgumentParser()
    parser.add_argument("project", choices=TASKS)
    parser.add_argument("--network", required=True)
    args = parser.parse_args()
    print("\n".join(statements(args.project, args.network)))
