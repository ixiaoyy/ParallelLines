"""公共世界的职业、账本和连续剧情。只在持有世界行锁的五分钟模拟中调用。"""

from datetime import datetime
from random import Random

from sqlalchemy.ext.asyncio import AsyncSession

from app.db.base import as_shanghai_datetime, as_utc_datetime
from app.models.afei import AfeiEvent, AfeiWorld
from app.services.afei_habits import adjust_habit, habit_value, observe_sleep_rhythm, reset_habit
from app.services.afei_props import force_set_prop, project_props, sync_props
from app.services.afei_stories import (
    CAT_DAILY,
    DAILY,
    FINANCE,
    HEALTH,
    ODD,
    ON_SHIFT,
    SOCIAL,
    Incident,
)
from app.services.afei_world_arc import settle_world_arc

# 固定职业按完整班次计薪，小摊另算当天净收益。
JOBS = {
    "unemployed": ("待业", 0),
    "flyer": ("发传单", 2500),
    "milk_tea": ("奶茶店员工", 4500),
    "store": ("便利店夜班", 6000),
    "developer": ("程序员", 9500),
    "stall": ("面摊老板", 0),
}
RENT = 7000
REPAY_BUFFER = 1500
STARTUP_COST = 3000
STARTUP_BUFFER = 1000
SPEND_BUFFER = 1000
CAT_FOOD_COST = 500
CAT_FOOD_INTERVAL = 2
DAILY_INCIDENT_CAP = 3
CAT = (
    (1, "窗外有双橘色的耳朵。假装没看见。"),
    (2, "把火腿肠掰成两半，给窗台留了大的一半。"),
    (3, "给小橘铺了个纸箱。没打算养，真的。"),
    (5, "给小橘买了第一袋猫粮。它把收据叼走了。"),
    (7, "小橘自己进来的。从今天起，我们有室友了。"),
)


def day_number(w: AfeiWorld, at: datetime) -> int:
    """从首次经济模拟所在北京自然日起算，旧世界不追收启用前的房租。"""
    return (
        as_shanghai_datetime(at).date().toordinal()
        - w.growth_state.get("epoch", as_shanghai_datetime(w.last_tick_at).date().toordinal())
        + 1
    )


class Economy:
    """单时间片的结算上下文，保存到原有成长和剧情字段，不自行提交事务。"""

    def __init__(self, db: AsyncSession, w: AfeiWorld, at: datetime, now: datetime):
        self.db, self.w, self.at, self.now = db, w, at, now
        self.local = as_shanghai_datetime(at)
        self.day = day_number(w, at)
        self.hour = self.local.hour
        self.rng = Random(
            f"economy:{int(as_utc_datetime(w.born_at).timestamp())}:{int(at.timestamp())}"
        )
        self.g = dict(w.growth_state)
        self.g.setdefault("epoch", as_shanghai_datetime(w.last_tick_at).date().toordinal())
        self.g.setdefault("next_rent", 8)

    def record(
        self,
        code: str,
        line: str,
        cash: int = 0,
        *,
        key: str | None = None,
        stat: str = "",
        delta: int = 0,
    ) -> None:
        """用实际变动写日记和账本；同一片可有多笔，按世界版本为每笔分配独立序号。"""
        w = self.w
        effects = {}
        if cash:
            if w.balance + cash < 0:
                raise ValueError("阿废余额不足")
            w.balance += cash
            field = "income" if cash > 0 else "expense"
            self.g[field] = self.g.get(field, 0) + abs(cash)
            effects["balance"] = cash
        if stat:
            old = getattr(w, stat)
            value = max(0, min(100, old + delta))
            setattr(w, stat, value)
            if value != old:
                effects[stat] = value - old
        w.version += 1
        w.story_state = {**w.story_state, "latest_event_id": w.version}
        self.db.add(
            AfeiEvent(
                id=w.version,
                event_key=key or f"story:{code}:{int(self.at.timestamp())}",
                event_type="money" if cash else "story",
                event_code=code,
                content=line,
                effects=effects,
                occurred_at=self.at,
                created_at=self.now,
            )
        )
        sync_props(w, self.g, event_id=w.version, event_code=code, at=self.at)

    def _rent(self) -> None:
        """每七天开启新账期；付不足记欠租，有收入后优先补缴，留足生活缓冲。"""
        g = self.g
        if self.day >= g["next_rent"]:
            g.update(income=0, expense=0, next_rent=g["next_rent"] + 7)
            paid = min(RENT, self.w.balance)
            g["arrears"] = g.get("arrears", 0) + RENT - paid
            self.record(
                "rent",
                "房租交齐了。又能躺一周。" if paid == RENT else "房东同意缓交剩余房租。",
                -paid,
                key=f"rent:{self.day}",
            )
        elif g.get("arrears", 0) and self.w.balance > REPAY_BUFFER:
            paid = min(g["arrears"], self.w.balance - REPAY_BUFFER)
            # 避免小额碎笔反复刷屏；凑够五元或一次结清时再补缴。
            if paid >= 500 or paid == g["arrears"]:
                g["arrears"] -= paid
                self.record("repay", "给房东补交欠租。", -paid)

    def _cat(self) -> None:
        """每天傍晚推进剧情；收养后每两日添购一次猫粮，买不起时保留阶段或由邻居救急。"""
        stage = self.w.story_state["cat_stage"]
        if self.hour < 18 or self.w.current_action == "sleep":
            return
        last_cat_day = self.g.get("cat_day", 0)
        if stage < len(CAT) and self.day >= CAT[stage][0]:
            if last_cat_day == self.day:
                return
            cost = CAT_FOOD_COST if stage == 3 else 0
            self.g["cat_day"] = self.day
            if self.w.balance < cost:
                self.record("cat_wait", "猫粮钱还差一点。明天得去找个活儿。")
                return
            self.w.story_state = {**self.w.story_state, "cat_stage": stage + 1}
            self.record(
                f"cat_{stage + 1}",
                CAT[stage][1],
                -cost,
                key=f"cat:{stage + 1}",
                stat="mood",
                delta=5,
            )
        elif stage == len(CAT) and self.day - last_cat_day >= CAT_FOOD_INTERVAL:
            self.g["cat_day"] = self.day
            if self.w.balance >= CAT_FOOD_COST:
                self.record(
                    "cat_food",
                    "给小橘添了袋新猫粮。它先检查了袋子。",
                    -CAT_FOOD_COST,
                    key=f"cat_food:{self.day}",
                )
            else:
                self.record("cat_share", "邻居送来一勺猫粮，小橘记着这份情。")

    def _incident(self, pool: tuple[Incident, ...], *, cooldown: int = 7) -> bool:
        """优先抽取从未见过或最久未见的插曲，消费不能挪用房租和应急缓冲。"""
        g, w = self.g, self.w
        seen = g.get("seen", {})
        candidates = [
            i
            for i in pool
            if (i.code not in seen or (not i.once and self.day - seen[i.code] >= cooldown))
            and (
                i.cash >= 0 or (not g.get("arrears") and w.balance + i.cash >= RENT + SPEND_BUFFER)
            )
        ]
        if not candidates:
            return False
        unseen = [i for i in candidates if i.code not in seen]
        if unseen:
            pick_pool = unseen
        else:
            candidates.sort(key=lambda i: seen[i.code])
            pick_pool = candidates[: max(1, (len(candidates) + 1) // 2)]
        item = self.rng.choice(pick_pool)
        g["seen"] = {**seen, item.code: self.day}
        self.record(
            item.code,
            item.line,
            item.cash,
            stat=item.stat,
            delta=item.delta,
            key=f"once:{item.code}" if item.once else None,
        )
        return True

    def _pay(self) -> None:
        """每天只结算一次完成的班次；先按原岗位入账，再判定晋升、停业或裁员。"""
        w, g = self.w, self.g
        job = w.occupation
        title, pay = JOBS[job]
        g["paid_day"] = self.day
        g["shifts"] = g.get("shifts", 0) + 1
        g["job_shifts"] = g.get("job_shifts", 0) + 1
        g["meal"] = self.day
        if job == "stall":
            pay = self.rng.choice((-800, 2500, 4800, 7500, 11500))
            pay = max(-w.balance, pay)
            g["stall_loss"] = g.get("stall_loss", 0) + 1 if pay < 0 else 0
            label = "面摊收摊，扣除食材后的净收益。"
        else:
            label = f"{title}下班，工资到账，还包一顿饭。"
        self.record("wage" if job != "stall" else "sales", label, pay, key=f"shift:{self.day}")
        self._incident(ON_SHIFT[job], cooldown=5)
        # 经营低谷、岗位变动只在下班后判定，不由某次用户点击直接触发。
        if job == "stall":
            if g["job_shifts"] > 3 and (
                (w.balance < 1000 and g.get("arrears", 0) > 0)
                or g.get("stall_loss", 0) >= 2
                or self.rng.randrange(24) == 0
            ):
                w.occupation = "unemployed"
                g["job_shifts"] = 0
                g["stall_loss"] = 0
                adjust_habit(g, "startup_caution", 25)
                self.record("closed", "面摊停业。锅还在，下次还能再来。", stat="mood", delta=-8)
        elif g["job_shifts"] > 3 and self.rng.randrange(20) == 0:
            w.occupation = "unemployed"
            g["job_shifts"] = 0
            self.record("laid_off", "排班表上没有我了。明天重新投简历。", stat="stress", delta=12)
        elif job == "flyer" and g["job_shifts"] >= 2:
            w.occupation = "milk_tea"
            g["job_shifts"] = 0
            self.record("promoted", "传单发得好，奶茶店留我做正式员工。", stat="mood", delta=6)
        elif job == "milk_tea" and g["job_shifts"] >= 6:
            if g.get("study", 0) >= 5:
                w.occupation = "developer"
                g["job_shifts"] = 0
                self.record(
                    "promoted",
                    "学习笔记被店长朋友看中，内推转行成了程序员！",
                    stat="mood",
                    delta=10,
                )
            else:
                w.occupation = "store"
                g["job_shifts"] = 0
                self.record("promoted", "排班稳重，便利店挖我去顶夜班。", stat="mood", delta=6)

    def _resolve_interview(self, job: str) -> None:
        g = self.g
        fail_odds = 6 if (g.get("study", 0) >= 5 or g.get("shifts", 0) >= 4) else 4
        if self.rng.randrange(fail_odds) == 0:
            self.record("rejected", "面试没过。下次不能把赖床写成特长。", stat="mood", delta=-4)
        else:
            self.w.occupation = job
            g["job_shifts"] = 0
            self.record("hired", f"面试通过！新职业：{JOBS[job][0]}。", stat="mood", delta=8)

    def _interview(self) -> None:
        """求职分为投递和面试；有概率留到次日出回音，形成跨天悬念。"""
        g = self.g
        if not g.get("offer"):
            jobs = ["flyer", "milk_tea", "store"]
            weights = [1 if g.get("shifts", 0) >= 3 else 2, 3, 3]
            if g.get("study", 0) >= 5:
                jobs.append("developer")
                weights.append(4)
            g["offer"] = self.rng.choices(jobs, weights=weights, k=1)[0]
            self.record("apply", f"向{JOBS[g['offer']][0]}岗位投了简历，等面试。")
            return
        job = g.pop("offer")
        if not g.get("pending_hook") and self.rng.randrange(2) == 0:
            g["pending_hook"] = {"code": "interview_wait", "day": self.day + 1, "job": job}
            self.record("interview_wait", f"刚面完{JOBS[job][0]}，对方说明天给通知。")
            return
        self._resolve_interview(job)

    def _hooks(self) -> None:
        """轻量两日伏笔：今日埋下悬念，次日揭晓并落成真实状态或房间物件。"""
        g, w = self.g, self.w
        hook = g.get("pending_hook") if isinstance(g.get("pending_hook"), dict) else None
        if hook:
            if self.day < int(hook.get("day", self.day + 1)):
                return
            code = hook.get("code")
            if code == "interview_wait" and self.hour >= 10:
                g.pop("pending_hook", None)
                job = str(hook.get("job") or "")
                if job in JOBS and w.occupation == "unemployed":
                    self._resolve_interview(job)
                return
            if code == "knock_parcel" and self.hour >= 9 and w.current_action != "sleep":
                g.pop("pending_hook", None)
                outcomes = (
                    ("门口多了个没署名的纸箱，拆开是邻居错寄的一袋橘子。", "satiety", 6),
                    ("门口多了个没署名的纸箱，原来是上个月网购忘了的马克杯。", "mood", 5),
                    (
                        "门口多了个没署名的纸箱，里面是房东顺手留的备用钥匙和一张纸条。",
                        "stress", -4
                    ),
                )
                line, stat, delta = self.rng.choice(outcomes)
                seen = g.get("seen", {})
                g["seen"] = {**seen, "hook_knock_parcel": self.day}
                self.record(
                    "hook_knock_parcel",
                    line,
                    key="once:hook_knock_parcel",
                    stat=stat,
                    delta=delta,
                )
            return

        seen = g.get("seen", {})
        if (
            self.day >= 2
            and self.hour >= 19
            and self.local.minute < 5
            and w.current_action not in ("sleep", "shift")
            and "hook_knock_parcel" not in seen
            and self.rng.randrange(12) == 0
        ):
            g["pending_hook"] = {"code": "knock_parcel", "day": self.day + 1}
            self.record("hook_knock", "刚才有人敲门。我假装不在家。", key=f"hook_knock:{self.day}")

    def _room_reactions(self) -> None:
        """V0.6：阿废也会自主改变房间物件，与玩家的改造形成来回互动。"""
        g, w = self.g, self.w
        if (
            g.get("prop_react_day") == self.day
            or self.hour not in (11, 15, 21)
            or self.local.minute >= 5
            or w.current_action in ("sleep", "shift")
        ):
            return
        props = project_props(w)
        candidates: list[tuple[str, str, str, str]] = []
        if props["desk"].state == "shimmed":
            candidates.append(
                (
                    "desk", "wobbly", "desk_unshimmed",
                    "想翻两页旧杂志，顺手从桌脚抽了出来。桌子又开始晃了。"
                )
            )
        if props["cat_box"].state == "blanket":
            back = "cozy" if w.story_state.get("cat_stage", 0) >= len(CAT) else "box"
            candidates.append(
                ("cat_box", back, "blanket_taken", "小橘嫌毛毯太软不肯睡，我只好自己拿来盖腿了。")
            )
        if props["plant"].state == "window":
            candidates.append(
                ("plant", "shelf", "plant_moved", "窗边风有点大，我把绿萝又抱回架子上了。")
            )
        elif props["plant"].state == "shelf" and self.day >= 3:
            candidates.append(
                ("plant", "wilted", "plant_wilted", "忘了给绿萝浇水，叶子垂下来像极了周一的我。")
            )
        if not candidates or self.rng.randrange(5) != 0:
            return
        prop_key, next_state, code, line = self.rng.choice(candidates)
        g["prop_react_day"] = self.day
        self.record(code, line)
        force_set_prop(g, prop_key, next_state, event_id=w.version, at=self.at)

    def _startup(self) -> None:
        """筹备须跨三个自然日，开张前至少保留一周房租和十元周转金，不借款。"""
        g, w = self.g, self.w
        if g.get("plan_day") == self.day or w.occupation == "stall":
            return
        g["plan_day"] = self.day
        stage = g.get("plan", 0)
        if stage < 2:
            g["plan"] = stage + 1
            self.record(
                "recipe" if stage == 0 else "trial",
                ("写下创业计划：卖一碗不需要等的面。", "试营业。邻居吃完，连汤都没剩。")[stage],
            )
        elif w.balance >= RENT + STARTUP_COST + STARTUP_BUFFER and not g.get("arrears"):
            g.update(plan=0, offer=None, job_shifts=0, stall_loss=0)
            w.occupation = "stall"
            self.record(
                "launch",
                "花三十元买锅，阿废面摊正式开张！",
                -STARTUP_COST,
                key=f"launch:{self.day}",
            )
        else:
            self.record("save", "先攒够锅钱、周转金和一周房租，再开摊。")

    def _meal(self) -> None:
        """一次进食只结算一次，低余额优先自炊，没钱也能靠存粮生活。"""
        w, g = self.w, self.g
        if g.get("meal") == self.day:
            g.pop("meal")
            self.record("staff_meal", "把今天的工作餐热了热。")
        elif (
            habit_value(g, "noodle_fatigue") >= 24
            and w.balance >= 800
            and not g.get("arrears")
        ):
            reset_habit(g, "noodle_fatigue")
            self.record(
                "crave_meal", "连续吃了太多泡面，今天说什么也得下楼吃顿像样的。", -800,
                stat="mood", delta=4
            )
        elif w.balance < 300:
            adjust_habit(g, "noodle_fatigue", 8)
            self.record("pantry", "用柜子里剩下的米煮了粥。")
        elif w.balance < RENT or g.get("arrears"):
            adjust_habit(g, "noodle_fatigue", 8)
            self.record("noodles", "三块钱泡面，自己加了葱。", -300)
        elif w.balance >= 2 * RENT and self.rng.randrange(12) == 0:
            reset_habit(g, "noodle_fatigue")
            self.record("dinner", "今天有余钱，吃顿大餐。", -3000)
        else:
            reset_habit(g, "noodle_fatigue")
            self.record("lunch", "楼下小馆的今日套餐。", -800)

    def settle(self) -> None:
        """先结算过去的动作，再允许新行为开始。每个班次累计十二个实际工作片。"""
        g, w = self.g, self.w
        self._rent()
        if (
            w.current_action == "shift"
            and w.occupation != "unemployed"
            and g.get("paid_day") != self.day
        ):
            g["worked"] = g.get("worked", 0) + 1 if g.get("work_day") == self.day else 1
            g["work_day"] = self.day
            if g["worked"] >= 12:
                self._pay()
                w.action_ends_at = self.at
        if w.action_ends_at and as_utc_datetime(w.action_ends_at) <= self.at:
            if w.current_action == "study":
                g["study"] = g.get("study", 0) + 1
                adjust_habit(g, "reader", 5)
                sync_props(w, g, event_id=w.story_state.get("latest_event_id"), at=self.at)
            elif w.current_action == "work" and w.occupation == "unemployed":
                self._interview()
            elif w.current_action == "startup":
                self._startup()
        observe_sleep_rhythm(g, w.current_action, self.at)
        if (
            w.story_state.get("cat_stage", 0) >= len(CAT)
            and self.hour == 19 and self.local.minute < 5
        ):
            adjust_habit(g, "cat_routine", 6)
        self._cat()
        self._hooks()
        self._room_reactions()
        settle_world_arc(self)
        # 缺钱时一天一次临时工兜底，不替代正常班次。
        if (
            self.hour == 17
            and w.balance < 1000
            and g.get("gig") != self.day
            and w.current_action not in ("sleep", "rest", "shift")
        ):
            g["gig"] = self.day
            self.record(
                "gig",
                "帮楼下搬了几箱货，晚饭有着落了。",
                1500,
                key=f"gig:{self.day}",
                stat="energy",
                delta=-4,
            )
        if (
            self.hour in (8, 12, 16, 20)
            and self.local.minute < 5
            and w.current_action not in ("sleep", "shift")
        ):
            inc_count = g.get("inc_count", 0) if g.get("inc_day") == self.day else 0
            if inc_count < DAILY_INCIDENT_CAP and self.rng.random() < 0.65:
                pool = DAILY.get(w.current_action, ()) + HEALTH + SOCIAL + FINANCE + ODD
                if w.story_state.get("cat_stage", 0) >= len(CAT):
                    pool = pool + CAT_DAILY
                if self._incident(pool, cooldown=7):
                    g["inc_day"] = self.day
                    g["inc_count"] = inc_count + 1
        w.growth_state = g

    def activity(self, choice: str) -> str:
        """生存优先。日班九点、夜班十八点起，错过可续班，周末休息。"""
        w, g = self.w, self.g
        if w.occupation != "unemployed":
            start = 18 if w.occupation == "store" else 9
            if (
                self.local.weekday() < 5
                and start <= self.hour < start + 4
                and g.get("paid_day") != self.day
            ):
                return "shift"
            if choice == "work":
                return "study"
        if choice == "startup" and w.occupation == "stall":
            return "idle"
        return choice

    def started(self, action: str) -> None:
        """开始进食时先扣餐费，不因页面刷新或动作续期重复消费。"""
        if action == "eat":
            self._meal()
