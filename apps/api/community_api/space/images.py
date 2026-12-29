"""图片归属变更仅由手账事务负责；图片内容仍由主站提供。"""

import re
from collections import Counter

from sqlalchemy import or_, select
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy.orm import load_only, raiseload

from app.core.exceptions import ValidationError
from app.db.base import as_utc_datetime, utcnow
from app.models.space import SpaceJournalEntry
from app.models.upload import Upload

# 新配图只接受上传接口返回的相对地址，不从第三方网址、帖子正文或缩略图中提取 ID。
SPACE_IMAGE_URL = re.compile(r"/uploads/([1-9][0-9]{0,18})/content")


async def sync_journal_images(
    session: AsyncSession, entry: SpaceJournalEntry, urls: list[str]
) -> None:
    """在调用方的动态事务内按列表差异绑定、解绑照片；旧地址只允许原样保留或移除。"""
    previous = entry.media_urls or []
    urls = [url.strip() for url in urls if url.strip()]
    # 旧数据可能有相同地址。只允许原有次数，不把已有 URL 再次当成临时图片认领。
    added_ids: list[str] = []
    for url, count in (Counter(urls) - Counter(previous)).items():
        match = SPACE_IMAGE_URL.fullmatch(url)
        if (
            not match
            or int(match[1]) > 2**63 - 1
            or count > 1
            or url in previous
        ):
            raise ValidationError("space_image_invalid", "配图地址无效或重复，请重新上传。")
        added_ids.append(match[1])

    # 新图片按主键取，去图时按归属索引取；仅排序变化或无配图时不查附件表。
    predicates = []
    if added_ids:
        predicates.append(Upload.id.in_(added_ids))
    if set(previous) - set(urls):
        predicates.append(Upload.space_journal_id == entry.id)
    if not predicates:
        entry.media_urls = urls
        return

    # 在持锁后复核状态和过期时刻，不能将清理中的图片或其他动态的照片重新绑定。
    rows = await session.scalars(
        select(Upload)
        .options(
            # 空间只维护照片归属和回收状态；内容、对象路径和关联账号均由主站处理。
            load_only(
                Upload.id, Upload.status, Upload.space_journal_id, Upload.expires_at,
                raiseload=True,
            ),
            raiseload("*"),
        )
        .where(
            or_(*predicates),
            Upload.user_id == entry.user_id,
            Upload.kind == "space_image",
            Upload.is_image.is_(True),
            Upload.deleted_at.is_(None),
        )
        .order_by(Upload.id)
        .with_for_update()
        .execution_options(populate_existing=True, autoflush=False)
    )
    images = {image.id: image for image in rows}
    now = utcnow()
    for image_id in added_ids:
        image = images.get(image_id)
        if (
            not image
            or image.status != "temporary"
            or image.space_journal_id is not None
            or image.expires_at is None
            or as_utc_datetime(image.expires_at) <= now
        ):
            raise ValidationError("space_image_unavailable", "照片不可用，请重新上传。")

    entry.media_urls = urls
    if entry.id is None:
        # 新建时先取得主键；提交仍由 create_journal 统一完成。
        await session.flush()
    for image in images.values():
        if image.id in added_ids:
            image.space_journal_id = entry.id
            image.status = "attached"
            image.expires_at = None
        elif f"/uploads/{image.id}/content" not in urls:
            # 当场停止提供原图与缩略图，待事务提交后由已有清理任务回收文件。
            image.space_journal_id = None
            image.status = "temporary"
            image.expires_at = now
