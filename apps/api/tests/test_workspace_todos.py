"""只使用工作台既有内存夹具，不执行 Alembic，不联系实际消息服务。"""

import base64
from datetime import UTC, datetime, timedelta
from itertools import count
from secrets import token_bytes
from types import SimpleNamespace
from uuid import uuid4

import pytest
from pywebpush import Vapid
from sqlalchemy import select

from app.api.v1.dependencies import get_session
from app.core.config import get_settings
from app.db.base import as_utc_datetime, utcnow
from app.models.background_job import BackgroundJob, BackgroundJobLog
from app.models.email import UserEmailPreference
from app.models.push import PushSubscription
from app.models.user import EmailVerificationCode, UserSecurityToken, UserSession
from app.models.workspace_todo import WorkspaceReminder, WorkspaceTodos
from app.schemas.workspace_todos import CloudTodo, TodoPreferences
from app.services import todo_delivery
from app.services.todo_channels import public_key
from app.services.todo_schedule import next_fire
from tests.test_workspace_config import _IsolatedSession, workspace  # noqa: F401

PATH = "/api/v1/workspace/todos"


class LocalSession(_IsolatedSession):
    """复用 SQLAlchemy 查询和事务；内存 SQLite 需显式分配 BIGINT 自增值。"""

    def add(self, row):
        if hasattr(row, "id") and row.id is None:
            row.id = str(next(self.seq))
        self.db.add(row)

    def add_all(self, rows):
        self.db.add_all(rows)

    async def scalars(self, statement):
        return self.db.scalars(statement)

    async def flush(self):
        self.db.flush()


@pytest.fixture
async def desk(workspace, monkeypatch):  # noqa: F811
    client, auth, db = workspace
    for model in (
        WorkspaceTodos, WorkspaceReminder, PushSubscription, BackgroundJob, BackgroundJobLog,
        UserEmailPreference, EmailVerificationCode, UserSecurityToken,
    ):
        model.__table__.create(db.get_bind())
    session = LocalSession(db)
    session.seq = count(1)
    app = client._transport.app
    app.dependency_overrides[get_session] = lambda: session
    settings = app.dependency_overrides[get_settings]()
    settings.workspace_todo_cloud_enabled = True
    monkeypatch.setattr(todo_delivery, "get_settings", lambda: settings)
    due = (utcnow() + timedelta(hours=1)).replace(second=0, microsecond=0)
    data = {
        "expected_revision": "0", "preferences": {"timezone": "UTC"},
        "items": [{"day": due.date().isoformat(), "time": due.strftime("%H:%M"),
                   "id": "task1", "content": "私人会议", "reminders": [0]}],
    }
    yield SimpleNamespace(
        client=client, auth=auth, db=db, session=session, settings=settings, data=data, due=due
    )


async def test_private_revision_and_device_boundaries(desk):
    c, headers = desk.client, desk.auth()
    desk.settings.workspace_todo_cloud_enabled = False
    assert (await c.get(PATH, headers=headers)).status_code == 503
    desk.settings.workspace_todo_cloud_enabled = True
    assert (await c.get(PATH, headers=desk.auth(sid="12"))).status_code == 401
    assert (await c.get(PATH, headers=headers)).json()["data"]["revision"] == "0"
    first = await c.put(PATH, headers=headers, json=desk.data)
    assert first.status_code == 200, first.text
    assert first.headers["cache-control"] == "private, no-store"
    assert first.json()["data"]["revision"] == "1"
    assert (await c.get(PATH, headers=desk.auth("2", "20"))).json()["data"]["items"] == []
    assert (await c.put(PATH, headers=desk.auth(sid="11"), json=desk.data)).status_code == 409
    bad = {"action": "subscribe", "device": str(uuid4()), "subscription": {
        "endpoint": "https://invalid.example/blocked", "keys": {"auth": "invalid-value",
        "p256dh": "invalid-value"}}}
    result = await c.post(PATH + "/devices", headers=headers, json=bad)
    assert result.status_code == 422 and "invalid-value" not in result.text
    duplicate = {**desk.data, "items": desk.data["items"] * 2}
    invalid = await c.put(PATH, headers=headers, json=duplicate)
    assert invalid.status_code == 422 and "私人会议" not in invalid.text


def test_recurring_cross_month_and_snooze():
    item = CloudTodo.model_validate({
        "id": "a", "content": "开会", "day": "2027-01-31", "time": "10:00",
        "reminders": [15, "2027-01-30T20:00"], "repeat": "monthly",
        "completed": ["2027-02-28"],
    })
    prefs = TodoPreferences(timezone="Asia/Shanghai")
    first, _ = next_fire(item, prefs, datetime(2027, 1, 1, tzinfo=UTC))
    assert first == datetime(2027, 1, 30, 12, tzinfo=UTC)
    second, _ = next_fire(item, prefs, first)
    assert second == datetime(2027, 1, 31, 1, 45, tzinfo=UTC)
    assert next_fire(item, prefs, second)[1] == "2027-03-31"
    item.snooze[item.day] = int(second.timestamp() + 600) * 1000
    assert next_fire(item, prefs, second)[0] == second + timedelta(minutes=10)


async def test_delivery_rechecks_device_and_plan(desk, monkeypatch):
    """两个模拟设备各一条，投递只到仍有效的会话，编辑后旧计划不能重发。"""
    from pydantic import SecretStr

    key = Vapid()
    key.generate_keys()
    raw = key.private_key.private_numbers().private_value.to_bytes(32, "big")
    encoded = base64.urlsafe_b64encode(raw).decode()
    desk.settings.workspace_todo_vapid_private_key = SecretStr(encoded)
    desk.settings.workspace_todo_vapid_subject = "mailto:test@example.invalid"
    c = desk.client
    assert (await c.put(PATH, headers=desk.auth(), json=desk.data)).status_code == 200
    devices = [str(uuid4()), str(uuid4())]
    for sid, device in zip(("10", "11"), devices, strict=True):
        sub = {
            "endpoint": "https://fcm.googleapis.com/fcm/send/" + device,
            "keys": {"p256dh": public_key(desk.settings),
                     "auth": base64.urlsafe_b64encode(token_bytes(16)).decode().rstrip("=")},
        }
        result = await c.post(PATH + "/devices", headers=desk.auth(sid=sid), json={
            "action": "subscribe", "device": device, "subscription": sub,
        })
        assert result.status_code == 200, result.text
        assert sub["endpoint"] not in result.text and sub["keys"]["auth"] not in result.text
    await todo_delivery.enqueue_due(desk.session, desk.settings, desk.due)
    await todo_delivery.enqueue_due(desk.session, desk.settings, desk.due)
    jobs = list(desk.db.scalars(select(BackgroundJob)))
    assert len(jobs) == 2
    result = await c.post(PATH + "/devices", headers=desk.auth(), json={
        "device": devices[1], "action": "disable",
    })
    assert len(result.json()["data"]["devices"]) == 1
    # 保留真实库的加密、签名与 HTTP 参数构造；仅将最底层 HTTP 发送替换为本机响应。
    from aiohttp import ClientSession

    async def accept(_session, _endpoint, **kwargs):
        assert any(k.lower() == "authorization" for k in kwargs["headers"])
        assert kwargs["data"] and b"todo-test" not in kwargs["data"]

        async def text():
            return ""

        return SimpleNamespace(status=201, text=text)

    with monkeypatch.context() as scoped:
        scoped.setattr(ClientSession, "post", accept)
        sub = desk.db.scalar(select(PushSubscription))
        message = {"kind": "todo-test", "at": int(utcnow().timestamp())}
        status = await todo_delivery.send_push(desk.settings, sub, message)
        assert status == 201

    sent = []

    async def send(_settings, _sub, payload):
        sent.append(payload)
        return 201

    monkeypatch.setattr(todo_delivery, "send_push", send)
    for job in jobs:
        await todo_delivery.deliver(desk.session, job.payload)
    assert len(sent) == 1 and sent[0]["device"] == devices[0]
    assert "私人会议" not in str(sent)
    job = next(j for j in jobs if j.payload["device"] == devices[0])
    desk.db.get(UserSession, "10").revoked_at = utcnow()
    desk.db.commit()
    assert (await todo_delivery.deliver(desk.session, job.payload))["skipped"] == "device_expired"
    desk.data["expected_revision"] = "1"
    desk.data["items"][0]["done"] = True
    assert (await c.put(PATH, headers=desk.auth(sid="11"), json=desk.data)).status_code == 200
    assert (await todo_delivery.deliver(desk.session, job.payload))["skipped"] == "plan_changed"


async def test_mail_requires_verified_address_and_opt_in(desk, monkeypatch):
    desk.settings.email_delivery_mode = "smtp"
    desk.settings.smtp_host = "smtp.invalid"
    desk.settings.public_site_url = "https://site.invalid"
    desk.data["preferences"]["email"] = True
    c = desk.client
    assert (await c.put(PATH, headers=desk.auth(), json=desk.data)).status_code == 400
    desk.db.add(EmailVerificationCode(
        id="1", user_id="1", email="user-1@example.com", code_hash="fixture",
        sent_at=utcnow(), consumed_at=utcnow(), expires_at=desk.due,
    ))
    desk.db.commit()
    assert (await c.put(PATH, headers=desk.auth(), json=desk.data)).status_code == 200
    plan = desk.db.scalar(select(WorkspaceReminder))
    assert as_utc_datetime(plan.next_at) == desk.due
    await todo_delivery.enqueue_due(desk.session, desk.settings, desk.due)
    payload = desk.db.scalar(select(BackgroundJob)).payload
    assert payload["device"] == "email"

    async def fake(_settings, address, title, when):
        assert address == "user-1@example.com" and title == "私人会议"
        return {"status": "accepted"}

    monkeypatch.setattr(todo_delivery, "send_mail", fake)
    assert (await todo_delivery.deliver(desk.session, payload))["status"] == "accepted"
    desk.data.update(expected_revision="1", preferences={"timezone": "UTC", "email": False})
    assert (await c.put(PATH, headers=desk.auth(), json=desk.data)).status_code == 200
    assert (await todo_delivery.deliver(desk.session, payload))["skipped"] == "email_off"
