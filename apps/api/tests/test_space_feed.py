"""动态分页的无库回归：通过 ASGI 请求验证响应，按 MySQL 方言检查实际查询。"""

import json
from datetime import UTC, datetime
from unittest.mock import AsyncMock, Mock

import httpx
import pytest
from fastapi import FastAPI
from sqlalchemy.dialects import mysql
from sqlalchemy.exc import OperationalError
from sqlalchemy.ext.asyncio import AsyncSession

from app.api.v1.dependencies import get_optional_current_user
from app.core.exceptions import AuthenticationError, ValidationError
from app.db.session import get_session
from app.models.space import SpaceJournalEntry
from app.models.user import User
from community_api.space.routes import router
from community_api.space.service import SpaceWorkspaceService

PATH = "/api/v1/space/feed"
STAMP = datetime(2026, 12, 10, 23, 1, 2, 123456)


def entry(entry_id: str, uid: str, stamp: datetime = STAMP) -> SpaceJournalEntry:
    """构造与 MySQL 相同的 UTC 时间和十进制字符串 ID，允许同一时间多条动态。"""
    return SpaceJournalEntry(
        id=entry_id,
        user_id=uid,
        user=User(id=uid, username=f"author-{uid}", status="active", level=1),
        entry_date="2026-12-11",
        content="圈友分享",
        visibility="public",
        tags=["旅行"],
        created_at=stamp,
        updated_at=stamp,
    )


@pytest.fixture
async def feed():
    """只注入内存会话替身，不建立数据库连接，也不发外部网络请求。"""
    app = FastAPI()
    app.include_router(router, prefix="/api/v1")
    session = AsyncMock(spec=AsyncSession)
    session.execute.return_value = Mock()
    session.execute.return_value.all.return_value = []
    app.dependency_overrides[get_session] = lambda: session
    async with httpx.AsyncClient(
        transport=httpx.ASGITransport(app=app), base_url="https://fixture.invalid"
    ) as client:
        yield app, session, client


def sql(statement) -> str:
    """按 MySQL 编译替身捕获的实际语句，仅对固定输入检查过滤和查询上限。"""
    query = statement.compile(dialect=mysql.dialect(), compile_kwargs={"literal_binds": True})
    return " ".join(str(query).split())


async def test_guest_feed_and_unauthorized_following(feed):
    _, session, client = feed
    with pytest.raises(AuthenticationError) as denied:
        await client.get(PATH, params={"scope": "following"})
    assert denied.value.status_code == 401
    session.scalars.assert_not_awaited()
    session.scalars.return_value = [entry("12", "5")]
    response = await client.get(PATH)
    assert response.status_code == 200
    assert response.headers["cache-control"] == "private, no-store"
    assert [item["id"] for item in response.json()["data"]] == ["12"]
    assert response.json()["meta"] == {"next_cursor": None, "following_author_ids": []}
    query = sql(session.scalars.await_args.args[0])
    assert "users.status = 'active'" in query
    assert "users.bio" not in query and "users.hashed_password" not in query
    assert "space_journal_entries.unlock_at IS NULL OR space_journal_entries.unlock_at <=" in query
    assert "visibility = 'public'" in query
    assert "friends" not in query and "user_relationships" not in query
    assert "ORDER BY space_journal_entries.created_at DESC, space_journal_entries.id DESC" in query
    assert "LIMIT 31" in query
    assert session.scalars.await_count == session.execute.await_count == 1


async def test_same_time_cursor_and_exact_tag_filter(feed):
    app, session, client = feed
    app.dependency_overrides[get_optional_current_user] = lambda: User(id="42", status="active")
    tag = '书"签%_'
    params = {"scope": "following", "tag": tag, "limit": 2}
    # 含一条探测记录，不能将其作者或 ID 写入本页元信息。
    session.scalars.side_effect = [
        [entry("11", "7"), entry("10", "7"), entry("9", "3")],
        [entry("9", "3"), entry("8", "5", STAMP.replace(tzinfo=UTC))],
    ]
    session.execute.return_value.all.return_value = [("7", "阅读中")]
    first = (await client.get(PATH, params=params)).json()
    cursor = first["meta"]["next_cursor"]
    assert cursor == "2026-12-10T23:01:02.123456Z|10"
    assert first["meta"]["following_author_ids"] == ["7"]
    assert first["data"][0]["author"]["current_status"] == "阅读中"
    assert first["data"][0]["created_at"] == "2026-12-11T07:01:02.123456+08:00"
    last = (await client.get(PATH, params={**params, "cursor": cursor})).json()
    assert last["meta"] == {"next_cursor": None, "following_author_ids": ["3", "5"]}
    assert [row["id"] for row in first["data"] + last["data"]] == ["11", "10", "9", "8"]
    assert session.scalars.await_count == session.execute.await_count == 2
    statement = session.scalars.await_args.args[0]
    query = sql(statement)
    assert json.dumps(tag, ensure_ascii=False) in statement.compile().params.values()
    assert "json_contains(space_journal_entries.tags," in query and " LIKE " not in query
    assert "space_journal_entries.user_id != 42" in query
    assert "user_relationships.actor_user_id = 42" in query
    assert "user_relationships.target_user_id = space_journal_entries.user_id" in query
    assert "user_relationships.actor_user_id = space_journal_entries.user_id" in query
    assert "user_relationships.target_user_id = 42" in query
    assert query.count("relationship_type = 'follow'") == 2
    assert "created_at < '2026-12-10 23:01:02.123456'" in query
    assert "created_at = '2026-12-10 23:01:02.123456' AND space_journal_entries.id < 10" in query
    assert query.endswith("LIMIT 3")


async def test_all_feed_checks_only_current_page_author_ids(feed):
    app, session, client = feed
    app.dependency_overrides[get_optional_current_user] = lambda: User(id="42", status="active")
    session.scalars.side_effect = [
        [entry("5", "8"), entry("4", "42"), entry("3", "7"), entry("2", "8"), entry("1", "6")],
        ["7", "8"],
    ]
    page = (await client.get(PATH, params={"limit": 4})).json()
    assert page["meta"]["following_author_ids"] == ["8", "7"]
    assert session.scalars.await_count == 2 and session.execute.await_count == 1
    query = sql(session.scalars.await_args_list[0].args[0])
    assert "visibility = 'public' OR space_journal_entries.visibility = 'friends' AND" in query
    assert "space_journal_entries.user_id = 42 OR" in query
    assert query.count("EXISTS") == 2
    assert "user_relationships.target_user_id IN (8, 7)" in sql(session.scalars.await_args.args[0])


async def test_invalid_filters_never_restart_at_first_page(feed):
    _, session, client = feed
    for params in [
        {"scope": "other"},
        {"tag": "字" * 33},
        {"limit": 0},
        {"limit": 81},
        {"cursor": ""},
    ]:
        result = await client.get(PATH, params=params)
        assert result.status_code == 422
    for cursor in (
        "not-a-date|2",
        "2026-12-10T12:00:00Z",
        "2026-12-10T12:00:00Z|0",
        "2026-12-10T12:00:00Z|9223372036854775808",
        STAMP.isoformat() + "Z|1|2",
    ):
        with pytest.raises(ValidationError) as error:
            await client.get(PATH, params={"cursor": cursor})
        assert error.value.status_code == 422 and error.value.code == "invalid_cursor"
    session.scalars.assert_not_awaited()


async def test_empty_feed_differs_from_failed_query(feed):
    _, session, client = feed
    session.scalars.return_value = []
    response = await client.get(PATH, params={"limit": 80})
    assert response.json() == {
        "data": [],
        "meta": {"next_cursor": None, "following_author_ids": []},
    }
    session.execute.assert_not_awaited()
    session.scalars.side_effect = OperationalError("feed", {}, Exception("offline"))
    with pytest.raises(OperationalError):
        await SpaceWorkspaceService(session).list_public_feed()
