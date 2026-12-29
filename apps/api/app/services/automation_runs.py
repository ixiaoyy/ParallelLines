"""管理中心只暴露执行证据和明确的业务结果；不执行任务，也不转发任意返回值。"""

from datetime import datetime

from pydantic import TypeAdapter
from pydantic import ValidationError as SchemaError
from sqlalchemy.engine import RowMapping
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.exceptions import NotFoundError
from app.repositories import automation_runs as repository
from app.schemas.admin_automation import RunDetail, RunEvent, RunPage, RunSummary
from app.schemas.automation_workflows import WorkflowStep
from app.services.community_schedule import CONTENT_CHANNELS, CONTENT_TASK

QUEUES = {
    "account_projection", "community_content", "default", "maintenance",
    "mail", "notifications", "webhooks"
}
TASKS = {
    CONTENT_TASK,
    "project_verified_account",
    "automation_run",
    "afei_life_tick",
    "cleanup_expired_uploads",
    "cleanup_expired_sessions",
    "create_notification",
    "send_notification_email",
    "send_email",
    "create_site_backup",
    "rebuild_search_index",
    "deliver_webhook",
    "recompute_hot_scores",
    "send_digest_emails",
    "collect_frontier_news",
    "publish_living_forum_day",
    "publish_daily_reading",
}
REASONS = {
    "no_fresh_verified_source",
    "all_sources_or_events_already_published",
    "living_retired",
    "content_disabled",
    "outside_current_slot",
    "forum_retired",
    "automation_disabled",
    "plan_changed",
    "actor_disabled",
    "self_notification",
    "email_not_bound",
    "preference_disabled",
}
EVENTS = {"enqueued", "started", "succeeded", "retry", "dead"}
COUNTS = {
    "automation_run": ("source_count", "candidate_count"),
    "afei_life_tick": ("steps", "remaining"),
    "cleanup_expired_uploads": ("deleted_count",),
    "cleanup_expired_sessions": ("revoked_count",),
    "create_site_backup": ("byte_size",),
    "rebuild_search_index": ("synced_count", "removed_count"),
}


def failure_code(error: object) -> str | None:
    """将异常归为可操作的有限类别；不得返回原文、堆栈、邮件地址或远端 URL。"""
    if not isinstance(error, str) or not error:
        return None
    if error in (
        "automation:automation_source_failed",
        "automation:automation_unavailable",
        "automation:automation_conflict",
        "automation:automation_source_too_large",
        "automation:license_request_denied",
    ):
        return error.split(":", 1)[1]
    if error in ("content_worker_restarted_before_completion", "automation:interrupted"):
        return "interrupted"
    if error.startswith("Unknown task handler:") or error == "permanent_content:unknown_task":
        return "unknown_task"
    if error.startswith("retryable_content:"):
        return "transient_source"
    if error.startswith("permanent_content:"):
        return "permanent_source"
    return "other_error"


def count(value: object) -> int | None:
    """数字零是有效业务结果，不把布尔值或缺失计作零。"""
    return value if type(value) is int and 0 <= value <= 2**53 - 1 else None


def topic_number(value: object) -> str | None:
    """仅引用成功回执中的十进制主题号，不转发上游链接。"""
    text = str(value)
    return (
        text if text.isascii() and text.isdecimal() and len(text) <= 19 and int(text) > 0 else None
    )


def summarize(row: RowMapping) -> RunSummary:
    """任务正常返回也可能没有候选、已跳过或投递失败；按具体执行器的回执判定。"""
    task = row["task_name"]
    result = row["result"] if isinstance(row["result"], dict) else {}
    channel = result.get("channel") or row["channel"]
    if (
        task != CONTENT_TASK
        or not isinstance(channel, str)
        or channel not in (*CONTENT_CHANNELS, "living")
    ):
        channel = None

    status = row["status"]
    outcome = None
    reason = failure_code(row["last_error"]) if status in ("queued", "dead") else None
    topic = None
    metrics: dict[str, int] = {}
    if status == "succeeded":
        outcome = "completed"
        for field in COUNTS.get(task, ()):
            value = count(result.get(field))
            if value is not None:
                metrics[field] = value

        business = result.get("status")
        if business == "skipped" or result.get("skipped") is True:
            outcome = "skipped"
        elif task == "automation_run" and business in ("candidates", "unchanged"):
            outcome = business
        elif task == "deliver_webhook":
            # 投递失败由集成服务自行安排后续动作，不能把队列完成标作投递成功。
            if business in ("failed", "retrying", "disabled", "succeeded"):
                outcome = f"delivery_{business}"
        elif task == CONTENT_TASK:
            if business in ("published", "already_published", "no_candidate", "preview"):
                outcome = business
                if business in ("published", "already_published"):
                    topic = topic_number(result.get("topic_id"))
            elif channel == "weibo_snapshot" and count(result.get("count")) is not None:
                outcome = "snapshot"
                metrics["count"] = result["count"]
            elif channel == "reading":
                rows = result.get("results")
                if (
                    result.get("dry_run") is False
                    and result.get("publish_mode") == "auto"
                    and isinstance(rows, list)
                    and len(rows) == 1
                    and isinstance(rows[0], dict)
                    and rows[0].get("status") in ("created", "existing", "recovered")
                ):
                    topic = topic_number(rows[0].get("topic_id"))
                    if topic:
                        outcome = (
                            "published" if rows[0]["status"] == "created" else "already_published"
                        )
            if isinstance(result.get("source_errors"), list):
                metrics["source_errors"] = len(result["source_errors"])
        if outcome in ("skipped", "no_candidate"):
            code = result.get("reason")
            if isinstance(code, str) and code in REASONS:
                reason = code

    return RunSummary(
        id=row["id"],
        queue=row["queue"] if row["queue"] in QUEUES else "other",
        task=task if task in TASKS else "other",
        channel=channel,
        status=status if status in ("queued", "running", "dead", "succeeded") else "other",
        attempts=row["attempts"],
        max_attempts=row["max_attempts"],
        created_at=row["created_at"],
        run_at=row["run_at"],
        locked_at=row["locked_at"],
        finished_at=row["finished_at"],
        outcome=outcome,
        reason=reason,
        topic_id=topic,
        workflow_id=topic_number(row["workflow_id"]) if task == "automation_run" else None,
        workflow_version=count(row["workflow_version"]) if task == "automation_run" else None,
        trigger=row["trigger"]
        if task == "automation_run" and row["trigger"] in ("manual", "retry", "daily")
        else None,
        metrics=metrics,
    )


def event_view(row: RowMapping) -> RunEvent:
    """只回放确实记录过的事件。无时间证据时不估算重试时刻或拼接缺失步骤。"""
    event = row["event"]
    retry_at = None
    if event == "retry" and isinstance(row["retry_at"], str):
        try:
            retry_at = datetime.fromisoformat(row["retry_at"])
        except ValueError:
            # 旧记录可没有可解析的排期；实际事件时间仍由数据库字段提供。
            retry_at = None
    return RunEvent(
        id=row["id"],
        event=event if event in EVENTS else "other",
        at=row["created_at"],
        attempt=count(row["attempt"]),
        retry_at=retry_at,
        reason=failure_code(row["error"]) if event in ("retry", "dead") else None,
    )


async def list_runs(
    session: AsyncSession,
    *,
    status: str | None,
    queue: str | None,
    task: str | None,
    before: int | None,
    limit: int,
) -> RunPage:
    """返回指定条件的稳定分页结果，未取全时仅返回下一页游标，不虚构总数。"""
    rows = await repository.run_page(
        session,
        limit=limit,
        status=status,
        queue=queue,
        task=task,
        before=before,
    )
    items = [summarize(row) for row in rows[:limit]]
    return RunPage(items=items, next_before=items[-1].id if len(rows) > limit else None)


async def get_run(session: AsyncSession, run_id: str) -> RunDetail:
    """按任务号读取同一会话内的运行快照和最近日志，不存在时返回明确的 404。"""
    row = await repository.find_run(session, run_id)
    if not row:
        raise NotFoundError("background_job_not_found", "Background job not found")
    events = await repository.recent_events(session, run_id)
    # 只展示本执行器真实写出的节点计数，旧任务没有节点证据时沿用事件时间线。
    steps = []
    result = row["result"]
    if row["task_name"] == "automation_run" and isinstance(result, dict):
        raw = result.get("steps")
        if isinstance(raw, list) and len(raw) <= 16:
            try:
                steps = TypeAdapter(list[WorkflowStep]).validate_python(raw)
            except SchemaError:
                # 不展示损坏或无法识别的历史节点，原任务状态与事件仍然可核。
                steps = []
    return RunDetail(
        steps=steps,
        run=summarize(row),
        events=[event_view(event) for event in reversed(events[: repository.EVENT_LIMIT])],
        older_events_omitted=len(events) > repository.EVENT_LIMIT,
    )
