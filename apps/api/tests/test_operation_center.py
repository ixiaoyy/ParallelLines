"""在独立 SQLite、模拟探针及身份夹具验证原任务接入，绝不访问生产或运行运维脚本。"""

import runpy
from contextlib import asynccontextmanager
from datetime import UTC, datetime, timedelta
from io import BytesIO
from pathlib import Path
from types import SimpleNamespace
from unittest.mock import AsyncMock

import pytest
from alembic.migration import MigrationContext
from alembic.operations import Operations
from PIL import Image
from sqlalchemy import func, inspect, select

from app import operation_probe as probe
from app.core.exceptions import ConflictError, ValidationError
from app.models.background_job import BackgroundJob
from app.models.dongjing import DongjingItem
from app.models.operation import TaskOperation, TaskPolicy
from app.schemas.dongjing import DjDraft
from app.schemas.operations import Receipt, Report
from app.services import operation_board as overview
from app.services import operation_control as ctl
from app.services.background_jobs import BackgroundJobService
from app.services.community_control import active_slots
from app.services.community_schedule import CONTENT_CHANNELS, enqueue_content_slots
from scripts import dongjing_daily as daily
from scripts import publish_dongjing
from tests.test_automation_workflows import definition, setup_flows, submit  # noqa: F401

pytest_plugins = ["tests.test_unified_auth"]
BASE = "/tasks"
NOW = datetime(2026, 12, 21, 1, 45, tzinfo=UTC)


@pytest.fixture
def ops(setup_flows, monkeypatch):  # noqa: F811
    """同一内存库应用一次增量迁移，对照模型，不创建真实计划。"""
    db, adapter, settings = setup_flows
    module = runpy.run_path(
        str(Path(__file__).parents[1] / "alembic/versions/0131_operation_center.py")
    )
    with db.get_bind().begin() as conn:
        before = set(inspect(conn).get_table_names())
        with Operations.context(MigrationContext.configure(conn)):
            module["upgrade"]()
        assert set(inspect(conn).get_table_names()) - before == {
            "operation_policies",
            "task_operations",
        }
        for model in (TaskPolicy, TaskOperation):
            assert {r["name"] for r in inspect(conn).get_columns(model.__tablename__)} == set(
                model.__table__.columns.keys()
            )
    settings.admin_operations_enabled = True
    monkeypatch.setattr(ctl, "utcnow", lambda: NOW)
    monkeypatch.setattr(overview, "utcnow", lambda: NOW)
    return db, adapter, settings


async def test_no_new_tables_and_permissions(setup_flows, client):  # noqa: F811
    """旧环境也可查看；角色不足连汇总也拒绝。"""
    db, _, settings = setup_flows
    settings.admin_operations_enabled = False
    assert not (await submit(client, "GET", BASE))["enabled"]
    await submit(client, "POST", BASE + "/guides/tickets", 503, {"action": "publish", "batch": "a"})
    from app.models.user import User

    db.get(User, "1").role = "moderator"
    db.commit()
    await submit(client, "GET", BASE, 403)
    await submit(client, "PUT", "/tickets/1", 403, {"decision": "approve"})


async def test_board_and_native_slots(ops, client, monkeypatch):
    """改动只由原队列消费，两次轮询仍只有一组时段编号。"""
    db, adapter, _ = ops
    path = BASE + "/circle_news/slots"
    await submit(client, "PUT", path, 409, {"version": 0, "slots": []})
    await active_slots(adapter, NOW)
    await submit(
        client, "PUT", BASE + "/circle_weibo_snapshot/slots", 409, {"version": 0, "slots": []}
    )
    await submit(client, "PUT", path, 200, {"version": 0, "slots": ["14:00"]})
    await submit(client, "PUT", path, 409, {"version": 0, "slots": []})
    await submit(client, "PUT", path, 422, {"version": 1, "slots": ["11:00"]})
    current = NOW + timedelta(minutes=16)
    monkeypatch.setattr(ctl, "utcnow", lambda: current)
    monkeypatch.setattr(overview, "utcnow", lambda: current)
    for _ in range(2):
        policies = await active_slots(adapter, current)
        await enqueue_content_slots(
            BackgroundJobService(adapter), now=current, start_at=NOW, policies=policies
        )
    jobs = list(db.scalars(select(BackgroundJob)))
    assert len(jobs) == len(CONTENT_CHANNELS) - 1
    assert {r.idempotency_key for r in jobs} == {
        f"community:v1:2026-12-21:10:{key}" for key in CONTENT_CHANNELS if key != "news"
    }
    await submit(client, "PUT", path, 409, {"version": 1, "slots": ["10:00"]})
    await submit(client, "POST", "/workflows", 201, definition("回执", "community", "19:00"))
    data = await submit(client, "GET", BASE)
    items = {r["key"]: r for r in data["items"]}
    assert items["circle_news"]["latest"] is None
    assert items["circle_news"]["controlled"]
    assert items["circle_news"]["next_at"].startswith("2026-12-21T14:00")
    assert items["circle_sports"]["latest"]["channel"] == "sports"
    assert "1 个流程" in items["source_community"]["schedule"]
    assert len(jobs) == db.scalar(select(func.count(BackgroundJob.id)))
    for key in (
        "account",
        "afei_life_tick",
        "legacy_living",
        "desktop_cleanup",
        "ci_tools",
        "docker_cache",
        "service_admin",
        "tls_tavern",
        "ratings_prepare",
        "upgrade_synapse",
    ):
        assert key in items
    assert not any(r["actions"] for r in items.values() if r["mode"] == "retired")


@pytest.mark.parametrize(
    "start", [NOW + timedelta(minutes=15), NOW + timedelta(hours=11, minutes=20)]
)
async def test_daily_gate_and_receipt(ops, client, tmp_path, monkeypatch, start):
    """隔离验证原图入库、同日拒重、暂停后不能续发，以及实际发布回执。"""
    db, adapter, settings = ops
    DongjingItem.__table__.create(db.get_bind())
    settings.upload_storage_path = str(tmp_path)
    monkeypatch.setattr(daily, "get_settings", lambda: settings)
    monkeypatch.setattr(publish_dongjing, "get_settings", lambda: settings)
    # 北京时间 10:00 正常唤醒和 21:05 延迟唤醒都应能走完发布链路。
    monkeypatch.setattr(daily, "utcnow", lambda: start)

    @asynccontextmanager
    async def session():
        try:
            yield adapter
        finally:
            db.rollback()

    monkeypatch.setattr(daily, "AsyncSessionLocal", session)
    path = BASE + "/dongjing_auto_publish"
    assert await daily.begin(adapter, "1") == {"state": "paused"}
    await submit(client, "PUT", path + "/slots", 422, {"version": 0, "slots": ["14:00"]})
    await submit(client, "PUT", path + "/slots", 200, {"version": 0, "slots": ["10:00"]})
    await submit(client, "PUT", path + "/slots", 409, {"version": 0, "slots": []})
    await submit(client, "POST", path + "/tickets", 422, {"action": "publish", "batch": "a"})
    first = await daily.begin(adapter, "1")
    assert first["state"] == "collecting"
    assert (await daily.begin(adapter, "1"))["state"] == "already_started"
    args = SimpleNamespace(**first, action="preview", editor_id="1")
    img = BytesIO()
    Image.new("RGB", (48, 32), "blue").save(img, "PNG")
    draft = DjDraft(
        issue=1, position=1, kind="reply", title="图中问答", context="", answer="",
        prompt="查看回复", cut=60, source="https://gengtu.net/memes/example/",
        attribution="测试", permission="仅测试", redacted=True,
    )
    batch = [(draft, img.getvalue())]
    await daily.deliver(args, batch)
    assert not db.scalar(select(DongjingItem))
    args.action = "publish"
    await daily.deliver(args, batch)
    assert db.scalar(select(DongjingItem.status)) == "published"
    receipt = (await submit(client, "GET", path + "/tickets"))[0]
    assert receipt["status"] == "succeeded" and receipt["receipt"]["count"] == 1
    # 晚上再次触发只返回原批次，不再采集。
    monkeypatch.setattr(daily, "utcnow", lambda: datetime(2026, 12, 21, 15, 59, tzinfo=UTC))
    assert await daily.begin(adapter, "1") == {
        "state": "already_started", "ticket": first["ticket"]
    }
    with pytest.raises(ValueError, match="批次不匹配"):
        await daily.deliver(args, batch)
    # UTC 日期未变，但北京时间已过午夜，应允许领取新一天，预计唤醒不再显示当天。
    midnight = datetime(2026, 12, 21, 16, 0, tzinfo=UTC)
    monkeypatch.setattr(daily, "utcnow", lambda: midnight)
    monkeypatch.setattr(overview, "utcnow", lambda: midnight)
    second = await daily.begin(adapter, "1")
    assert second["issue"] == 2
    board = await submit(client, "GET", BASE)
    row = next(r for r in board["items"] if r["key"] == "dongjing_auto_publish")
    assert row["ticket"]["batch"] == "2026-12-22"
    assert row["next_at"].startswith("2026-12-23T10:00")
    # 已发布、同链接存在风险的线索在抓图前移除，普通网名不误拦。
    candidates = [
        daily.Clue(source=draft.source, text="已发"),
        daily.Clue(source="https://gengtu.net/memes/a/", text="店家追评"),
        daily.Clue(source="https://gengtu.net/memes/a/", text="有订单号"),
        daily.Clue(source="https://gengtu.net/memes/b/", text="网友小猫的回复"),
    ]
    assert await daily.screen(adapter, SimpleNamespace(**second, editor_id="1"), candidates) == [
        "https://gengtu.net/memes/b/"
    ]
    await submit(client, "PUT", path + "/slots", 200, {"version": 1, "slots": []})
    assert await daily.begin(adapter, "1") == {"state": "paused"}
    with pytest.raises(ValueError, match="已暂停"):
        await daily.guard(adapter, SimpleNamespace(**second, editor_id="1"), "collecting")
    await daily.finish(SimpleNamespace(**second, editor_id="1"), "collecting", "skipped", 0)
    assert db.scalar(select(func.count(DongjingItem.id))) == 1
    assert (await submit(client, "GET", path + "/tickets"))[0]["status"] == "skipped"


def test_daily_exclusions():
    """来源白名单、历史删除和高风险身份信息在下载前生效。"""
    url = "https://gengtu.net/memes/example/"
    assert daily.eligible(url, "网友小猫与同事的神回复")
    assert not daily.eligible(url, "骑手姓名和订单号")
    assert not daily.eligible(url + "?x=1", "原图")
    assert not daily.eligible("https://gengtu.net.example.com/memes/test/", "原图")
    for slug in daily.REMOVED:
        assert not daily.eligible(f"https://gengtu.net/memes/{slug}/", "改了标题")


async def test_claim_lifecycle(ops, client):
    """反复点击、抢领、结果不明和旧版提交均不会二次执行。"""
    db, adapter, settings = ops
    key = "service_admin"
    batch = "f" * 40
    path = f"{BASE}/{key}/tickets"
    request = {"action": "publish", "batch": batch}
    await submit(client, "POST", path, 422, {**request, "command": "discard"})
    await submit(client, "POST", BASE + "/legacy_living/tickets", 422, request)
    row = await submit(client, "POST", path, 200, request)
    ident = row["id"]
    assert (await submit(client, "POST", path, 200, request))["id"] == ident
    await submit(client, "POST", path, 409, {**request, "batch": "e" * 40})

    async def take():
        return await ctl.claim(adapter, settings, ident, key, batch, "publish")

    with pytest.raises(ConflictError):
        await take()
    await submit(client, "PUT", "/tickets/" + ident, 200, {"decision": "approve"})
    assert (await take()).status == "claimed"
    with pytest.raises(ConflictError):
        await take()
    await submit(client, "PUT", "/tickets/" + ident, 409, {"decision": "cancel"})
    with pytest.raises(ConflictError):
        await ctl.finish(adapter, settings, ident, key, batch, Receipt(result="succeeded"))
    for _ in range(2):
        await ctl.finish(
            adapter, settings, ident, key, batch, Receipt(result="succeeded", revision=batch)
        )
    assert (await submit(client, "GET", path))[0]["receipt"]["revision"] == batch
    assert (await submit(client, "POST", path, 200, request))["status"] == "succeeded"
    assert db.scalar(select(func.count(TaskOperation.id))) == 1
    assert not db.scalar(select(func.count(BackgroundJob.id)))


async def test_reports(ops, client):
    _, adapter, settings = ops
    doc = Report(origin="host", observed_at=NOW, items={"tls_tools": {"status": "enabled"}})
    assert await ctl.observe(adapter, settings, doc) == 1
    assert await ctl.observe(adapter, settings, doc) == 0
    with pytest.raises(ValidationError):
        await ctl.observe(adapter, settings, doc.model_copy(update={"origin": "desktop"}))
    with pytest.raises(ConflictError):
        await ctl.observe(
            adapter, settings, doc.model_copy(update={"observed_at": NOW - timedelta(seconds=1)})
        )
    rows = (await submit(client, "GET", BASE))["items"]
    assert next(i for i in rows if i["key"] == "tls_tools")["next_at"].startswith(
        "2026-12-21T12:17"
    )


async def test_cache_idempotence(ops, client, monkeypatch):
    _, _, settings = ops
    settings.admin_automation_network_enabled = True
    settings.redis_url = "redis://invalid"
    fake = AsyncMock(return_value=SimpleNamespace(items=[1], stale=False))
    monkeypatch.setattr(ctl, "get_hot_list_snapshot", fake)
    path = BASE + "/hot_weibo/tickets"
    request = {"action": "refresh", "batch": str(int(NOW.timestamp()) // 300)}
    for _ in range(2):
        row = await submit(client, "POST", path, 200, request)
        assert row["receipt"]["count"] == 1
    assert fake.await_count == 1


def test_readonly_sampler(tmp_path):
    path = tmp_path / "cron"
    path.write_text("17 */6 * * * root redacted")
    assert probe.cron_status("tls_forum", path, True) == "enabled"
    assert probe.cron_status("tls_tools", path, True) == "unknown"
    result = probe.containers("parallellines-admin-web-1|admin-web|Up (healthy)|local|" + "b" * 40)
    assert result["service_admin"] == {"status": "healthy", "revision": "b" * 40}
    assert result["service_web"] == {"status": "unknown"}


@pytest.mark.parametrize("key", ["create_site_backup", "rebuild_search_index"])
async def test_owned_maintenance(ops, client, key):
    """认领与原任务同事务。只建内存任务，不运行备份或重建。"""
    from app.models.backup import BackupArtifact

    db, adapter, settings = ops
    BackupArtifact.__table__.create(db.get_bind())
    url = BASE + "/" + key + "/tickets"
    ident = (await submit(client, "POST", url, 200, {"batch": "may", "action": "prepare"}))["id"]
    await submit(client, "PUT", "/tickets/" + ident, 200, {"decision": "approve"})
    with pytest.raises(ConflictError):
        await ctl.claim(adapter, settings, ident, key, "may", "prepare")
    assert db.scalar(select(func.count(BackgroundJob.id))) == 0
    claimed = await ctl.claim(
        adapter, settings, ident, key, "may", "prepare", enqueue_maintenance=True
    )
    assert claimed.job_id and claimed.status == "claimed"
    with pytest.raises(ConflictError):
        await ctl.claim(adapter, settings, ident, key, "may", "prepare", enqueue_maintenance=True)
    with pytest.raises(ConflictError):
        await ctl.finish(adapter, settings, ident, key, "may", Receipt(result="succeeded"))
    job = db.get(BackgroundJob, claimed.job_id)
    assert job.queue == "maintenance" and job.task_name == key
    assert db.scalar(select(func.count(BackgroundJob.id))) == 1
    if key == "create_site_backup":
        assert db.get(BackupArtifact, job.payload["backup_id"]).artifact_metadata["include_uploads"]
    await submit(client, "POST", url, 409, {"batch": "june", "action": "prepare"})
    job.status = "dead"
    job.finished_at = NOW
    db.commit()
    assert (await submit(client, "GET", url))[0]["status"] == "failed"
    await submit(client, "POST", url, 200, {"batch": "june", "action": "prepare"})


def test_materials_are_local_and_exclusive(tmp_path):
    """只处理合成离线样本；同编号不覆盖，新数据不写回业务。"""
    import json

    from app.schemas.operations import Ticket
    from scripts.operation_materials import prepare
    from tests.test_external_ai_rating_import import source_package

    ticket = Ticket(
        id="42",
        task="dongjing_screen",
        action="prepare",
        status="claimed",
        batch="batch1",
        created_at=NOW,
        claimed_at=NOW,
        finished_at=None,
        receipt=None,
    )
    source = tmp_path / "source.tsv"
    source.write_text("主键链接\t标题\nhttps://example.invalid/test\t新线索\n", encoding="utf-8")
    assert prepare(ticket, tmp_path, [source], []).count == 1
    assert (tmp_path / "operation-42/selection/筛选索引.tsv").is_file()
    with pytest.raises(FileExistsError):
        prepare(ticket, tmp_path, [source], [])
    with pytest.raises(ValueError):
        prepare(ticket.model_copy(update={"task": "asset_upload"}), tmp_path, [source], [])
    ratings = tmp_path / "ratings.json"
    ratings.write_text(json.dumps(source_package()), encoding="utf-8")
    assert (
        prepare(
            ticket.model_copy(update={"task": "ratings_prepare", "id": "43"}),
            tmp_path,
            [ratings],
            [],
        ).count
        == 1
    )
    report = tmp_path / "operation-43/external-test-1.json"
    assert (
        prepare(
            ticket.model_copy(update={"task": "ratings_validate", "id": "44"}),
            tmp_path,
            [report],
            [],
        ).count
        == 1
    )


def test_native_registry_and_heartbeat(monkeypatch):
    """交付清单须包含策略与原模块；旧版仍可识别。采样只读取测试提供的状态。"""
    import re
    import sys

    from app.operation_registry import WORKFLOWS

    root = Path(__file__).resolve().parents[3]
    for _, repo, workflow in WORKFLOWS.values():
        if repo == "ParallelLines":
            assert (root / ".github/workflows" / workflow).is_file()
    folder = root / "deploy/community-content"
    monkeypatch.setitem(sys.modules, "rollout", SimpleNamespace(PREFIX="", RolloutError=ValueError))
    verify = runpy.run_path(str(folder / "ci_release.py"))["verify_files"]
    names = re.findall(r"^COPY (\S+) /app/\1$", (folder / "Dockerfile").read_text(), re.M)
    verify(names, True)
    with pytest.raises(ValueError):
        verify(names[1:], True)
    monkeypatch.setattr(
        probe,
        "read",
        lambda *a, **kw: "ActiveState=active\nLastTriggerUSec=Mon 2026-12-21 01:00:00 UTC",
    )
    assert probe.timer("sample.timer")["last_at"] == "2026-12-21T01:00:00+00:00"


async def test_actor_and_deployment_drift(ops, client):
    """交接期间发生独立上线，不得再领相同目标；非管理员不能继续领取。"""
    from app.models.user import User

    db, adapter, settings = ops
    path = BASE + "/service_api/tickets"
    target = "1" * 40
    request = {"batch": target, "action": "publish"}
    ident = (await submit(client, "POST", path, 200, request))["id"]
    await submit(client, "PUT", "/tickets/" + ident, 200, {"decision": "approve"})
    db.get(User, "1").role = "user"
    db.commit()
    with pytest.raises(ConflictError, match="身份已失效"):
        await ctl.claim(adapter, settings, ident, "service_api", target, "publish")
    db.get(User, "1").role = "admin"
    db.commit()
    await ctl.observe(
        adapter,
        settings,
        Report(
            origin="host",
            observed_at=NOW,
            items={"service_api": {"status": "healthy", "revision": target}},
        ),
    )
    with pytest.raises(ConflictError, match="目标版本"):
        await ctl.claim(adapter, settings, ident, "service_api", target, "publish")
    await submit(client, "PUT", "/tickets/" + ident, 200, {"decision": "cancel"})
    assert (await submit(client, "POST", path, 200, request))["status"] == "cancelled"


async def test_race_on_claim(ops, client, monkeypatch):
    """在旧读结果与原子领取之间模拟另一执行者已抢先认领，只能有一个持有者。"""
    from sqlalchemy import update

    db, adapter, settings = ops
    row = await submit(
        client, "POST", BASE + "/guides/tickets", 200, {"action": "publish", "batch": "notes"}
    )
    await submit(client, "PUT", "/tickets/" + row["id"], 200, {"decision": "approve"})
    original = adapter.execute

    async def race(stmt):
        db.execute(
            update(TaskOperation)
            .where(TaskOperation.id == row["id"])
            .values(status="claimed")
            .execution_options(synchronize_session=False)
        )
        return await original(stmt)

    monkeypatch.setattr(adapter, "execute", race)
    with pytest.raises(ConflictError, match="已经由原入口认领"):
        await ctl.claim(adapter, settings, row["id"], "guides", "notes", "publish")


async def test_worker_failure_preserves_existing_tasks(ops, monkeypatch):
    """临时失去策略时，不可擅自发布或重复入队，也不能删除已领取的任务。"""
    from app.services import community_control

    db, adapter, _ = ops
    service = BackgroundJobService(adapter)
    start = NOW + timedelta(minutes=15)
    await enqueue_content_slots(service, now=start, start_at=NOW)
    monkeypatch.setattr(community_control, "active_slots", AsyncMock(side_effect=TimeoutError))
    policy = await community_control.read_for_owner(adapter, start)
    assert await enqueue_content_slots(service, now=start, start_at=NOW, policies=policy) == 0
    assert len(list(db.scalars(select(BackgroundJob).where(BackgroundJob.status == "queued")))) == 6


def test_local_resource_checks(tmp_path):
    """以临时素材验证扩展材料、工具索引和补丁只读检查，不访问上游。"""
    import json

    from scripts.operation_materials import check_extensions, check_index, check_patch

    root = tmp_path / "candidate"
    root.mkdir()
    record = {"version": "1"}
    base = "downloads/extensions/one/1/"
    for key in ("packagePath", "sourcePath", "licensePath", "noticePath"):
        record[key] = base + key
        path = root / "public" / record[key]
        path.parent.mkdir(parents=True, exist_ok=True)
        path.write_text("fixture")
    manifest = root / "src/tools/extensionDownloads.json"
    manifest.parent.mkdir(parents=True)
    manifest.write_text(json.dumps({"one": record}))
    assert check_extensions(root, tmp_path) == 1
    record["sourcePath"] = record["packagePath"]
    manifest.write_text(json.dumps({"one": record}))
    with pytest.raises(ValueError):
        check_extensions(root, tmp_path)
    search = root / "search-index.json"
    search.write_text(
        json.dumps({"version": 1, "tools": [{"title": "fixture", "url": "/fixture"}]})
    )
    assert check_index(search) == 1
    original = root / "file.txt"
    original.write_bytes(b"original\n")
    patch = tmp_path / "sample.patch"
    patch.write_bytes(b"--- a/file.txt\n+++ b/file.txt\n@@ -1 +1 @@\n-original\n+candidate\n")
    assert check_patch(root, patch) == 1 and original.read_bytes() == b"original\n"
    original.write_bytes(b"conflict\n")
    with pytest.raises(ValueError, match="patch_not_confirmed"):
        check_patch(root, patch)


async def test_rollback_bound_to_observed_source(ops, client):
    """回退须与原版本一致；同一来源和目标不会重复执行。"""
    _, adapter, settings = ops
    key = "service_admin"
    url = f"{BASE}/{key}/tickets"
    request = {"action": "rollback", "batch": "b" * 40 + "a" * 40}
    await submit(client, "POST", url, 409, request)
    doc = Report(
        origin="host", observed_at=NOW, items={key: {"status": "healthy", "revision": "b" * 40}}
    )
    await ctl.observe(adapter, settings, doc)
    record = await submit(client, "POST", url, 200, request)
    assert record["batch"] == "b" * 40 + "a" * 40
    await submit(client, "PUT", "/tickets/" + record["id"], 200, {"decision": "approve"})
    await ctl.claim(adapter, settings, record["id"], key, record["batch"], "rollback")
    await ctl.finish(
        adapter,
        settings,
        record["id"],
        key,
        record["batch"],
        Receipt(result="succeeded", revision="a" * 40),
    )
    assert (await submit(client, "POST", url, 200, request))["id"] == record["id"]
