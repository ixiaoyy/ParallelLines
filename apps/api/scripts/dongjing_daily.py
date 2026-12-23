"""本机定时选片的生产闸门；仅在受信 API 容器运行。输入和恢复见 apps/admin/OPERATIONS.md。"""

import argparse
import asyncio
import json
import re
import sys
from urllib.parse import urlsplit

from pydantic import BaseModel, ConfigDict, Field, TypeAdapter
from sqlalchemy import func, select
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.config import get_settings
from app.db.base import as_shanghai_datetime, utcnow
from app.db.session import AsyncSessionLocal, engine
from app.models.dongjing import DongjingItem
from app.models.operation import TaskOperation, TaskPolicy
from app.models.user import User
from app.schemas.dongjing import DjDraft, Key
from app.schemas.operations import Receipt
from app.services import dongjing_editor, operation_control
from app.services.automation_workflows import audit
from app.services.operation_catalog import DONGJING_DAILY, DONGJING_TIME
from scripts.publish_dongjing import MAX_INPUT, existing, publish_saved, read_batch, save_verified

SOURCE_PATHS = {
    "gengtu.net": r"/memes/[a-z0-9-]+/",
    "www.ctdsb.net": r"/c[0-9]+_[0-9]{6}/[0-9]+\.html",
    "www.peopleapp.com": r"/column/[0-9-]+",
    "www.thepaper.cn": r"/newsDetail_forward_[0-9]+",
}
REMOVED = {
    "customer-service-express-note-mistake-meme",
    "delivery-rider-wrong-drink-funny-chat",
    "traffic-police-rider-gaowan-chat",
    "delivery-rider-rain-chat-meal-misunderstanding",
    "family-wechat-group-fishing-funny-chat",
}


def eligible(source: str, text: str) -> bool:
    """下载前和发布前共用的来源与文字排除规则；不代替本机逐图识别。"""
    url = urlsplit(source)
    pattern = SOURCE_PATHS.get(url.netloc)
    if not pattern or url.scheme != "https" or url.query or url.fragment:
        return False
    if not re.fullmatch(pattern, url.path) or url.path.strip("/").split("/")[-1] in REMOVED:
        return False
    return not re.search(
        r"订单号|运单号|快递单号|收货地址|详细住址|联系电话|手机号码|微信号|身份证"
        r"|骑手姓名|制服自拍|家庭群聊?|家庭微信群|家人照片|未成年人|隐私泄露"
        r"|(?:\d[ -]?){11}|[\w.+-]+@[\w.-]+\.[a-zA-Z]{2,}",
        text,
    )


def check_entry(draft: DjDraft) -> None:
    """拒绝已删除来源和公开文案里的身份信息，不能用遮挡比例充当脱敏。"""
    text = " ".join([draft.title, draft.context, draft.answer, draft.prompt, draft.attribution])
    if not eligible(draft.source, text):
        raise ValueError(f"位置 {draft.position} 不符合自动选片条件")


class Clue(BaseModel):
    """抓图前仅提交来源和不含个人资料的标题、摘要关键词。"""

    model_config = ConfigDict(extra="forbid")
    source: str = Field(min_length=1, max_length=2048)
    text: str = Field(min_length=1, max_length=500)


async def screen(db: AsyncSession, args, clues: list[Clue]) -> list[str]:
    """在下载前剔除禁入来源、敏感线索和历次已用链接，不入库、不请求外站。"""
    await guard(db, args, "collecting")
    if len(clues) > 200:
        raise ValueError("一次最多筛选 200 条公开线索")
    # 同一链接多次命中只要有一条风险提示就排除，避免安全标题覆盖风险摘要。
    candidates = dict.fromkeys(c.source for c in clues)
    for clue in clues:
        if not eligible(clue.source, clue.text):
            candidates.pop(clue.source, None)
    if not candidates:
        return []
    prior = await db.scalars(
        select(DongjingItem.source).where(DongjingItem.source.in_(list(candidates))).distinct()
    )
    for url in prior:
        candidates.pop(url, None)
    return list(candidates)


async def policy(db: AsyncSession) -> TaskPolicy | None:
    """与后台启停共用一行锁；不在此锁内采集外部素材。"""
    operation_control.enabled(get_settings())
    return await db.scalar(
        select(TaskPolicy).where(TaskPolicy.task_key == DONGJING_DAILY).with_for_update()
    )


async def editor(db: AsyncSession, ident: str) -> User:
    """只允许本轮指定且仍有效的管理员执行。"""
    user = await db.get(User, ident, populate_existing=True)
    if not user or user.status != "active":
        raise ValueError("管理员不可用")
    dongjing_editor.require_editor(user)
    return user


async def next_issue(db: AsyncSession) -> int:
    """自动批次独立成期，包含草稿和下架记录的期号也不复用。"""
    return 1 + (await db.scalar(select(func.max(DongjingItem.issue))) or 0)


async def begin(db: AsyncSession, actor: str) -> dict:
    """本机检索前申请当天唯一批次，未登记、暂停、错过时段或已领取均不发许可。"""
    plan = await policy(db)
    now = utcnow()
    local = as_shanghai_datetime(now)
    if not plan or plan.slots != [DONGJING_TIME]:
        return {"state": "paused"}
    if local.hour != 10:
        return {"state": "outside_window"}
    await editor(db, actor)
    day = local.date().isoformat()
    previous = await db.scalar(
        select(TaskOperation.id).where(
            TaskOperation.task_key == DONGJING_DAILY, TaskOperation.batch == day
        )
    )
    if previous:
        return {"state": "already_started", "ticket": previous}
    # 申请与自动领取合并；不伪造人工批准人。数据库唯一键兜住并发领取。
    issue = await next_issue(db)
    row = TaskOperation(
        task_key=DONGJING_DAILY, batch=day, action="publish", status="collecting",
        requested_by=actor, claimed_at=now,
    )
    db.add(row)
    audit(db, actor, "collect", "native_task", DONGJING_DAILY, batch=day, issue=issue)
    await operation_control.save(db)
    return {"state": "collecting", "ticket": row.id, "version": plan.version, "issue": issue}


async def guard(db: AsyncSession, args, expected: str) -> tuple[TaskOperation, User]:
    """领取、发布前核对同一天的同一批次和策略版本，暂停再恢复也不得续发旧批次。"""
    plan = await policy(db)
    row = await operation_control.locked(db, args.ticket)
    if (
        not plan or plan.slots != [DONGJING_TIME] or plan.version != args.version
        or row.task_key != DONGJING_DAILY or row.status != expected
        or row.requested_by != args.editor_id
        or row.batch != as_shanghai_datetime(utcnow()).date().isoformat()
    ):
        raise ValueError("已暂停、策略已变或批次不匹配")
    return row, await editor(db, args.editor_id)


async def finish(args, expected: str, result: str, count: int) -> None:
    """回报本次实际公开数；允许暂停后的在途执行回报失败，禁止覆盖终态。"""
    async with AsyncSessionLocal() as db:
        row = await operation_control.locked(db, args.ticket)
        if (row.task_key, row.requested_by, row.status) != (
            DONGJING_DAILY, args.editor_id, expected
        ):
            raise ValueError("本批次不可结案")
        row.status = result
        row.finished_at = utcnow()
        row.receipt = Receipt(result=result, count=count).model_dump(exclude_none=True)
        audit(db, args.editor_id, "receipt", "native_operation", row.id, result=result, count=count)
        await operation_control.save(db)
        print(json.dumps({"ticket": row.id, "result": result, "count": count}))


async def deliver(args, batch: list[tuple[DjDraft, bytes]]) -> None:
    """先取得唯一发布权；每条存草稿和公开前分别检查开关，失败停止且不重发。"""
    async with AsyncSessionLocal() as db:
        row, _ = await guard(db, args, "collecting")
        if args.issue != await next_issue(db):
            raise ValueError("期号已变化，请先对账")
        if args.action == "preview":
            for draft, _ in batch:
                if not await existing(db, draft):
                    print(f"拟发布 {draft.position} {draft.title} {draft.cut}%")
            return
        row.status = "publishing"
        await operation_control.save(db)

    count = 0
    try:
        for draft, image in batch:
            async with AsyncSessionLocal() as db:
                _, user = await guard(db, args, "publishing")
                if await existing(db, draft):
                    continue
                item_id, action = await save_verified(db, user, draft, image)
                # 草稿服务已提交事务。切换可见性前重读开关，锁持有至发布提交。
                await db.rollback()
                _, user = await guard(db, args, "publishing")
                await publish_saved(db, user, item_id, action)
                count += 1
    except Exception:
        await finish(args, "publishing", "failed", count)
        raise
    await finish(args, "publishing", "succeeded" if count else "skipped", count)


async def main() -> None:
    """只接收固定动作。预览和发布均读标准输入，原图不落服务器临时目录。"""
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("action", choices=["begin", "screen", "preview", "publish", "skip", "fail"])
    parser.add_argument("--editor-id", required=True)
    parser.add_argument("--ticket")
    parser.add_argument("--version", type=int)
    parser.add_argument("--issue", type=int)
    args = parser.parse_args()
    TypeAdapter(Key).validate_python(args.editor_id)
    try:
        if args.action == "begin":
            async with AsyncSessionLocal() as db:
                print(json.dumps(await begin(db, args.editor_id)))
            return
        TypeAdapter(Key).validate_python(args.ticket)
        if args.action in ("skip", "fail"):
            result = "skipped" if args.action == "skip" else "failed"
            await finish(args, "collecting", result, 0)
            return
        if args.action == "screen":
            data = sys.stdin.buffer.read(512 * 1024 + 1)
            if len(data) > 512 * 1024:
                raise ValueError("线索超过 512 KiB")
            clues = TypeAdapter(list[Clue]).validate_json(data)
            async with AsyncSessionLocal() as db:
                print(json.dumps(await screen(db, args, clues)))
            return
        if not args.version or not args.issue:
            parser.error("请传入本次领取回执的 --version 和 --issue")
        batch = read_batch(sys.stdin.buffer.read(MAX_INPUT + 1), args.issue)
        for draft, _ in batch:
            check_entry(draft)
        await deliver(args, batch)
    finally:
        await engine.dispose()


if __name__ == "__main__":
    asyncio.run(main())
