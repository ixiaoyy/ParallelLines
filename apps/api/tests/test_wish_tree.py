"""共享许愿树真实 API 与 ORM 回归，使用用例自建的内存库和临时照片目录。"""

import json
from datetime import UTC, date, datetime, timedelta
from io import BytesIO
from pathlib import Path
from secrets import token_hex
from uuid import uuid4

import httpx
import pytest
from PIL import Image
from sqlalchemy import create_engine, event
from sqlalchemy.orm import Session
from sqlalchemy.pool import StaticPool

from app.api.v1 import wish_tree as route
from app.core.config import Settings, get_settings
from app.core.security import create_token
from app.db.session import get_session
from app.main import create_app
from app.models.user import User
from app.models.wish_tree import WishTree, WishTreeItem, WishTreeLight
from app.services import wish_tree as service

PATH = "/api/v1/wish-trees"


class _IsolatedSession:
    """沿用仓库内存查询测试的同步 ORM 适配器，不读取配置中的数据库地址。"""

    def __init__(self, db):
        self.db = db

    async def get(self, *args, **kwargs):
        return self.db.get(*args, **kwargs)

    async def scalar(self, statement):
        return self.db.scalar(statement)

    async def scalars(self, statement):
        return self.db.scalars(statement)

    async def execute(self, statement):
        return self.db.execute(statement)

    def add(self, model):
        self.db.add(model)

    async def flush(self):
        self.db.flush()

    async def commit(self):
        self.db.commit()

    async def rollback(self):
        self.db.rollback()


@pytest.fixture
async def wishes(tmp_path, monkeypatch):
    engine = create_engine(
        "sqlite://",
        poolclass=StaticPool,
        connect_args={"check_same_thread": False},
    )
    for model in (User, WishTree, WishTreeItem, WishTreeLight):
        model.__table__.create(engine)
    with Session(engine) as db:
        for uid in ("1", "2"):
            db.add(
                User(
                    id=uid,
                    username=f"owner-{uid}",
                    email=f"owner-{uid}@example.test",
                    hashed_password="fixture",
                    status="active",
                )
            )
        db.commit()
    settings = Settings(
        _env_file=None,
        jwt_secret_key=token_hex(32),
        unified_auth_enabled=False,
        upload_storage_path=str(tmp_path),
    )
    day = [date(2026, 12, 24)]
    monkeypatch.setattr(service, "wish_today", lambda: day[0])
    calls = []

    async def allow(_settings, _request, *, photo=False):
        calls.append(photo)

    monkeypatch.setattr(route, "limit_wish_guest_write", allow)
    ids = [100]

    async def get_memory_session():
        with Session(engine, expire_on_commit=False) as db:

            @event.listens_for(db, "before_flush")
            def sqlite_ids(session, _context, _objects):
                # SQLite 不会给 BIGINT 自动编号；只在用例中填充与 MySQL 同型的 ID。
                for row in session.new:
                    if isinstance(row, (WishTree, WishTreeItem)) and row.id is None:
                        ids[0] += 1
                        row.id = str(ids[0])

            yield _IsolatedSession(db)

    def auth(uid):
        token = create_token(
            subject=uid,
            token_type="access",
            expires_delta=timedelta(minutes=5),
            settings=settings,
        )
        return {"Authorization": f"Bearer {token}"}

    app = create_app()
    app.dependency_overrides[get_settings] = lambda: settings
    app.dependency_overrides[get_session] = get_memory_session
    transport = httpx.ASGITransport(app=app)
    async with httpx.AsyncClient(transport=transport, base_url="http://test") as client:
        yield client, settings, day, auth, calls
    engine.dispose()


def visitor(share_id: str) -> dict[str, str]:
    return {"X-Wish-Share": share_id, "X-Wish-Visitor": str(uuid4())}


def draft(kind: str, **payload) -> dict:
    return {"request_id": str(uuid4()), "kind": kind, "place": [1, 2, 3], **payload}


def data(response):
    assert response.is_success, response.text
    return response.json()["data"]


async def hang(client, headers, item, *, photo=None):
    parts = {"item": (None, json.dumps(item))}
    if photo is not None:
        parts["photo"] = ("memory.png", photo, "image/png")
    return await client.post(f"{PATH}/shared/items", headers=headers, files=parts)


def photo_bytes():
    buf = BytesIO()
    image = Image.new("RGB", (1800, 1000), "teal")
    exif = image.getexif()
    exif[271] = "fixture camera"
    image.save(buf, format="PNG", exif=exif)
    return buf.getvalue()


async def test_anonymous_creator_and_invitation_are_distinct(wishes):
    """同一创建者重复邀请不复制树，转发链接不能冒充树主或其他投稿人。"""
    client, _, _, auth, calls = wishes
    owner, peer, outsider = (str(uuid4()) for _ in range(3))

    async def create(key):
        return data(
            await client.post(
                PATH + "/guest", headers={"X-Wish-Visitor": key}, json={"title": "朋友的树"}
            )
        )

    assert (await client.post(PATH + "/guest", json={"title": "朋友的树"})).json()["error"][
        "code"
    ] == "wish_visitor_missing"
    first = await create(owner)
    assert first == await create(owner)
    other = await create(outsider)
    assert other["share_id"] != first["share_id"]
    tree = {"X-Wish-Share": first["share_id"]}
    a, b = tree | {"X-Wish-Visitor": owner}, tree | {"X-Wish-Visitor": peer}

    async def view(headers):
        return data(await client.get(PATH + "/shared", headers=headers))

    assert (await view(a))["can_manage"]
    assert not (await view(b))["can_manage"] and not (await view(tree))["can_manage"]
    assert not (await view(b | auth("1")))["can_manage"]
    item = data(await hang(client, a, draft("card", text="雪夜见")))
    theirs = data(await hang(client, b, draft("card", text="一起点灯")))
    assert [i["can_remove"] for i in (await view(b))["items"]] == [False, True]
    assert (await client.delete(f"{PATH}/shared/items/{item['id']}", headers=b)).status_code == 403
    assert (
        await client.patch(PATH + "/shared", headers=b, json={"accepting": False})
    ).status_code == 403
    assert not data(await client.patch(PATH + "/shared", headers=a, json={"accepting": False}))[
        "accepting"
    ]
    assert (await hang(client, b, draft("card", text="暂停时不应挂上"))).status_code == 409
    assert (await client.delete(f"{PATH}/shared/items/{theirs['id']}", headers=a)).is_success
    assert not (await view({"X-Wish-Share": other["share_id"], "X-Wish-Visitor": owner}))["items"]


async def test_guest_sharing_and_date_boundary(wishes):
    client, _, day, auth, _ = wishes
    assert (await client.post(PATH, json={"title": "冬夜"})).status_code == 401
    assert data(await client.get(f"{PATH}/mine", headers=auth("1"))) is None
    mine = data(await client.post(PATH, headers=auth("1"), json={"title": "冬夜"}))
    same = data(await client.post(PATH, headers=auth("1"), json={"title": "不会覆盖树名"}))
    assert mine == same == data(await client.get(f"{PATH}/mine", headers=auth("1")))
    a, b = visitor(mine["share_id"]), visitor(mine["share_id"])
    assert (
        await client.patch(f"{PATH}/shared", headers=b, json={"accepting": False})
    ).status_code == 401
    blocked = await client.get(f"{PATH}/shared")
    assert blocked.status_code == 404 and blocked.headers["cache-control"] == "private, no-store"
    assert data(await client.get(f"{PATH}/shared", headers=b)) == {
        "title": "冬夜",
        "accepting": True,
        "can_manage": False,
        "items": [],
    }

    item = draft("star", ornament="bell")
    star = data(await hang(client, a, item))
    assert data(await hang(client, a, item))["id"] == star["id"]
    card = data(await hang(client, b, draft("card", text="日常祝福", target_id=star["id"])))
    assert card["text"] == "日常祝福" and card["target_id"] == star["id"]
    first = data(await hang(client, a, draft("letter", text="第一封信", opens_on="2026-12-25")))
    second = data(await hang(client, b, draft("letter", text="第二封信", opens_on="2027-01-01")))
    assert first["sealed"] and "text" not in first and second["sealed"] and "text" not in second
    before_light = data(await client.put(f"{PATH}/shared/items/{first['id']}/light", headers=b))
    assert before_light["sealed"] and "text" not in before_light

    for headers in (a, b, a | auth("1")):
        view = data(await client.get(f"{PATH}/shared", headers=headers))
        assert len(view["items"]) == 4
        assert all("text" not in row for row in view["items"] if row["kind"] == "letter")
    day[0] = date(2026, 12, 25)
    view = {row["id"]: row for row in data(await client.get(f"{PATH}/shared", headers=b))["items"]}
    assert view[first["id"]]["text"] == "第一封信" and not view[first["id"]]["sealed"]
    assert view[second["id"]]["sealed"] and "text" not in view[second["id"]]

    light_path = f"{PATH}/shared/items/{star['id']}/light"
    for _ in range(2):
        assert data(await client.put(light_path, headers=b))["sent_light"]
    with_owner = data(await client.get(f"{PATH}/shared", headers=a | auth("1")))
    assert with_owner["can_manage"]
    assert with_owner["items"][0]["received_light"] and not with_owner["items"][0]["sent_light"]


async def test_photo_permissions_and_pause(wishes, monkeypatch):
    client, settings, _, auth, calls = wishes
    mine = data(await client.post(PATH, headers=auth("1"), json={"title": "夜里"}))
    other = data(await client.post(PATH, headers=auth("2"), json={"title": "隔壁树"}))
    a, b = visitor(mine["share_id"]), visitor(mine["share_id"])
    photo = data(await hang(client, a, draft("photo"), photo=photo_bytes()))
    assert photo["has_photo"] and "photo_key" not in photo
    assert calls == [False, True]
    item_url = f"{PATH}/shared/items/{photo['id']}"
    photo_url = f"{item_url}/photo"
    assert (await client.get(photo_url, headers=visitor(other["share_id"]))).status_code == 404
    assert (await client.get(photo_url)).status_code == 404
    read = await client.get(photo_url, headers=b)
    assert read.is_success and read.headers["cache-control"] == "private, no-store"
    assert read.headers["content-type"] == "image/webp"
    with Image.open(BytesIO(read.content)) as image:
        assert image.width == 1600 and image.getexif().get(271) is None
    monkeypatch.setattr(service, "MAX_WISH_PHOTOS", 1)
    at_limit = await hang(client, a, draft("photo"), photo=photo_bytes())
    assert at_limit.status_code == 409
    assert at_limit.json()["error"]["code"] == "wish_tree_photos_full"
    assert (await client.delete(item_url, headers=b)).status_code == 403
    assert (
        await client.patch(
            f"{PATH}/shared",
            headers=a | auth("2"),
            json={"accepting": False},
        )
    ).status_code == 403
    paused = data(
        await client.patch(
            f"{PATH}/shared",
            headers=a | auth("1"),
            json={"accepting": False},
        )
    )
    assert not paused["accepting"]
    assert (await hang(client, b, draft("card", text="还没有恢复"))).status_code == 409
    assert (await client.get(photo_url, headers=b)).status_code == 200
    assert (await client.delete(item_url, headers=a)).status_code == 200
    assert (await client.get(photo_url, headers=a)).status_code == 404
    assert not list(Path(settings.upload_storage_path).rglob("*.webp"))


async def test_one_missing_photo_does_not_block_the_shared_tree(wishes):
    """只在用例临时目录移走一张照片；同树其他读取、投稿以及快照继续可用。"""
    client, settings, _, _, _ = wishes
    owner = str(uuid4())
    tree = data(
        await client.post(
            PATH + "/guest", headers={"X-Wish-Visitor": owner}, json={"title": "同一棵树"}
        )
    )
    guest = visitor(tree["share_id"])
    first = data(await hang(client, guest, draft("photo"), photo=photo_bytes()))
    (missing,) = Path(settings.upload_storage_path).rglob("*.webp")
    missing.rename(missing.with_suffix(".offline"))
    second = data(await hang(client, guest, draft("photo"), photo=photo_bytes()))
    url = PATH + "/shared/items/{}/photo"
    failed = await client.get(url.format(first["id"]), headers=guest)
    assert failed.status_code == 404 and failed.json()["error"]["code"] == "wish_photo_missing"
    assert (await client.get(url.format(second["id"]), headers=guest)).is_success
    data(await hang(client, guest, draft("card", text="愿望仍能挂上")))
    visible = data(await client.get(PATH + "/shared", headers=guest))["items"]
    assert len(visible) == 3 and visible[-1]["text"] == "愿望仍能挂上"


async def test_invalid_drafts_and_storage_images(wishes):
    client, _, _, auth, _ = wishes
    mine = data(await client.post(PATH, headers=auth("1"), json={"title": "限值"}))
    a = visitor(mine["share_id"])
    sealed_today = await hang(
        client,
        a,
        draft("letter", text="不应回显的信", opens_on="2026-12-24"),
    )
    assert sealed_today.status_code == 422
    assert "不应回显的信" not in sealed_today.text
    assert (await hang(client, a, draft("card", text="长" * 201))).status_code == 422
    assert (await hang(client, a, draft("photo"), photo=b"not an image")).status_code == 422
    assert (
        await hang(client, a, draft("photo"), photo=b"x" * (5 * 1024 * 1024 + 8193))
    ).status_code == 413
    assert data(await client.get(f"{PATH}/shared", headers=a))["items"] == []


def test_wish_day_is_server_beijing_midnight(monkeypatch):
    monkeypatch.setattr(service, "utcnow", lambda: datetime(2026, 12, 24, 15, 59, 59, tzinfo=UTC))
    assert service.wish_today() == date(2026, 12, 24)
    monkeypatch.setattr(service, "utcnow", lambda: datetime(2026, 12, 24, 16, 0, tzinfo=UTC))
    assert service.wish_today() == date(2026, 12, 25)
