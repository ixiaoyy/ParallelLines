"""个人空间读取与互动回执的无库回归：真实 ASGI 路由，仅替换身份和数据库依赖。"""

from datetime import UTC, datetime
from unittest.mock import AsyncMock

import httpx
import pytest
from fastapi import FastAPI
from sqlalchemy.exc import OperationalError, ProgrammingError
from sqlalchemy.ext.asyncio import AsyncSession

from app.api.v1.dependencies import get_current_user, get_optional_current_user
from app.core.exceptions import AppError, NotFoundError
from app.db.session import get_session
from app.models.space import SpaceJournalEntry
from app.models.user import User
from community_api.space.routes import router

ME = "/api/v1/space/me?month=2026-12"
PROFILE = "/api/v1/space/users/river"
SQL_MARKER = "SELECT private_space_fixture"
PARAM_MARKER = "private-parameter-fixture"


@pytest.fixture
async def space():
    """模拟访问者与另一名成员，保留真实的互关判断和回执序列化。"""
    viewer = User(id="1", username="reader", status="active", level=1)
    member = User(id="2", username="river", status="active", level=2)
    session = AsyncMock(spec=AsyncSession)
    app = FastAPI()
    app.include_router(router, prefix="/api/v1")
    app.dependency_overrides[get_session] = lambda: session
    app.dependency_overrides[get_current_user] = lambda: viewer
    app.dependency_overrides[get_optional_current_user] = lambda: viewer
    async with httpx.AsyncClient(
        transport=httpx.ASGITransport(app=app), base_url="https://fixture.invalid"
    ) as client:
        yield client, session, member


def assert_no_query_details(output: str, caplog):
    """SQL 和参数既不出现在接口可见字段中，也不能被错误日志或附加字段展开。"""
    for marker in (SQL_MARKER, PARAM_MARKER):
        assert marker not in output
        assert marker not in caplog.text
        assert all(marker not in str(vars(record)) for record in caplog.records)


async def test_empty_workspace_has_real_defaults_and_no_store(space):
    client, session, _ = space
    session.scalar.return_value = None
    session.scalars.side_effect = [[], []]
    response = await client.get(ME)
    assert response.status_code == 200
    assert response.headers["cache-control"] == "private, no-store"
    data = response.json()["data"]
    assert data["settings"] == {
        "user_id": "1",
        "space_title": "",
        "space_subtitle": "",
        "cover_preset": "aurora",
        "monthly_budget_cents": 0,
        "current_status": "",
    }
    assert data["journals"] == data["ledger_entries"] == []
    assert data["ledger_summary"] == {
        "month": "2026-12",
        "total_expense_cents": 0,
        "total_income_cents": 0,
        "entry_count": 0,
        "monthly_budget_cents": 0,
        "category_breakdown": [],
    }
    assert session.scalar.await_count == 1 and session.scalars.await_count == 2
    session.rollback.assert_not_awaited()
    session.commit.assert_not_awaited()


async def test_existing_member_without_settings_or_posts_is_not_missing(space):
    client, session, member = space
    # 成员存在，非互关，无个性设置，公开动态数量为零。
    session.scalar.side_effect = [member, 0, None, 0]
    session.scalars.return_value = []
    response = await client.get(PROFILE)
    assert response.status_code == 200
    assert response.headers["cache-control"] == "private, no-store"
    data = response.json()["data"]
    assert data["user_id"] == member.id and data["username"] == member.username
    assert data["space_title"] == data["space_subtitle"] == data["current_status"] == ""
    assert data["cover_preset"] == "aurora"
    assert data["journals"] == [] and data["public_journal_count"] == 0
    assert "monthly_budget_cents" not in data and "ledger_entries" not in data
    session.rollback.assert_not_awaited()
    session.commit.assert_not_awaited()


@pytest.mark.parametrize("deleted", [False, True])
async def test_absent_or_deleted_member_stays_not_found(space, deleted):
    client, session, member = space
    member.status = "deleted"
    session.scalar.return_value = member if deleted else None
    with pytest.raises(NotFoundError) as caught:
        await client.get(PROFILE)
    assert caught.value.status_code == 404 and caught.value.code == "user_not_found"
    session.scalar.assert_awaited_once()
    session.scalars.assert_not_awaited()
    session.commit.assert_not_awaited()


@pytest.mark.parametrize("failure", [OperationalError, ProgrammingError])
@pytest.mark.parametrize(
    "stage",
    [
        "workspace_settings",
        "workspace_journals",
        "workspace_ledger",
        "profile_member",
        "profile_relationship",
        "profile_settings",
        "profile_journals",
        "profile_count",
    ],
)
async def test_read_failure_never_returns_empty_or_partial_state(space, failure, stage, caplog):
    client, session, member = space
    error = failure(SQL_MARKER, {"fixture": PARAM_MARKER}, Exception("offline"))
    # 按真实调用顺序逐段注入失败，账本与计数失败前已有成功的查询也不得返回局部结果。
    one, many = {
        "workspace_settings": ([error], []),
        "workspace_journals": ([None], [error]),
        "workspace_ledger": ([None], [[], error]),
        "profile_member": ([error], []),
        "profile_relationship": ([member, error], []),
        "profile_settings": ([member, 0, error], []),
        "profile_journals": ([member, 0, None], [error]),
        "profile_count": ([member, 0, None, error], [[]]),
    }[stage]
    session.scalar.side_effect = one
    session.scalars.side_effect = many
    with pytest.raises(AppError) as caught:
        await client.get(ME if stage.startswith("workspace") else PROFILE)
    exc = caught.value
    assert exc.status_code == 503 and exc.code == "space_read_unavailable"
    assert_no_query_details(f"{exc.message} {exc.details!r}", caplog)
    assert session.scalar.await_count == len(one) and session.scalars.await_count == len(many)
    session.rollback.assert_awaited_once_with()
    session.commit.assert_not_awaited()


@pytest.mark.parametrize("failure", [OperationalError, ProgrammingError])
@pytest.mark.parametrize("action", ["like", "react"])
async def test_status_failure_after_commit_keeps_the_reaction_receipt(
    space, failure, action, caplog
):
    client, session, member = space
    stamp = datetime(2026, 12, 12, tzinfo=UTC)
    entry = SpaceJournalEntry(
        id="7",
        user_id=member.id,
        entry_date="2026-12-12",
        content="沿河散步",
        visibility="public",
        likes_count=3,
        reactions={"spark": 1},
        created_at=stamp,
        updated_at=stamp,
    )
    session.get.side_effect = [entry, member]

    async def refresh(row, *, attribute_names):
        """点赞通过 SQL 自增，刷新时才读回；表情则由服务直接累加。"""
        session.commit.assert_awaited_once_with()
        if action == "like":
            row.likes_count += 1

    async def invalidate_after_read_error():
        """模拟回滚使 ORM 对象过期，回执不得再从这些对象读取数据。"""
        session.commit.assert_awaited_once_with()
        entry.content = member.username = "expired"
        entry.likes_count = 0
        entry.reactions = {}

    session.refresh.side_effect = refresh
    session.rollback.side_effect = invalidate_after_read_error
    session.scalar.side_effect = failure(
        SQL_MARKER, {"fixture": PARAM_MARKER}, Exception("offline")
    )
    response = await client.post(
        f"/api/v1/space/journals/7/{action}", json={"kind": "spark"} if action == "react" else None
    )
    assert response.status_code == 200
    assert_no_query_details(response.text, caplog)
    data = response.json()["data"]
    assert data["id"] == "7" and data["content"] == "沿河散步"
    assert data["author"]["username"] == "river" and data["author"]["current_status"] == ""
    assert data["likes_count"] == 4
    assert data["reactions"] == {"spark": 2 if action == "react" else 1}
    assert session.execute.await_count == (1 if action == "like" else 0)
    session.commit.assert_awaited_once_with()
    session.refresh.assert_awaited_once_with(
        entry, attribute_names=SpaceJournalEntry.__table__.columns.keys()
    )
    session.scalar.assert_awaited_once()
    session.rollback.assert_awaited_once_with()
