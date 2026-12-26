"""复用圈子真实路由与隔离 SQLite、会话，以及 Redis 和模型替身。"""

import json
from datetime import timedelta
from secrets import token_hex

from sqlalchemy import event, insert, update

from app.db.base import utcnow
from app.models.forum import Board, Post, Tag, Topic, topic_tags
from app.models.social import UserRelationship
from tests.test_discussion import forum as forum
from tests.test_forum_answers import room as room

pytest_plugins = ["tests.test_workspace_config"]

PATH = "/api/v1/ai/similar-topics"


async def lookup(f, *, title="周末如何乘坐夜航？", anonymous=False, **params):
    response = await f.http.post(
        PATH, headers={} if anonymous else f.headers, json={"title": title, **params}
    )
    assert response.status_code == 200, response.text
    assert "no-store" in response.headers["cache-control"]
    return response.json()["data"]


async def test_live_first_floor_tags_and_reader(room):
    f = room
    first = await lookup(f)
    assert {row["id"] for row in first} == {"201", "202"}
    assert "未展示的原始标记" not in str(first) and "不进入资料" not in str(first)
    assert next(row for row in first if row["id"] == "201")["accepted_floor"] == 3
    assert [row["id"] for row in await lookup(f, title="其他", tags=["交通"])] == ["201"]
    assert await lookup(f, title="晚半小时") == []  # 不能把回复当首楼
    public = await lookup(f, anonymous=True)
    assert {row["id"] for row in public} == {"201", "202"}
    f.db.add(
        UserRelationship(id="110", actor_user_id="1", target_user_id="2", relationship_type="block")
    )
    f.db.commit()
    filtered = await lookup(f)
    assert len(filtered) == 1 and filtered[0]["id"] == "201"
    assert filtered[0]["accepted_floor"] is None
    assert not f.calls


async def test_exclude_missing_starter_and_restricted_boards(room):
    f = room
    for entity, field, new, old in (
        (Topic, "status", "hidden", "open"),
        (Topic, "visibility", "private_message", "public"),
        (Topic, "topic_type", "private_message", "regular"),
        (Topic, "merged_into_topic_id", "203", None),
        (Board, "visibility", "private", "public"),
        (Board, "slug", "private-space", "lounge"),
        (Post, "deleted_at", utcnow(), None),
    ):
        stmt = update(entity)
        if entity == Post:
            stmt = stmt.where(Post.post_number == 1)
        f.db.execute(stmt.values({field: new}))
        f.db.commit()
        assert await lookup(f) == []
        assert await lookup(f, anonymous=True) == []
        f.db.execute(stmt.values({field: old}))
        f.db.commit()
    f.db.execute(update(Post).where(Post.id == "301").values(post_number=9))
    f.db.execute(update(Post).where(Post.id == "401").values(user_id="1"))
    f.db.add(
        UserRelationship(
            id="111", actor_user_id="1", target_user_id="2", relationship_type="ignore"
        )
    )
    f.db.commit()
    assert not await lookup(f)
    assert not f.calls


async def test_old_match_beats_latest_200_and_multi_tag_rows_are_unique(room):
    f = room
    now = utcnow()
    f.db.execute(
        update(Topic).where(Topic.id == "201").values(last_posted_at=now - timedelta(days=365))
    )
    f.db.add(Tag(id="811", name="航线", slug="route"))
    f.db.execute(insert(topic_tags).values(topic_id="201", tag_id="811"))
    for n in range(235):
        f.db.add(
            Topic(
                id=str(1000 + n),
                board_id="100",
                user_id="1",
                title="周末活动",
                slug="weekend-" + str(n),
                last_posted_at=now,
            )
        )
        f.db.add(
            Post(
                id=str(2000 + n),
                topic_id=str(1000 + n),
                user_id="1",
                post_number=1,
                raw_md="测试",
                cooked_html="<p>周末活动</p>",
            )
        )
    f.db.commit()
    reads = []

    def trace(conn, cursor, statement, parameters, context, many):
        if "FROM topics" in statement and "JOIN posts" in statement:
            reads.append(statement)

    event.listen(f.db.bind, "before_cursor_execute", trace)
    try:
        items = await lookup(f, title="周末夜航时间", tags=["交通", "航线"], limit=5)
        assert len(reads) == 1
        assert items[0]["id"] == "201" and {"交通", "航线"} <= set(items[0]["matched_terms"])
        assert len({item["id"] for item in items}) == 5
        ids = [item["id"] for item in items]
        assert ids == [
            row["id"] for row in await lookup(f, title="周末夜航时间", tags=["交通", "航线"])
        ]
        assert ids[-3:] == ["1234", "1233", "1232"]
        before = len(reads)
        checked = await f.http.post(PATH + "/check", headers=f.headers, json=ids)
        assert checked.json()["data"] == {row["id"]: row["revision"] for row in items}
        assert len(reads) == before + 1
    finally:
        event.remove(f.db.bind, "before_cursor_execute", trace)


async def test_long_input_matches_tail_and_original_webhook_request(room):
    f = room
    f.db.execute(
        update(Topic).where(Topic.id == "201").values(title="后台任务 webhook 重试失败如何排查")
    )
    f.db.commit()
    results = await lookup(
        f,
        title="Webhook retrying 队列为什么失败",
        raw_md="投递失败如何排查",
        tags=["worker"],
        anonymous=True,
    )
    assert results[0]["id"] == "201" and "webhook" in results[0]["matched_terms"]
    raw = " ".join("keyword" + str(i) for i in range(1500)).ljust(19991, " ") + " webhook"
    assert len(raw) <= 20000 and raw.index("webhook") > 8000
    assert (await lookup(f, title="其他", raw_md=raw))[0]["id"] == "201"
    assert not f.calls


async def proposal(f):
    row = next(item for item in await lookup(f) if item["id"] == "201")
    data = {
        "title": "周末夜航调整了吗？",
        "topic_id": row["id"],
        "source_revision": row["revision"],
    }
    response = await f.http.post(PATH + "/preview", headers=f.headers, json=data)
    assert response.status_code == 200, response.text
    assert not f.calls
    preview = response.json()["data"]
    f.answer = {
        "relation": "related",
        "reason": "都在问夜航，但新问题想了解调整情况。",
        "quote": "周末夜航",
    }
    return {
        "selection": data,
        "revision": preview["revision"],
        "model": preview["model"],
        "request_id": token_hex(16),
        "confirmed": True,
    }


async def test_compare_once_uses_only_titles_and_opening(room):
    f = room
    data = await proposal(f)
    for change in (
        {"confirmed": False},
        {"selection": data["selection"] | {"title": "换了一个问题"}},
        {"selection": data["selection"] | {"raw_md": "私有草稿"}},
    ):
        assert (
            await f.http.post(PATH + "/compare", headers=f.headers, json=data | change)
        ).status_code in (409, 422)
    assert (await f.http.post(PATH + "/compare", headers=f.other, json=data)).status_code == 409
    assert not f.calls
    response = await f.http.post(PATH + "/compare", headers=f.headers, json=data)
    assert response.status_code == 200, response.text
    assert response.json()["data"] == f.answer | {"revision": data["revision"]}
    assert (await f.http.post(PATH + "/compare", headers=f.headers, json=data)).status_code == 409
    assert len(f.calls) == 1
    assert json.loads(f.calls[0].split("\n")[-1]) == {
        "新标题": "周末夜航调整了吗？",
        "原题": "夜航时间",
        "原文": "周末夜航",
    }


async def test_invalid_quote_and_deleted_while_generating(room):
    f = room
    data = await proposal(f)
    f.answer["quote"] = "没有提过的船票"
    assert (await f.http.post(PATH + "/compare", headers=f.headers, json=data)).status_code == 502
    assert (await f.http.post(PATH + "/compare", headers=f.headers, json=data)).status_code == 409
    f.change = update(Post).where(Post.id == "301").values(deleted_at=utcnow())
    f.answer["quote"] = "周末夜航"
    response = await f.http.post(
        PATH + "/compare", headers=f.headers, json=data | {"request_id": token_hex(16)}
    )
    assert response.status_code == 409 and "周末夜航" not in response.text
    assert len(f.calls) == 2
    versions = await f.http.post(PATH + "/check", headers=f.headers, json=["201", "202"])
    assert set(versions.json()["data"]) == {"202"}
