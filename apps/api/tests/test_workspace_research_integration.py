"""迁移在 SQLite 内存库执行；实际 API、队列和账本联动，上游与 SMTP 全替换。"""

import importlib.util
from contextlib import asynccontextmanager
from datetime import UTC, datetime, timedelta
from io import StringIO
from pathlib import Path
from types import SimpleNamespace

import httpx
import pytest
from alembic.migration import MigrationContext
from alembic.operations import Operations
from alembic.script import ScriptDirectory
from sqlalchemy import func, inspect, select
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session

from app.core.exceptions import AppError
from app.models.background_job import BackgroundJob
from app.models.user import EmailVerificationCode
from app.models.workspace_research import WorkspaceResearchEvent as Event
from app.models.workspace_research import WorkspaceResearchSubscription as Subscription
from app.services import background_jobs, research_jobs
from app.services.email import EmailService
from app.services.research_release_source import fetch_latest_public_release
from app.workers import background_jobs as worker
from desk_api import research as workspace_research

pytest_plugins = ["tests.test_workspace_todos"]

PATH = "/api/v1/workspace/research-subscriptions"
REPO = "fixture/tool"
START = datetime(2027, 1, 4, 9, 0, tzinfo=UTC)
PLAN = {
    "repository": REPO,
    "schedule": {
        "frequency": "daily", "weekday": None, "timezone": "UTC", "local_time": "10:00",
    },
    "checks_per_month": 31,
    "delivery": "inbox_email",
}


def _migration():
    file = Path(__file__).resolve().parents[1] / "alembic/versions/0133_workspace_research.py"
    spec = importlib.util.spec_from_file_location("workspace_research_migration", file)
    module = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(module)
    return module


@pytest.fixture
def research(desk, monkeypatch):
    migration = _migration()
    with Operations.context(MigrationContext.configure(desk.db.connection())):
        migration.upgrade()
    desk.db.commit()
    desk.settings.workspace_research_enabled = True
    desk.settings.email_delivery_mode = "smtp"
    desk.settings.smtp_host = "smtp.invalid"
    desk.settings.public_site_url = "https://fixture.invalid"
    desk.db.add(EmailVerificationCode(
        id="100", user_id="1", email="user-1@example.com", code_hash="fixture",
        sent_at=START, consumed_at=START, expires_at=START + timedelta(hours=1),
    ))
    desk.db.commit()
    state = SimpleNamespace(
        now=START, upstream=[], mail=[], release=1, fail_mail=False,
        on_read=None, on_mail=None, source_status=200,
    )
    for module in (workspace_research, research_jobs, background_jobs, worker):
        monkeypatch.setattr(module, "utcnow", lambda: state.now)

    async def public_release(repository):
        assert not desk.db.in_transaction()
        assert repository == REPO
        state.upstream.append(state.release)
        if state.on_read:
            await state.on_read()

        def reply(request):
            assert str(request.url) == f"https://api.github.com/repos/{REPO}/releases/latest"
            assert "authorization" not in request.headers and "cookie" not in request.headers
            if state.source_status != 200:
                return httpx.Response(state.source_status, json={"message": "fixture error"})
            tag = f"v{state.release}"
            return httpx.Response(200, json={
                "id": state.release, "html_url": f"https://github.com/{REPO}/releases/tag/{tag}",
                "tag_name": tag, "draft": False, "prerelease": False,
                "published_at": "2026-12-25T08:00:00Z", "body": "not stored",
            })

        return await fetch_latest_public_release(repository, transport=httpx.MockTransport(reply))

    async def smtp(_service, *, to_email, subject, body):
        assert not desk.db.in_transaction()
        assert to_email == "user-1@example.com" and subject == "平行线 · 私人订阅有更新"
        assert "https://fixture.invalid/desk/" in body and REPO in body
        state.mail.append(body)
        if state.on_mail:
            await state.on_mail()
        if state.fail_mail:
            raise AppError("fixture_unknown", "SMTP result lost in fixture", status_code=503)

    async def no_other_schedules(*_args, **_kwargs):
        """隔离在订阅调度，不触发同进程的上传清理或会话维护等任务。"""

    async def refresh(row):
        desk.db.refresh(row)

    @asynccontextmanager
    async def factory():
        try:
            yield desk.session
        finally:
            desk.db.rollback()

    monkeypatch.setattr(research_jobs, "fetch_latest_public_release", public_release)
    monkeypatch.setattr(EmailService, "_send_via_smtp", smtp)
    monkeypatch.setattr(
        background_jobs.BackgroundJobService, "enqueue_due_scheduled_jobs", no_other_schedules
    )
    monkeypatch.setattr(desk.session, "refresh", refresh, raising=False)
    return SimpleNamespace(desk=desk, state=state, factory=factory)


async def _item(research, method="GET", suffix="", data=None, headers=None):
    response = await research.desk.client.request(
        method, PATH + suffix, headers=headers or research.desk.auth(), json=data,
    )
    assert response.status_code == 200, response.text
    assert response.headers["cache-control"] == "private, no-store"
    return response.json()["data"]["items"][0]


async def _action(research, item, action_name):
    return await _item(research, "POST", f"/{item['id']}/state", {
        "expected_revision": item["revision"], "action": action_name,
    })


async def _work(research, queue, *, scheduled=False):
    return await worker.run_once(
        session_factory=research.factory, settings=research.desk.settings, worker_id="isolated",
        queues=(queue,), enqueue_scheduled=scheduled,
    )


async def _at_next(research, item):
    research.state.now = datetime.fromisoformat(item["next_at"])
    await _work(research, "maintenance", scheduled=True)


async def _history(research, item, params=None):
    response = await research.desk.client.get(
        PATH + f"/{item['id']}/events", headers=research.desk.auth(), params=params,
    )
    assert response.status_code == 200, response.text
    assert response.headers["cache-control"] == "private, no-store"
    return response.json()["data"]


def test_research_follows_published_catalog_revision():
    """待办升级先经过扫雷；从已发布扫雷版本升级时只能执行一次订阅迁移。"""
    chain = ScriptDirectory(str(Path(__file__).resolve().parents[1] / "alembic"))
    target = "0133_workspace_research"
    released = "0133_add_minesweeper"
    assert chain.get_revision(target).down_revision == released
    assert [rev.revision for rev in chain.iterate_revisions(target, released)] == [target]
    assert [rev.revision for rev in chain.iterate_revisions(target, "0132_workspace_todos")] == [
        target, released,
    ]


def test_migration_adds_only_two_matching_tables_and_is_single_head(research):
    engine = research.desk.db.get_bind()
    loaded = inspect(engine)
    assert set(c["name"] for c in loaded.get_columns(Event.__tablename__)) == {
        c.name for c in Event.__table__.columns
    }
    assert set(c["name"] for c in loaded.get_columns(Subscription.__tablename__)) == {
        c.name for c in Subscription.__table__.columns
    }
    unique = {c["name"] for c in loaded.get_unique_constraints(Event.__tablename__)}
    assert unique == {"uq_research_slot", "uq_research_release"}
    indexes = loaded.get_indexes(Subscription.__tablename__)
    assert {i["name"] for i in indexes} == {"ix_research_due"}
    chain = ScriptDirectory(str(Path(__file__).resolve().parents[1] / "alembic"))
    heads = chain.get_heads()
    assert len(heads) == 1
    assert "0133_workspace_research" in {
        item.revision for item in chain.iterate_revisions(heads[0], "base")
    }
    sql = StringIO()
    with Operations.context(MigrationContext.configure(
        dialect_name="mysql", opts={"as_sql": True, "output_buffer": sql}
    )):
        _migration().upgrade()
    assert sql.getvalue().count("CREATE TABLE ") == 2
    assert "ALTER TABLE" not in sql.getvalue() and "INSERT INTO" not in sql.getvalue()
    assert sql.getvalue().count("ENGINE=InnoDB") == 2
    assert sql.getvalue().count("CHARSET=utf8mb4") == 2
    before = set(inspect(engine).get_table_names())
    with Operations.context(MigrationContext.configure(research.desk.db.connection())):
        _migration().downgrade()
    research.desk.db.commit()
    assert before - set(inspect(engine).get_table_names()) == {
        Event.__tablename__, Subscription.__tablename__,
    }


async def test_private_routes_disabled_owner_revision_and_cursor(research):
    desk = research.desk
    desk.settings.workspace_research_enabled = False
    assert (await desk.client.get(PATH, headers=desk.auth())).status_code == 503
    assert (await _work(research, "maintenance", scheduled=True)) == 0
    desk.settings.workspace_research_enabled = True
    assert (await desk.client.get(PATH)).status_code == 401
    assert (await desk.client.post(PATH, headers=desk.auth(), json={
        "plan": {**PLAN, "owner_id": "2"},
    })).status_code == 422
    item = await _item(research, "POST", data={"plan": PLAN})
    path = f"/{item['id']}"
    another = desk.auth("2", "20")
    assert (await desk.client.get(PATH, headers=another)).json()["data"]["items"] == []
    assert (await desk.client.get(PATH + path + "/events", headers=another)).status_code == 404
    assert (await desk.client.post(PATH + path + "/state", headers=another, json={
        "expected_revision": "1", "action": "enable",
    })).status_code == 404
    assert (await desk.client.put(PATH + path, headers=desk.auth(), json={
        "expected_revision": "99", "plan": PLAN,
    })).status_code == 409
    assert (await desk.client.get(PATH + path + "/events", headers=desk.auth(), params={
        "before_id": "9223372036854775808",
    })).status_code == 422
    assert item["status"] == "paused" and item["next_at"] is None
    assert (await _history(research, item))["items"] == []


async def test_real_scheduler_pause_cancel_and_only_one_mail_after_unknown(research):
    desk, state = research.desk, research.state
    item = await _action(research, await _item(research, "POST", data={"plan": PLAN}), "enable")
    await _at_next(research, item)
    assert await research_jobs.enqueue_due(desk.session, desk.settings, state.now) == 0
    assert await _work(research, "maintenance") == 1
    assert (await _history(research, item))["items"][0]["finding"] == "baseline"
    assert await _work(research, "mail") == 0

    for fresh, action in ((2, "pause"), (3, "cancel")):
        state.release = fresh
        await _at_next(research, await _item(research))
        assert await _work(research, "maintenance") == 1
        evidence = (await _history(research, item))["items"][0]
        assert evidence["finding"] == "changed" and evidence["email"] == "queued"
        stopped = await _action(research, await _item(research), action)
        assert stopped["next_at"] is None
        assert await _work(research, "mail") == 1
        assert (await _history(research, item))["items"][0]["email"] == "skipped"
        assert state.mail == []
        state.now += timedelta(days=1)
        assert await _work(research, "maintenance", scheduled=True) == 0
        assert await _work(research, "maintenance") == 0
        if action == "pause":
            await _action(research, stopped, "enable")
    readded = await _item(research, "POST", data={"plan": PLAN})
    assert readded["id"] == item["id"] and readded["checks_used"] == 3
    item = await _action(research, readded, "enable")
    state.release = 4
    state.fail_mail = True
    await _at_next(research, item)
    await _work(research, "maintenance")
    await _work(research, "mail")
    evidence = (await _history(research, item))["items"][0]
    assert evidence["email"] == "unknown" and len(state.mail) == 1

    # 即使旧事件以不同队列幂等键再次投递，真实账本也不允许重发同一邮件。
    queue = background_jobs.BackgroundJobService(desk.session)
    await queue.enqueue(
        research_jobs.MAIL_TASK, queue="mail", payload={"event_id": evidence["id"]}, max_attempts=1,
    )
    assert await _work(research, "mail") == 1
    assert len(state.mail) == 1
    state.release = 2
    await _at_next(research, await _item(research))
    await _work(research, "maintenance")
    assert (await _history(research, item))["items"][0]["finding"] == "already_seen"
    assert await _work(research, "mail") == 0
    assert state.upstream == [1, 2, 3, 4, 2]
    newest = (await _history(research, item))["items"][0]
    earlier = (await _history(research, item, {"before_id": newest["id"]}))["items"]
    assert len(earlier) == 4 and all(row["id"] != newest["id"] for row in earlier)
    assert all(set(job.payload) == {"event_id"} for job in desk.db.scalars(select(BackgroundJob)))

    row = desk.db.scalar(select(Event).where(Event.registered_release_id == 4))
    desk.session.add(Event(
        subscription_id=row.subscription_id, revision=row.revision,
        scheduled_at=state.now + timedelta(minutes=1), finding="changed", email="queued",
        registered_release_id=4,
    ))
    with pytest.raises(IntegrityError):
        desk.db.flush()
    desk.db.rollback()


async def test_scan_while_paused_rejects_late_observation_and_keeps_quota(research):
    state = research.state
    item = await _action(
        research, await _item(research, "POST", data={"plan": {**PLAN, "checks_per_month": 1}}),
        "enable",
    )
    await _at_next(research, item)
    before = await _action(research, item, "pause")
    await _work(research, "maintenance")
    assert state.upstream == []
    assert (await _history(research, item))["items"][0]["finding"] == "obsolete"
    item = await _action(research, before, "enable")
    await _at_next(research, item)

    async def pause_in_flight():
        row = await _item(research)
        assert row["checks_used"] == 1
        await _action(research, row, "pause")
        research.desk.db.rollback()

    state.on_read = pause_in_flight
    await _work(research, "maintenance")
    assert state.upstream == [1] and state.mail == []
    paused = await _item(research)
    assert paused["latest"] is None and paused["checks_used"] == 1
    assert (await _history(research, paused))["items"][0]["finding"] == "obsolete"
    resumed = await _action(research, paused, "enable")
    assert datetime.fromisoformat(resumed["next_at"]).astimezone(UTC).month == 2
    assert research.desk.db.scalar(select(func.count()).select_from(Event)) == 2


async def test_duplicate_during_smtp_cannot_claim_while_pause_preserves_receipt(research):
    desk, state = research.desk, research.state
    item = await _action(research, await _item(research, "POST", data={"plan": PLAN}), "enable")
    await _at_next(research, item)
    await _work(research, "maintenance")
    state.release = 2
    await _at_next(research, await _item(research))
    await _work(research, "maintenance")
    pending = (await _history(research, item))["items"][0]
    await background_jobs.BackgroundJobService(desk.session).enqueue(
        research_jobs.MAIL_TASK, queue="mail", payload={"event_id": pending["id"]}, max_attempts=1,
    )

    async def while_sending():
        sent_record = (await _history(research, item))["items"][0]
        assert sent_record["email"] == "sending"
        desk.db.rollback()

        @asynccontextmanager
        async def peer_factory():
            with Session(desk.db.get_bind(), expire_on_commit=False) as db:
                session = type(desk.session)(db)
                session.seq = desk.session.seq

                async def refresh(row):
                    db.refresh(row)

                session.refresh = refresh
                yield session

        assert await worker.run_once(
            session_factory=peer_factory, settings=desk.settings, worker_id="isolated-peer",
            queues=("mail",), enqueue_scheduled=False,
        ) == 1
        assert len(state.mail) == 1
        status = await _action(research, await _item(research), "pause")
        assert status["status"] == "paused"
        desk.db.rollback()

    state.on_mail = while_sending
    assert await _work(research, "mail") == 1
    result = (await _history(research, item))["items"][0]
    assert len(state.mail) == 1 and result["email"] == "accepted"


async def test_unread_source_keeps_baseline_and_actual_quota_prevents_next_read(research):
    state = research.state
    item = await _action(
        research, await _item(research, "POST", data={"plan": {**PLAN, "checks_per_month": 2}}),
        "enable",
    )
    await _at_next(research, item)
    await _work(research, "maintenance")
    state.source_status = 429
    await _at_next(research, await _item(research))
    await _work(research, "maintenance")
    unread = (await _history(research, item))["items"][0]
    assert unread["finding"] == "source_unread" and unread["source_issue"] == "rate_limited"
    assert (await _item(research))["latest"]["tag"] == "v1"
    await _at_next(research, await _item(research))
    await _work(research, "maintenance")
    assert (await _history(research, item))["items"][0]["finding"] == "quota_exhausted"
    assert len(state.upstream) == 2 and not state.mail
    assert datetime.fromisoformat((await _item(research))["next_at"]).astimezone(UTC).month == 2


async def test_inbox_changes_are_recorded_without_a_mail_provider(research):
    desk, state = research.desk, research.state
    desk.settings.email_delivery_mode = "memory"
    result = await desk.client.get(PATH, headers=desk.auth())
    assert result.json()["data"]["email_available"] is False
    rejected = await desk.client.post(PATH, json={"plan": PLAN}, headers=desk.auth())
    assert rejected.status_code == 400
    desk.db.rollback()
    item = await _item(research, "POST", data={"plan": {**PLAN, "delivery": "inbox"}})
    item = await _action(research, item, "enable")
    await _at_next(research, item)
    await _work(research, "maintenance")
    state.release = 2
    await _at_next(research, await _item(research))
    await _work(research, "maintenance")
    newest = (await _history(research, item))["items"][0]
    assert newest["finding"] == "changed" and newest["email"] == "not_requested"
    assert newest["release"]["tag"] == "v2"
    assert await _work(research, "mail") == 0 and state.mail == []


async def test_research_private_bridge(research, monkeypatch):
    """五个操作走同一私有入口，含账号锁、邮件资格、动态主键和回执游标。"""
    from tests.desk_bridge import mount_desk

    desk = research.desk
    desk.settings.smtp_timeout_seconds = 1000
    link = mount_desk(monkeypatch, desk.session, desk.settings)
    async with httpx.AsyncClient(
        transport=httpx.ASGITransport(app=link.public), base_url="https://fixture.invalid"
    ) as client:
        monkeypatch.setattr(desk, "client", client)
        item = await _item(research, "POST", data={"plan": PLAN})
        assert item["status"] == "paused" and link.locks == [{"uid": 1, "sid": 10}]
        assert link.calls[-1][2][b"x-workspace-mail-available"] == b"1"
        assert (await _item(research))["id"] == item["id"]
        suffix = "/" + item["id"]
        updated = await _item(research, "PUT", suffix, {
            "expected_revision": "1", "plan": {**PLAN, "checks_per_month": 7},
        })
        active = await _action(research, updated, "enable")
        assert active["status"] == "active" and len(link.locks) == 3
        history = PATH + suffix + "/events"
        response = await client.get(history + "?before_id=3&uid=2", headers=desk.auth())
        assert response.status_code == 200 and response.json()["data"]["items"] == []
        assert response.headers["x-desk-api-revision"] == link.version
        _, _, headers, query = link.calls[-1]
        assert query == b"before_id=3" and float(headers[b"x-workspace-sending-window"]) == 1060
        assert b"x-workspace-mail-available" not in headers
        assert all(not {b"cookie", b"authorization", b"x-workspace-push-key"} & h.keys()
                   for _, _, h, _ in link.calls)
        other = {**desk.auth("2", "20"), "x-workspace-uid": "1"}
        assert (await client.get(history, headers=other)).status_code == 404
        assert link.calls[-1][2][b"x-workspace-uid"] == b"2"
        denied = await client.post(PATH, headers=other, json={"plan": PLAN})
        assert denied.json()["error"]["code"] == "research_email_unavailable"
        before = len(link.calls)
        assert (await client.get(history + "?before_id=0", headers=desk.auth())).status_code == 422
        desk.settings.workspace_research_enabled = False
        assert (await client.get(PATH, headers=desk.auth())).status_code == 503
        assert len(link.calls) == before and research.state.mail == []
