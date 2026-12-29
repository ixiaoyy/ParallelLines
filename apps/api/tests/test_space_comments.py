"""动态评论的离线回归：拦截数据库依赖，检查真实路由、服务和 MySQL 查询形态。"""

from datetime import UTC, datetime
from unittest.mock import AsyncMock, Mock

import httpx
import pytest
from fastapi import FastAPI
from sqlalchemy.dialects import mysql
from sqlalchemy.ext.asyncio import AsyncSession

from app.api.v1.dependencies import get_current_user, get_optional_current_user
from app.core.exceptions import NotFoundError, PermissionDeniedError, ValidationError
from app.db.session import get_session
from app.models.space import SpaceJournalComment, SpaceJournalEntry
from app.models.user import User
from app.schemas.space import SpaceJournalCommentCreateRequest
from app.services.content_safety import (
    BLOCK_POLICY_TEST_TOKEN,
    MASK_POLICY_TEST_TOKEN,
    REVIEW_POLICY_TEST_TOKEN,
)
from app.services.spam import SpamPreventionService
from community_api.space.comments import SpaceCommentService
from community_api.space.routes import check_reply, router

PATH = "/space/journals/7/comments"
STAMP = datetime(2026, 12, 12, 6, 30, tzinfo=UTC)


def author(uid="2"):
    """构造公开作者和动态主人的不同身份，避免从请求读取作者字段。"""
    return User(
        id=uid,
        username="user-" + uid,
        display_name="小满",
        level=1,
        is_persona=True,
        persona_kind="editorial",
        status="active",
    )


def entry(visibility="public", unlock_at=None):
    """模拟已按作者状态和屏蔽关系过滤后的单条动态。"""
    return SpaceJournalEntry(id="7", user_id="1", visibility=visibility, unlock_at=unlock_at)


def comment(cid):
    """构造第二位成员发表的评论，日期相同也应按 ID 翻页。"""
    return SpaceJournalComment(
        id=str(cid), user_id="2", entry_id="7", content="分享", created_at=STAMP
    )


@pytest.fixture
def session():
    """替换请求会话，不创建连接；写入时只模拟自增 ID 和生成时间。"""
    stub = AsyncMock(spec=AsyncSession)

    async def flush():
        row = stub.add.call_args.args[0]
        row.id = "42"
        row.created_at = STAMP

    stub.flush.side_effect = flush
    stub.scalar.return_value = entry()
    stub.execute.return_value = Mock()
    stub.execute.return_value.all.return_value = []
    return stub


def client(session):
    """只挂载空间路由和替身会话，认证依赖默认保持匿名。"""
    app = FastAPI()
    app.include_router(router)
    app.dependency_overrides[get_session] = lambda: session
    transport = httpx.ASGITransport(app=app)
    return app, httpx.AsyncClient(transport=transport, base_url="https://fixture.invalid")


def sql(statement):
    """编译为 MySQL 方言，验证过滤、游标、排序及读取上限，绝不执行。"""
    return str(statement.compile(dialect=mysql.dialect(), compile_kwargs={"literal_binds": True}))


async def test_comment_access_and_validation(session):
    app, api = client(session)
    async with api:
        assert (await api.post(PATH, json={"content": "评论"})).status_code == 401
        assert (await api.delete(PATH + "/3")).status_code == 401
        app.dependency_overrides[get_current_user] = author_for_request
        for invalid in (
            {"content": " \t\n"},
            {"content": "字" * 501},
            {"content": "好", "id": "2"},
        ):
            assert (await api.post(PATH, json=invalid)).status_code == 422
        for bad_id in ("0", "-1", "1.2", "x", "9223372036854775808"):
            assert (await api.get(PATH, params={"before": bad_id})).status_code == 422
            assert (await api.delete(PATH + "/" + bad_id)).status_code == 422
    session.scalar.assert_not_called()
    session.add.assert_not_called()


def author_for_request():
    """向登录依赖传递当前账号，不能被请求参数覆盖。"""
    return author()


async def test_list_filters_and_cursor(session):
    app, api = client(session)
    session.execute.return_value.all.return_value = [
        (comment(i), author()) for i in range(25, 4, -1)
    ]
    async with api:
        app.dependency_overrides[get_optional_current_user] = author_for_request
        result = await api.get(PATH, params={"before": "26"})
        assert result.status_code == 200
        assert result.headers["cache-control"] == "private, no-store"
        data = result.json()["data"]
        assert data["next_before"] == "6"
        assert [item["id"] for item in data["items"]] == [str(i) for i in range(25, 5, -1)]
        assert all(item["can_delete"] for item in data["items"])
        assert data["items"][0]["created_at"] == "2026-12-12T14:30:00+08:00"
        assert session.scalar.await_count == session.execute.await_count == 1
        entry_sql = sql(session.scalar.call_args.args[0])
        page_sql = sql(session.execute.call_args.args[0])
        for statement in (entry_sql, page_sql):
            assert "users.status = 'active'" in statement
            assert "NOT (EXISTS" in statement
            assert "IN ('ignore', 'block')" in statement
            assert "relationship_type = 'block'" in statement
        assert "space_journal_comments.entry_id = 7" in page_sql
        assert "space_journal_comments.id < 26" in page_sql
        assert "ORDER BY space_journal_comments.id DESC" in page_sql
        assert "LIMIT 21" in page_sql
        assert "hashed_password" not in page_sql
        app.dependency_overrides.pop(get_optional_current_user)
        session.execute.return_value.all.return_value = [(comment(5), author())]
        last = (await api.get(PATH, params={"before": "6"})).json()["data"]
        assert last["next_before"] is None
        assert last["items"][0]["can_delete"] is False


@pytest.mark.parametrize(
    ("visibility", "unlock_at", "who", "count"),
    [
        ("private", None, "1", 0),
        ("friends", None, None, 0),
        ("friends", None, "2", 1),
        ("public", "2999-01-01", "1", 0),
        ("public", "2999-01-01", None, 0),
    ],
)
async def test_unavailable_entries_hide_comments(session, visibility, unlock_at, who, count):
    session.scalar.side_effect = [entry(visibility, unlock_at), count]
    with pytest.raises(NotFoundError):
        service = SpaceCommentService(session, check_reply=check_reply)
        await service.list_comments("7", author(who) if who else None)
    session.execute.assert_not_called()


async def test_create_and_delete(session, monkeypatch):
    app, api = client(session)
    app.dependency_overrides[get_current_user] = author_for_request
    spam = AsyncMock()
    monkeypatch.setattr(SpamPreventionService, "enforce_reply", spam)
    session.scalar.side_effect = [entry("friends"), 2, entry("friends"), 2, comment(42)]
    async with api:
        content = "  <b>纯文本</b> " + MASK_POLICY_TEST_TOKEN + "  "
        result = await api.post(PATH, json={"content": content})
        assert result.status_code == 201
        assert result.headers["cache-control"] == "private, no-store"
        item = result.json()["data"]
        assert item["id"] == "42" and item["entry_id"] == "7" and item["can_delete"]
        assert item["author"]["id"] == "2"
        assert item["author"]["persona_kind"] == "editorial"
        assert item["content"] == "<b>纯文本</b> ***"
        assert session.add.call_args.args[0].content == item["content"]
        assert spam.await_args.kwargs["raw_md"] == content.strip()
        assert "LOCK IN SHARE MODE" in sql(session.scalar.await_args_list[0].args[0])
        deleted = await api.delete(PATH + "/42")
        assert deleted.json()["data"] is True
        assert deleted.headers["cache-control"] == "private, no-store"
        assert session.commit.await_count == 2


@pytest.mark.parametrize("bad_text", [BLOCK_POLICY_TEST_TOKEN, REVIEW_POLICY_TEST_TOKEN])
async def test_moderation_rejects_without_pretending_to_queue(session, bad_text, monkeypatch):
    monkeypatch.setattr(SpamPreventionService, "enforce_reply", AsyncMock())
    payload = SpaceJournalCommentCreateRequest(content=bad_text)
    with pytest.raises(ValidationError, match="评论暂不能发布"):
        service = SpaceCommentService(session, check_reply=check_reply)
        await service.create_comment("7", payload, author(), Mock())
    session.add.assert_not_called()


async def test_delete_checks_entry_and_ownership(session):
    service = SpaceCommentService(session, check_reply=check_reply)
    session.scalar.side_effect = [entry(), None, entry(), comment(5), entry(), comment(5)]
    with pytest.raises(NotFoundError):
        await service.delete_comment("7", "9", author("1"))
    query = sql(session.scalar.await_args_list[1].args[0])
    assert "space_journal_comments.entry_id = 7" in query
    assert "space_journal_comments.id = 9" in query
    with pytest.raises(PermissionDeniedError):
        await service.delete_comment("7", "5", author("3"))
    session.delete.assert_not_called()
    assert await service.delete_comment("7", "5", author("1"))
    session.delete.assert_awaited_once()
