"""主站 SEO 只读公开目录，避免加载评分、投稿和后台操作。"""

from __future__ import annotations

from dataclasses import dataclass

from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.config import Settings
from app.models.catalog import CatalogCategory, CatalogProject


@dataclass(frozen=True)
class CatalogPublicLink:
    """公开首屏所需链接资料，不包含评分、访客身份或打开统计。"""

    url: str
    name: str
    description: str | None


class CatalogService:
    """保留首屏链接读取入口；目录业务归独立的 catalog_api 包。"""

    def __init__(self, session: AsyncSession, settings: Settings) -> None:
        self.session = session
        self.settings = settings

    async def public_project_links(self) -> list[CatalogPublicLink]:
        """一次读取 SEO 所需公开链接，沿用分类及项目顺序；不聚合评分、不写计数。"""

        # HTML 仅使用链接资料；在数据库同时过滤父分类和项目，避免加载隐藏记录或评分。
        rows = (
            await self.session.execute(
                select(
                    CatalogProject.destination_url,
                    CatalogProject.name,
                    CatalogProject.description,
                )
                .join(CatalogCategory, CatalogCategory.id == CatalogProject.category_id)
                .where(CatalogCategory.is_visible.is_(True), CatalogProject.is_visible.is_(True))
                .order_by(
                    CatalogCategory.sort_order, CatalogCategory.id,
                    CatalogProject.sort_order, CatalogProject.id,
                )
            )
        ).all()
        return [
            CatalogPublicLink(url=url, name=name, description=description)
            for url, name, description in rows
        ]
