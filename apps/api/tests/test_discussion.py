"""圈子真实路由与隔离 SQLite；外部网关、模型和 Redis 均为本进程替身。"""

import json
from secrets import token_hex
from types import SimpleNamespace

import httpx
import pytest
from pydantic import SecretStr
from sqlalchemy import func, select, update

from app.core.config import get_settings
from app.db.base import utcnow
from app.db.session import get_session
from app.models.ai import AiTopicSummary
from app.models.forum import Board, BoardMember, Post, Tag, Topic, topic_tags
from app.models.moderation import AuditLog
from app.models.social import UserRelationship
from app.models.user import UserSession
from app.services import workspace_ai
from app.services.discussion import Floor, Snapshot, sections
from tests.test_workspace_config import _IsolatedSession

pytest_plugins = ["tests.test_workspace_config"]
PATH = "/api/v1/topics/201/ai-discussion"
OLD = "/api/v1/topics/201/ai-summary"
ANSWER = {
    "summary": {"text": "讨论开船时间。", "floor": 1, "quote": "周末夜航"},
    "views": [{"text": "有人希望晚一点。", "floor": 3, "quote": "晚半小时"}],
}


class Session(_IsolatedSession):
    """同步内存库执行实际查询；为 SQLite 的大整数主键指定测试编号。"""

    def add(self, item):
        item.id = "901"
        self.db.add(item)

    async def scalars(self, stmt):
        return self.db.scalars(stmt)

    async def close(self):
        self.db.close()


class Memory:
    def __init__(self):
        self.entries = {}

    async def eval(self, *args):
        return 1

    async def set(self, key, value, nx, ex):
        assert nx and ex > 0
        if key in self.entries:
            return False
        self.entries[key] = value
        return True


@pytest.fixture
async def forum(workspace, monkeypatch):
    http, auth, db = workspace
    app = http._transport.app
    settings = app.dependency_overrides[get_settings]()
    settings.workspace_ai_gateway_url = "https://gateway.invalid"
    settings.workspace_ai_service_secret = SecretStr(token_hex(32))
    for table in (Board, BoardMember, Topic, Post, UserRelationship, Tag, AiTopicSummary, AuditLog):
        table.__table__.create(db.connection())
    topic_tags.create(db.connection())
    db.add(Board(id="100", name="闲聊", slug="lounge", description="示例"))
    db.add(Topic(id="201", board_id="100", user_id="1", title="夜航时间", slug="ferry"))
    for n, text in enumerate(("周末夜航", "隐藏的旧文", "晚半小时"), 1):
        post = Post(
            id=str(n + 300),
            topic_id="201",
            user_id="2" if n == 3 else "1",
            post_number=n,
            raw_md=text,
            cooked_html=f"<p>{text}</p>",
            like_count=1,
        )
        if n == 2:
            post.deleted_at = utcnow()
        if n == 3:
            post.cooked_html += '<img src="private.png"><blockquote>不传私有引文</blockquote>'
        db.add(post)
    db.commit()
    mem = Memory()
    test = SimpleNamespace(
        http=http,
        db=db,
        headers=auth(),
        other=auth("2", "20"),
        calls=[],
        model="demo",
        answer=ANSWER,
        mem=mem,
        change=None,
        stop="stop",
    )

    async def isolated():
        try:
            yield Session(db)
        finally:
            db.rollback()

    def gateway(request):
        assert request.url.host == "gateway.invalid"
        if request.method == "GET":
            return httpx.Response(200, json={"models": [test.model], "default_model": test.model})
        assert request.url.path == "/workspace-ai/internal/v1/chat/completions"
        assert not db.in_transaction()
        test.calls.append(json.loads(request.content)["messages"][0]["content"])
        if test.change is not None:
            db.execute(test.change)
            db.commit()
        obj = {
            "choices": [
                {
                    "index": 0,
                    "delta": {"content": json.dumps(test.answer, ensure_ascii=False)},
                    "finish_reason": test.stop,
                }
            ]
        }
        return httpx.Response(
            200,
            headers={"Content-Type": "text/event-stream"},
            content=(
                "data: " + json.dumps(obj, ensure_ascii=False) + "\n\ndata: [DONE]\n\n"
            ).encode(),
        )

    app.dependency_overrides[get_session] = isolated
    monkeypatch.setattr(workspace_ai, "ai_redis", lambda _: mem)
    monkeypatch.setattr(
        workspace_ai.WorkspaceAi,
        "client",
        lambda _: httpx.AsyncClient(transport=httpx.MockTransport(gateway)),
    )
    yield test


async def prepare(forum):
    response = await forum.http.get(PATH + "?preview=true", headers=forum.headers)
    assert response.status_code == 200, response.text
    assert "no-store" in response.headers["cache-control"]
    plan = response.json()["data"]
    assert "周末夜航" not in response.text
    assert plan["post_count"] == 2
    return dict(
        model=plan["model"],
        part=0,
        revision=plan["revision"],
        confirmed=True,
        request_id=token_hex(16),
    )


async def test_reader_scope_citations_and_one_invocation(forum):
    f = forum
    assert (await f.http.get(PATH)).status_code == 401
    data = await prepare(f)
    for change in (
        {"confirmed": False},
        {"confirmed": 1},
        {"post_id": "302"},
        {"part": 77},
        {"model": "other"},
        {"revision": "0" * 64},
    ):
        resp = await f.http.post(PATH, headers=f.headers, json=data | change)
        assert resp.status_code in (409, 422)
    assert (await f.http.post(PATH, headers=f.other, json=data)).status_code == 409
    assert not f.calls
    resp = await f.http.post(PATH, headers=f.headers, json=data)
    assert resp.status_code == 200, resp.text
    body = resp.json()["data"]
    assert "no-store" in resp.headers["cache-control"]
    assert body["summary"]["post_id"] == "301"
    assert body["views"] == [ANSWER["views"][0] | {"post_id": "303"}]
    assert (await f.http.post(PATH, headers=f.headers, json=data)).status_code == 409
    assert len(f.calls) == 1
    sent = json.loads(f.calls[0].split("\n")[-1])
    assert sent == {"title": "夜航时间", "posts": [[1, "周末夜航"], [3, "晚半小时"]]}
    assert f.db.scalar(select(func.count()).select_from(AiTopicSummary)) == 0
    assert "周末夜航" not in str(f.mem.entries)
    tickets = [json.loads(v) for k, v in f.mem.entries.items() if ":ticket:" in k]
    assert len(tickets) == 1 and tickets[0]["sub"] == "1"


async def test_public_only_closed_and_blocked_authors(forum):
    f = forum
    data = await prepare(f)
    for entity, field, new, old in (
        (Board, "visibility", "private", "public"),
        (Board, "slug", "private-space", "lounge"),
        (Topic, "status", "hidden", "open"),
        (Topic, "visibility", "private_message", "public"),
        (Topic, "deleted_at", utcnow(), None),
        (Topic, "merged_into_topic_id", "202", None),
    ):
        f.db.execute(update(entity).values({field: new}))
        f.db.commit()
        assert (await f.http.get(PATH, headers=f.headers)).status_code == 404
        assert (await f.http.post(PATH, headers=f.headers, json=data)).status_code == 404
        f.db.execute(update(entity).values({field: old}))
        f.db.commit()
    f.db.add(
        UserRelationship(id="71", actor_user_id="1", target_user_id="2", relationship_type="ignore")
    )
    f.db.add(
        UserRelationship(id="72", actor_user_id="2", target_user_id="1", relationship_type="block")
    )
    f.db.commit()
    assert (await f.http.get(PATH, headers=f.other)).status_code == 404
    assert (await f.http.get(PATH, headers=f.headers)).json()["data"]["post_count"] == 1
    assert (await f.http.post(PATH, headers=f.headers, json=data)).status_code == 409
    assert not f.calls


@pytest.mark.parametrize(
    "change,status",
    [
        (update(Post).where(Post.id == "303").values(deleted_at=utcnow()), 409),
        (update(Post).where(Post.id == "303").values(cooked_html="<p>新文</p>"), 409),
        (update(Board).values(visibility="private"), 404),
        (update(UserSession).where(UserSession.id == "10").values(revoked_at=utcnow()), 401),
    ],
)
async def test_revoked_during_generation(forum, change, status):
    f = forum
    data = await prepare(f)
    f.change = change
    resp = await f.http.post(PATH, headers=f.headers, json=data)
    assert resp.status_code == status, resp.text
    assert "周末夜航" not in resp.text and "晚半小时" not in resp.text
    assert len(f.calls) == 1


async def test_bad_quote_deleted_floor_and_truncation_are_not_answers(forum):
    f = forum
    for floor, quote, stop in [
        (2, "隐藏的旧文", "stop"),
        (3, "不是原话", "stop"),
        (3, "晚半小时", "length"),
    ]:
        f.answer = ANSWER | {"views": [{"text": "一条意见", "quote": quote, "floor": floor}]}
        f.stop = stop
        data = await prepare(f)
        response = await f.http.post(PATH, headers=f.headers, json=data)
        assert response.status_code == 502, response.text
        assert (await f.http.post(PATH, headers=f.headers, json=data)).status_code == 409
    assert len(f.calls) == 3


async def test_legacy_cache_must_match_live_reader_and_posts(forum):
    f = forum
    assert (await f.http.post(OLD + "/refresh", headers=f.headers)).status_code == 200
    cached = await f.http.get(OLD)
    assert cached.status_code == 200 and "晚半小时" in cached.text
    assert "隐藏的旧文" not in cached.text
    f.db.add(
        UserRelationship(id="71", actor_user_id="1", target_user_id="2", relationship_type="block")
    )
    f.db.commit()
    assert (await f.http.get(OLD, headers=f.headers)).status_code == 404
    assert (await f.http.get(OLD, headers=f.other)).status_code == 200
    f.db.execute(update(Post).where(Post.id == "303").values(deleted_at=utcnow()))
    f.db.commit()
    assert (await f.http.get(OLD)).status_code == 404
    f.db.execute(update(Board).values(visibility="private"))
    f.db.commit()
    assert (await f.http.post(OLD + "/refresh", headers=f.other)).status_code == 404
    assert not f.calls


def test_utf8_boundaries_do_not_drop_long_floors():
    floors = [Floor(i, str(i), "一段原话" * 5) for i in range(1, 51)]
    parts, groups = sections("介绍", floors)
    assert len(parts) == 1 and parts[0].count == 50
    floors.insert(24, Floor(99, "99", '风🌊"\\' * 6000))
    parts, groups = sections("介绍", floors)
    assert len(parts) > 2
    for i, group in enumerate(groups):
        assert len(Snapshot(None, "介绍", groups).prompt(i).encode()) <= 8192
        assert parts[i].fragment == (group[0].number == 99)
    assert "".join(x.text for group in groups for x in group) == "".join(x.text for x in floors)
