"""手账输出、未解锁字段屏蔽和以分为单位的账本汇总。"""

from collections import defaultdict
from typing import Any

from app.models.space import SpaceJournalEntry, SpaceLedgerEntry
from app.models.user import User
from app.schemas.space import (
    SpaceJournalAuthorBrief,
    SpaceJournalItemResponse,
    SpaceLedgerCategoryBreakdown,
    SpaceLedgerMonthlySummary,
)
from app.services.space import _today_date_str


def _author_brief(
    user: User | None, current_status: str = ""
) -> SpaceJournalAuthorBrief | None:
    """按调用方已加载的公开作者列投影，不额外读取账号。"""
    if not user:
        return None
    return SpaceJournalAuthorBrief(
        id=str(user.id),
        username=user.username,
        display_name=getattr(user, "display_name", None),
        avatar_url=user.avatar_url,
        level=user.level,
        current_status=current_status,
    )


def _project_ledger_snapshot(snapshot: dict[str, Any] | None) -> dict[str, Any] | None:
    """返回账单快照的接口投影；隐藏金额时只保留展示字段，不修改原始快照。"""
    if snapshot is None or not snapshot.get("hide_exact_amount"):
        return snapshot

    # 快照是自由 JSON；仅返回已知的非金额字段，让旧快照也遵守隐藏金额的约定。
    projected = {
        key: snapshot[key]
        for key in ("month", "entry_count", "hide_exact_amount")
        if key in snapshot
    }
    categories = snapshot.get("top_categories")
    if isinstance(categories, list):
        projected["top_categories"] = [
            {key: item[key] for key in ("category", "ratio_percent") if key in item}
            for item in categories
            if isinstance(item, dict)
        ]
    single_entry = snapshot.get("single_entry")
    if isinstance(single_entry, dict):
        projected["single_entry"] = {
            key: single_entry[key] for key in ("kind", "category", "note") if key in single_entry
        }
    return projected


def _serialize_journal(
    entry: SpaceJournalEntry,
    author: User | None = None,
    *,
    current_status: str = "",
) -> SpaceJournalItemResponse:
    """序列化手账及显式传入的作者；未解锁时仍隐藏原始内容、配图及账单。"""
    unlock_at = getattr(entry, "unlock_at", None)
    is_locked = bool(unlock_at and unlock_at > _today_date_str())
    raw_reactions = getattr(entry, "reactions", None) or {}
    reactions = {str(k): int(v) for k, v in raw_reactions.items() if int(v) > 0}
    return SpaceJournalItemResponse(
        id=str(entry.id),
        user_id=str(entry.user_id),
        entry_date=entry.entry_date,
        title="" if is_locked else (entry.title or ""),
        content="" if is_locked else entry.content,
        # 显式空值表示未记录，仅 None 沿用历史兼容默认值。
        mood=entry.mood if entry.mood is not None else "happy",
        weather=entry.weather if entry.weather is not None else "sunny",
        location=entry.location or "",
        visibility=entry.visibility or "public",
        is_pinned=bool(entry.is_pinned),
        card_theme=entry.card_theme or "paper",
        tags=list(entry.tags or []),
        media_urls=[] if is_locked else list(entry.media_urls or []),
        checklist=[] if is_locked else list(entry.checklist or []),
        ledger_snapshot=None if is_locked else _project_ledger_snapshot(entry.ledger_snapshot),
        likes_count=int(entry.likes_count or 0),
        reactions=reactions,
        unlock_at=unlock_at,
        is_locked=is_locked,
        created_at=entry.created_at,
        updated_at=entry.updated_at,
        author=_author_brief(author, current_status=current_status),
    )


def monthly_summary(
    ledgers: list[SpaceLedgerEntry],
    month: str,
    monthly_budget_cents: int,
) -> SpaceLedgerMonthlySummary:
    """只汇总指定月份，沿用分单位、收支方向和原分类占比取整规则。"""
    month_prefix = f"{month}-"
    month_entries = [item for item in ledgers if item.entry_date.startswith(month_prefix)]

    total_expense = 0
    total_income = 0
    category_totals: dict[str, int] = defaultdict(int)
    category_counts: dict[str, int] = defaultdict(int)

    for item in month_entries:
        if item.kind == "income":
            total_income += int(item.amount_cents)
        else:
            total_expense += int(item.amount_cents)
            category_totals[item.category] += int(item.amount_cents)
            category_counts[item.category] += 1

    breakdown: list[SpaceLedgerCategoryBreakdown] = []
    for cat, amount in sorted(category_totals.items(), key=lambda pair: pair[1], reverse=True):
        ratio = round((amount * 100) / total_expense) if total_expense > 0 else 0
        breakdown.append(
            SpaceLedgerCategoryBreakdown(
                category=cat,
                amount_cents=amount,
                count=category_counts[cat],
                ratio_percent=max(1, ratio) if amount > 0 else 0,
            )
        )

    return SpaceLedgerMonthlySummary(
        month=month,
        total_expense_cents=total_expense,
        total_income_cents=total_income,
        monthly_budget_cents=monthly_budget_cents,
        entry_count=len(month_entries),
        category_breakdown=breakdown,
    )
