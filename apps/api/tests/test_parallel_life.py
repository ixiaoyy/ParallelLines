"""隔离验证照片契约、报价与复用；不访问数据库、钱包或真实模型。"""

import base64
import json
import re
import time
from io import BytesIO
from pathlib import Path
from types import SimpleNamespace
from unittest.mock import AsyncMock

import httpx
import pytest
from fastapi import FastAPI, Request
from fastapi.responses import JSONResponse
from PIL import Image

from app.api.v1 import parallel_life as api
from app.api.v1.dependencies import get_current_user
from app.core.exceptions import AppError
from app.db.session import get_session
from app.services import ai_gateway
from app.services.life_fantasy import QUESTIONS, FantasyInput, fantasy_prompt
from app.services.parallel_life import PRESETS, LifeInput, prepare_life
from app.services.portrait import BANK, PortraitInput, portrait_deck, portrait_prompt
from app.services.workspace_ai_policy import WorkspaceAiPolicy


def test_presets_and_identity():
    """文档、页面和创作指令必须成套；同款与续写复用身份。"""
    root = Path(__file__).resolve().parents[3]
    doc = (root / "PARALLEL_LIFE.md").read_text(encoding="utf8")
    plays = (root / "apps/parallel-life/src/plays.ts").read_text(encoding="utf8")
    assert len(PRESETS) == 39
    assert re.findall(r"^\| ([a-z]+) \|", doc, re.M) == list(PRESETS)
    assert re.findall(r'^  \{ id: "([a-z]+)", title:', plays, re.M) == list(PRESETS)
    for mode in PRESETS:
        assert PRESETS[mode] in doc
        item = LifeInput(mode=mode, quote_id="a" * 32, image="")
        assert PRESETS[mode] in prepare_life(item, "1", "2026-12-14")[0]
        sequel = item.model_copy(update={"continuation": True, "scene": "去旅行"})
        follow = prepare_life(sequel, "1", "2026-12-14")[0]
        assert PRESETS[mode] not in follow and "去旅行" in follow
    daily = LifeInput(mode="daily", quote_id="a" * 32, image="")
    _, card = prepare_life(daily, "1", "2026-12-14")
    assert card and len(set(card.next_scenes)) == 2
    for scene in card.next_scenes:
        follow = daily.model_copy(
            update={"scene": scene, "continuation": True, "universe": card.universe}
        )
        prompt, next_card = prepare_life(follow, "1", "2026-12-15")
        assert next_card == card and scene in prompt and card.job in prompt
    assert card and prepare_life(daily, "1", "2026-12-14")[1] == card
    assert prepare_life(daily, "1", "2026-12-15")[1] != card
    same = daily.model_copy(update={"mode": "random", "universe": card.universe, "scene": "逛街"})
    prompt, other = prepare_life(same, "2", "2026-12-15")
    assert other == card and "新照片" in prompt
    same.continuation = True
    assert "续集" in prepare_life(same, "1", "2026-12-15")[0]


@pytest.mark.parametrize(
    ("mode", "markers"),
    [
        ("cat", ("不同猫种", "英短", "暹罗", "猫眼弧度")),
        ("dog", ("选择犬种", "吻部长短", "立耳或垂耳")),
        ("animal", ("真实动物", "眼周纹路")),
        ("cats", ("恰好两只", "不同猫种", "不复制")),
        ("pet", ("成年人", "眉眼间距")),
        ("swap", ("同物种", "原宠物位置", "眉眼")),
        ("zoo", ("不同的真实动物", "数量严格守恒")),
    ],
)
def test_animal_likeness(mode, markers):
    """首图和同款按当前照片定形，续写保留已经生成的角色。"""
    item = LifeInput(mode=mode, quote_id="a" * 32, image="")
    for scene in ("", "去海边"):
        item.scene = scene
        prompt, card = prepare_life(item, "1", "2026-12-15")
        assert card is None and all(marker in prompt for marker in markers)
        assert "遮住服装和背景" in prompt and scene in prompt
        assert "肩背宽窄" in prompt and "躯干长短" in prompt and "四肢比例" in prompt
        assert all(face in prompt for face in ("大圆脸", "瘦长脸", "锥子脸", "方脸"))
        assert "不凭脸宽猜胖瘦" in prompt and "眼镜、帽子" in prompt
        assert "没戴不添加，不交换" in prompt and "眼周色块" not in prompt
        assert "除非指定新动作" in prompt and "支撑点" in prompt and "触碰" in prompt
    item.continuation = True
    follow, _ = prepare_life(item, "1", "2026-12-15")
    assert "品种" in follow and "毛色花纹" in follow and "逐个匹配体型" not in follow
    assert "佩戴状态和归属" in follow


@pytest.mark.parametrize(("mode", "subject"), [("cat", "猫"), ("dog", "狗"), ("animal", "动物")])
def test_persona_identity(mode, subject):
    """双图锁定第二张动物身份，不混用重新选种和人物五官指令。"""
    data = LifeInput(mode=mode, quote_id="a" * 32, image="", reference="portrait", scene="去海边")
    prompt, card = prepare_life(data, "1", "2026-12-15")
    assert card is None and f"真实的{subject}" in prompt
    assert "第二张图" in prompt and "第一张图决定" in prompt and "去海边" in prompt
    assert "保留眼距、鼻形" not in prompt and PRESETS[mode] not in prompt


@pytest.mark.asyncio
async def test_quote_render_replay(monkeypatch):
    """真实 FastAPI 入口，替换会话、Redis 与模型传输，检查报价单次消费与失败释放。"""
    app = FastAPI()
    app.include_router(api.router)
    app.dependency_overrides[get_session] = lambda: AsyncMock()

    @app.exception_handler(AppError)
    async def error(_request: Request, exc: AppError):
        return JSONResponse({"code": exc.code}, status_code=exc.status_code)

    login = SimpleNamespace(user=SimpleNamespace(id=42), session=SimpleNamespace(id="first"))
    monkeypatch.setattr(ai_gateway, "resolve_main_bearer_session", AsyncMock(return_value=login))
    expires = int(time.time()) + 180
    monkeypatch.setattr(ai_gateway, "decode_token", lambda *a, **kw: {"exp": expires})
    calls, quotes = [], {}
    output = BytesIO()
    Image.new("RGB", (32, 32)).save(output, "JPEG")
    encoded = base64.b64encode(output.getvalue()).decode()
    status = 200

    operation = "edits"

    def gateway(request: httpx.Request):
        assert request.url.path == "/workspace-ai/internal/v1/images/" + operation
        assert request.headers["X-Workspace-AI-Ticket"] == "isolated"
        body = json.loads(request.content)
        calls.append(body)
        if body == {"quote": True}:
            return httpx.Response(200, json={"quota": 320})
        if status == 502:
            raise httpx.ReadTimeout("fixture")
        if status == 403:
            return httpx.Response(status, json={"error": {"code": "workspace_ai_account_unbound"}})
        if status == 413:
            return httpx.Response(413, text="<html>Request Entity Too Large</html>")
        return httpx.Response(status, json={"data": [{"b64_json": encoded}]})

    async def put(key, value, *, nx, ex):
        assert nx and ex == 300
        quotes[key] = value
        return True

    async def pop(key):
        return quotes.pop(key, None)

    broker = SimpleNamespace(
        redis=SimpleNamespace(set=put, getdel=pop),
        url="https://isolated.invalid",
        secret="fixture",
        acquire=AsyncMock(),
        release=AsyncMock(),
        issue=AsyncMock(return_value="isolated"),
        client=lambda: httpx.AsyncClient(transport=httpx.MockTransport(gateway)),
    )
    monkeypatch.setattr(api, "WorkspaceAi", lambda settings: broker)
    async with httpx.AsyncClient(
        transport=httpx.ASGITransport(app=app), base_url="http://local"
    ) as client:
        assert (await client.post("/parallel-life/quote")).status_code == 401
        client.headers["Authorization"] = "Bearer fixture"
        quote = (await client.post("/parallel-life/quote")).json()["data"]
        assert quote["quota"] == 320 and quote["owner"] == "42"
        assert broker.issue.await_args.args[0] == {"sub": "42", "sid": "first", "exp": expires}
        body = dict(mode="random", quote_id=quote["quote_id"], image=api.IMAGE_PREFIX + encoded)
        render = "/parallel-life/render"
        assert (await client.post(render, json={**body, "model": "override"})).status_code == 422
        assert (
            await client.post(render, json={**body, "image": "https://invalid"})
        ).status_code == 422
        login.session.id = "other"
        assert (await client.post(render, json=body)).status_code == 409
        login.session.id = "first"
        result = await client.post(render, json=body)
        assert result.status_code == 200 and "no-store" in result.headers["cache-control"]
        card = result.json()["data"]["card"]
        assert card["job"] in calls[-1]["prompt"] and card["species"] in calls[-1]["prompt"]
        assert calls[-1]["quota"] == 320 and set(calls[-1]) == {"prompt", "jpeg", "quota"}
        assert (await client.post(render, json=body)).status_code == 409
        assert len(calls) == 2
        for status in (409, 402, 429, 403, 502, 504, 413, 503):
            body["quote_id"] = (await client.post("/parallel-life/quote")).json()["data"][
                "quote_id"
            ]
            failed = await client.post(render, json=body)
            assert failed.status_code == status
            if status in (502, 504):
                assert failed.json()["code"] == "life_interrupted"
            if status == 403:
                assert failed.json()["code"] == "workspace_ai_account_unbound"
            if status == 413:
                assert failed.json()["code"] == "life_request_too_large"
            if status == 402:
                assert failed.json()["code"] == "workspace_ai_insufficient_quota"
            if status == 503:
                assert failed.json()["code"] == "life_unavailable"
        assert broker.acquire.await_count == broker.release.await_count
        assert len(calls) == 18
        # 无效形象不得消费报价，合法双图也只能请求一次。
        status = 200
        issued = (await client.post("/parallel-life/quote")).json()["data"]
        paired = dict(body, quote_id=issued["quote_id"], reference=body["image"])
        assert (await client.post(render, json=paired)).status_code == 422
        paired["mode"] = "cat"
        invalid = dict(paired, continuation=True, scene="去海边")
        assert (await client.post(render, json=invalid)).status_code == 422
        bad = dict(paired, reference="https://invalid")
        assert (await client.post(render, json=bad)).status_code == 422
        assert (await client.post(render, json=paired)).status_code == 200
        assert set(calls[-1]) == {"prompt", "jpeg", "quota", "reference"}
        assert "第二张图" in calls[-1]["prompt"] and "不同猫种" not in calls[-1]["prompt"]
        assert (await client.post(render, json=paired)).status_code == 409
        assert len(calls) == 20

        # 盲猜不接受照片或自由提示；跨玩法、错选和内容审核失败均不能消耗有效报价。
        status, operation = 200, "generations"
        app.dependency_overrides[get_current_user] = lambda: SimpleNamespace(
            id=42, bio="我不戴眼镜。其他简介"
        )
        sheet = await client.get("/parallel-life/portrait/questions")
        assert sheet.status_code == 200 and "no-store" in sheet.headers["cache-control"]
        assert sheet.json()["data"]["known"] == {"glasses": "不戴眼镜"}
        assert "其他简介" not in sheet.text
        url = "/parallel-life/quote?portrait=true"
        portrait = (await client.post(url)).json()["data"]
        payload = {
            "mode": "portrait", "quote_id": portrait["quote_id"],
            "answers": {"gender": ["男"], "men": ["露额短发"], "texture": ["直发"]},
        }
        wrong_mode = {**body, "quote_id": portrait["quote_id"]}
        assert (await client.post(render, json=wrong_mode)).status_code == 409
        policy = WorkspaceAiPolicy({"zh": ["测试拦截"], "en": ["fixture"]}, "test")
        monkeypatch.setattr("app.services.portrait.ai_content_policy", lambda: policy)
        for unexpected in (
            {"image": "jpeg"}, {"idea": "scene"}, {"self_review": "x" * 121},
            {"self_review": "测试拦截"},
            {"answers": {"gender": ["男", "女"]}}, {"answers": {"bad": ["a"]}},
            {"answers": {"hair": ["寸头"], "texture": ["直发"]}},
            {"answers": {"glasses": ["不戴眼镜"], "frame": ["透明框"]}},
        ):
            assert (await client.post(render, json={**payload, **unexpected})).status_code == 422
        assert len(calls) == 21
        result = await client.post(render, json=payload)
        assert result.status_code == 200 and result.json()["data"]["card"] is None
        assert set(calls[-1]) == {"prompt", "quota"} and "自评" not in calls[-1]["prompt"]
        assert (await client.post(render, json=payload)).status_code == 409
        payload["quote_id"] = (await client.post(url)).json()["data"]["quote_id"]
        payload["self_review"] = "慢热"
        assert (await client.post(render, json=payload)).status_code == 200
        assert "慢热" in calls[-1]["prompt"]
        assert broker.acquire.await_count == broker.release.await_count

        # 幻想卡共用文生图通道，但不可借用画像、照片或其他幻想玩法的报价。
        monkeypatch.setattr("app.services.life_fantasy.ai_content_policy", lambda: policy)
        assert (await client.post(url + "&fantasy=blind")).status_code == 422
        modes = ["blind", "fortune", "dream", "soul", "alternate", "rebirth", "ideal", "guardian"]
        for mode in modes:
            inputs = {"mode": mode}
            if mode in QUESTIONS:
                deck = await client.get("/parallel-life/fantasy/questions?mode=" + mode)
                rows = deck.json()["data"]
                assert len(rows) == 3 and "no-store" in deck.headers["cache-control"]
                inputs["choices"] = [row["options"][0] for row in rows]
            if mode == "dream":
                inputs["idea"] = "长出翅膀的书店"
            quote = await client.post("/parallel-life/quote?fantasy=" + mode)
            inputs["quote_id"] = quote.json()["data"]["quote_id"]
            before = len(calls)
            if mode == "blind":
                for other in [body, payload, {"mode": "fortune"}]:
                    mixed = dict(other, quote_id=inputs["quote_id"])
                    assert (await client.post(render, json=mixed)).status_code == 409
            for bad in [{"image": body["image"]}, {"choices": ["伪造"]}, {"idea": "测试拦截"}]:
                assert (await client.post(render, json={**inputs, **bad})).status_code == 422
            assert len(calls) == before
            reply = await client.post(render, json=inputs)
            assert reply.status_code == 200
            assert (await client.post(render, json=inputs)).status_code == 409
            assert len(calls) == before + 1 and set(calls[-1]) == {"prompt", "quota"}
            assert (reply.json()["data"]["card"] is None) == (mode == "dream")
        assert broker.acquire.await_count == broker.release.await_count


def test_fantasy_stories():
    """身份、画面和续集相互对应；答题选项不透传，今日命运跨日续写不换人。"""
    cases = {
        "blind": ({}, "奇幻生活"),
        "fortune": ({}, "今日幸运物"),
        "dream": ({"idea": "我住在星星里"}, "我住在星星里"),
        "soul": ({"choices": ["钻进灌木探路", "挂门口给人指路", "你在等谁"]}, "海獭"),
        "alternate": ({"choices": ["第一个下车", "一首没写完的歌", "在天台放场电影"]}, "造梦导演"),
        "rebirth": ({"choices": ["海底王城", "翼人", "折叠空间"]}, "遗迹探险家"),
        "ideal": ({"choices": ["海边白屋", "花艺师", "深夜独自看星星"]}, "花艺师"),
        "guardian": ({"choices": ["风", "秋天", "月光银"]}, "云羽龙"),
    }
    for mode, (fields, marker) in cases.items():
        data = FantasyInput(mode=mode, quote_id="a" * 32, **fields)
        prompt, card = fantasy_prompt(data, "101", "2026-12-17")
        assert marker in prompt and len(prompt.encode()) < 8192
        if mode in ("soul", "alternate"):
            assert not any(value in prompt for value in data.choices)
        else:
            assert all(value in prompt for value in data.choices)
        if mode == "fortune":
            assert fantasy_prompt(data, "101", "2026-12-17")[1] == card
            assert fantasy_prompt(data, "101", "2026-12-18")[1] != card
        if card:
            assert len(set(card.next_scenes)) == 2 and card.name in prompt
        if mode in ("fortune", "blind"):
            data.universe = card.universe
        if mode == "blind":
            assert fantasy_prompt(data, "102", "2026-12-17")[1] == card
        data.scene = "乘纸船穿过云海"
        sequel, again = fantasy_prompt(data, "101", "2026-12-18")
        assert again == card and data.scene in sequel and "续集" in sequel


def test_portrait_deck_and_direction():
    """确保题库完整、资料不外传，典型分支和指令保持在网关预算内。"""
    assert len(BANK) == 133
    assert all(len(set(q.options)) == len(q.options) >= 2 for q in BANK.values())
    deck = portrait_deck("101", "我是直发。我平时不戴眼镜，私密备注")
    assert deck.known == {"texture": "直发", "glasses": "不戴眼镜"}
    assert "私密备注" not in deck.model_dump_json()
    assert not portrait_deck("101", "我戴框架眼镜，我不戴眼镜").known
    for sex, cut in [("男", "光头"), ("男", "露额短发"), ("女", "过肩长发"), ("其他", "寸头")]:
        answers, slots = {}, {}
        defaults = {"gender": sex, "hair": cut, "glasses": "不戴眼镜"}
        for q in deck.questions:
            if len(answers) == deck.limit:
                break
            if q.slot in slots or any(slots.get(k, "") not in v for k, v in q.when.items()):
                continue
            slots[q.slot] = defaults.get(q.slot, q.options[0])
            answers[q.key] = q.options if q.key == "region" else [slots[q.slot]]
        assert 12 <= len(answers) <= 18
        assert "frame" not in answers and "shape" not in answers
        assert ("texture" in answers) == (cut not in {"光头", "寸头"})
        assert ("tie" in answers) == (cut == "过肩长发")
        assert {"social", "pace"} <= set(slots)
        data = PortraitInput(mode="portrait", quote_id="x" * 32, answers=answers, self_review="   ")
        prompt = portrait_prompt(data)
        assert cut in prompt and "自评" not in prompt and len(prompt.encode()) < 8192
        assert "稍微提升气质" in prompt and "不瘦脸" in prompt and "自然闭嘴" in prompt
        assert "不能推断脸宽" in prompt and "不改变五官" in prompt
