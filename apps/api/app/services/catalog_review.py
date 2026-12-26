"""管理员主动查重。规则只标注命中依据，不更改投稿唯一键或审核结果。"""

import re
import unicodedata
from urllib.parse import unquote_plus, urlsplit

from sqlalchemy import case, select
from sqlalchemy.ext.asyncio import AsyncSession

from app.models.catalog import CatalogCategory, CatalogProject, CatalogSubmission
from app.schemas.catalog import CatalogReviewMatch


def _names(value: str) -> set[str]:
    """匹配中英双名的完整一侧，保留数字、版本与标点，避免误合并续作。"""
    text = unicodedata.normalize("NFKC", value).casefold()
    return {" ".join(part.split()) for part in re.split(r"\s+/\s+", text) if part.strip()}


def _address(url: str) -> tuple[str, str, str, str] | None:
    """仅用于比对 HTTPS 入口，保留路径大小写、参数顺序和锚点，不访问目标地址。"""
    try:
        parts = urlsplit(url)
        if parts.scheme != "https" or not parts.hostname or parts.username is not None:
            return None
        host = parts.hostname if parts.port in (443, None) else f"{parts.hostname}:{parts.port}"
    except ValueError:
        # 历史地址格式异常时不推断链接关系，仍保留名称核对。
        return None
    return host, parts.path or "/", parts.query, parts.fragment


def _without_tracking(query: str) -> list[str]:
    """只忽略显式推广参数，不把游戏编号、房间号等业务参数当作跟踪标记。"""
    return [
        part
        for part in query.split("&")
        if part and not unquote_plus(part.partition("=")[0]).casefold().startswith("utm_")
    ]


def _relation(target: tuple[str, str, str, str] | None, url: str) -> str:
    """同路径只是核查线索；删除推广参数之后相同也不等同于现有审批的硬性判重。"""
    other = _address(url)
    if not target or not other or target[:2] != other[:2]:
        return "different"
    if target == other:
        return "same"
    if target[3] == other[3] and _without_tracking(target[2]) == _without_tracking(other[2]):
        return "variant"
    return "route"


async def review_matches(
    session: AsyncSession, submission_id: str, name: str, url: str
) -> list[CatalogReviewMatch]:
    """分批遍历完整目录和其他待审、已拒记录。已通过的投稿以目录当前状态为准。"""
    projects = select(
        CatalogProject.id,
        CatalogProject.name,
        CatalogCategory.name,
        CatalogProject.destination_url,
        case(
            (CatalogProject.is_visible.is_(True) & CatalogCategory.is_visible.is_(True), "catalog"),
            else_="hidden",
        ),
    ).join(CatalogCategory, CatalogCategory.id == CatalogProject.category_id)
    submissions = select(
        CatalogSubmission.id,
        CatalogSubmission.project_name,
        CatalogSubmission.category_name,
        CatalogSubmission.destination_url,
        CatalogSubmission.status,
    ).where(
        CatalogSubmission.id != submission_id, CatalogSubmission.status.in_(("pending", "rejected"))
    )
    names, target = _names(name), _address(url)
    matches = []
    for statement in (projects, submissions):
        stream = await session.stream(statement.execution_options(yield_per=100))
        try:
            async for row_id, title, category, destination, source in stream:
                same_name = not names.isdisjoint(_names(title))
                address = _relation(target, destination)
                if not same_name and address == "different":
                    continue
                matches.append(
                    CatalogReviewMatch(
                        source=source,
                        id=row_id,
                        name=title,
                        category=category,
                        same_name=same_name,
                        address=address,
                    )
                )
        finally:
            await stream.close()
    order = {"same": 0, "variant": 1, "route": 2, "different": 3}
    matches.sort(key=lambda row: (order[row.address], not row.same_name, row.source, int(row.id)))
    return matches
