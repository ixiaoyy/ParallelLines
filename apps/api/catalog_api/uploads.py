"""目录只访问已关联的投稿封面和当前管理员自己的目录图标。"""

from __future__ import annotations

import math
import os
import re
from pathlib import Path
from typing import TYPE_CHECKING

from sqlalchemy import ColumnElement, Select, and_, or_, select
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy.orm import load_only, raiseload, undefer

from app.core.exceptions import NotFoundError
from app.models.catalog import CatalogSubmission
from app.models.upload import Upload
from app.services.uploads import (
    LocalUploadStorage,
    S3UploadStorage,
    UploadService,
    storage_unavailable_error,
)
from app.services.uploads import UploadContent as UploadContent
from catalog_api.r2_access import CoverAccess
from catalog_api.r2_transport import ScopedR2Storage

if TYPE_CHECKING:
    from catalog_api.runtime_config import CatalogRuntime


def _image(upload_id: str) -> Select[tuple[Upload]]:
    """限定附件 ID 和有效图片，禁止顺带读取账号、圈子关系和无关附件列。"""
    return (
        select(Upload)
        .options(
            raiseload("*"),
            load_only(
                Upload.id, Upload.user_id, Upload.kind, Upload.status, Upload.expires_at,
                raiseload=True,
            ),
        )
        .where(
            Upload.id == upload_id,
            Upload.deleted_at.is_(None),
            Upload.is_image.is_(True),
            Upload.board_id.is_(None),
            Upload.topic_id.is_(None),
            Upload.post_id.is_(None),
            Upload.space_journal_id.is_(None),
        )
    )


async def catalog_icon(session: AsyncSession, upload_id: str, user_id: str) -> Upload | None:
    """按当前管理员和图标 ID 查找可绑定记录，不读取普通图标的对象文件。"""
    return await session.scalar(
        _image(upload_id).where(
            Upload.user_id == user_id,
            Upload.kind == "catalog_icon",
            Upload.status.in_(("temporary", "catalog_icon")),
        )
    )


def _cover(submission_id: str, upload_id: str) -> Select[tuple[Upload]]:
    """在同一条查询中复核投稿与封面归属，不单凭调用方给出的上传 ID 查附件。"""
    return (
        _image(upload_id)
        .join(CatalogSubmission, CatalogSubmission.cover_upload_id == Upload.id)
        .options(undefer(Upload.storage_key))
        .where(
            CatalogSubmission.id == submission_id,
            Upload.storage_key.startswith("catalog-submissions/"),
        )
    )


def _pending() -> ColumnElement[bool]:
    """只有未转交给管理员的原始待审封面才能执行审核。"""
    return and_(
        CatalogSubmission.status == "pending",
        Upload.user_id.is_(None),
        Upload.kind == "catalog_submission_cover",
        Upload.status == "catalog_submission_cover",
    )


async def pending_cover(
    session: AsyncSession, submission_id: str, upload_id: str
) -> Upload | None:
    """在调用方的审核事务中返回待审附件；不另开事务或提交。"""
    row = await session.scalar(_cover(submission_id, upload_id).where(_pending()))
    # 审核成功后主站会公开提供该图片，转正前也必须检查原始对象键。
    return row if row is not None and _COVER.fullmatch(row.storage_key) else None


async def review_cover(
    session: AsyncSession, submission_id: str, upload_id: str
) -> Upload | None:
    """管理员可预览待审和已通过稿件，已通过的封面归原审核人所有。"""
    approved = and_(
        CatalogSubmission.status == "approved",
        Upload.user_id == CatalogSubmission.reviewed_by_id,
        Upload.kind == "catalog_icon",
        Upload.status == "catalog_icon",
    )
    return await session.scalar(
        _cover(submission_id, upload_id)
        .options(undefer(Upload.storage_backend), undefer(Upload.media_type))
        .where(or_(_pending(), approved))
    )


# 与主站生成的封面和补偿删除的缩略图键一致；不接受绝对路径、转义符或路径回退。
_COVER = re.compile(r"catalog-submissions/[0-9]{4}/[0-9]{2}/[0-9a-f]{32}\.webp")
_THUMBNAIL = re.compile(rf"_thumbnails/{_COVER.pattern}\.webp")


def _check_key(key: str, *, thumbnail: bool) -> None:
    """核实数据库对象键；仅允许封面本身和清理时对应的缩略图。"""
    if not _COVER.fullmatch(key) and not (thumbnail and _THUMBNAIL.fullmatch(key)):
        raise NotFoundError("upload_not_found", "Upload not found")


class _LocalCovers(LocalUploadStorage):
    def path_for(self, key: str) -> Path:
        """逐次复核本地对象位置，拒绝借目录内的符号链接串读其他上传。"""
        _check_key(key, thumbnail=True)
        path = super().path_for(key)
        if path != self.root() / key:
            raise NotFoundError("upload_not_found", "Upload not found")
        return path


class _S3Covers(S3UploadStorage):
    def _request(
        self, method: str, key: str, *, body: bytes = b"", content_type: str | None = None,
    ) -> bytes:
        """签名前限定对象键；缩略图只供原上传失败补偿删除。"""
        _check_key(key, thumbnail=method == "DELETE")
        return super()._request(method, key, body=body, content_type=content_type)


class _ScopedCovers:
    """沿用数据库中原有 s3 后端值，访问动作取决于当前请求，不允许跨用途复用。"""

    def __init__(self, access: CoverAccess) -> None:
        """单独保存原图和失败清理的临时能力，不能与长期凭据互换。"""
        self.access = access

    def read(self, key: str) -> bytes:
        """审核仅可读取通过归属检查的原图，拒绝使用投稿权限读取。"""
        _check_key(key, thumbnail=False)
        if self.access.cleanup is not None:
            raise storage_unavailable_error()
        return ScopedR2Storage(self.access.original).read(key)

    def write(self, key: str, content: bytes, media_type: str) -> None:
        """只落库前已压缩的原图，不可用审核凭据写入。"""
        _check_key(key, thumbnail=False)
        if self.access.cleanup is None or media_type != "image/webp":
            raise storage_unavailable_error()
        ScopedR2Storage(self.access.original).write(key, content, media_type)

    def delete(self, key: str) -> None:
        """投稿失败时原图和缩略图通过不同的受限令牌清理。"""
        _check_key(key, thumbnail=True)
        if self.access.cleanup is None:
            raise storage_unavailable_error()
        grant = self.access.cleanup if _THUMBNAIL.fullmatch(key) else self.access.original
        ScopedR2Storage(grant).delete(key)


class CatalogUploadService(UploadService):
    """复用主站封面校验、压缩、入库和失败清理，只收窄存储访问范围。"""

    def _storage_for_backend(
        self, backend: str,
    ) -> LocalUploadStorage | S3UploadStorage | _ScopedCovers:
        """按记录中实际存储后端选择受限适配器，历史封面不随默认后端切换。"""
        if getattr(self.settings, "catalog_r2_scoped", False):
            # 空授权、历史本地对象或错误后端都不能降级为进程环境中的通用存储。
            if backend != "s3" or self.settings._cover_access is None:
                raise storage_unavailable_error()
            return _ScopedCovers(self.settings._cover_access)
        if backend == "local":
            return _LocalCovers(self.settings)
        if backend == "s3":
            return _S3Covers(self.settings)
        return super()._storage_for_backend(backend)


def require_catalog_storage(settings: CatalogRuntime) -> None:
    """仅独立进程启动时检查存储配置，不创建目录、写探针或访问对象存储。"""
    if "upload_storage_backend" not in settings.model_fields_set:
        raise RuntimeError("Catalog storage backend must be explicit")
    if getattr(settings, "catalog_r2_scoped", False):
        if settings.upload_storage_backend != "s3" or any(
            key.startswith("upload_s3_") for key in settings.model_fields_set
        ):
            raise RuntimeError("unexpected_catalog_storage_credentials")
        return
    if settings.upload_storage_backend == "s3":
        storage = _S3Covers(settings)
        if (
            storage.endpoint.scheme != "https"
            or not storage.endpoint.hostname
            or storage.endpoint.username is not None
            or not math.isfinite(storage.timeout)
            or storage.timeout <= 0
        ):
            raise RuntimeError("Invalid catalog object storage configuration")
        return

    root = Path(settings.upload_storage_path)
    if (
        settings.upload_storage_backend != "local"
        or "upload_storage_path" not in settings.model_fields_set
        or not root.is_absolute()
        or root == root.parent
        or root.resolve() != root
    ):
        raise RuntimeError("Invalid catalog upload root")

    # 只允许容器进程写两处挂载；挂载来源和主站共享清理能力由部署方另核。
    for parent in (root, root / "_thumbnails"):
        directory = parent / "catalog-submissions"
        if (
            os.access(parent, os.W_OK)
            or not directory.is_dir()
            or directory.resolve() != directory
            or not os.access(directory, os.R_OK | os.W_OK | os.X_OK)
        ):
            raise RuntimeError("Invalid catalog upload directory permissions")
