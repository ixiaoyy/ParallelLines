"""按鉴权账号和已提交世界截面取对话依据；不推进时间、不写聊天。"""

from dataclasses import dataclass
from datetime import timedelta

from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.db.base import as_shanghai_datetime, utcnow
from app.models.afei import AfeiEvent, AfeiInteraction
from app.schemas.afei_chat import AfeiChatReply, AfeiChatRequest, AfeiChatSource, AfeiChatTopic
from app.services.afei import get_world, receipt
from app.services.afei_economy import CAT, JOBS
from app.services.afei_habits import describe_habits
from app.services.afei_memory import UserImpression, load_impression
from app.services.afei_voice import choose_topic, simulate_reply

# 试聊只翻手边几页；公开日记的正常分页不受这里的上限影响。
DIARY_WINDOW = 16
ACTIVITIES = {
    "idle": "发呆",
    "sleep": "睡觉",
    "rest": "休养",
    "eat": "吃饭",
    "work": "找工作",
    "study": "学习",
    "exercise": "运动",
    "play": "玩手机",
    "startup": "筹备面摊",
    "shift": "上班",
}


@dataclass(frozen=True, slots=True)
class ChatContext:
    """已结算世界与当前账号可见的单条依据；离开数据库会话后仍可使用。"""

    topic: AfeiChatTopic
    source: AfeiChatSource | None
    world_version: int
    cat_stage: int
    occupation: str
    action: str
    participation: str | None
    followup: bool
    impression: UserImpression | None = None
    habits_summary: str | None = None


def _event_source(entry: AfeiEvent) -> AfeiChatSource:
    """只暴露对应的公开日记，不返回内部事件键。"""
    return AfeiChatSource(
        kind="event", description=entry.content, occurred_at=entry.occurred_at, record_id=entry.id
    )


async def _diary_source(
    db: AsyncSession, version: int, topic: AfeiChatTopic
) -> AfeiChatSource | None:
    """在版本内按主键倒序取固定窗口，筛生活事件；今日与昨日按北京时间自然日判定。"""
    rows = await db.scalars(
        select(AfeiEvent)
        .where(AfeiEvent.id <= version)
        .order_by(AfeiEvent.id.desc())
        .limit(DIARY_WINDOW)
    )
    now = as_shanghai_datetime(utcnow()).date()
    day = now - timedelta(days=1) if topic == "yesterday" else now if topic == "today" else None
    candidates = [
        row
        for row in rows
        if row.event_type in {"life", "story", "money"}
        and (day is None or as_shanghai_datetime(row.occurred_at).date() == day)
    ]
    # 优先讲到账、收养等生活进展，才考虑睡觉这类例行动作。
    row = next((item for item in candidates if item.event_type != "life"), None)
    row = row or next(iter(candidates), None)
    return _event_source(row) if row is not None else None


async def load_context(db: AsyncSession, uid: str, body: AfeiChatRequest) -> ChatContext:
    """按登录账号和问题取已提交的依据；不推进生活、不保存任何对话。"""
    w = await get_world(db)
    topic, followup = choose_topic(body)
    source: AfeiChatSource | None = None
    action_type: str | None = None
    stage = w.story_state["cat_stage"]
    if topic in ("personal", "book"):
        # 归属由服务端登录账号决定；找不到该人的记录时不从公共日记猜是谁做的。
        query = select(AfeiInteraction).where(
            AfeiInteraction.user_id == uid, AfeiInteraction.id <= w.version
        )
        if topic == "book":
            query = query.where(AfeiInteraction.action_type == "book")
        own = await db.scalar(query.order_by(AfeiInteraction.id.desc()).limit(1))
        if own is not None:
            row = receipt(own)
            action_type = own.action_type
            source = AfeiChatSource(
                kind="participation",
                description=row.content,
                occurred_at=row.occurred_at,
                record_id=row.id,
            )
    elif topic in ("diary", "today", "yesterday"):
        source = await _diary_source(db, w.version, topic)
    elif topic == "cat":
        # 用现有一次性事件键找到当前收养阶段，不能把未发生的下一幕说成记忆。
        event = (
            await db.scalar(
                select(AfeiEvent).where(
                    AfeiEvent.event_key == f"cat:{stage}", AfeiEvent.id <= w.version
                )
            )
            if stage
            else None
        )
        if event is not None:
            source = _event_source(event)
        else:
            fact = CAT[stage - 1][1] if 0 < stage <= len(CAT) else "目前还没有小橘来过的记录。"
            source = AfeiChatSource(kind="world", description=fact, occurred_at=w.last_tick_at)
    elif topic == "wallet":
        amount, cents = divmod(w.balance, 100)
        source = AfeiChatSource(
            kind="world",
            description=f"阿废的虚拟存款：{amount}.{cents:02d} 元。",
            occurred_at=w.last_tick_at,
        )
    elif topic in ("job", "casual"):
        action = ACTIVITIES.get(w.current_action, "未记录")
        job = JOBS.get(w.occupation, ("未记录", 0))[0]
        source = AfeiChatSource(
            kind="world", description=f"职业：{job} · 活动：{action}", occurred_at=w.last_tick_at
        )

    impression = await load_impression(db, uid, w.version, utcnow())
    return ChatContext(
        topic=topic,
        source=source,
        world_version=w.version,
        cat_stage=stage,
        occupation=w.occupation,
        action=w.current_action,
        participation=action_type,
        followup=followup,
        impression=impression,
        habits_summary=describe_habits(w.growth_state),
    )


async def chat(db: AsyncSession, uid: str, body: AfeiChatRequest) -> AfeiChatReply:
    """用当前登录账号的依据生成原有模拟回答，不调用模型或保存对话。"""
    context = await load_context(db, uid, body)
    return simulation(context)


def simulation(context: ChatContext) -> AfeiChatReply:
    """降级时复用原世界截面，不重新查库。"""
    return simulate_reply(
        context.topic,
        context.source,
        cat_stage=context.cat_stage,
        occupation=context.occupation,
        action=context.action,
        participation=context.participation,
        followup=context.followup,
        impression=context.impression,
    )
