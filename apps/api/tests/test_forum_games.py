"""真实圈子接口、隔离目录和讨论，沿用跨帖网关替身。"""

from secrets import token_hex

import pytest
from sqlalchemy import update

from app.db.base import utcnow
from app.models.catalog import CatalogCategory, CatalogProject, CatalogRating
from app.models.forum import Post, Topic
from tests.test_discussion import forum as forum
from tests.test_forum_answers import ASK, CHECK, find
from tests.test_forum_answers import room as room

pytest_plugins = ["tests.test_workspace_config"]
QUERY = {"question": "平行线有哪些适合和朋友一起玩的网页游戏？", "games": True}


@pytest.fixture
async def games(room):
    f = room
    for table in (CatalogCategory, CatalogProject, CatalogRating):
        table.__table__.create(f.db.connection())
    f.db.add(CatalogCategory(id="1", name="实验玩法与多人游戏", slug="mixed"))
    f.db.add(CatalogCategory(id="2", name="旧分类", slug="old", is_visible=False))
    for i, (name, description) in enumerate(
        [
            ("海上邮路", "单人解谜，不支持联机。"),
            ("迷你农场", "种植。"),
            ("灯塔远航 / Night Voyage", "多人联机协作驾驶。"),
            ("山谷棋局", "双人同屏对弈。"),
            ("隐藏条目", "联机对战"),
            ("隐藏分类", "联机对战"),
            ("旧入口", "联机对战"),
        ],
        1,
    ):
        f.db.add(
            CatalogProject(
                id=str(i),
                slug=f"sample-{i}",
                name=name,
                description=description,
                category_id="2" if i == 6 else "1",
                is_visible=i != 5,
                destination_kind="internal" if i in (4, 7) else "external",
                destination_url={4: "/play/snake-escape", 7: "//unknown.invalid"}.get(
                    i, f"https://games.invalid/entry/{i}"
                ),
            )
        )
    for n in (3, 5):
        f.db.add(CatalogRating(id=str(n), project_id="3", score=n, ip_digest=str(n) * 64))
    for id_, text in [
        ("301", "灯塔远航适合慢慢玩。"),
        ("401", "Night Voyage 转向有点难。"),
        ("405", "灯塔远航和山谷棋局都玩过。"),
    ]:
        f.db.execute(update(Post).where(Post.id == id_).values(cooked_html=f"<p>{text}</p>"))
    f.db.commit()
    return f


async def preview(f):
    """由实际预览制作确认，不把原文、游戏信息或链接回传。"""
    plan = await find(f, **QUERY)
    ids = [p["post_id"] for p in plan["sources"]]
    assert set(ids) == {"301", "401"}
    assert [g["id"] for g in plan["games"]] == ["3", "4"]
    f.answer = {
        "picks": [
            {
                "game": 1,
                "citations": [
                    {"ref": ids.index("301") + 1, "quote": "适合慢慢玩"},
                    {"ref": ids.index("401") + 1, "quote": "转向有点难"},
                ],
            }
        ]
    }
    return plan, {
        "selection": {"query": QUERY, "post_ids": ids, "game_ids": ["3", "4"]},
        "revision": plan["revision"],
        "model": plan["model"],
        "confirmed": True,
        "request_id": token_hex(16),
    }


async def test_directory_evidence_and_repeated_question(games):
    f = games
    plan, data = await preview(f)
    first, second = plan["games"]
    assert (first["average_score"], first["rating_count"]) == (4, 2)
    assert second["average_score"] is None and not second["rating_count"]
    assert "ip_digest" not in str(plan) and not f.calls
    checked = await f.http.post(CHECK, headers=f.headers, json=data["selection"])
    assert checked.json()["data"] == plan["revision"]
    reply = await f.http.post(ASK, headers=f.headers, json=data)
    assert reply.status_code == 200, reply.text
    point = reply.json()["data"]["claims"][0]
    assert point["text"] == first["name"] and point["game_id"] == "3"
    assert {c["post_id"] for c in point["citations"]} == {"301", "401"}
    assert (await f.http.post(ASK, headers=f.headers, json=data)).status_code == 409
    assert len(f.calls) == 1 and "灯塔远航" in f.calls[0] and "games.invalid" not in f.calls[0]


async def test_named_game_overrides_partial_hits(games):
    games.db.execute(
        update(CatalogProject).where(CatalogProject.id == "2").values(description="远航探险")
    )
    games.db.commit()
    for question in ("灯塔远航", "Night Voyage"):
        result = await find(games, question=question, games=True)
        assert [game["id"] for game in result["games"]] == ["3"]
    assert not (await find(games, question="山谷棋局能联机吗", games=True))["games"]


async def test_local_not_online_and_no_posts(games):
    f = games
    for text, ids in [("联机游戏", ["3"]), ("同屏游戏", ["4"]), ("联机同屏游戏", [])]:
        found = await find(f, question=text, games=True, board="missing")
        assert [item["id"] for item in found["games"]] == ids
        assert not found["sources"] and not found["model"]
    body = {"query": QUERY | {"board": "missing"}, "post_ids": [], "game_ids": ["3", "4"]}
    assert (await f.http.post(CHECK, headers=f.headers, json=body)).status_code == 200
    for bad in [dict(game_ids=["3", "3"]), dict(game_ids=[]), dict(query={"question": "标题"})]:
        assert (await f.http.post(CHECK, headers=f.headers, json=body | bad)).status_code == 422
    assert not f.calls


async def test_directory_and_topic_withdrawal(games):
    f = games
    _, data = await preview(f)
    f.db.execute(
        update(CatalogProject)
        .where(CatalogProject.id == "3")
        .values(destination_url="https://games.invalid/changed")
    )
    f.db.commit()
    check = await f.http.post(CHECK, headers=f.headers, json=data["selection"])
    assert check.json()["data"] != data["revision"]
    assert (await f.http.post(ASK, headers=f.headers, json=data)).status_code == 409
    assert not f.calls
    _, data = await preview(f)
    f.change = update(CatalogCategory).where(CatalogCategory.id == "1").values(is_visible=False)
    assert (await f.http.post(ASK, headers=f.headers, json=data)).status_code == 409
    assert not (await find(f, **QUERY))["games"]
    assert len(f.calls) == 1


async def test_deleted_floor_and_private_topic(games):
    f = games
    _, data = await preview(f)
    f.db.execute(update(Post).where(Post.id == "301").values(deleted_at=utcnow()))
    f.db.execute(update(Topic).where(Topic.id == "202").values(visibility="private_message"))
    f.db.commit()
    assert (await f.http.post(CHECK, headers=f.headers, json=data["selection"])).status_code == 409
    assert not (await find(f, **QUERY))["sources"]
    assert not f.calls


@pytest.mark.parametrize("bad", ["wrong", "fake", "url", "single", "missing"])
async def test_reject_invented_picks(games, bad):
    _, data = await preview(games)
    pick = games.answer["picks"][0]
    if bad == "wrong":
        pick["game"] = 2
    elif bad == "fake":
        pick["citations"][0]["quote"] = "可在线对战"
    elif bad == "url":
        pick["url"] = "https://fake.invalid"
    elif bad == "single":
        pick["citations"].pop()
    else:
        pick["game"] = 3
    response = await games.http.post(ASK, headers=games.headers, json=data)
    assert response.status_code == 502
    assert len(games.calls) == 1
