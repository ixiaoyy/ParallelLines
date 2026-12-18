"""什么动静：阅览、投票与认领。私有结果按已验证的会话或访客凭据生成。"""

import re
from hashlib import sha256

from sqlalchemy import Integer, func, select
from sqlalchemy.exc import IntegrityError
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.exceptions import ConflictError, NotFoundError, PermissionDeniedError, ValidationError
from app.db.base import utcnow
from app.models.dongjing import DongjingItem as Item
from app.models.dongjing import DongjingReaction as Reaction
from app.models.dongjing import DongjingReader as Reader
from app.schemas.dongjing import DjChoice, DjFeed, DjIssue, DjItem, DjLink, DjReaction, DjState


def guest_digest(token: str) -> str:
    """凭据是浏览器独立生成的 256 位随机值，空值仅用于无状态阅读。"""
    if not token:
        return ""
    if not re.fullmatch("[0-9a-f]{64}", token):
        raise ValidationError("invalid_visitor", "无效的访客凭据")
    return sha256(token.encode("ascii")).hexdigest()


async def reader_for(
    db: AsyncSession, uid: str | None, digest: str, *, write: bool = False
) -> Reader | None:
    """读取时不建空主体。首次写入用唯一约束协调并发，再串行处理同一人的状态。"""
    if not uid and not digest:
        if write:
            raise ValidationError("visitor_needed", "请刷新页面后再操作")
        return None
    query = select(Reader).where(Reader.user_id == uid if uid else Reader.guest_digest == digest)
    reader = await db.scalar(query)
    if not write:
        return reader
    if not reader:
        try:
            async with db.begin_nested():
                reader = Reader(user_id=uid, guest_digest=None if uid else digest)
                db.add(reader)
                await db.flush()
        except IntegrityError:
            # 只接受相同身份并发创建，其他约束失败仍报错。
            reader = await db.scalar(query.with_for_update())
            if not reader:
                raise
    reader = await db.scalar(query.with_for_update().execution_options(populate_existing=True))
    if not reader or reader.claimed_by:
        raise ConflictError("retired_visitor", "该访客进度已认领，请刷新页面")
    return reader


def grant(reader: Reader, key: str, issue: int, trail: list | None = None) -> None:
    """保留首次获得的期号与触发记录，重复提交不重新授予。"""
    if key not in reader.badges:
        reader.badges = {**reader.badges, key: {"issue": issue, "trail": trail or []}}


async def award_score(db: AsyncSession, reader: Reader, item: Item) -> None:
    """锁定主体后仅用最近三条首评分判定，改分和迁移不触发。"""
    rows = (
        await db.execute(
            select(Reaction.item_id, Reaction.first_score, Item.issue)
            .join(Item, Item.id == Reaction.item_id)
            .where(Reaction.reader_id == reader.id, Reaction.first_score.is_not(None))
            .order_by(Reaction.first_at.desc(), Reaction.id.desc())
            .limit(3)
            .with_for_update(read=True)
        )
    ).all()
    trail = [{"id": i, "score": v} for i, v, _ in reversed(rows)]
    if len(rows) == 1:
        grant(reader, "pass", item.issue, trail)
    if len(rows) >= 2 and any(row.issue != item.issue for row in rows):
        grant(reader, "regular", item.issue, trail)
    if len(rows) < 3:
        return
    first = [v["score"] for v in trail]
    if (5, 1) in zip(first, first[1:], strict=False):
        key = "flip"
    elif max(first) <= 2:
        key = "strict"
    elif min(first) >= 4:
        key = "hype"
    elif first == [3, 3, 3]:
        key = "calm"
    else:
        key = "veteran"
    grant(reader, key, item.issue, trail)


async def react(db: AsyncSession, uid: str | None, digest: str, payload: DjReaction) -> None:
    """按内容当前发布状态记一行；揭晓之前不允许投票。"""
    reader = await reader_for(db, uid, digest, write=True)
    # 认领前不能对同一题给账号再记一个新票。
    if uid and digest and payload.action == "score":
        guest_vote = await db.scalar(
            select(Reaction.score)
            .join(Reader)
            .where(
                Reader.guest_digest == digest,
                Reader.claimed_by.is_(None),
                Reaction.item_id == payload.item_id,
            )
            .with_for_update()
        )
    else:
        guest_vote = None
    item = await db.scalar(
        select(Item)
        .where(Item.id == payload.item_id, Item.status == "published")
        .with_for_update(read=True)
    )
    if not item:
        raise NotFoundError()
    row = await db.scalar(
        select(Reaction)
        .where(Reaction.reader_id == reader.id, Reaction.item_id == item.id)
        .with_for_update()
    )
    if not row:
        row = Reaction(reader_id=reader.id, item_id=item.id)
        db.add(row)
    if payload.action == "favorite":
        row.favorite = payload.favorite
    elif payload.action == "reveal":
        row.revealed = True
    else:
        if guest_vote and not row.score:
            raise ConflictError("claim_needed", "此条已有本机评分，请先认领")
        if item.cut and not row.revealed:
            raise ConflictError("reveal_first", "请先揭晓")
        row.revealed = True
        row.score = payload.score
        if row.first_score is None:
            row.first_score = payload.score
            row.first_at = utcnow()
            await db.flush()
            await award_score(db, reader, item)
    await db.commit()


async def choose(db: AsyncSession, uid: str | None, digest: str, payload: DjChoice) -> None:
    """仅允许操作自己的已获称号，重复佩戴与拒绝均幂等。"""
    reader = await reader_for(db, uid, digest, write=True)
    if payload.badge not in reader.badges:
        raise PermissionDeniedError()
    if payload.action == "reject":
        grant(reader, "no", reader.badges[payload.badge]["issue"])
    elif payload.action == "remove":
        if reader.wearing == payload.badge:
            reader.wearing = ""
    else:
        reader.wearing = payload.badge
    await db.commit()


async def claim(db: AsyncSession, uid: str, digest: str) -> None:
    """显式认领：同题有账号分则保留；仅游客有票则完整迁入，访客凭据随后作废。"""
    if not digest:
        raise ValidationError()
    owner = await reader_for(db, uid, "", write=True)
    guest = await db.scalar(select(Reader).where(Reader.guest_digest == digest).with_for_update())
    if not guest:
        raise NotFoundError()
    if guest.claimed_by:
        if guest.claimed_by != uid:
            raise ConflictError("retired_visitor", "该记录已认领")
        return
    # 顺序锁主体，按原始题目一次读出双方状态；没有业务总量截断。
    rows = (
        await db.scalars(
            select(Reaction).where(Reaction.reader_id.in_([owner.id, guest.id])).with_for_update()
        )
    ).all()
    existing = {r.item_id: r for r in rows if r.reader_id == owner.id}
    for row in rows:
        if row.reader_id != guest.id:
            continue
        current = existing.get(row.item_id)
        if not current:
            row.reader_id = owner.id
            continue
        current.favorite = current.favorite or row.favorite
        current.revealed = current.revealed or row.revealed
        if current.score is None:
            current.score, current.first_score, current.first_at = (
                row.score,
                row.first_score,
                row.first_at,
            )
        await db.delete(row)
    owner.badges = {**guest.badges, **owner.badges}
    owner.wearing = owner.wearing or guest.wearing
    guest.claimed_by = uid
    guest.badges = {}
    guest.wearing = ""
    await db.commit()


async def claim_info(
    db: AsyncSession, guest: Reader, owner: Reader | None
) -> dict[str, int] | None:
    """只返回待确认数量，不在公共设备上提前展示未认领的详情。"""
    rows = (
        await db.execute(
            select(Reaction.item_id, Reaction.score, Reaction.favorite).where(
                Reaction.reader_id == guest.id
            )
        )
    ).all()
    if not rows and not guest.badges:
        return None
    conflicts = 0
    if owner:
        from sqlalchemy.orm import aliased

        other = aliased(Reaction)
        conflicts = await db.scalar(
            select(func.count())
            .select_from(Reaction)
            .join(other, other.item_id == Reaction.item_id)
            .where(
                Reaction.reader_id == guest.id,
                other.reader_id == owner.id,
                Reaction.score.is_not(None),
                other.score.is_not(None),
            )
        )
    return {
        "votes": sum(r.score is not None for r in rows),
        "favorites": sum(r.favorite for r in rows),
        "badges": len(guest.badges),
        "conflicts": conflicts,
    }


async def feed(db: AsyncSession, uid: str | None, digest: str, issue: int | None) -> DjFeed:
    """期刊按发布内容归组；只查询选中期，分布须已有本人有效票。"""
    guest = await reader_for(db, None, digest)
    retired = bool(guest and guest.claimed_by)
    owner = await reader_for(db, uid, "") if uid else (None if retired else guest)
    pending = await claim_info(db, guest, owner) if uid and guest and not retired else None
    rid = owner.id if owner else None
    issues = [
        DjIssue(
            issue=num,
            total=total,
            revealed=int(read or 0),
            rated=rated,
            average=round(float(avg), 1) if avg is not None else None,
        )
        for num, total, read, rated, avg in (
            await db.execute(
                select(
                    Item.issue,
                    func.count(Item.id),
                    func.sum(Reaction.revealed.cast(Integer)),
                    func.count(Reaction.score),
                    func.avg(Reaction.score),
                )
                .outerjoin(Reaction, (Reaction.item_id == Item.id) & (Reaction.reader_id == rid))
                .where(Item.status == "published")
                .group_by(Item.issue)
                .order_by(Item.issue.desc())
            )
        ).all()
    ]
    if issue is None and issues:
        issue = issues[0].issue
    entries = []
    states = {}
    if issue:
        # 不向未投票者返回汇总，也不下发编辑授权文字和存储键。
        rows = (
            await db.execute(
                select(Item, Reaction)
                .outerjoin(Reaction, (Reaction.item_id == Item.id) & (Reaction.reader_id == rid))
                .where(Item.status == "published", Item.issue == issue)
                .order_by(Item.position, Item.id)
            )
        ).all()
        for item, r in rows:
            entries.append(DjItem.model_validate(item))
            if r:
                states[item.id] = DjState(
                    revealed=r.revealed,
                    favorite=r.favorite,
                    score=r.score,
                    counts=[0] * 5 if r.score else None,
                )
        visible = (
            select(Item.id)
            .join(Reaction, Reaction.item_id == Item.id)
            .where(
                Item.issue == issue,
                Item.status == "published",
                Reaction.reader_id == rid,
                Reaction.score.is_not(None),
            )
        )
        if any(s.score for s in states.values()):
            for i, score, count in (
                await db.execute(
                    select(Reaction.item_id, Reaction.score, func.count())
                    .where(Reaction.item_id.in_(visible), Reaction.score.is_not(None))
                    .group_by(Reaction.item_id, Reaction.score)
                )
            ).all():
                states[i].counts[score - 1] = count
    return DjFeed(
        account_id=uid,
        issues=issues,
        issue=issue,
        items=entries,
        reactions=states,
        badges={k: v["issue"] for k, v in owner.badges.items()} if owner else {},
        trails={k: v["trail"] for k, v in owner.badges.items()} if owner else {},
        wearing=owner.wearing if owner else "",
        guest_retired=retired,
        claim=pending,
    )


async def favorites(db: AsyncSession, uid: str | None, digest: str) -> list[DjLink]:
    """跨期回看书签，隐藏或撤回内容立即从列表消失。"""
    reader = await reader_for(db, uid, digest)
    if not reader or reader.claimed_by:
        return []
    rows = await db.scalars(
        select(Item)
        .join(Reaction)
        .where(
            Item.status == "published", Reaction.reader_id == reader.id, Reaction.favorite.is_(True)
        )
        .order_by(Reaction.updated_at.desc(), Reaction.id.desc())
    )
    return [DjLink(id=r.id, issue=r.issue, title=r.title) for r in rows]
