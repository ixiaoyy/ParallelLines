"""按期追加已复核的原图，从标准输入读 JSON 数组，默认只预览。

在 API 环境运行 python -m scripts.publish_dongjing --issue 1 --editor-id ID
--anchors 1 2 < batch.json；核对预览后原命令加 --run。数组元素为
{"draft": <DjDraft 各字段>, "image_base64": <原图的 Base64>}，不读取任意路径或外链。
仅供管理员在受信运维环境串行执行；同一期不要同时在后台编排。
失败从后台核对已打印的编号，遗留草稿手动复核，不自动接管或覆盖。
"""

import argparse
import asyncio
import base64
import sys
from io import BytesIO

from fastapi import UploadFile
from pydantic import BaseModel, ConfigDict, Field, TypeAdapter
from sqlalchemy import or_, select
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.config import get_settings
from app.db.session import AsyncSessionLocal, engine
from app.models.dongjing import DongjingItem
from app.models.user import User
from app.schemas.dongjing import DjDraft, DjPublish, Key
from app.schemas.wish_tree import MAX_WISH_PHOTO_BYTES
from app.services import dongjing_editor
from app.services.wish_tree_photos import encode_wish_photo

MAX_INPUT = 48 * 1024 * 1024
MAX_ENTRIES = 50


class Material(BaseModel):
    model_config = ConfigDict(extra="forbid", hide_input_in_errors=True)
    draft: DjDraft
    image_base64: str = Field(max_length=((MAX_WISH_PHOTO_BYTES + 2) // 3) * 4)


def read_batch(data: bytes, issue: int) -> list[tuple[DjDraft, bytes]]:
    """写入前整批验证期号、顺序、公开依据和真实图片，拒绝投稿或已有稿件。"""
    if len(data) > MAX_INPUT:
        raise ValueError("单批 JSON 超过 48 MiB，请拆批")
    entries = TypeAdapter(list[Material]).validate_json(data)
    if not 1 <= len(entries) <= MAX_ENTRIES:
        raise ValueError("单批需包含 1 至 50 条")
    sources: set[str] = set()
    positions: set[int] = set()
    batch = []
    for entry in entries:
        draft = entry.draft
        if draft.issue != issue or draft.submission_id or draft.version:
            raise ValueError(f"位置 {draft.position} 不是指定期的新稿")
        if not draft.permission or not draft.redacted:
            raise ValueError(f"位置 {draft.position} 缺少复核信息")
        if draft.source in sources or draft.position in positions:
            raise ValueError(f"位置 {draft.position} 来源或排序重复")
        sources.add(draft.source)
        positions.add(draft.position)
        image = base64.b64decode(entry.image_base64, validate=True)
        encode_wish_photo(image)
        batch.append((draft, image))
    return sorted(batch, key=lambda item: item[0].position)


async def editor_for_issue(db: AsyncSession, args: argparse.Namespace) -> User:
    """确认指定账号仍有效，所有参照记录必须属于该管理员并在同一期公开。"""
    user = await db.get(User, args.editor_id, populate_existing=True)
    if not user or user.status != "active":
        raise ValueError("指定管理员不可用")
    dongjing_editor.require_editor(user)
    anchors = set(args.anchors)
    ids = await db.scalars(
        select(DongjingItem.id).where(
            DongjingItem.id.in_(anchors),
            DongjingItem.issue == args.issue,
            DongjingItem.editor_id == user.id,
            DongjingItem.status == "published",
        )
    )
    if set(ids) != anchors:
        raise ValueError("参照记录的期号、状态或编辑不匹配")
    return user


async def existing(db: AsyncSession, draft: DjDraft) -> bool:
    """同来源不重复发；已有草稿、撤回、下架或位置冲突均保留原状。"""
    rows = await db.execute(
        select(DongjingItem.id, DongjingItem.status, DongjingItem.source).where(
            or_(
                DongjingItem.source == draft.source,
                (DongjingItem.issue == draft.issue) & (DongjingItem.position == draft.position),
            )
        ).limit(2)
    )
    matches = rows.all()
    for row in matches:
        reason = "来源已存在" if row.source == draft.source else "位置已占用"
        print(f"跳过 {draft.position} {reason} #{row.id} {row.status}", flush=True)
    return bool(matches)


async def save_verified(
    db: AsyncSession, user: User, draft: DjDraft, image: bytes
) -> tuple[str, DjPublish]:
    """保存原图并回读版本，返回本次新稿的编号和发布参数；不主动更改可见性。"""
    settings = get_settings()
    with BytesIO(image) as stream:
        item_id = await dongjing_editor.draft(
            db, user, settings, draft, UploadFile(file=stream), None
        )
    print(f"已保存 {draft.position} #{item_id} {draft.title}", flush=True)
    row = await db.get(DongjingItem, item_id, populate_existing=True)
    fields = draft.model_dump(exclude={"version", "submission_id"})
    if not row or row.status != "draft" or row.editor_id != user.id or any(
        getattr(row, key) != value for key, value in fields.items()
    ):
        raise RuntimeError(f"草稿 #{item_id} 已变化，停止发布")
    # 核对存储回读与审核过的原图转换结果一致，不按标题猜测附件。
    stored = await dongjing_editor.media(db, settings, item_id, editor=user)
    if stored != encode_wish_photo(image):
        raise RuntimeError(f"草稿 #{item_id} 图片不符，停止发布")
    return item_id, DjPublish(status="published", version=row.updated_at)


async def publish_saved(db: AsyncSession, user: User, item_id: str, action: DjPublish) -> None:
    """按已校验的版本发布，并回读实际状态。"""
    await dongjing_editor.publish(db, user, item_id, action)
    row = await db.get(DongjingItem, item_id, populate_existing=True)
    if not row or row.status != "published":
        raise RuntimeError(f"#{item_id} 未公开")
    print(f"已发布 {row.position} #{item_id} {row.title}", flush=True)


async def main() -> None:
    """按清单顺序执行；不并发、不自动重试，任一写入异常即停止。"""
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--editor-id", type=str, required=True)
    parser.add_argument("--issue", type=int, required=True)
    parser.add_argument("--anchors", type=str, nargs="+", required=True)
    parser.add_argument("--run", action="store_true")
    args = parser.parse_args()
    TypeAdapter(list[Key]).validate_python([args.editor_id, *args.anchors])
    batch = read_batch(sys.stdin.buffer.read(MAX_INPUT + 1), args.issue)
    try:
        for draft, image in batch:
            # 每条重新读取管理员与占位情况，避免长事务，保留此前已成功的条目。
            async with AsyncSessionLocal() as db:
                user = await editor_for_issue(db, args)
                if await existing(db, draft):
                    continue
                if args.run:
                    item_id, action = await save_verified(db, user, draft, image)
                    await publish_saved(db, user, item_id, action)
                else:
                    print(f"拟发布 第{draft.issue}期 {draft.position} {draft.title} {draft.cut}%")
    finally:
        await engine.dispose()


if __name__ == "__main__":
    asyncio.run(main())
