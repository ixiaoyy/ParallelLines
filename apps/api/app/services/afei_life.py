"""阿废的五分钟生活时钟。调用方必须先锁世界，并将游标、属性和日记一起提交。"""

from datetime import datetime, timedelta
from random import Random

from sqlalchemy import func, select
from sqlalchemy.ext.asyncio import AsyncSession

from app.db.base import as_shanghai_datetime, as_utc_datetime
from app.models.afei import AfeiEvent, AfeiInteraction, AfeiWorld
from app.services.afei_economy import (
    CAT,
    JOBS,
    RENT,
    STARTUP_BUFFER,
    STARTUP_COST,
    Economy,
)
from app.services.afei_habits import apply_habit_weights

STEP = timedelta(minutes=5)
REQUEST_STEPS = 12
WORKER_STEPS = 288
WINDOW = timedelta(minutes=30)
ATTRS = ("health", "satiety", "mood", "energy", "stress")

# 无人投喂时也可自理；食材费用由账本结算，不足时使用存粮。
LINES = {
    "sleep": (
        "五分钟。就再睡五分钟。",
        "今天的梦还差个结尾。",
        "被窝的引力今天特别大。",
        "关灯，把自己调成静音模式。",
    ),
    "eat": (
        "吃饱了，脑子才有力气转。",
        "今天的主厨有点水平。",
        "热乎一口下肚，烦恼先退半步。",
        "先填饱肚子，人生大事吃完再说。",
    ),
    "shift": ("认真上班中。",),
    "rest": (
        "今天的任务是把自己养好。",
        "我决定给身体放个假。",
        "先充一会儿电，不急着当永动机。",
        "靠在床边慢慢缓口气。",
    ),
    "work": (
        "打开招聘网站，先看看午休多久。",
        "简历里的特长，写省电行不行？",
        "海投三份简历，顺便练习微笑。",
        "刷刷岗位信息，找个离家近的。",
    ),
    "study": (
        "从今天开始读书。先从目录开始。",
        "这次真的翻到第二页了。",
        "记了两行笔记，感觉知识进脑子了。",
        "对着例题敲了一遍，居然没报错。",
    ),
    "exercise": (
        "再来一个，我说的是深呼吸。",
        "地毯当瑜伽垫，省了一笔。",
        "拉伸一下肩膀，咔哒响了一声。",
        "原地慢跑五分钟，假装在公园。",
    ),
    "play": (
        "就玩一局。局有多长另说。",
        "手指也需要运动。",
        "刷会儿短视频，给大脑做个按摩。",
        "开一盘小游戏，赢了就去学习。",
    ),
    "startup": (
        "我想开一家专卖周末的店。",
        "先给公司起个不用早起的名字。",
        "算了算面汤配方，感觉离老板又近一步。",
        "在本子上画了张小摊平面图。",
    ),
    "idle": (
        "刚刚那个想法，跑哪儿去了？",
        "窗外那朵云比我还闲。",
        "盯着天花板数格子，数到七就忘了。",
        "什么都不做，也算一种节能环保。",
    ),
}

SHIFT_LINES = {
    "flyer": (
        "发传单开工。先把今天的饭钱挣了。",
        "揣上一叠传单出门，争取今天全发完。",
        "站到街口当人形路标，顺便晒晒太阳。",
    ),
    "milk_tea": (
        "奶茶店打卡上班，今天记得少冰半糖。",
        "系好围裙进后厨，珍珠已经煮香了。",
        "奶茶店开工。希望今天封口机别闹脾气。",
    ),
    "store": (
        "便利店夜班打卡，关东煮先热上。",
        "换上制服理货架，夜里清净刚好挣钱。",
        "便利店夜班开工。今晚我替整条街守夜。",
    ),
    "developer": (
        "打开编辑器上班，先看看今天谁留的锅。",
        "程序员开工。祈祷测试环境平安无事。",
        "泡杯热水坐到工位前，准备和代码和平谈判。",
    ),
    "stall": (
        "阿废面摊支棱起来了！热汤先滚上。",
        "摆好桌椅出摊，今天争取多卖几碗。",
        "系上围裙开火下锅，面香飘出半条街。",
    ),
}

INTERVIEW_LINES = (
    "正在面试：{job}。这回没穿拖鞋。",
    "去面试{job}了。深呼吸，别把赖床说成特长。",
    "参加{job}面试中，顺手把简历又捋了一遍。",
)

CAT_LINES = {
    "idle": (
        "小橘在窗台打盹，我在屋里陪它发呆。",
        "和小橘大眼瞪小眼，它先眨眼了，我赢。",
    ),
    "sleep": (
        "小橘蜷在床尾当暖脚宝，安心睡觉。",
        "听着小橘的呼噜声，眼皮立刻就沉了。",
    ),
    "rest": (
        "摸着小橘慢慢缓神，感觉压力掉了一截。",
        "和小橘一起窝在屋里充电。",
    ),
}


VOTE_LABELS = {
    "play": "放松玩会儿",
    "study": "学习",
    "exercise": "运动",
    "work": "找工作",
    "sleep": "早点睡",
    "startup": "筹备创业",
}

ACTION_SHORT = {
    "sleep": "睡一觉",
    "eat": "吃口饭",
    "rest": "缓口气",
    "play": "玩会儿手机",
    "idle": "发会儿呆",
    "study": "翻翻书",
    "exercise": "活动一下",
    "work": "看看招聘",
    "startup": "琢磨面摊",
    "shift": "去上班",
}

FOLLOWED_PREFIXES = (
    "听劝一次。",
    "行吧行吧，看在大家催的份上。",
)

DECISION_LOG_LIMIT = 24


def _attribute_decision(
    w: AfeiWorld,
    action: str,
    priority: str | None,
    votes: dict[str, int],
    rng: Random,
) -> tuple[str | None, str | None, str]:
    """根据真实投票与生存打断计算决策归因，绝不把无投票的巧合算作听劝或反骨。"""
    if not votes:
        return None, None, ""
    top_vote = max(sorted(votes), key=lambda k: votes[k])
    vote_label = VOTE_LABELS.get(top_vote, top_vote)
    act_short = ACTION_SHORT.get(action, action)
    followed = bool(votes.get(action)) or (
        action == "study" and w.occupation != "unemployed" and bool(votes.get("work"))
    )
    if priority and not followed:
        if priority == "eat":
            reason = "但肚子先造反了"
        elif w.stress > 90:
            reason = "但压力实在顶不住了"
        elif priority == "rest":
            reason = "但身体先亮红灯了"
        else:
            reason = "但眼皮实在撑不住了"
        return "interrupted", top_vote, f"知道大家劝我{vote_label}，{reason}，先{act_short}再说。"
    if followed:
        return "followed", top_vote, rng.choice(FOLLOWED_PREFIXES)
    resisted_pool = (
        f"那么多人劝我{vote_label}，压力有点大，先{act_short}压压惊。",
        f"看到大家都在催我{vote_label}了，可今天实在提不起劲，先{act_short}。",
    )
    return "resisted", top_vote, rng.choice(resisted_pool)


def due_steps(w: AfeiWorld, now: datetime) -> int:
    """只推进完整时间片，保留不足五分钟的尾差，时钟回拨不倒算。"""
    return max(0, (now - as_utc_datetime(w.last_tick_at)) // STEP)


def _pick_line(pool: tuple[str, ...], last_line: str | None, rng: Random) -> str:
    """同一活动再次出现时，优先换掉上一次的台词。"""
    choices = [line for line in pool if line != last_line]
    return rng.choice(choices or pool)


def _metabolism(w: AfeiWorld, at: datetime) -> None:
    """结算刚结束的五分钟，先消耗再检查生存底线，各属性限制在 0～100。"""
    action = w.current_action
    minute = at.minute
    if action == "eat":
        w.satiety += 12
        w.mood += 1
    elif minute % 10 < 5:
        w.satiety -= 1
    if action in ("sleep", "rest"):
        w.energy += 3
        w.stress -= 2
        if minute % 15 < 5 or action == "rest":
            w.health += 1
    elif action == "exercise":
        w.health += 1
        w.energy -= 2
        w.satiety -= 1
    elif action in ("study", "work", "startup", "shift"):
        w.energy -= 1
        w.stress += 1
    elif action == "play":
        w.mood += 1
        w.stress -= 2
        w.energy -= 1
    elif minute % 15 < 5:
        w.energy -= 1
        w.stress -= 1
    if w.satiety < 20 or w.stress > 70 or w.energy < 15:
        w.mood -= 1
    elif minute % 30 < 5:
        w.mood += (w.mood < 65) - (w.mood > 65)
    for key in ATTRS:
        setattr(w, key, min(100, max(0, getattr(w, key))))


def _priority(w: AfeiWorld) -> str | None:
    """饥饿、健康、体力与压力可打断普通行为；不让建议挤掉基本生存。"""
    if w.satiety < 15:
        return "eat"
    if w.health < 20 or w.stress > 90:
        return "rest"
    if w.energy < 10:
        return "sleep"
    return None


async def _votes(db: AsyncSession, at: datetime) -> dict[str, int]:
    """按历史决策时刻取仍有效的建议。只返回各类计数，避免把用户列表装入内存。"""
    # 登录或领取任务时可能已读过旧快照，锁定读与世界锁使用相同的提交边界。
    action = AfeiInteraction.action_type
    rows = await db.execute(
        select(action, func.count())
        .where(
            AfeiInteraction.expires_at > at,
            AfeiInteraction.expires_at <= at + WINDOW,
            AfeiInteraction.created_at <= at,
        )
        .group_by(action)
        .with_for_update()
    )
    votes = {key: count for key, count in rows}
    votes["study"] = votes.get("study", 0) + votes.pop("book", 0)
    return votes


def _choose(w: AfeiWorld, at: datetime, votes: dict[str, int], rng: Random) -> str:
    """按北京时间的作息、近期行为和建议抽选；少量建议影响更大，总加权受限。"""
    local = as_shanghai_datetime(at)
    hour = local.hour
    weekend = local.weekday() >= 5
    weights: dict[str, float] = {
        "idle": 14,
        "play": 15,
        "study": 10,
        "work": 6,
        "exercise": 6,
        "startup": 2,
        "sleep": 2,
    }
    if hour < 7 or hour >= 23:
        weights = {"sleep": 150, "idle": 4, "play": 3}
    elif hour in (7, 8, 12, 13, 18, 19):
        weights["exercise"] += 12
        weights["sleep"] += 20 if hour in (12, 13) else (12 if weekend and hour == 8 else 4)
        if weekend and hour in (8, 9):
            weights["play"] += 8
    elif 9 <= hour < 18:
        if w.occupation == "unemployed":
            weights["work"] += 34 if not weekend else 6
            weights["study"] += 10
        else:
            weights["study"] += 10 if not weekend else 4
            weights["play"] += 8
            weights["exercise"] += 6
            weights["idle"] += 6
    else:
        weights["play"] += 20
        weights["sleep"] += 18 if hour == 22 else 0
    if w.satiety < 65 and hour in (7, 8, 12, 13, 18, 19):
        weights["eat"] = 60
    if w.energy < 35:
        weights["sleep"] += 45
    if w.stress > 60 or w.mood < 40:
        weights["play"] += 30
    if w.occupation == "unemployed" and w.balance < 2500 and 8 <= hour < 20:
        weights["work"] += 45
    if 8 <= hour < 21 and w.occupation != "stall":
        plan = w.growth_state.get("plan", 0)
        can_launch = w.balance >= RENT + STARTUP_COST + STARTUP_BUFFER and not w.growth_state.get(
            "arrears"
        )
        if (plan >= 2 and not can_launch) or w.occupation == "developer":
            weights["startup"] = 0.5
        elif w.occupation in ("milk_tea", "store"):
            weights["startup"] = 2 if plan else 1
        else:
            weights["startup"] += 3 if plan else 1
    if w.current_action in weights and w.current_action != "sleep":
        weights[w.current_action] //= 3
    apply_habit_weights(weights, w.growth_state, hour)

    # 单人也有显著影响；拥挤时按占比分配，最多增加 45 权重。
    total = sum(votes.values())
    if total:
        for name, count in votes.items():
            if count:
                weights[name] = weights.get(name, 0) + min(45, 20 + 5 * total) * count / total
    return rng.choices(list(weights), weights=list(weights.values()))[0]


async def _decide(
    db: AsyncSession,
    w: AfeiWorld,
    at: datetime,
    now: datetime,
    economy: Economy,
    *,
    check_votes: bool,
) -> None:
    """到期才重新决策；随机种子只取出生与历史时刻，重试或分批不改变结果。"""
    priority = _priority(w)
    if w.action_ends_at and at < as_utc_datetime(w.action_ends_at):
        if not priority or priority == w.current_action:
            return
    rng = Random(f"{int(as_utc_datetime(w.born_at).timestamp())}:{int(at.timestamp())}")
    votes = await _votes(db, at) if check_votes else {}
    action = priority or economy.activity(_choose(w, at, votes, rng))
    minutes = 15 if action == "eat" else rng.choice((15, 20, 25))
    local = as_shanghai_datetime(at)
    if action == "sleep" and (local.hour >= 23 or local.hour < 7):
        minutes = 60
    if action == "shift":
        minutes = 60
    w.action_ends_at = at + timedelta(minutes=minutes)
    # 同一动作续期保留实际开始时间；夜间连续睡眠不刷屏。
    if action == w.current_action and action != "work" and w.story_state.get("action_line"):
        return
    economy.started(action)
    w.current_action = action
    w.action_started_at = at
    # 比较上次同类活动的原台词，避免间隔着其他动作或加上「听劝」就重复。
    activity_lines = w.story_state.get("activity_lines", {})
    last_line = activity_lines.get(action)
    if action == "shift":
        fallback = (f"{JOBS[w.occupation][0]}开工。先把今天的饭钱挣了。",)
        pool = SHIFT_LINES.get(w.occupation) or fallback
        line = _pick_line(pool, last_line, rng)
    elif action == "work" and w.growth_state.get("offer"):
        job_name = JOBS[w.growth_state["offer"]][0]
        pool = tuple(template.format(job=job_name) for template in INTERVIEW_LINES)
        line = _pick_line(pool, last_line, rng)
    elif (
        w.story_state.get("cat_stage", 0) >= len(CAT)
        and action in CAT_LINES
        and rng.randrange(4) == 0
    ):
        line = _pick_line(CAT_LINES[action], last_line, rng)
    else:
        line = _pick_line(LINES[action], last_line, rng)
    activity_lines = {**activity_lines, action: line}
    outcome, top_vote, prefix = _attribute_decision(w, action, priority, votes, rng)
    if prefix:
        line = prefix + line
    # 同一时间片可能先发薪或扣费，动作日记独立占用一个版本。
    w.version += 1
    decision_log = list(w.story_state.get("decision_log", []))
    if outcome is not None:
        decision_log.append(
            {
                "event_id": w.version,
                "action": action,
                "outcome": outcome,
                "top_vote": top_vote,
                "votes": sorted(votes.keys()),
                "occurred_at": as_utc_datetime(at).isoformat(),
            }
        )
        decision_log = decision_log[-DECISION_LOG_LIMIT:]
    w.story_state = {
        **w.story_state,
        "action_line": line,
        "activity_lines": activity_lines,
        "latest_event_id": w.version,
        "decision_log": decision_log,
    }
    db.add(
        AfeiEvent(
            id=w.version,
            event_key=f"life:{int(at.timestamp())}",
            event_type="life",
            event_code=f"life:{action}",
            content=line,
            effects={},
            occurred_at=at,
            created_at=now,
        )
    )


async def advance(db: AsyncSession, w: AfeiWorld, now: datetime, *, worker: bool = False) -> int:
    """锁内推进，返回处理的片数。长积压仅首个访问补一小时，其余交给后台。"""
    due = due_steps(w, now)
    if not due:
        if worker and now >= as_utc_datetime(w.last_tick_at) and w.story_state.get("recovering"):
            w.story_state = {**w.story_state, "recovering": False}
            # 没产生新日记也要推进版本，否则轮询会一直保留旧的暂停干预状态。
            w.version += 1
            w.updated_at = now
        return 0
    if not worker and w.story_state.get("recovering"):
        return 0
    count = min(due, WORKER_STEPS if worker else REQUEST_STEPS)
    # 长时间无人访问时只查一次到期索引，不为每次自主选择空查一次建议。
    start = as_utc_datetime(w.last_tick_at)
    until = start + count * STEP + WINDOW
    if count > 6:
        latest = await db.scalar(
            select(AfeiInteraction.expires_at)
            .where(AfeiInteraction.expires_at > start, AfeiInteraction.expires_at <= until)
            .order_by(AfeiInteraction.expires_at.desc())
            .limit(1)
            .with_for_update()
        )
        until = as_utc_datetime(latest) if latest else start
    # 查询只读建议；不要因每次决策在事务内反复刷写世界和日记。
    with db.no_autoflush:
        for _ in range(count):
            at = as_utc_datetime(w.last_tick_at) + STEP
            _metabolism(w, at)
            w.version += 1
            economy = Economy(db, w, at, now)
            economy.settle()
            await _decide(db, w, at, now, economy, check_votes=at < until)
            w.last_tick_at = at
    w.story_state = {**w.story_state, "recovering": due > count}
    w.updated_at = now
    return count
