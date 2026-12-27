"""圈子推荐只从可见游戏取入口和玩法，玩家观点须能回到对应游戏的可读楼层。"""

from __future__ import annotations

import asyncio
import re

from sqlalchemy import func, select
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.exceptions import ValidationError
from app.models.catalog import CatalogCategory, CatalogProject, CatalogRating
from app.schemas.forum_answers import GAME_LIMIT, ForumGame, ForumSource
from app.services.catalog_destination import validate_destination

# 混合分类「实验玩法与多人游戏」不能证明单个条目支持多人，更不能证明能联网。
_ONLINE = r"联机|联网对战|在线(?:对战|合作|多人)|多人在线|online multiplayer"
_LOCAL = r"同屏|同机|本地(?:多人|双人|合作)|分屏"
_PARTY = rf"{_ONLINE}|{_LOCAL}|多人|双人|组队|两人|[2-9]\s*人|multiplayer"
_NEGATED = (
    r"不支持|无法|不能|没有|不可|不提供|未开放|暂不|仅限?单人|仅支持单人|已下线|尚未|计划中|即将"
    r"|不含|不具备|无联机|无多人|不联网|不联机|已关闭|未上线"
)


def aliases(name: str) -> tuple[str, ...]:
    """目录有中英双名；只按完整名称查找原文，不把分类或泛称当成游戏名。"""
    return tuple(
        dict.fromkeys(
            part.strip().casefold() for part in re.split(r"\s+/\s+", name) if len(part.strip()) >= 2
        )
    )


def mentions(game: ForumGame, text: str) -> bool:
    """匹配已转为小写的完整游戏名；英文短名不能命中另一个词的中间部分。"""
    return any(
        re.search(r"(?<![a-z0-9_])" + re.escape(name) + r"(?![a-z0-9_])", text)
        for name in aliases(game.name)
    )


def source_game(games: list[ForumGame], source: ForumSource) -> int | None:
    """返回唯一命中的本次目录序号，歧义时不作为游戏证据。"""
    text = f"{source.title}\n{source.excerpt}".casefold()
    matches = [i for i, game in enumerate(games, 1) if mentions(game, text)]
    return matches[0] if len(matches) == 1 else None


def _rank(game: ForumGame, question: str, words: tuple[str, ...]) -> int | None:
    """模式是硬条件；其他搜索词只计算相关度，不推断目录没写的功能。"""
    text = f"{game.name} {game.description or ''}".casefold()
    online = re.search(_ONLINE, question)
    local = re.search(_LOCAL, question)
    party = re.search(_PARTY + r"|朋友|一起玩|开黑", question)
    if party:
        if re.search(_NEGATED, text) or re.search(r"不要|不想|不用联机|不需要联机|排除", question):
            return None
        if online and not re.search(_ONLINE, text):
            return None
        if local and not re.search(_LOCAL, text):
            return None
        if not re.search(_PARTY, text):
            return None
    haystack = f"{text} {game.category.casefold()}"
    hits = sum(len(word) for word in words if word in haystack)
    # 朋友同玩时，优先展示明确写出联机或同屏的玩法，不把笼统的多人当成联机。
    mode = 2 if re.search(_ONLINE, text) or re.search(_LOCAL, text) else 1
    return hits + (mode if party else 0)


async def game_candidates(
    session: AsyncSession, question: str, words: tuple[str, ...], ids: list[str] | None = None
) -> list[ForumGame]:
    """首次按全目录排序，只保留前三；展示期间仅复查已展示编号，不重扫目录。"""
    stmt = (
        select(
            CatalogProject.id,
            CatalogProject.name,
            CatalogCategory.name.label("category"),
            CatalogProject.description,
            CatalogProject.destination_url.label("url"),
            CatalogProject.destination_kind.label("kind"),
        )
        .join(CatalogCategory, CatalogProject.category_id == CatalogCategory.id)
        .where(CatalogCategory.is_visible.is_(True), CatalogProject.is_visible.is_(True))
        .order_by(
            CatalogCategory.sort_order,
            CatalogCategory.id,
            CatalogProject.sort_order,
            CatalogProject.id,
        )
    )
    if ids is not None:
        stmt = stmt.where(CatalogProject.id.in_(ids))
    # 「网页游戏」「平行线」不是玩法，不能只凭这些词推荐。
    keywords = tuple(
        word
        for word in words
        if word
        not in {
            "游戏",
            "推荐",
            "平行",
            "行线",
            "平行线",
            "网页",
            "网页游戏",
            "在线",
            "一起",
            "朋友",
        }
    )
    ranked: list[tuple[int, ForumGame]] = []
    question = question.casefold()
    named = False
    # 排序全量检索有时间上限，按编号复核只访问最多三个主键。
    async with asyncio.timeout(8 if ids is None else None):
        rows = await session.stream(stmt.execution_options(yield_per=100))
        try:
            async for row in rows:
                game = ForumGame.model_validate(row._mapping)
                # 一旦点名某款游戏，撤掉前面仅命中片段的条目，仍继续找其余被点名的游戏。
                explicit = mentions(game, question)
                if explicit and not named:
                    named = True
                    ranked.clear()
                if named and not explicit:
                    continue
                score = _rank(game, question, keywords)
                if score is None or not (score or explicit):
                    continue
                try:
                    validate_destination(game.kind, game.url)
                except ValidationError:
                    # 不把旧目录中已经不符合当前入口白名单的地址带回圈子。
                    continue
                ranked.append((score, game))
                ranked.sort(key=lambda item: item[0], reverse=True)
                del ranked[GAME_LIMIT:]
        finally:
            await rows.close()
    games = [game for _, game in ranked]
    if games:
        # 与目录一样按每张用户评分计算，零人时不显示虚构均分；不取访客标识。
        scores = await session.execute(
            select(CatalogRating.project_id, func.avg(CatalogRating.score), func.count())
            .where(CatalogRating.project_id.in_([game.id for game in games]))
            .group_by(CatalogRating.project_id)
        )
        by_id = {project_id: (float(avg), count) for project_id, avg, count in scores}
        for game in games:
            game.average_score, game.rating_count = by_id.get(game.id, (None, 0))
    return games
