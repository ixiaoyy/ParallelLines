"""通过主站真实会话、路由、持久化和一次迁移核验分享，不访问外部服务。"""

from io import StringIO
from itertools import count
from pathlib import Path
from types import SimpleNamespace
from uuid import uuid4

import httpx
import pytest
from alembic.migration import MigrationContext
from alembic.operations import Operations
from alembic.script import ScriptDirectory
from sqlalchemy import func, inspect, select
from sqlalchemy.exc import IntegrityError

from app.core.config import get_settings
from app.db.session import get_session
from app.models.user import User
from app.models.workspace_mini_share import WorkspaceMiniAppShare as Share
from tests.test_mini_share_policy import SPLIT, WORDS
from tests.test_workspace_config import _IsolatedSession

pytest_plugins = ["tests.test_workspace_config"]
DIRECTORY = ScriptDirectory(str(Path(__file__).resolve().parents[1] / "alembic"))
REVISION = "0134_workspace_mini_share"
API = "/api/v1/workspace/mini-shares/"


class LocalSession(_IsolatedSession):
    """仅为隔离 SQLite 的 BIGINT 主键分配本地编号；查询与状态写入执行实际 ORM。"""

    def add(self, item):
        if item.id is None:
            item.id = str(next(self.sequence))
        self.db.add(item)

    async def flush(self):
        self.db.flush()

    async def scalars(self, query):
        return self.db.scalars(query)


@pytest.fixture
async def sharing(workspace):
    http, auth, db = workspace
    app = http._transport.app
    settings = app.dependency_overrides[get_settings]()
    assert not settings.workspace_mini_share_enabled
    # 关闭时即使没有应用过迁移也不得尝试访问新表。
    assert (await http.get(API + "gallery")).status_code == 503
    assert (await http.post(API + "create", headers=auth(), json={})).status_code == 503
    db.get(User, "2").role = "admin"
    db.commit()
    before = set(inspect(db.connection()).get_table_names())
    with Operations.context(MigrationContext.configure(db.connection())):
        DIRECTORY.get_revision(REVISION).module.upgrade()
    db.commit()
    assert set(inspect(db.connection()).get_table_names()) == before | {Share.__tablename__}
    settings.workspace_mini_share_enabled = True
    local = LocalSession(db)
    local.sequence = count(1)

    async def provide():
        try:
            yield local
        finally:
            await local.rollback()

    app.dependency_overrides[get_session] = provide
    yield SimpleNamespace(
        http=http, db=db, auth=auth, owner=auth(), admin=auth("2", "20"), settings=settings
    )


def test_single_migration_ddl_and_downgrade(sharing):
    migration = DIRECTORY.get_revision(REVISION)
    heads = DIRECTORY.get_heads()
    assert len(heads) == 1
    assert REVISION in {rev.revision for rev in DIRECTORY.iterate_revisions(heads[0], "base")}
    assert migration.down_revision == "0133_workspace_research"
    buf = StringIO()
    with Operations.context(MigrationContext.configure(
        dialect_name="mysql", opts={"as_sql": True, "output_buffer": buf}
    )):
        migration.module.upgrade()
    ddl = buf.getvalue()
    assert ddl.count("CREATE TABLE ") == 1
    assert "ALTER TABLE" not in ddl and "INSERT INTO" not in ddl
    assert "ENGINE=InnoDB" in ddl and "CHARSET=utf8mb4" in ddl
    db = sharing.db
    table = Share.__tablename__
    meta = inspect(db.connection())
    assert {f["name"] for f in meta.get_columns(table)} == set(Share.__table__.columns.keys())
    assert {i["name"] for i in meta.get_indexes(table)} == {
        "ix_mini_share_owner", "ix_mini_share_publication",
    }
    assert {tuple(c["column_names"]) for c in meta.get_unique_constraints(table)} == {
        ("author_id", "request_id"), ("code",),
    }
    assert {tuple(fk["constrained_columns"]) for fk in meta.get_foreign_keys(table)} == {
        ("reviewed_by",), ("author_id",),
    }
    before = set(meta.get_table_names())
    with Operations.context(MigrationContext.configure(db.connection())):
        migration.module.downgrade()
    db.commit()
    assert set(inspect(db.connection()).get_table_names()) == before - {table}


def _data(response):
    assert response.status_code == 200, response.text
    assert response.headers["cache-control"] == "private, no-store"
    return response.json()["data"]


async def _create(s, template, author=None, request_id=None):
    response = await s.http.post(
        API + "create", headers=author or s.owner,
        json={"request_id": request_id or str(uuid4()), "template": template},
    )
    return _data(response)


async def _change(s, row, action, *, actor=None, expected=200):
    response = await s.http.post(API + "change", headers=actor or s.owner, json={
        "code": row["code"], "action": action,
    })
    assert response.status_code == expected, response.text
    if expected == 200:
        return _data(response)
    assert response.headers["cache-control"] == "private, no-store"
    assert row["code"] not in response.text


async def test_author_and_reviewer_and_copy_after_revoke(sharing):
    s = sharing
    assert (await s.http.get(API + "mine")).status_code == 401
    row = await _create(s, SPLIT)
    code = {"code": row["code"]}
    assert row["state"] == "unlisted" and row["revoked_at"] is None
    assert _data(await s.http.get(API + "gallery"))["items"] == []
    assert _data(await s.http.get(API + "mine", headers=s.admin))["items"] == []
    assert _data(await s.http.get(API + "mine", headers=s.owner))["items"] == [row]
    assert _data(await s.http.post(API + "preview", json=code)) == {"template": SPLIT}
    await _change(s, row, "revoke", actor=s.admin, expected=404)
    await _change(s, row, "approve", actor=s.admin, expected=409)
    submitted = await _change(s, row, "submit")
    assert submitted["state"] == "pending"
    assert (await s.http.get(API + "pending", headers=s.owner)).status_code == 403
    waiting = _data(await s.http.get(API + "pending", headers=s.admin))
    assert waiting["can_review"] is True and waiting["items"] == [submitted]
    assert _data(await s.http.get(API + "gallery"))["items"] == []
    await _change(s, row, "approve", expected=403)
    approved = await _change(s, row, "approve", actor=s.admin)
    assert approved["state"] == "approved"
    assert _data(await s.http.get(API + "pending", headers=s.admin))["items"] == []
    assert _data(await s.http.get(API + "gallery"))["items"] == [{**code, "template": SPLIT}]
    await _change(s, row, "reject", actor=s.admin, expected=409)
    copy = _data(await s.http.post(API + "copy", json=code))
    assert copy == {"template": SPLIT}
    copy["template"]["byDay"] = False
    assert _data(await s.http.post(API + "preview", json=code))["template"]["byDay"] is True
    removed = await _change(s, row, "revoke")
    assert removed["revoked_at"] is not None
    assert _data(await s.http.get(API + "gallery"))["items"] == []
    for action in ("preview", "copy"):
        denied = await s.http.post(API + action, json=code)
        assert denied.status_code == 404 and code["code"] not in denied.text
    assert copy["template"]["byDay"] is False
    await _change(s, row, "submit", expected=404)
    await _change(s, row, "approve", actor=s.admin, expected=404)
    stored = s.db.scalar(select(Share))
    assert stored.reviewed_by == "2" and stored.reviewed_at and stored.submitted_at
    assert stored.author_id == "1" and stored.revoked_at
    assert stored.config == {k: v for k, v in SPLIT.items() if k != "version"}


async def test_admin_cannot_self_approve_and_inactive_author_not_visible(sharing):
    s = sharing
    row = await _create(s, WORDS, author=s.admin)
    await _change(s, row, "submit", actor=s.admin)
    await _change(s, row, "approve", actor=s.admin, expected=403)
    assert not _data(await s.http.get(API + "pending", headers=s.admin))["items"]
    s.db.get(User, "1").role = "admin"
    s.db.commit()
    await _change(s, row, "approve")
    s.db.get(User, "2").status = "disabled"
    s.db.commit()
    assert not _data(await s.http.get(API + "gallery"))["items"]
    assert (await s.http.post(API + "copy", json={"code": row["code"]})).status_code == 404


async def test_reject_does_not_publish_or_destroy_link_and_author_can_revoke_pending(sharing):
    s = sharing
    first = await _create(s, WORDS)
    second = await _create(s, WORDS)
    for row in (first, second):
        await _change(s, row, "submit")
    rejected = await _change(s, first, "reject", actor=s.admin)
    assert rejected["state"] == "rejected"
    await _change(s, first, "submit", expected=409)
    assert _data(await s.http.post(API + "copy", json={"code": first["code"]})) == {
        "template": WORDS
    }
    await _change(s, second, "revoke")
    await _change(s, second, "approve", actor=s.admin, expected=404)
    assert _data(await s.http.get(API + "pending", headers=s.admin))["items"] == []
    assert _data(await s.http.get(API + "gallery"))["items"] == []


async def test_request_id_unique_per_account_and_cannot_revive(sharing):
    s = sharing
    request_id = str(uuid4())
    row = await _create(s, SPLIT, request_id=request_id)
    assert await _create(s, SPLIT, request_id=request_id) == row
    assert (await s.http.post(API + "create", headers=s.owner, json={
        "request_id": request_id, "template": WORDS,
    })).status_code == 409
    other = await _create(s, WORDS, author=s.admin, request_id=request_id)
    assert other["code"] != row["code"]
    await _change(s, row, "revoke")
    assert (await s.http.post(API + "create", headers=s.owner, json={
        "request_id": request_id, "template": SPLIT,
    })).status_code == 409
    assert s.db.scalar(select(func.count()).select_from(Share)) == 2
    s.db.add(Share(
        id="88", author_id="1", request_id=str(uuid4()), config={}, template_version=1,
        code=other["code"], state="unlisted",
    ))
    with pytest.raises(IntegrityError):
        s.db.flush()
    s.db.rollback()


async def test_invalid_templates_private_input_account_and_page_boundaries(sharing):
    s = sharing
    marker = "never-echo-confidential-data"
    for invalid in [
        {"template": {**SPLIT, "expenses": [marker]}, "request_id": str(uuid4())},
        {"template": {**WORDS, "deck": [marker]}, "request_id": str(uuid4())},
        {"template": SPLIT, "title": marker, "request_id": str(uuid4())},
    ]:
        result = await s.http.post(API + "create", json=invalid, headers=s.owner)
        assert result.status_code == 422 and marker not in result.text
    assert s.db.scalar(select(func.count()).select_from(Share)) == 0
    for headers in (s.auth(sid="12"), s.auth(sid="13")):
        response = await s.http.post(API + "create", json={
            "request_id": str(uuid4()), "template": WORDS,
        }, headers=headers)
        assert response.status_code == 401
    for query in ["before_id=-1", "before_id=2&before_id=1", "before_id=9223372036854775808"]:
        assert (await s.http.get(API + "gallery?" + query)).status_code == 422
    s.db.rollback()
    for _ in range(31):
        await _create(s, SPLIT)
    first = _data(await s.http.get(API + "mine", headers=s.owner))
    assert len(first["items"]) == 30 and first["next_before_id"] == "2"
    second = _data(await s.http.get(API + "mine?before_id=2", headers=s.owner))
    assert len(second["items"]) == 1 and not second["next_before_id"]
    assert len({row["code"] for row in first["items"] + second["items"]}) == 31


async def test_share_bridge_and_private_permissions(sharing, monkeypatch):
    """用内存 SQLite 跑真实两端路由；只模拟套接字传输和 MySQL 的专用锁过程。"""
    from desk_api.share_endpoints import SHARE_OPERATIONS
    from tests.desk_bridge import mount_desk

    db = LocalSession(sharing.db)
    db.sequence = count(1)
    link = mount_desk(monkeypatch, db, sharing.settings)
    public, private, uds = link.public, link.private, link.uds
    locks, calls, version = link.locks, link.calls, link.version

    async with httpx.AsyncClient(
        transport=httpx.ASGITransport(app=public), base_url="https://fixture.invalid"
    ) as client:
        s = SimpleNamespace(http=client, owner=sharing.owner, admin=sharing.admin)
        row = await _create(s, SPLIT)
        assert locks == [{"sid": 10, "uid": 1}]
        await _change(s, row, "submit")
        code = {"code": row["code"]}
        fake = {**s.owner, "x-workspace-uid": "2", "x-workspace-sid": "20"}
        assert (await client.get(API + "pending", headers=fake)).status_code == 403
        assert _data(await client.get(API + "pending", headers=s.admin))["can_review"]
        assert not _data(await client.get(API + "mine", headers=s.owner))["can_review"]
        await _change(s, row, "approve", actor=s.admin)
        assert locks[-2:] == [{"sid": 20, "uid": 2}, {"uid": 1}]
        _data(await client.get(API + "gallery?before_id=9&ignored=1", headers=fake))
        assert calls[-1][3] == b"before_id=9"
        for op in ("copy", "preview"):
            response = await client.post(API + op, headers=fake, json=code)
            assert _data(response) == {"template": SPLIT}
            assert response.headers["x-desk-api-revision"] == version
            assert not any(k.startswith(b"x-workspace-") for k in calls[-1][2])
        await _change(s, row, "revoke")
        assert (await client.post(API + "copy", json=code)).status_code == 404
        assert {(m, p) for m, p, _, _ in calls} == SHARE_OPERATIONS
        assert all(b"authorization" not in h and b"cookie" not in h for _, _, h, _ in calls)
        before = len(calls)
        invalid = await client.get(API + "mine?before_id=1&before_id=2", headers=s.owner)
        assert invalid.status_code == 422
        assert (await client.post(API + "create", headers=s.owner, json={})).status_code == 422
        assert len(calls) == before

    # 独立进程不信任公网请求伪造的身份，也不向匿名接口开放身份头。
    async with httpx.AsyncClient(
        transport=httpx.ASGITransport(app=private), base_url="https://fixture.invalid"
    ) as client:
        assert (await client.get(API + "pending", headers=fake)).status_code == 404
    async with httpx.AsyncClient(
        transport=httpx.ASGITransport(app=uds), base_url="http://desk-api"
    ) as client:
        rejected = await client.get(API + "gallery", headers={"x-workspace-uid": "2"})
        assert rejected.status_code == 404
