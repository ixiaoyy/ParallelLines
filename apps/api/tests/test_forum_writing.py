"""发帖检查不读取服务器草稿，预览、付费与撤权均为隔离测试。"""

from secrets import token_hex

import pytest
from sqlalchemy import update

from app.models.forum import Board
from tests.test_discussion import forum as forum

pytest_plugins = ["tests.test_workspace_config"]
PREVIEW = "/api/v1/ai/writing/preview"
ADVICE = "/api/v1/ai/writing/advice"
TEXT = {"board": "lounge", "paragraph": "更新以后它就没法打开了。"}
RESULT = {"quote": "它", "advice": "可以说清楚是哪个入口。"}


async def request_for(f):
    response = await f.http.post(PREVIEW, json=TEXT, headers=f.headers)
    assert response.status_code == 200, response.text
    assert "no-store" in response.headers["cache-control"]
    plan = response.json()["data"]
    assert not f.calls and plan["reader_id"] == "1"
    f.answer = RESULT
    return {
        "model": plan["model"],
        "selection": TEXT,
        "revision": plan["revision"],
        "request_id": token_hex(16),
        "confirmed": True,
    }


async def test_only_confirmed_excerpt_and_once(forum):
    f = forum
    payload = await request_for(f)
    for change in [{"confirmed": False}, {"selection": TEXT | {"paragraph": "这不是原句。"}}]:
        assert (
            await f.http.post(ADVICE, headers=f.headers, json=payload | change)
        ).status_code in (409, 422)
    assert (await f.http.post(ADVICE, headers=f.other, json=payload)).status_code == 409
    assert not f.calls
    res = await f.http.post(ADVICE, headers=f.headers, json=payload)
    assert res.json()["data"] == RESULT | {"revision": payload["revision"]}
    assert (await f.http.post(ADVICE, headers=f.headers, json=payload)).status_code == 409
    assert len(f.calls) == 1 and TEXT["paragraph"] in f.calls[0]
    assert "lounge" not in f.calls[0] and "user-1" not in f.calls[0]


async def test_invalid_excerpt_and_private_board(forum):
    f = forum
    for text in ["附件 https://a.invalid/a", "两段文字\n不要打包", "测试[附件]", "字" * 1201]:
        res = await f.http.post(PREVIEW, headers=f.headers, json=TEXT | {"paragraph": text})
        assert res.status_code == 422
    assert (
        await f.http.post(PREVIEW, headers=f.headers, json=TEXT | {"title": "标题"})
    ).status_code == 422
    data = await request_for(f)
    f.change = update(Board).where(Board.id == "100").values(visibility="private")
    assert (await f.http.post(ADVICE, headers=f.headers, json=data)).status_code == 409
    assert (await f.http.post(PREVIEW, headers=f.headers, json=TEXT)).status_code == 409
    assert len(f.calls) == 1


@pytest.mark.parametrize(
    "invalid", [{"quote": "自己编的"}, {"advice": "<b>不是正文</b>"}, {"write": True}]
)
async def test_block_unverified_reply(forum, invalid):
    f = forum
    data = await request_for(f)
    f.answer = RESULT | invalid
    response = await f.http.post(ADVICE, headers=f.headers, json=data)
    assert response.status_code == 502
    assert len(f.calls) == 1
