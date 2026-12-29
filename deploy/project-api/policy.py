"""六个业务进程的固定最小授权。ORM 投影与开户共用白名单，不扫描整库自动放权。"""

import ast
import re

PROJECTS = ("community", "admin", "afei", "wish-star", "dongjing", "parallel-life")
USER_BASE = "id created_at updated_at role status"
PROFILE = (" username avatar_url display_name bio website_url location level trust_level "
           "trust_level_changed_at points_balance experience_total is_persona persona_kind "
           "profile_visibility show_activity locale interface_theme last_seen_at")
ACCOUNT = {
    "community": USER_BASE + PROFILE,
    "admin": USER_BASE + PROFILE + " email phone_digest two_factor_enabled",
    "dongjing": USER_BASE + " trust_level",
    "parallel-life": USER_BASE + " bio",
    "wish-star": USER_BASE,
    "afei": USER_BASE,
}
SESSION = "id created_at updated_at user_id revoked_at"
CITY = "city_id city_name province country location_source location_updated_at"
AI_KEYS = ("~workspace:ai:active:*", "~workspace:ai:rate:*", "%W~workspace:ai:ticket:*")
AI_CMDS = ("+eval", "+get", "+incr", "+expire", "+del", "+set")
REDIS = {
    "community": (*AI_KEYS, "~workspace:ai:discussion:*", *AI_CMDS),
    "admin": (*AI_KEYS, "~workspace:ai:admin:*", "~parallellines:workspace:hot_list:v1:*", *AI_CMDS),
    "parallel-life": (*AI_KEYS, "~life:portrait:*", "~life:quote:*", "~life:fantasy:*", *AI_CMDS, "+getdel"),
    "afei": ("~afei:*", "+eval", "+hget", "+hset", "+get", "+set", "+incr", "+exists", "+expire"),
    "wish-star": ("~wish-tree:limit:*", "+eval", "+get", "+incr", "+expire"),
    "dongjing": (),
}


def project_user_model(name, data):
    """仅对隔离镜像的两个 ORM 实体延迟未授权列，禁止隐式续读；不改变原主站、表或迁移。"""
    tree = ast.parse(data)
    fields = {"User": set(ACCOUNT[name].split()), "UserSession": set(SESSION.split())}
    for cls in tree.body:
        if not isinstance(cls, ast.ClassDef) or cls.name not in fields:
            continue
        for field in cls.body:
            if not isinstance(field, ast.AnnAssign) or field.target.id in fields[cls.name]:
                continue
            call = field.value
            if not isinstance(call, ast.Call) or getattr(call.func, "id", None) != "mapped_column":
                raise ValueError("unexpected_account_mapping")
            if not any(k.arg == "deferred" for k in call.keywords):
                call.keywords.extend(ast.keyword(arg=k, value=ast.Constant(True))
                                     for k in ("deferred", "deferred_raiseload"))
    return (ast.unparse(tree) + "\n").encode()


def rights(project):
    """按业务读写集逐表给权。空列清单表示该业务表的完整操作；不授全库、DDL 或转授权。"""
    if project not in PROJECTS:
        raise ValueError("unknown_project")
    result = {}

    def allow(verbs, tables, columns=""):
        for table in tables.split():
            for verb in verbs.split():
                entry = result.setdefault(table, {})
                if verb in entry:
                    raise ValueError("duplicate_policy:" + table + ":" + verb)
                entry[verb] = set(columns.split())

    allow("SELECT", "users", ACCOUNT[project])
    allow("SELECT", "user_sessions", SESSION)
    if project == "afei":
        allow("SELECT UPDATE", "afei_world")
        allow("SELECT INSERT UPDATE", "afei_user_progress")
        allow("SELECT INSERT", "afei_events afei_interactions")
        # 当前读防止重复结算，不允许改动互动载荷或费用。
        allow("UPDATE", "afei_interactions", "expires_at")
    elif project == "wish-star":
        allow("SELECT INSERT", "wish_trees wish_tree_items wish_tree_lights")
        allow("UPDATE", "wish_trees", "title accepting updated_at")
        allow("UPDATE", "wish_tree_items", "removed_at text updated_at")
        allow("UPDATE", "wish_tree_lights", "created_at")
    elif project == "dongjing":
        allow("SELECT INSERT UPDATE", "dongjing_items dongjing_readers dongjing_inbox dongjing_reactions")
        allow("DELETE", "dongjing_reactions")
        allow("INSERT", "audit_logs rate_limit_events spam_actions")
        allow("SELECT", "screened_rules rate_limit_events")
    elif project == "community":
        # 空间、私信和讨论同一事务处理；上传只登记归属，不授对象读写权限。
        allow("SELECT INSERT UPDATE", """
            boards board_members board_invitations topics posts tags topic_reads polls poll_options
            flags reviewables notifications push_subscriptions search_documents space_settings
            space_journal_entries space_journal_comments space_ledger_entries drafts ai_topic_summaries
            screened_rules user_badges frontier_news_items
        """)
        allow("SELECT INSERT", """
            post_revisions topic_views topic_tags bookmarks votes reactions poll_votes
            reviewable_events private_message_participants search_logs audit_logs spam_actions
            rate_limit_events user_point_events user_trust_level_events
        """)
        allow("UPDATE", "votes reactions")
        allow("DELETE", """
            board_members topic_tags poll_votes reactions bookmarks votes drafts search_documents
            space_journal_entries space_journal_comments space_ledger_entries push_subscriptions
        """)
        allow("SELECT", """
            user_relationships uploads site_settings catalog_projects catalog_categories catalog_ratings
            badge_definitions frontier_news_sources frontier_news_ai_runs
        """)
        allow("UPDATE", "users", "updated_at status level points_balance experience_total trust_level trust_level_changed_at")
        allow("UPDATE", "uploads", "board_id topic_id post_id space_journal_id status expires_at updated_at")
        allow("INSERT", "background_jobs background_job_logs webhook_deliveries")
        allow("SELECT", "background_jobs", "id idempotency_key")
        allow("SELECT", "webhook_endpoints", "id active events")
    elif project == "admin":
        # 账号脱敏可重置私密字段但无读取密码哈希、二次验证密钥或刷新令牌的权限。
        allow("INSERT", "users")
        allow("UPDATE", "users", PROFILE + " email phone_digest hashed_password role status "
              "two_factor_enabled two_factor_secret updated_at " + CITY)
        allow("UPDATE", "user_sessions", "updated_at revoked_at")
        allow("SELECT", "email_verification_codes user_recovery_codes user_security_tokens", "user_id")
        allow("DELETE", "email_verification_codes user_recovery_codes user_security_tokens")
        allow("SELECT INSERT UPDATE", """
            site_settings automation_workflows automation_candidates task_operations operation_policies
            boards board_members topics posts tags site_feedback api_keys webhook_endpoints
            external_integrations external_integration_events background_jobs backup_artifacts
            badge_definitions user_badges frontier_news_sources frontier_news_items frontier_news_ai_runs
            product_access_grants reviewables screened_rules search_documents
        """)
        allow("SELECT INSERT", """
            background_job_logs audit_logs automation_revisions user_point_events user_trust_level_events
            post_revisions topic_tags reviewable_events
        """)
        allow("SELECT UPDATE", """
            spam_actions uploads email_delivery_events inbound_emails user_email_preferences
            search_logs rate_limit_events notifications
        """)
        allow("SELECT", """
            webhook_deliveries user_relationships private_message_participants flags polls poll_votes
            poll_options reactions bookmarks votes topic_reads catalog_projects catalog_categories
            daily_reports daily_report_profiles daily_report_messages daily_report_sessions
            daily_report_prompt_versions board_invitations drafts
        """)
        allow("DELETE", """
            user_relationships private_message_participants board_members board_invitations drafts
            notifications daily_report_profiles daily_report_sessions user_badges topic_tags
            backup_artifacts search_documents
        """)
    return result


def name_for(project):
    """仅返回固定角色对应的 MySQL、Redis 专户名。"""
    if project not in PROJECTS:
        raise ValueError("unknown_project")
    return "pl_" + project.replace("-", "_")


def grants(project, network):
    """只从固定表列和已核准的 Docker 私网生成授权语句，不接收请求提供的标识符。"""
    if not re.fullmatch(r"[0-9.]+/[0-9]+", network):
        raise ValueError("invalid_network")
    account = "'" + name_for(project) + "'@'" + network + "'"
    for table, entries in sorted(rights(project).items()):
        parts = []
        for verb, columns in entries.items():
            suffix = " (" + ", ".join("`" + col + "`" for col in sorted(columns)) + ")" if columns else ""
            parts.append(verb + suffix)
        yield "GRANT " + ", ".join(parts) + " ON `parallellines`.`" + table + "` TO " + account
    if project == "wish-star":
        yield "GRANT EXECUTE ON PROCEDURE `parallellines`.`pl_desk_lock` TO " + account


def limit_sources(project, sources):
    """只调整独立镜像的数据访问范围。固定调用消失时停止组装，不扩大授权兼容未知实现。"""
    path = "app/models/user.py"
    sources[path] = project_user_model(project, sources[path])

    def change(module, old, new):
        source = "app/services/" + module + ".py"
        data = sources[source].decode()
        if data.count(old) != 1:
            raise ValueError("unexpected_project_contract:" + module)
        sources[source] = data.replace(old, new).encode()

    if project == "wish-star":
        # 沿用主站已授权的固定过程，仅锁建树人的主键，不给专户 users 更新权限。
        change("wish_tree", "from sqlalchemy import select\n", "from sqlalchemy import select, text\n")
        change("wish_tree", "await self.session.scalar(select(User.id).where(User.id == owner_id).with_for_update())",
               'await self.session.execute(text("CALL pl_desk_lock(NULL, :uid)"), {"uid": owner_id})')
    elif project == "community":
        # 圈子负责入队。既有任务的载荷、Webhook 的签名材料只能由投递方读取。
        change("background_jobs", "from sqlalchemy import desc, func, select, update",
               "from sqlalchemy import desc, func, select, update\nfrom sqlalchemy.orm import load_only")
        change("background_jobs", "select(BackgroundJob).where(BackgroundJob.idempotency_key",
               "select(BackgroundJob).options(load_only(BackgroundJob.id)).where(BackgroundJob.idempotency_key")
        change("background_jobs", "await self.session.refresh(job)\n        return job\n\n    async def enqueue_email",
               'await self.session.refresh(job, attribute_names=["id"])\n        return job\n\n    async def enqueue_email')
        change("integrations", "from sqlalchemy.orm import selectinload",
               "from sqlalchemy.orm import load_only, selectinload")
        change("integrations", "select(WebhookEndpoint).where(WebhookEndpoint.active.is_(True))",
               "select(WebhookEndpoint).options(load_only(WebhookEndpoint.id, WebhookEndpoint.events))"
               ".where(WebhookEndpoint.active.is_(True))")
