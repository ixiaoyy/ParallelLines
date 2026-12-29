"""V0.7 慢变量生活习惯：不暴露为属性条，只在长期运行中缓慢改变阿废的决策与口吻。"""

from datetime import datetime

from app.db.base import as_shanghai_datetime

HABIT_KEYS = ("night_owl", "reader", "noodle_fatigue", "startup_caution", "cat_routine")


def _habits(g: dict) -> dict[str, int]:
    raw = g.get("habits")
    return (
        {k: int(raw.get(k, 0)) for k in HABIT_KEYS}
        if isinstance(raw, dict) else {k: 0 for k in HABIT_KEYS}
    )


def adjust_habit(g: dict, key: str, delta: int) -> int:
    """将指定习惯缓慢调整并限制在 0..100 之间。"""
    habits = _habits(g)
    value = max(0, min(100, habits.get(key, 0) + delta))
    habits[key] = value
    g["habits"] = habits
    return value


def reset_habit(g: dict, key: str) -> None:
    habits = _habits(g)
    habits[key] = 0
    g["habits"] = habits


def habit_value(g: dict, key: str) -> int:
    return _habits(g).get(key, 0)


def observe_sleep_rhythm(g: dict, action: str, at: datetime) -> None:
    """按北京时间整点观察作息，缓慢漂移熬夜习惯（每小时最多记录一次）。"""
    local = as_shanghai_datetime(at)
    if local.minute >= 5:
        return
    if local.hour in (23, 0, 1, 2) and action != "sleep":
        adjust_habit(g, "night_owl", 4)
    elif local.hour in (22, 23) and action == "sleep":
        adjust_habit(g, "night_owl", -2)


def apply_habit_weights(weights: dict[str, float], g: dict, hour: int) -> None:
    """将已形成的习惯温和地叠加到自主决策权重上，不破坏基本作息与生存底线。"""
    habits = _habits(g)
    night_owl = habits["night_owl"]
    if night_owl >= 30:
        if hour in (23, 0):
            weights["play"] = weights.get("play", 0) + 14
            weights["idle"] = weights.get("idle", 0) + 8
            if "sleep" in weights:
                weights["sleep"] = max(40.0, weights["sleep"] * 0.72)
        elif hour in (7, 8):
            weights["sleep"] = weights.get("sleep", 0) + 18

    reader = habits["reader"]
    if reader >= 25 and 8 <= hour < 22 and "study" in weights:
        bonus = 16 if reader >= 55 else 9
        weights["study"] += bonus

    caution = habits["startup_caution"]
    if caution >= 20 and "startup" in weights:
        weights["startup"] = max(0.3, weights["startup"] * (0.45 if caution >= 45 else 0.65))

    cat_routine = habits["cat_routine"]
    if cat_routine >= 20 and 18 <= hour <= 21 and "idle" in weights:
        weights["idle"] += 6


def describe_habits(g: dict) -> str | None:
    """将已明显养成的习惯转成自然语言事实，仅供 AI 对话上下文参考，不输出数值。"""
    habits = _habits(g)
    notes: list[str] = []
    if habits["night_owl"] >= 30:
        notes.append("最近养成了晚睡熬夜的习惯")
    if habits["reader"] >= 25:
        notes.append("最近慢慢养成了自己主动看书的习惯")
    if habits["noodle_fatigue"] >= 24:
        notes.append("连着吃太多泡面，有点想换顿像样的饭")
    if habits["startup_caution"] >= 20:
        notes.append("之前面摊停业过，现在对再次创业比以前谨慎")
    if habits["cat_routine"] >= 20:
        notes.append("养猫久了，傍晚总习惯先惦记小橘的猫粮")
    return "；".join(notes) + "。" if notes else None
