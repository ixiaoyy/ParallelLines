"""公共世界、按需推进、用户干预与两条时间线。"""

from datetime import datetime

from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.exceptions import AppError, ConflictError
from app.db.base import as_shanghai_datetime, as_utc_datetime, utcnow
from app.models.afei import AfeiEvent, AfeiInteraction, AfeiProgress, AfeiWorld
from app.schemas.afei import (
    AfeiAccount,
    AfeiEntry,
    AfeiMe,
    AfeiPage,
    AfeiRequest,
    AfeiResult,
    AfeiSnapshot,
    AfeiUpdate,
)
from app.services import afei_cache
from app.services.afei_economy import CAT, JOBS, RENT, day_number
from app.services.afei_habits import adjust_habit, reset_habit
from app.services.afei_life import ATTRS, STEP, WINDOW, advance, due_steps
from app.services.afei_props import force_set_prop, project_props
from app.services.afei_world_arc import project_arc

DAILY = 5
# 即时操作逐次递减；有有效期的建议由生命周期按决策时刻读取。
RULES = {
    "feed_noodles": (1, "给阿废送了泡面", {"satiety": [15, 9, 5], "health": [-2, -1, -1]}),
    "feed_fruit": (1, "给阿废洗了水果", {"satiety": [5, 3, 2], "health": [3, 2, 1]}),
    "encourage": (1, "给阿废打了气", {"mood": [5, 3, 2], "stress": [-3, -2, -1]}),
    "feast": (2, "请阿废吃了大餐", {"satiety": [30, 18, 10], "mood": [10, 6, 3]}),
    "play": (1, "邀请阿废一起玩", {}),
    "study": (1, "建议阿废学习", {}),
    "exercise": (1, "建议阿废运动", {}),
    "work": (1, "推荐了一份工作", {}),
    "sleep": (1, "劝阿废早点睡", {}),
    "book": (2, "送了一本书，鼓励阿废阅读", {}),
    "startup": (3, "鼓励阿废创业", {}),
    "shim_desk": (1, "拿旧杂志把晃动的桌脚垫稳了", {"mood": [3, 2, 1]}),
    "add_blanket": (1, "给小橘的纸箱铺了块旧毛毯", {"mood": [4, 2, 1]}),
    "tend_plant": (1, "给绿萝浇了水，挪到窗边晒太阳", {"mood": [2, 1, 1]}),
}

PROP_ACTIONS = {
    "shim_desk": ("desk", "shimmed"),
    "add_blanket": ("cat_box", "blanket"),
    "tend_plant": ("plant", "window"),
}


def account(w: AfeiWorld) -> AfeiAccount:
    """以已结算的生活日期展示账本，恢复期间不提前展示未来的工资或租金。"""
    g = w.growth_state
    day = day_number(w, w.last_tick_at)
    job, wage = JOBS[w.occupation]
    stage = w.story_state["cat_stage"]
    return AfeiAccount(
        job=job,
        wage=wage,
        interview=JOBS[g["offer"]][0] if g.get("offer") else None,
        shifts=g.get("shifts", 0),
        worked_minutes=5 * g.get("worked", 0) if g.get("work_day") == day else 0,
        paid_today=g.get("paid_day") == day,
        study_sessions=g.get("study", 0),
        startup_stage=g.get("plan", 0),
        income=g.get("income", 0),
        expense=g.get("expense", 0),
        rent=RENT,
        rent_in_days=max(0, g.get("next_rent", 8) - day),
        arrears=g.get("arrears", 0),
        cat_story=CAT[stage - 1][1] if stage else "今晚留意窗台。好像有谁在等我。",
    )


def snapshot(w: AfeiWorld, now: datetime) -> AfeiSnapshot:
    """仅投影可公开字段，日期跨北京时间零点即进入下一天。"""
    residence, contacts, chapters = project_arc(w)
    return AfeiSnapshot(
        version=w.version,
        server_time=now,
        age_days=(as_shanghai_datetime(now).date() - as_shanghai_datetime(w.born_at).date()).days
        + 1,
        attributes={key: getattr(w, key) for key in ATTRS},
        balance=w.balance,
        occupation=w.occupation,
        account=account(w),
        current_action=w.current_action,
        action_line=w.story_state.get("action_line", "住进来了。工作嘛……再想想。"),
        last_tick_at=w.last_tick_at,
        recovering=bool(w.story_state.get("recovering")),
        action_started_at=w.action_started_at,
        action_ends_at=w.action_ends_at,
        cat_stage=w.story_state["cat_stage"],
        latest_event_id=w.story_state.get("latest_event_id", w.version),
        room_props=project_props(w),
        residence=residence,
        contacts=contacts,
        chapters=chapters,
    )


async def get_world(db: AsyncSession, lock: bool = False) -> AfeiWorld:
    """禁止读请求自行重建缺失世界。写路径先锁世界，再读最新私人流水。"""
    world = await db.get(AfeiWorld, 1, with_for_update=lock, populate_existing=lock)
    if world is None:
        raise AppError("afei_missing", "阿废的房间尚未开放。", status_code=503)
    return world


async def update(db: AsyncSession, url: str, since: int | None) -> AfeiUpdate:
    """版本未变只返回校时数据，缓存中的出生天数按当前日期修正。"""
    world = await afei_cache.read(url)
    # 到达下一时间片即使缓存尚有余量也必须检查数据库；拿锁后再算一次差额。
    if (
        not world
        or (since is not None and since > world.version)
        or as_utc_datetime(world.last_tick_at) + STEP <= utcnow()
    ):
        w = await get_world(db)
        if due_steps(w, utcnow()) and not w.story_state.get("recovering"):
            w = await get_world(db, True)
            await advance(db, w, utcnow())
        world = snapshot(w, utcnow())
        await db.commit()
        await afei_cache.publish(url, world)
    now = utcnow()
    world.age_days += (
        as_shanghai_datetime(now).date() - as_shanghai_datetime(world.server_time).date()
    ).days
    world.server_time = now
    return AfeiUpdate(
        version=world.version, server_time=now, world=None if since == world.version else world
    )


async def handle_life_tick(db: AsyncSession, _payload: dict[str, object]) -> dict[str, object]:
    """维护队列按游标而非任务创建时间补算，和任务成功标记同事务提交。"""
    w = await get_world(db, True)
    now = utcnow()
    count = await advance(db, w, now, worker=True)
    return {"steps": count, "remaining": due_steps(w, now), "version": w.version}


def quota(p: AfeiProgress | None, now: datetime) -> AfeiMe:
    """纯读取不建档；新的一天只在成功干预时落库。"""
    today = as_shanghai_datetime(now).date()
    used = p.quota_used if p and p.quota_date == today else 0
    return AfeiMe(
        quota_date=today,
        remaining=DAILY - used,
        daily_limit=DAILY,
        active_days=p.active_days if p else 0,
        interaction_count=p.interaction_count if p else 0,
    )


def receipt(row: AfeiInteraction) -> AfeiEntry:
    """从不可变个人流水恢复原操作结果，重试不使用新规则重算。"""
    return AfeiEntry(
        id=row.id,
        action=row.action_type,
        content=row.effect["content"],
        effects=row.effect["changes"],
        occurred_at=row.created_at,
        cost=row.cost,
        expires_at=row.expires_at,
    )


async def history(
    db: AsyncSession, uid: str | None, before: int | None, limit: int, *, ledger: bool = False
) -> AfeiPage:
    """按版本倒序翻页。公共历史只查匿名事件，个人历史强制按当前账号过滤。"""
    if uid is None:
        query = select(AfeiEvent).order_by(AfeiEvent.id.desc())
        # 账本和日记共用事件游标，必须在分页前过滤，不能漏掉较早的收支。
        if ledger:
            query = query.where(AfeiEvent.event_type == "money")
        if before is not None:
            query = query.where(AfeiEvent.id < before)
        events = (await db.scalars(query.limit(limit + 1))).all()
        items = [
            AfeiEntry(
                id=e.id,
                action=e.event_code,
                content=e.content,
                effects=e.effects,
                occurred_at=e.occurred_at,
            )
            for e in events
        ]
    else:
        own = (
            select(AfeiInteraction)
            .where(AfeiInteraction.user_id == uid)
            .order_by(AfeiInteraction.id.desc())
        )
        if before is not None:
            own = own.where(AfeiInteraction.id < before)
        items = [receipt(i) for i in (await db.scalars(own.limit(limit + 1))).all()]
    return AfeiPage(
        items=items[:limit], next_cursor=items[limit - 1].id if len(items) > limit else None
    )


async def interact(db: AsyncSession, uid: str, req: AfeiRequest) -> AfeiResult:
    """同一事务串行结算；登录依赖已开始事务，异常由会话边界回滚。"""
    w = await get_world(db, True)
    # MySQL 登录查询可能已建立旧快照，锁内的防重、额度与近况都必须用当前读。
    previous = await db.scalar(
        select(AfeiInteraction)
        .where(AfeiInteraction.user_id == uid, AfeiInteraction.request_id == str(req.request_id))
        .with_for_update()
    )
    p = await db.get(AfeiProgress, uid, with_for_update=True)
    now = utcnow().replace(microsecond=0)
    me = quota(p, now)
    action = req.action_type
    if previous:
        if previous.action_type != action:
            raise ConflictError("afei_reused_id", "同一请求不能更换操作。")
        result = AfeiResult(world=snapshot(w, now), me=me, receipt=receipt(previous), replayed=True)
        await db.commit()
        return result

    # 时钟回拨时不把新干预写进已经结算过的时间；旧回执仍可安全重放。
    if now < as_utc_datetime(w.last_tick_at):
        raise ConflictError("afei_recovering", "房间时间正在校准，稍后再来，未扣点。")
    # 先结算过去的生活，避免新投喂影响历史。拒绝新请求时不丢弃已完成的补算。
    steps = await advance(db, w, now)
    if w.story_state.get("recovering"):
        await db.commit()
        raise ConflictError("afei_recovering", "正在补记生活，暂时不能干预，未扣点。")
    try:
        result = await _apply(db, w, p, me, uid, req, now)
    except ConflictError:
        if steps:
            await db.commit()
        raise
    await db.commit()
    return result


async def _apply(
    db: AsyncSession,
    w: AfeiWorld,
    p: AfeiProgress | None,
    me: AfeiMe,
    uid: str,
    req: AfeiRequest,
    now: datetime,
) -> AfeiResult:
    """在已追平的世界校验费用与效果；全部校验通过后才写互动和公共日记。"""
    action = req.action_type
    cost, label, rule = RULES[action]
    # 面摊已开张就不再收创业建议；旧请求仍在上游按原回执重放。
    if action == "startup" and w.occupation == "stall":
        raise ConflictError("afei_in_business", "面摊已经开张啦，干预值留给你。")
    if action in PROP_ACTIONS:
        props = project_props(w)
        if action == "shim_desk" and props["desk"].state != "wobbly":
            raise ConflictError("afei_prop_state", "桌子现在稳稳当当，不用再垫了。")
        if action == "add_blanket" and props["cat_box"].state not in ("box", "cozy"):
            raise ConflictError("afei_prop_state", "小橘的纸箱还没准备好或已经铺过毛毯了。")
        if action == "tend_plant" and props["plant"].state == "window":
            raise ConflictError("afei_prop_state", "绿萝已经在窗边晒太阳了，留点水下次浇。")
    if action == "work" and w.occupation != "unemployed":
        label = "建议阿废做些职业进修"
    if me.remaining < cost:
        raise ConflictError("afei_quota", "今天的干预值不够了。")
    if "satiety" in rule and w.satiety >= 90:
        raise ConflictError("afei_full", "吃饱了，给肚子放个假吧。")
    recent = (
        await db.scalars(
            select(AfeiInteraction.id)
            .where(
                AfeiInteraction.user_id == uid,
                AfeiInteraction.action_type == action,
                AfeiInteraction.created_at > now - WINDOW,
            )
            .limit(3)
            .with_for_update()
        )
    ).all()
    if not rule and recent:
        raise ConflictError("afei_pending", "这条建议还在有效期内。")
    if len(recent) >= 3:
        raise ConflictError("afei_repeat", "半小时内换种方式陪我吧。")

    changes = {}
    for key, steps in rule.items():
        old = getattr(w, key)
        new = max(0, min(100, old + steps[len(recent)]))
        if new != old:
            changes[key] = new - old
            setattr(w, key, new)
    if rule and not changes and action not in PROP_ACTIONS:
        raise ConflictError("afei_no_change", "现在不用这项帮助，干预值留给你。")

    if p is None:
        p = AfeiProgress(
            user_id=uid, first_interaction_at=now, active_days=0, interaction_count=0, affinity=0
        )
        db.add(p)
    if p.quota_date != me.quota_date:
        p.active_days += 1
    p.quota_date = me.quota_date
    p.quota_used = DAILY - me.remaining + cost
    p.interaction_count += 1
    p.last_interaction_at = p.updated_at = now
    w.version += 1
    growth = dict(w.growth_state)
    growth_dirty = False
    if action in PROP_ACTIONS:
        prop_key, next_state = PROP_ACTIONS[action]
        force_set_prop(growth, prop_key, next_state, event_id=w.version, at=now)
        growth_dirty = True
    if action == "feed_noodles":
        adjust_habit(growth, "noodle_fatigue", 6)
        growth_dirty = True
    elif action == "feast":
        reset_habit(growth, "noodle_fatigue")
        growth_dirty = True
    elif action == "book":
        adjust_habit(growth, "reader", 2)
        growth_dirty = True
    if growth_dirty:
        w.growth_state = growth
    w.story_state = {**w.story_state, "latest_event_id": w.version}
    w.updated_at = now
    # 一个成功请求分配一个版本；个人请求号不得进入公共事件。
    row = AfeiInteraction(
        id=w.version,
        user_id=uid,
        request_id=str(req.request_id),
        action_type=action,
        cost=cost,
        effect={"content": label, "changes": changes},
        expires_at=None if rule else now + WINDOW,
        world_version=w.version,
        created_at=now,
    )
    db.add(row)
    db.add(
        AfeiEvent(
            id=w.version,
            event_key=f"interaction:{w.version}",
            event_type="interaction",
            event_code=action,
            content="有人" + label,
            effects=changes,
            occurred_at=now,
            created_at=now,
        )
    )
    return AfeiResult(
        world=snapshot(w, now), me=quota(p, now), receipt=receipt(row), replayed=False
    )
