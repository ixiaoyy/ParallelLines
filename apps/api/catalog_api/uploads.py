"""目录只访问已关联的投稿封面和当前管理员自己的目录图标。"""

from __future__ import annotations

import asyncio
import logging
import os
import re
import stat
from contextlib import ExitStack
from pathlib import Path
from typing import TYPE_CHECKING

from fastapi import UploadFile
from sqlalchemy import ColumnElement, Select, and_, or_, select
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy.orm import load_only, raiseload, undefer

from app.core.exceptions import NotFoundError
from app.models.catalog import CatalogSubmission
from app.models.upload import Upload
from app.services.upload_objects import UploadContent as UploadContent
from app.services.upload_objects import UploadObjects
from app.services.upload_storage import (
    LocalUploadStorage,
    S3UploadStorage,
    storage_unavailable_error,
)
from catalog_api.r2_access import COVER_KEY as _COVER
from catalog_api.r2_transport import ScopedR2Storage
from catalog_api.runtime_config import CatalogRuntime

if TYPE_CHECKING:
    from app.core.config import Settings

# 主站首次切换及回退都必须验证这个能力，不能回到向公开桶写待审图的旧版。
PRIVATE_SUBMISSION_COVERS = True
_CATALOG_UID = 10001
LOG = logging.getLogger(__name__)


def _image() -> Select[tuple[Upload]]:
    """限定有效图片，禁止顺带读取账号、圈子关系和无关附件列。"""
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
        _image().where(
            Upload.id == upload_id,
            Upload.user_id == user_id,
            Upload.kind == "catalog_icon",
            Upload.status.in_(("temporary", "catalog_icon")),
        )
    )


def _cover(submission_id: str) -> Select[tuple[Upload]]:
    """在同一条查询中复核投稿与封面归属，不单凭调用方给出的上传 ID 查附件。"""
    return (
        _image().select_from(Upload)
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
    row = await session.scalar(
        _cover(submission_id).where(Upload.id == upload_id, _pending())
    )
    # 审核成功后主站会公开提供该图片，转正前也必须检查原始对象键。
    return row if row is not None and _COVER.fullmatch(row.storage_key) else None


def _reviewable(submission_id: str) -> Select[tuple[Upload]]:
    """主站签发和独立目录获取图片时分别复核同一投稿的状态与归属。"""
    approved = and_(
        CatalogSubmission.status == "approved",
        Upload.user_id == CatalogSubmission.reviewed_by_id,
        Upload.kind == "catalog_icon",
        Upload.status == "catalog_icon",
    )
    return _cover(submission_id).where(or_(_pending(), approved))


async def legacy_review_key(session: AsyncSession, submission_id: str) -> str | None:
    """仅查询本次旧 S3 投稿原图的键；主站不用取联系信息、帖子内容或整个附件。"""
    key = await session.scalar(
        _reviewable(submission_id)
        .where(Upload.storage_backend == "s3")
        .with_only_columns(Upload.storage_key)
    )
    return key if key and _COVER.fullmatch(key) else None


async def review_cover(
    session: AsyncSession, submission_id: str, upload_id: str
) -> Upload | None:
    """管理员可预览待审和已通过稿件，已通过的封面归原审核人所有。"""
    return await session.scalar(
        _reviewable(submission_id)
        .options(undefer(Upload.storage_backend), undefer(Upload.media_type))
        .where(Upload.id == upload_id)
    )


# 与主站生成的封面和补偿删除的缩略图键一致；不接受绝对路径、转义符或路径回退。
_THUMBNAIL = re.compile(rf"_thumbnails/{_COVER.pattern}\.webp")


def _check_key(key: str, *, thumbnail: bool) -> None:
    """核实数据库对象键；仅允许封面本身和清理时对应的缩略图。"""
    if not _COVER.fullmatch(key) and not (thumbnail and _THUMBNAIL.fullmatch(key)):
        raise NotFoundError("upload_not_found", "Upload not found")


class _LocalCovers(LocalUploadStorage):
    created_key: str | None = None

    def path_for(self, key: str) -> Path:
        """逐次复核本地对象位置，拒绝借目录内的符号链接串读其他上传。"""
        _check_key(key, thumbnail=True)
        path = super().path_for(key)
        if path != self.root() / key:
            raise NotFoundError("upload_not_found", "Upload not found")
        return path

    def write(self, key: str, content: bytes, media_type: str) -> None:
        """只新建压缩后的 WebP 原图；不能覆盖旧对象，也不能向公开桶兜底。"""
        _check_key(key, thumbnail=False)
        path = self.path_for(key)
        if media_type != "image/webp":
            raise storage_unavailable_error()
        try:
            if (
                self.root() != Path("/var/lib/parallellines/uploads")
                and getattr(self.settings, "environment", "production") != "production"
            ):
                # 本地开发和隔离测试使用自己的临时上传根，不要求生产 UID。
                path.parent.mkdir(parents=True, exist_ok=True)
                with path.open("xb") as stream:
                    stream.write(content)
            else:
                self._write_private(path, content)
            self.created_key = key
        except OSError as exc:
            raise storage_unavailable_error() from exc

    def _write_private(self, path: Path, content: bytes) -> None:
        """主站与独立进程共用受控目录。只对本次新建的年月和文件设置属主，不修改上传根。"""
        if os.name != "posix":
            raise storage_unavailable_error()
        flags = os.O_RDONLY | os.O_DIRECTORY | os.O_NOFOLLOW
        with ExitStack() as stack:
            parent = os.open(self.root() / "catalog-submissions", flags)
            stack.callback(os.close, parent)
            _require_owner(parent)
            for part in path.parts[-3:-1]:
                try:
                    os.mkdir(part, 0o700, dir_fd=parent)
                    created = True
                except FileExistsError:
                    created = False
                parent = os.open(part, flags, dir_fd=parent)
                stack.callback(os.close, parent)
                if created and os.geteuid() == 0:
                    os.fchown(parent, _CATALOG_UID, _CATALOG_UID)
                _require_owner(parent)

            fd = os.open(
                path.name, os.O_WRONLY | os.O_NOFOLLOW | os.O_CREAT | os.O_EXCL,
                0o600, dir_fd=parent,
            )
            try:
                with os.fdopen(fd, "wb") as stream:
                    stream.write(content)
                    stream.flush()
                    if os.geteuid() == 0:
                        os.fchown(fd, _CATALOG_UID, _CATALOG_UID)
            except OSError:
                os.unlink(path.name, dir_fd=parent)
                raise


def _require_owner(fd: int) -> None:
    """已存在目录权限或属主不符时停写，不接管其他上传路径。"""
    info = os.fstat(fd)
    if (info.st_uid != _CATALOG_UID or info.st_gid != _CATALOG_UID
            or stat.S_IMODE(info.st_mode) != 0o700):
        raise storage_unavailable_error()


class _S3Covers(S3UploadStorage):
    def _request(
        self, method: str, key: str, *, body: bytes = b"", content_type: str | None = None,
    ) -> bytes:
        """组合入口只允许审核既有的旧 S3 投稿原图。"""
        _check_key(key, thumbnail=False)
        if method != "GET":
            raise storage_unavailable_error()
        return super()._request(method, key, body=body, content_type=content_type)


class CatalogUploadService(UploadObjects):
    """新投稿只落私有卷，历史预览由附件实际后端决定，不改变全站上传设置。"""

    def __init__(self, session: AsyncSession, settings: Settings | CatalogRuntime) -> None:
        """本地写入、数据库字段与失败补偿始终指向本次请求的私有上传目录。"""
        super().__init__(session, settings)
        self._local = _LocalCovers(self.settings)

    async def create_submission_cover(self, file: UploadFile) -> Upload:
        """沿用原校验、压缩和附件登记；最后一次 flush 失败时上层尚未拿到附件，单独清理。"""
        self._local.created_key = None
        try:
            return await super().create_submission_cover(file)
        except Exception:
            if self._local.created_key:
                try:
                    await asyncio.to_thread(self._local.delete, self._local.created_key)
                except Exception as exc:
                    LOG.error("catalog_local_cleanup_failed reason=%s", type(exc).__name__)
            raise

    def public_upload_url(self, upload: Upload, *, thumbnail: bool = False) -> None:
        """投稿原图和缩略图均不直出；旧 S3 记录也只能经审核预览，公开图由主站交付。"""
        return None

    def _storage_for_backend(self, backend: str) -> LocalUploadStorage | S3UploadStorage:
        """按记录的实际存储后端读取，缺少临时凭据时不得退到运行环境中的长期密钥。"""
        if backend == "local":
            return self._local
        if backend == "s3":
            if isinstance(self.settings, CatalogRuntime):
                if not self.settings.catalog_r2_scoped or self.settings._cover_access is None:
                    raise storage_unavailable_error()
                return ScopedR2Storage(self.settings._cover_access)
            return _S3Covers(self.settings)
        raise storage_unavailable_error()


def require_catalog_storage(settings: CatalogRuntime) -> None:
    """启动时只核实真实私有挂载和访问位，不创建目录、不接触对象存储。"""
    if (
        settings.upload_storage_backend != "local"
        or not {"upload_storage_path", "upload_storage_backend"} <= settings.model_fields_set
        or os.geteuid() != _CATALOG_UID
    ):
        raise RuntimeError("Invalid catalog upload root")
    root = Path(settings.upload_storage_path)
    if not root.is_absolute() or root == root.parent or root.resolve() != root:
        raise RuntimeError("Invalid catalog upload root")

    # 同一文件系统的 bind 挂载不一定被 ismount 识别。两条独立子树必须实际可写。
    mounts = {
        parts[4]: parts[5].split(",")
        for line in Path("/proc/self/mountinfo").read_text(encoding="utf8").splitlines()
        if len(parts := line.split()) >= 6
    }
    for parent in (root, root / "_thumbnails"):
        directory = parent / "catalog-submissions"
        info = directory.lstat()
        if (
            os.access(parent, os.W_OK)
            or not stat.S_ISDIR(info.st_mode)
            or info.st_uid != _CATALOG_UID or info.st_gid != _CATALOG_UID
            or stat.S_IMODE(info.st_mode) != 0o700 or "rw" not in mounts.get(str(directory), ())
            or directory.resolve() != directory
            or not os.access(directory, os.R_OK | os.W_OK | os.X_OK)
        ):
            raise RuntimeError("Invalid catalog upload directory permissions")
