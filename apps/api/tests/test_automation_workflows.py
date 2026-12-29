"""流程、排期、候选在同一内存库验证；不连接站点、Redis、外部模型或任何配置中的数据库。"""

import json
import runpy
from contextlib import asynccontextmanager
from datetime import UTC, datetime, timedelta
from itertools import count
from pathlib import Path
from types import SimpleNamespace
from unittest.mock import AsyncMock

import httpx
import pytest
from alembic.migration import MigrationContext
from alembic.operations import Operations
from sqlalchemy import event, inspect, select

from app.api.v1 import admin_automation
from app.db.base import as_utc_datetime
from app.models.automation import AutomationCandidate, AutomationRevision, AutomationWorkflow
from app.models.background_job import BackgroundJob, BackgroundJobLog
from app.models.moderation import AuditLog
from app.models.user import User
from app.services import automation_assistant, automation_sources
from app.services import automation_jobs as jobs
from app.services.background_jobs import BackgroundJobService
from app.workers.background_jobs import JOB_HANDLERS
from tests.test_unified_auth import bearer

pytest_plugins = ["tests.test_unified_auth"]
BASE = "/api/v1/admin/automation"
MODELS = (AutomationWorkflow, AutomationRevision, AutomationCandidate)


def definition(name="新选题", source="selection", daily=None):
    """建立顺序不同于输入数组的有向路径，以真实连线决定顺序。"""
    return {
        "name": name,
        "source": source,
        "daily_at": daily,
        "nodes": [
            {"id": "review", "kind": "review"},
            {
                "id": "keep",
                "kind": "filter",
                "operation": "excludes",
                "field": "title",
                "text": "略过",
            },
            {"id": "source", "kind": "source"},
            {"id": "changes", "kind": "changes"},
        ],
        "edges": [
            {"start": "keep", "end": "changes"},
            {"start": "source", "end": "keep"},
            {"start": "changes", "end": "review"},
        ],
    }


@pytest.fixture
def setup_flows(app, client, memory, monkeypatch):
    """按应用真实迁移建三张表。SQLite 不自增 BigInt，夹具为新增对象分配独立整数 ID。"""
    db, adapter, settings = memory
    settings.admin_automation_enabled = True
    monkeypatch.setattr(jobs, "get_settings", lambda: settings)
    engine = db.get_bind()
    for model in (BackgroundJob, BackgroundJobLog, AuditLog):
        model.__table__.create(engine)
    migration = Path(__file__).resolve().parents[1] / "alembic/versions/0129_admin_automation.py"
    with engine.begin() as connection:
        module = runpy.run_path(str(migration))
        with Operations.context(MigrationContext.configure(connection)):
            module["upgrade"]()
        for model in MODELS:
            actual = inspect(connection).get_columns(model.__tablename__)
            assert {col["name"] for col in actual} == set(model.__table__.columns.keys())

    numbers = count(2000)

    @event.listens_for(db, "before_flush")
    def assign_ids(session, *_):
        for obj in session.new:
            if obj.id is None:
                obj.id = str(next(numbers))

    @asynccontextmanager
    async def savepoint():
        with db.begin_nested():
            yield

    async def rollback():
        db.rollback()

    async def close():
        db.close()

    adapter.in_transaction = db.in_transaction
    adapter.close = close
    adapter.begin_nested = savepoint
    adapter.rollback = rollback
    db.get(User, "1").role = "admin"
    db.commit()
    app.include_router(admin_automation.router, prefix="/api/v1")
    client.headers["Authorization"] = "Bearer " + bearer(settings)
    return db, adapter, settings


async def submit(client, method, path, status=200, body=None):
    """对失败状态也严格断言，并返回当前接口的业务字段。"""
    response = await client.request(method, BASE + path, json=body)
    assert response.status_code == status, response.text
    return response.json().get("data")


async def execute(adapter):
    """仅对内存夹具的维护队列消费一项。测试只使用本地传入的摘要。"""
    return await BackgroundJobService(adapter).run_next(
        JOB_HANDLERS, worker_id="fixture", queues=("maintenance",)
    )


@pytest.mark.asyncio
async def test_create_restore_schedule_and_denied_source(setup_flows, client):
    db, adapter, settings = setup_flows
    assert (await submit(client, "GET", "/sources"))["enabled"]
    spec = definition("观察", "community", "12:30")
    item = await submit(client, "POST", "/workflows", 201, spec)
    ident = item["workflow"]["id"]
    uri = "/workflows/" + ident
    assert not item["workflow"]["enabled"]
    await submit(client, "POST", "/workflows", 409, spec)
    await submit(client, "PUT", uri + "/schedule", 200, {"expected_version": 1, "enabled": True})
    await submit(client, "PUT", uri, 409, {"expected_version": 1, "definition": spec})
    row = db.get(AutomationWorkflow, ident)
    slot = as_utc_datetime(row.next_run_at)
    assert (slot.hour, slot.minute) == (4, 30)
    assert await jobs.enqueue_due(adapter, settings, slot - timedelta(seconds=1)) == 0
    assert await jobs.enqueue_due(adapter, settings, slot) == 1
    assert await jobs.enqueue_due(adapter, settings, slot) == 0
    assert as_utc_datetime(row.next_run_at) == slot + timedelta(days=1)
    changed = await submit(
        client,
        "PUT",
        uri,
        200,
        {
            "expected_version": 2,
            "definition": definition("更新后的观察", "community", "13:00"),
        },
    )
    assert changed["workflow"]["current_version"] == 2 and not changed["workflow"]["enabled"]
    # 编辑暂停后，之前已排队的计划不能执行新定义。
    job = await execute(adapter)
    assert job.result == {"status": "skipped", "reason": "plan_changed"}
    restored = await submit(
        client, "POST", uri + "/restore", 200, {"expected_version": 3, "revision": 1}
    )
    assert restored["workflow"]["name"] == "观察" and restored["workflow"]["current_version"] == 3
    assert [r["version"] for r in (await submit(client, "GET", uri + "/revisions"))["items"]] == [
        3,
        2,
        1,
    ]
    assert len((await submit(client, "GET", "/workflows?scheduled=true"))["items"]) == 1
    await submit(client, "POST", "/preview", 422, {"definition": definition("工具箱", "toolbox")})
    settings.admin_automation_enabled = False
    await submit(client, "GET", "/workflows", 503)
    assert await jobs.enqueue_due(adapter, settings, slot) == 0
    assert (await submit(client, "GET", "/runs"))["items"][0]["outcome"] == "skipped"


@pytest.mark.asyncio
async def test_preview_run_review_dedup_and_new_version(setup_flows, client):
    db, adapter, _ = setup_flows
    spec = definition()
    rows = [
        {"title": "候选一", "url": "https://example.invalid/a", "state": "priority"},
        {"title": "略过", "url": "https://example.invalid/b"},
    ]
    preview = await submit(client, "POST", "/preview", 200, {"definition": spec, "selection": rows})
    assert preview["source_count"] == 2 and preview["candidate_count"] == 1
    assert [i["node_id"] for i in preview["steps"]] == ["source", "keep", "changes", "review"]
    assert not db.scalar(select(AutomationCandidate.id))
    assert not db.scalar(select(BackgroundJob.id))
    workflow = (await submit(client, "POST", "/workflows", 201, spec))["workflow"]
    uri = "/workflows/" + workflow["id"] + "/launch"
    body = {"request_id": "a" * 32, "expected_version": 1, "selection": rows}
    first = await submit(client, "POST", uri, 202, body)
    assert (await submit(client, "POST", uri, 202, body))["reused"]
    await submit(client, "POST", uri, 409, {**body, "request_id": "b" * 32})
    job = await execute(adapter)
    assert job.id == first["job_id"] and job.status == "succeeded", job.last_error
    detail = await submit(client, "GET", "/runs/" + job.id)
    assert detail["run"]["outcome"] == "candidates"
    assert detail["steps"][-1]["count_out"] == 1 and detail["run"]["workflow_id"] == workflow["id"]
    result = await submit(client, "GET", "/candidates?status=pending&job_id=" + job.id)
    assert len(result["items"]) == 1
    item = result["items"][0]
    assert item["after_data"]["permission"] == "unverified"
    review = "/candidates/" + item["id"]
    data = {"expected_version": 1, "status": "approved", "note": "不对外展示的复核备注"}
    decision = await submit(client, "PUT", review, 200, data)
    assert decision["version"] == 2
    await submit(client, "PUT", review, 409, data)
    assert all(data["note"] not in str(a) for a in db.scalars(select(AuditLog.data)))

    await submit(client, "POST", uri, 202, {**body, "request_id": "b" * 32})
    assert (await execute(adapter)).result["status"] == "unchanged"
    rows[0]["title"] = "修改后的候选"
    await submit(client, "POST", uri, 202, {**body, "request_id": "c" * 32})
    assert (await execute(adapter)).result["candidate_count"] == 1
    latest = (await submit(client, "GET", "/candidates?status=pending"))["items"][0]
    assert (
        latest["before_data"]["title"] == "候选一"
        and latest["after_data"]["title"] == "修改后的候选"
    )
    await submit(client, "PUT", review, 409, {**data, "expected_version": 2})


@pytest.mark.asyncio
async def test_block_illegal_graph_inputs_and_roles(setup_flows, client):
    db, _, _ = setup_flows
    bad = definition()
    bad["edges"][0]["end"] = "source"
    await submit(client, "POST", "/workflows", 422, bad)
    await submit(client, "POST", "/workflows", 422, {**definition(), "command": "invalid"})
    await submit(client, "POST", "/workflows", 422, definition(daily="09:00"))
    await submit(
        client,
        "POST",
        "/preview",
        422,
        {
            "definition": definition(),
            "selection": [{"title": "无效", "url": "https://example.invalid/?token=test"}],
        },
    )
    db.get(User, "1").role = "moderator"
    db.commit()
    await submit(client, "GET", "/sources", 403)
    await submit(client, "POST", "/workflows", 403, definition())
    await submit(
        client,
        "PUT",
        "/candidates/1",
        403,
        {"expected_version": 1, "status": "approved", "note": ""},
    )
    assert not db.scalar(select(AutomationWorkflow.id))


@pytest.mark.asyncio
async def test_failed_run_recovery_and_no_automatic_retries(setup_flows, client, monkeypatch):
    db, adapter, settings = setup_flows
    settings.admin_automation_network_enabled = True
    calls = []

    async def fixture_source(source):
        calls.append(source)
        if len(calls) == 1:
            raise ValueError("must-not-appear-in-log")
        return [{"key": "sample", "title": "工具", "url": "https://example.invalid/"}]

    monkeypatch.setattr(automation_sources, "external_rows", fixture_source)
    saved = await submit(client, "POST", "/workflows", 201, definition("工具", "toolbox"))
    ident = saved["workflow"]["id"]
    uri = "/workflows/" + ident + "/launch"
    launched = await submit(
        client, "POST", uri, 202, {"request_id": "c" * 32, "expected_version": 1}
    )
    path = "/runs/" + launched["job_id"]
    await submit(client, "POST", path + "/retry", 409)
    job = await execute(adapter)
    assert job.status == "dead" and job.last_error == "automation:automation_source_failed"
    result = await submit(client, "GET", path)
    assert "must-not-appear-in-log" not in str(result)
    assert result["run"]["reason"] == "automation_source_failed"
    assert not db.scalar(select(AutomationCandidate.id))
    next_run = await submit(client, "POST", path + "/retry", 202)
    assert next_run["job_id"] != job.id
    await submit(client, "POST", path + "/retry", 409)
    assert (await execute(adapter)).result["candidate_count"] == 1
    assert calls == ["toolbox", "toolbox"]


@pytest.mark.asyncio
async def test_interrupted_run_is_fenced_and_old_queues_are_not_retryable(setup_flows, client):
    db, adapter, _ = setup_flows
    item = await submit(client, "POST", "/workflows", 201, definition("采样", "community"))
    result = await submit(
        client,
        "POST",
        "/workflows/" + item["workflow"]["id"] + "/launch",
        202,
        {"request_id": "d" * 32, "expected_version": 1},
    )
    job = await BackgroundJobService(adapter).acquire_next(
        worker_id="expired", queues=("maintenance",)
    )
    assert job.id == result["job_id"]
    job.locked_at = datetime.now(UTC) - timedelta(minutes=16)
    db.commit()
    new = await submit(client, "POST", "/runs/" + job.id + "/retry", 202)
    assert db.get(BackgroundJob, job.id).status == "dead"
    with pytest.raises(RuntimeError, match="automation:interrupted"):
        await jobs.handle(adapter, dict(job.payload))
    assert (await execute(adapter)).id == new["job_id"]
    unrelated = await BackgroundJobService(adapter).enqueue("send_email", queue="mail")
    await submit(client, "POST", "/runs/" + unrelated.id + "/retry", 404)


@pytest.mark.asyncio
async def test_assistant_preview_only_uses_confirmed_actor_and_validated_graph(
    setup_flows, client, monkeypatch
):
    """真实登录与审核，仅模拟已有网关和 Redis；绝不触发付费调用。"""
    db, _, settings = setup_flows
    body = {
        "mode": "draft",
        "text": "每天九点检查游戏目录",
        "confirmed": True,
        "model": "approved-model",
        "request_id": "e" * 32,
    }
    await submit(client, "POST", "/assistant", 503, body)
    settings.admin_automation_ai_enabled = True
    proposed = {
        "name": "新项目",
        "source": "games",
        "daily_at": "09:00",
        "rules": [{"kind": "distinct", "field": "key"}],
        "explanation": "先去重再复核",
    }
    calls = []

    async def gateway(request):
        calls.append(json.loads(request.content))
        response = {
            "choices": [
                {
                    "index": 0,
                    "delta": {"content": json.dumps(proposed, ensure_ascii=False)},
                    "finish_reason": "stop",
                }
            ]
        }
        return httpx.Response(
            200,
            headers={"Content-Type": "text/event-stream"},
            content="data: " + json.dumps(response) + "\n\ndata: [DONE]\n\n",
        )

    store = set()

    async def remember(key, value, nx, ex):
        assert nx and ex == 86400 and value == "1"
        if key in store:
            return False
        store.add(key)
        return True

    broker = SimpleNamespace(
        url="https://fixture.invalid",
        secret="fixture-only",
        client=lambda: httpx.AsyncClient(transport=httpx.MockTransport(gateway)),
        models=AsyncMock(
            return_value={"default_model": "approved-model", "models": ["approved-model"]}
        ),
        redis=SimpleNamespace(set=remember),
        acquire=AsyncMock(),
        release=AsyncMock(),
        issue=AsyncMock(return_value="test-ticket"),
    )
    monkeypatch.setattr(automation_assistant, "WorkspaceAi", lambda _: broker)
    assert await submit(client, "GET", "/assistant/model") == "approved-model"
    await submit(client, "POST", "/assistant", 422, {**body, "confirmed": False})
    await submit(client, "POST", "/assistant", 409, {**body, "model": "changed"})
    await submit(client, "POST", "/assistant", 422, {**body, "text": "http://example.invalid/a"})
    assert not calls
    answer = await submit(client, "POST", "/assistant", 200, body)
    assert [n["kind"] for n in answer["definition"]["nodes"]] == [
        "source",
        "distinct",
        "changes",
        "review",
    ]
    assert broker.issue.await_args.args[0]["sub"] == "1"
    await submit(client, "POST", "/assistant", 409, body)
    assert len(calls) == 1 and len(calls[0]["messages"]) == 1
    assert "member-1" not in str(calls[0])
    proposed["rules"] = [{"kind": "publish"}]
    await submit(client, "POST", "/assistant", 502, {**body, "request_id": "f" * 32})
    assert len(calls) == 2
    assert broker.acquire.await_count == broker.release.await_count
    assert not db.scalar(select(AutomationWorkflow.id))
    assert not db.scalar(select(BackgroundJob.id))


@pytest.mark.asyncio
async def test_pausing_then_reenabling_does_not_revive_old_slot(setup_flows, client):
    db, adapter, settings = setup_flows
    item = await submit(
        client, "POST", "/workflows", 201, definition("日报回执", "community", "14:00")
    )
    ident = item["workflow"]["id"]
    path = "/workflows/" + ident + "/schedule"
    await submit(client, "PUT", path, 200, {"expected_version": 1, "enabled": True})
    now = as_utc_datetime(db.get(AutomationWorkflow, ident).next_run_at)
    assert await jobs.enqueue_due(adapter, settings, now) == 1
    await submit(client, "PUT", path, 200, {"expected_version": 2, "enabled": False})
    await submit(client, "PUT", path, 200, {"expected_version": 3, "enabled": True})
    result = await execute(adapter)
    assert result.result["reason"] == "plan_changed"
    assert not db.scalar(select(AutomationCandidate.id))


@pytest.mark.asyncio
async def test_registered_sources_with_mock_data_only(setup_flows, client, monkeypatch):
    """来源解析只处理内存替身，不连接实际站点、不触发缓存刷新。"""
    _, _, settings = setup_flows
    settings.admin_automation_network_enabled = True
    called = []
    http_client = httpx.AsyncClient

    def fixture(request):
        called.append((request.method, request.url.host))
        if request.url.path == "/search-index.json":
            return httpx.Response(
                200,
                json={
                    "version": 1,
                    "tools": [
                        {"title": "测试工具", "url": "/text/test", "keywords": []},
                        {"title": "外部条目", "url": "https://outside.invalid/sample"},
                    ],
                },
            )
        if request.method == "HEAD":
            return httpx.Response(302, headers={"Location": "https://outside.invalid/never-follow"})
        return httpx.Response(200, json={"tag_name": "v1.2.3"})

    def create_client(**kwargs):
        return http_client(transport=httpx.MockTransport(fixture), **kwargs)

    monkeypatch.setattr(automation_sources.httpx, "AsyncClient", create_client)
    for source, size in [("sites", 6), ("project_versions", 5), ("toolbox", 2)]:
        data = await submit(
            client, "POST", "/preview", 200, {"definition": definition("本地验证", source)}
        )
        assert data["source_count"] == size
        if source == "sites":
            assert all(row["after_data"]["state"] == "302" for row in data["sample"])
        if source == "toolbox":
            assert data["sample"][0]["after_data"]["category"] == "builtin"
        if source == "project_versions":
            assert data["sample"][0]["after_data"]["version"] == "v1.2.3"
    assert all(host != "outside.invalid" for _, host in called)
    assert len(called) == 12
    snapshots = AsyncMock(return_value=None)
    monkeypatch.setattr(automation_sources.workspace_hot_lists, "_read_redis_snapshot", snapshots)
    data = await submit(
        client, "POST", "/preview", 200, {"definition": definition("热榜", "hot_lists")}
    )
    assert snapshots.await_count == 4
    assert all(item["after_data"]["state"] == "unavailable" for item in data["sample"])
