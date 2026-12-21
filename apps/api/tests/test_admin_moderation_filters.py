"""管理中心审核筛选使用注册路由、原权限和内存表，不读取运行环境的业务库。"""

import pytest

from app.api.v1 import moderation
from app.models.forum import Board, BoardMember
from app.models.moderation import Flag, Reviewable, ReviewableEvent
from app.models.user import User
from app.services.moderation import ModerationService, ModerationTarget
from tests.test_unified_auth import bearer

pytest_plugins = ["tests.test_unified_auth"]


@pytest.mark.asyncio
async def test_all_is_explicit_and_still_scoped(app, client, memory, monkeypatch):
    """省略仍只取待处理，显式全部包含结案记录，普通用户与非法状态不能绕过原检查。"""
    db, _, settings = memory
    app.include_router(moderation.router, prefix="/api/v1")
    for model in (Board, BoardMember, Flag, Reviewable, ReviewableEvent):
        model.__table__.create(db.get_bind())
    db.get(User, "1").role = "moderator"
    for ident, state in (("11", "pending"), ("12", "resolved")):
        db.add(
            Flag(
                id=ident,
                target_type="topic",
                target_id=ident,
                board_id="5",
                reporter_id="2",
                reason="spam",
                status=state,
            )
        )
    for ident, state in (("21", "pending"), ("22", "approved")):
        db.add(
            Reviewable(
                id=ident,
                type="queued_topic",
                source="content_safety",
                source_summary="模拟待审内容",
                status=state,
            )
        )
    db.commit()

    # 只替换原帖详情解析，保留实际队列 SQL、授权和响应序列化。
    async def target(_service, kind, ident, *, include_hidden):
        assert include_hidden
        return ModerationTarget(
            kind, ident, ident, "topic", None, "5", "board", "栏目", "2", "作者", "原帖", "", False
        )

    monkeypatch.setattr(ModerationService, "_resolve_target", target)
    staff = {"Authorization": "Bearer " + bearer(settings)}
    member = {"Authorization": "Bearer " + bearer(settings, "2", "20")}
    for queue, done in (("queue", "resolved"), ("reviewables", "approved")):
        path = "/api/v1/moderation/" + queue
        default = await client.get(path, headers=staff)
        assert [item["status"] for item in default.json()["data"]] == ["pending"]
        result = await client.get(path + "?status=all", headers=staff)
        assert result.status_code == 200, result.text
        assert {item["status"] for item in result.json()["data"]} == {"pending", done}
        limited = await client.get(path + "?status=all&limit=1", headers=staff)
        assert len(limited.json()["data"]) == 1
        assert (await client.get(path + "?status=unknown", headers=staff)).status_code == 422
        assert (await client.get(path + "?status=all", headers=member)).status_code == 403
