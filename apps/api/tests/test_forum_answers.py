"""实际 FastAPI 路由和 SQLite 读写，复用单帖会话、网关与 Redis 替身。"""

import json
from secrets import token_hex

import pytest
from sqlalchemy import event, insert, update

from app.core.config import get_settings
from app.db.base import utcnow
from app.models.forum import Board, Post, Tag, Topic, topic_tags
from app.models.social import UserRelationship
from app.models.user import UserSession
from app.services.discussion import PROMPT_BYTES
from tests.test_discussion import Session
from tests.test_discussion import forum as forum

pytest_plugins = ["tests.test_workspace_config"]

FIND = "/api/v1/search/ai-sources"
CHECK = "/api/v1/search/ai-check"
ASK = "/api/v1/search/ai-answer"
QUESTION = {"question": "周末夜航几点结束？"}


class Stream:
    """把实际数据库迭代器作为异步行传递，保留 SQL 与排序。"""

    def __init__(self, result):
        self.result = result

    async def __aiter__(self):
        for row in self.result:
            yield row

    async def close(self):
        self.result.close()


@pytest.fixture
async def room(forum, monkeypatch):
    async def stream(self, statement):
        return Stream(self.db.execute(statement))

    monkeypatch.setattr(Session, "stream", stream, raising=False)
    f = forum
    f.db.execute(update(Topic).where(Topic.id == "201").values(accepted_answer_post_id="303"))
    f.db.add(Topic(id="202", board_id="100", user_id="2", title="周末夜航实测", slug="last-boat"))
    f.db.add(
        Post(
            id="401",
            topic_id="202",
            user_id="2",
            post_number=1,
            raw_md="未展示的原始标记",
            cooked_html='<p>周末夜航应提前结束</p><blockquote>不进入资料</blockquote>'
            '<img src="secret.png">',
        )
    )
    f.db.add(
        Post(
            id="405",
            topic_id="202",
            user_id="1",
            post_number=5,
            raw_md="文本",
            cooked_html="<p>夜航返程难</p>",
        )
    )
    f.db.add(Tag(id="810", name="交通", slug="traffic"))
    f.db.execute(insert(topic_tags).values(topic_id="201", tag_id="810"))
    f.db.commit()
    yield f


async def find(f, **kwargs):
    response = await f.http.post(FIND, headers=f.headers, json=QUESTION | kwargs)
    assert response.status_code == 200, response.text
    assert "no-store" in response.headers["cache-control"]
    return response.json()["data"]


async def setup_request(f):
    preview = await find(f)
    sources = preview["sources"]
    keys = [s["post_id"] for s in sources]
    assert set(keys) == {"301", "303", "401", "405"}
    assert not f.calls
    first = {"ref": keys.index("303") + 1, "quote": "晚半小时"}
    second = {"ref": keys.index("401") + 1, "quote": "提前结束"}
    f.answer = {
        "points": [
            {"text": "建议延后末班船。", "disputed": False, "citations": [first]},
            {"text": "有乘客主张提前。", "disputed": False, "citations": [second]},
            {"text": "发船时间有不同意见。", "disputed": True, "citations": [first, second]},
        ]
    }
    return {
        "selection": {"query": QUESTION, "post_ids": keys},
        "revision": preview["revision"],
        "model": preview["model"],
        "confirmed": True,
        "request_id": token_hex(16),
    }


async def test_originals_accepted_and_disputed(room):
    f = room
    assert (await f.http.post(FIND, json=QUESTION)).status_code == 401
    data = await setup_request(f)
    assert (await f.http.post(CHECK, headers=f.headers, json=data["selection"])).json()[
        "data"
    ] == data["revision"]
    response = await f.http.post(ASK, headers=f.headers, json=data)
    assert response.status_code == 200, response.text
    points = response.json()["data"]["claims"]
    assert [p["kind"] for p in points] == ["accepted", "opinion", "disputed"]
    assert points[2]["citations"] == [
        {"post_id": "303", "quote": "晚半小时"},
        {"post_id": "401", "quote": "提前结束"},
    ]
    assert (await f.http.post(ASK, headers=f.headers, json=data)).status_code == 409
    assert len(f.calls) == 1 and len(f.calls[0].encode()) <= PROMPT_BYTES
    wire = json.loads(f.calls[0].split("\n")[-1])
    assert wire["问题"] == QUESTION["question"]
    assert any(row[3:] == [3, True, "晚半小时"] for row in wire["资料"])
    for hidden in (
        "未展示的原始标记",
        "不进入资料",
        "secret.png",
        "隐藏的旧文",
        "user-1",
        "user-2",
    ):
        assert hidden not in f.calls[0] and hidden not in str(f.mem.entries)


async def test_sources_without_gateway(room):
    """网关未配置仍能阅读来源；不可将查找依据降级成调用另一个模型。"""
    f = room
    settings = f.http._transport.app.dependency_overrides[get_settings]()
    settings.workspace_ai_gateway_url = None
    result = await find(f)
    assert {s["topic_id"] for s in result["sources"]} == {"201", "202"}
    assert result["model"] is None and not f.calls


async def test_search_partitions_and_no_paid_request_for_one_topic(room):
    f = room
    assert not (await find(f, question="完全没匹配"))["sources"]
    assert not (await find(f, board="missing"))["sources"]
    assert not (await find(f, board="lounge", tag="交通", author="user-2"))["sources"]
    plan = await find(f, tag="traffic", board="lounge", author="user-1")
    assert {s["topic_id"] for s in plan["sources"]} == {"201"} and plan["model"] is None
    data = {
        "selection": {
            "query": QUESTION | {"tag": "traffic", "board": "lounge", "author": "user-1"},
            "post_ids": [s["post_id"] for s in plan["sources"]],
        },
        "revision": plan["revision"],
        "request_id": token_hex(16),
        "model": "demo",
        "confirmed": True,
    }
    assert (await f.http.post(ASK, headers=f.headers, json=data)).status_code == 409
    assert not f.calls


async def test_scope_rejects_hidden_sources_and_wrong_account(room):
    f = room
    data = await setup_request(f)
    for table, where, values, reset in [
        (Topic, Topic.id == "202", dict(status="hidden"), dict(status="open")),
        (Topic, Topic.id == "202", dict(visibility="private_message"), dict(visibility="public")),
        (
            Topic,
            Topic.id == "202",
            dict(merged_into_topic_id="201"),
            dict(merged_into_topic_id=None),
        ),
        (Post, Post.id == "401", dict(deleted_at=utcnow()), dict(deleted_at=None)),
        (Board, Board.id == "100", dict(visibility="private"), dict(visibility="public")),
        (Board, Board.id == "100", dict(slug="private-space"), dict(slug="lounge")),
    ]:
        f.db.execute(update(table).where(where).values(**values))
        f.db.commit()
        assert "202" not in {s["topic_id"] for s in (await find(f))["sources"]}
        assert (
            await f.http.post(CHECK, headers=f.headers, json=data["selection"])
        ).status_code == 409
        assert (await f.http.post(ASK, headers=f.headers, json=data)).status_code == 409
        f.db.execute(update(table).where(where).values(**reset))
        f.db.commit()
    assert (await f.http.post(ASK, headers=f.other, json=data)).status_code == 409
    for change in (
        {"confirmed": False},
        {"question": "冒充原文"},
        {"selection": data["selection"] | {"post_ids": ["301", "301"]}},
        {"selection": data["selection"] | {"query": {"question": "已更改问题"}}},
    ):
        assert (await f.http.post(ASK, headers=f.headers, json=data | change)).status_code in (
            409,
            422,
        )
    f.db.add(
        UserRelationship(
            id="1000", actor_user_id="1", target_user_id="2", relationship_type="ignore"
        )
    )
    f.db.commit()
    assert [s["post_id"] for s in (await find(f))["sources"]] == ["301"]
    assert (await f.http.post(ASK, headers=f.headers, json=data)).status_code == 409
    assert not f.calls


@pytest.mark.parametrize(
    "change,status",
    [
        (update(Post).where(Post.id == "401").values(cooked_html="<p>周末夜航修改</p>"), 409),
        (update(Topic).where(Topic.id == "201").values(accepted_answer_post_id=None), 409),
        (update(Board).where(Board.id == "100").values(visibility="private"), 409),
        (update(UserSession).where(UserSession.id == "10").values(revoked_at=utcnow()), 401),
    ],
)
async def test_do_not_return_stale_answers(room, change, status):
    f = room
    data = await setup_request(f)
    f.change = change
    response = await f.http.post(ASK, headers=f.headers, json=data)
    assert response.status_code == status and "半小时" not in response.text
    assert len(f.calls) == 1


async def test_cannot_invent_sources_or_fake_disputes(room):
    f = room
    data = await setup_request(f)
    points = f.answer["points"]
    wrong = {"ref": 1, "quote": "这是不存在的原话"}
    for forged in [
        [points[0]],
        [points[0] | {"disputed": True}, points[1]],
        [points[0] | {"citations": [wrong]}, points[1]],
        [points[0] | {"citations": [wrong | {"ref": 6}]}, points[1]],
        [points[0] | {"url": "https://example.invalid"}, points[1]],
    ]:
        f.answer = {"points": forged}
        payload = data | {"request_id": token_hex(16)}
        assert (await f.http.post(ASK, headers=f.headers, json=payload)).status_code == 502
        assert (await f.http.post(ASK, headers=f.headers, json=payload)).status_code == 409
    f.answer = {"points": []}
    response = await f.http.post(ASK, headers=f.headers, json=data)
    assert response.json()["data"]["claims"] == []
    assert len(f.calls) == 6


async def test_all_candidates_ranked_before_evidence_budget(room):
    f = room
    for i in range(135):
        f.db.add(
            Topic(id=str(1000 + i), board_id="100", user_id="1", title="日志", slug="log-" + str(i))
        )
        body = "海上航行" * 150 + ("周末夜航结束" if i == 134 else "夜航")
        f.db.add(
            Post(
                id=str(2000 + i),
                topic_id=str(1000 + i),
                user_id="1",
                post_number=1,
                raw_md=body,
                cooked_html="<p>" + body + "</p>",
            )
        )
    f.db.commit()
    reads = []

    def count(conn, cursor, statement, params, context, many):
        if "FROM topics" in statement and "JOIN posts" in statement:
            reads.append(statement)

    event.listen(f.db.bind, "before_cursor_execute", count)
    try:
        found = await find(f)
        assert len(reads) == 2  # 一次完整候选流、一次策略读取后的定向复核，不逐帖补查。
        assert len(found["sources"]) == 6
        assert any(
            s["post_id"] == "2134" and "周末夜航结束" in s["excerpt"] for s in found["sources"]
        )
        assert (await find(f))["revision"] == found["revision"]
        assert not f.calls
    finally:
        event.remove(f.db.bind, "before_cursor_execute", count)
