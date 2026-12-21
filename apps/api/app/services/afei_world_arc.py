"""V0.8 熟人圈与 V0.9 人生重大章节：独立模块，避免撑大 afei_economy.py。"""

from typing import TYPE_CHECKING, Literal, cast

from app.models.afei import AfeiWorld
from app.schemas.afei import AfeiChapter, AfeiContact, ResidenceKind

if TYPE_CHECKING:
    from app.services.afei_economy import Economy

MOVE_SUNNY_THRESHOLD = 35000  # 350 元
MOVE_SUNNY_COST = 10000  # 100 元搬家/押金
MOVE_BACK_ARREARS = 14000  # 欠租满两周
FIRST_SAVINGS_GOAL = 20000  # 200 元
CAT_VET_COST = 1500  # 15 元

CONTACT_META: dict[str, tuple[str, tuple[str, str, str]]] = {
    "neighbor": (
        "隔壁邻居",
        (
            "替隔壁邻居顺手收了快递，对方分了我两个橘子。",
            "隔壁邻居记住了小橘，顺手在门口放了一袋冻干。",
            "和隔壁邻居在楼道聊了十分钟，互相留了备用联系方式。",
        ),
    ),
    "clerk": (
        "便利店老板",
        (
            "楼下便利店老板认出我了，买水时多送了我一根吸管。",
            "快打烊时去买晚饭，便利店老板把刚出锅的关东煮多盛了一勺。",
            "便利店老板说以后有兼职或进货消息第一时间告诉我。",
        ),
    ),
    "landlord": (
        "房东",
        (
            "房东路过楼道问了一句住得还习惯吗，居然没提涨租。",
            "按时交了几次房租，房东顺手帮我修好了松掉的门把手。",
            "房东夸我把屋子和小橘都照顾得不错，这个月免了水电零头。",
        ),
    ),
}

CHAPTER_LIMIT = 24


def _contacts(g: dict) -> dict[str, dict]:
    raw = g.get("contacts")
    return dict(raw) if isinstance(raw, dict) else {}


def _chapters(g: dict) -> list[dict]:
    raw = g.get("chapters")
    return list(raw) if isinstance(raw, list) else []


def record_chapter(
    g: dict,
    *,
    code: str,
    title: str,
    summary: str,
    day: int,
    event_id: int | None,
    repeatable: bool = False,
) -> bool:
    """将重大人生节点沉淀进履历；非重复章节按 code 去重。"""
    chapters = _chapters(g)
    if not repeatable and any(c.get("code") == code for c in chapters):
        return False
    chapters.append(
        {
            "code": code,
            "title": title,
            "summary": summary,
            "day": day,
            "event_id": event_id,
        }
    )
    g["chapters"] = chapters[-CHAPTER_LIMIT:]
    return True


def _advance_contact(eco: "Economy", key: str) -> bool:
    """将熟人关系推进一档（最多 3 档），并写一条真实互动日记。"""
    g = eco.g
    contacts = _contacts(g)
    cur = contacts.get(key) if isinstance(contacts.get(key), dict) else {}
    stage = int(cur.get("stage", 0))
    if stage >= 3:
        return False
    name, lines = CONTACT_META[key]
    next_stage = stage + 1
    line = lines[next_stage - 1]
    eco.record(f"contact_{key}_{next_stage}", line, stat="mood", delta=4)
    contacts[key] = {"stage": next_stage, "last_line": line, "day": eco.day}
    g["contacts"] = contacts
    if next_stage == 1:
        record_chapter(
            g,
            code=f"meet_{key}",
            title=f"认识了{name}",
            summary=line,
            day=eco.day,
            event_id=eco.w.version,
        )
    return True


def settle_world_arc(eco: "Economy") -> None:
    """在 Economy.settle() 中调用：推进熟人圈、重大里程碑与搬家分支。"""
    g, w = eco.g, eco.w

    # 1. 重大里程碑：攒够第一笔 200 元
    if w.balance >= FIRST_SAVINGS_GOAL and not g.get("arrears"):
        if record_chapter(
            g,
            code="first_savings",
            title="攒够第一笔 200 元",
            summary="盯着账本数了三遍，第一次觉得房租没那么吓人了。",
            day=eco.day,
            event_id=w.version + 1,
        ):
            eco.record(
                "first_savings",
                "攒够第一笔两百块！盯着账本数了三遍，决定先不乱花。",
                key="once:first_savings",
                stat="mood",
                delta=8,
            )

    # 2. 重大分支：搬进朝阳单间 / 欠租搬回老出租屋
    residence = g.get("residence", "studio")
    if (
        residence == "studio"
        and w.balance >= MOVE_SUNNY_THRESHOLD
        and not g.get("arrears")
        and eco.hour in (10, 14)
        and eco.local.minute < 5
        and w.current_action not in ("sleep", "shift")
    ):
        g["residence"] = "sunny"
        eco.record(
            "moved_sunny",
            "攒够押金搬进了带大窗户的朝阳单间！旧物件和小橘全都打包带过来了。",
            -MOVE_SUNNY_COST,
            stat="mood",
            delta=12,
        )
        record_chapter(
            g,
            code="moved_sunny",
            title="搬进朝阳单间",
            summary="攒够押金换了间更亮堂的屋子，旧物件全都带过来了。",
            day=eco.day,
            event_id=w.version,
            repeatable=True,
        )
        return

    if (
        residence == "sunny"
        and int(g.get("arrears", 0)) >= MOVE_BACK_ARREARS
        and eco.hour in (10, 14)
        and eco.local.minute < 5
        and w.current_action not in ("sleep", "shift")
    ):
        g["residence"] = "studio"
        eco.record(
            "moved_back",
            "手头有点紧，收拾行李搬回了最初那间老出租屋。至少墙角很熟。",
            stat="mood",
            delta=-6,
        )
        record_chapter(
            g,
            code="moved_back",
            title="搬回最初的出租屋",
            summary="经历一阵起伏后回到老地方，房间里还留着熟悉的味道。",
            day=eco.day,
            event_id=w.version,
            repeatable=True,
        )
        return

    # 3. 小橘生病看兽医（正式入住后，每 21 天最多一次，需余额足够）
    last_vet_day = int(g.get("cat_vet_day", -30))
    if (
        w.story_state.get("cat_stage", 0) >= 5
        and eco.day - last_vet_day >= 21
        and w.balance >= CAT_VET_COST + 1000
        and eco.hour == 16
        and eco.local.minute < 5
        and w.current_action not in ("sleep", "shift")
        and eco.rng.randrange(14) == 0
    ):
        g["cat_vet_day"] = eco.day
        eco.record(
            "cat_vet",
            "小橘打喷嚏没精神，赶紧带去宠物医院打了针。医生说多晒太阳就行。",
            -CAT_VET_COST,
            stat="mood",
            delta=6,
        )
        record_chapter(
            g,
            code="cat_vet",
            title="带小橘去看兽医",
            summary="虚惊一场，小橘打完针回家立刻炫了半碗猫粮。",
            day=eco.day,
            event_id=w.version,
            repeatable=True,
        )
        return

    # 4. 熟人圈推进（每天最多 1 次，傍晚或上午活跃时段低概率触发）
    if (
        g.get("contact_day") == eco.day
        or eco.hour not in (10, 18)
        or eco.local.minute >= 5
        or w.current_action in ("sleep", "shift")
        or eco.rng.randrange(6) != 0
    ):
        return
    pool: list[str] = ["neighbor", "clerk"]
    if eco.day >= 7 and not g.get("arrears"):
        pool.append("landlord")
    eco.rng.shuffle(pool)
    for key in pool:
        if _advance_contact(eco, key):
            g["contact_day"] = eco.day
            break


def project_arc(w: AfeiWorld) -> tuple[ResidenceKind, list[AfeiContact], list[AfeiChapter]]:
    """公开投影当前住处、已认识的熟人圈与人生履历章节。"""
    g = w.growth_state if isinstance(w.growth_state, dict) else {}
    raw_res = g.get("residence")
    residence: ResidenceKind = "sunny" if raw_res == "sunny" else "studio"

    raw_contacts = _contacts(g)
    contacts: list[AfeiContact] = []
    for key, (name, _) in CONTACT_META.items():
        entry = raw_contacts.get(key)
        if not isinstance(entry, dict) or int(entry.get("stage", 0)) <= 0:
            continue
        contacts.append(
            AfeiContact(
                key=cast(Literal["neighbor", "clerk", "landlord"], key),
                name=name,
                stage=int(entry["stage"]),
                last_line=str(entry.get("last_line") or ""),
            )
        )

    chapters: list[AfeiChapter] = []
    for item in _chapters(g):
        if not isinstance(item, dict) or not item.get("title"):
            continue
        chapters.append(
            AfeiChapter(
                code=str(item.get("code") or ""),
                title=str(item["title"]),
                summary=str(item.get("summary") or ""),
                day=int(item.get("day") or 1),
                event_id=item.get("event_id") if isinstance(item.get("event_id"), int) else None,
            )
        )
    return residence, contacts, chapters
