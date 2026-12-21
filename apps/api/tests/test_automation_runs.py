"""管理员任务回放：真实 FastAPI、ORM 与隔离内存队列，不运行任何 worker。"""

from datetime import UTC, datetime

import pytest

from app.api.v1 import admin_automation
from app.models.background_job import BackgroundJob, BackgroundJobLog
from app.models.user import User
from tests.test_unified_auth import bearer

pytest_plugins = ["tests.test_unified_auth"]
BASE = "/api/v1/admin/automation/runs"
NOW = datetime(2026, 12, 21, 7, 1, tzinfo=UTC)
SECRET = "must-not-return@example.invalid"


@pytest.fixture
def runs(app, memory):
    """建立只在内存存在的记录，并以相同时间、非连续大整数编号验证排序。"""
    db, _, settings = memory
    for model in (BackgroundJob, BackgroundJobLog):
        model.__table__.create(db.get_bind())
    app.include_router(admin_automation.router, prefix="/api/v1")
    db.get(User, "1").role = "admin"
    examples = (
        ("4", "maintenance", "cleanup_expired_uploads", "succeeded", {"deleted_count": 0}),
        (
            "7",
            "community_content",
            "community_content_slot",
            "succeeded",
            {
                "status": "no_candidate",
                "reason": "no_fresh_verified_source",
                "source_errors": [SECRET],
            },
        ),
        ("11", "webhooks", "deliver_webhook", "succeeded", {"status": "failed", "error": SECRET}),
        ("9007199254740993", "mail", "send_email", "dead", None),
    )
    for ident, queue, task, status, result in examples:
        db.add(
            BackgroundJob(
                id=ident,
                queue=queue,
                task_name=task,
                status=status,
                attempts=2,
                run_at=NOW,
                last_error=SECRET,
                idempotency_key=SECRET + ident,
                locked_by=SECRET,
                created_at=NOW,
                updated_at=NOW,
                payload={"secret": SECRET, "channel": "overseas"},
                result=result,
                finished_at=NOW,
            )
        )
    for i, event in enumerate(("enqueued", "started", "retry", "started", "dead"), 1):
        db.add(
            BackgroundJobLog(
                id=str(i),
                job_id="9007199254740993",
                event=event,
                created_at=NOW,
                data={"error": SECRET, "worker_id": SECRET, "attempt": 1 if i < 4 else 2},
                message=SECRET,
            )
        )
    db.commit()
    return {"Authorization": "Bearer " + bearer(settings)}


@pytest.mark.asyncio
async def test_queue_result_privacy_and_cursor(client, runs):
    first = await client.get(BASE + "?limit=2", headers=runs)
    assert first.status_code == 200
    assert first.headers["Cache-Control"] == "private, no-store"
    assert SECRET not in first.text
    page = first.json()["data"]
    assert [r["id"] for r in page["items"]] == ["9007199254740993", "11"]
    assert page["items"][1]["status"] == "succeeded"
    assert page["items"][1]["outcome"] == "delivery_failed"
    assert page["next_before"] == "11"
    second = await client.get(BASE + "?before=11&limit=2", headers=runs)
    assert SECRET not in second.text
    page = second.json()["data"]
    assert page["next_before"] is None
    assert page["items"][0]["outcome"] == "no_candidate"
    assert page["items"][0]["channel"] == "overseas"
    assert page["items"][0]["metrics"] == {"source_errors": 1}
    assert page["items"][1]["metrics"] == {"deleted_count": 0}
    assert page["items"][1]["created_at"] == "2026-12-21T15:01:00+08:00"
    result = await client.get(BASE + "?queue=webhooks&status=dead", headers=runs)
    assert result.json()["data"] == {"items": [], "next_before": None}
    assert (await client.get(BASE + "?limit=101", headers=runs)).status_code == 422


@pytest.mark.asyncio
async def test_log_order_redaction_and_error(client, runs, memory):
    path = BASE + "/9007199254740993"
    response = await client.get(path, headers=runs)
    assert response.status_code == 200 and SECRET not in response.text
    detail = response.json()["data"]
    assert detail["run"]["reason"] == "other_error"
    assert [e["event"] for e in detail["events"]] == [
        "enqueued",
        "started",
        "retry",
        "started",
        "dead",
    ]
    assert detail["events"][2]["reason"] == "other_error"
    assert not detail["older_events_omitted"]
    assert (await client.get(BASE + "/100", headers=runs)).status_code == 404
    assert (await client.get(BASE + "/9223372036854775808", headers=runs)).status_code == 422
    db = memory[0]
    for i in range(6, 104):
        db.add(
            BackgroundJobLog(
                id=str(i),
                job_id="9007199254740993",
                event="retry",
                created_at=NOW,
                data={},
                message="",
            )
        )
    db.commit()
    detail = (await client.get(path, headers=runs)).json()["data"]
    assert detail["older_events_omitted"] and len(detail["events"]) == 100
    assert detail["events"][0]["id"] == "4"


@pytest.mark.asyncio
async def test_roles_are_checked_for_every_request(client, runs, memory):
    db = memory[0]
    for role in ("user", "moderator"):
        db.get(User, "1").role = role
        db.commit()
        for prefix in (BASE, BASE + "/11"):
            response = await client.get(prefix, headers=runs)
            assert response.status_code == 403 and SECRET not in response.text
