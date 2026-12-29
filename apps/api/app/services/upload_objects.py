"""已授权附件的读写和同事务登记。调用方负责业务校验，不在这里装配站点权限。"""

from __future__ import annotations

import asyncio
import hashlib
from dataclasses import dataclass
from datetime import timedelta
from io import BytesIO
from pathlib import Path

from fastapi import UploadFile
from PIL import Image, ImageOps, UnidentifiedImageError
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.config import Settings, get_settings
from app.core.exceptions import AppError, ValidationError
from app.db.base import new_random_suffix, utcnow
from app.models.upload import Upload
from app.services.upload_formats import (
    extension_for_media_type,
    sanitize_filename,
    sniff_media_type,
    storage_key_for,
)
from app.services.upload_storage import LocalUploadStorage, S3UploadStorage

IMAGE_MEDIA_TYPES = {"image/png", "image/jpeg", "image/gif", "image/webp"}
THUMBNAIL_DIRECTORY = "_thumbnails"
CATALOG_SUBMISSION_COVER_MAX_BYTES = 2 * 1024 * 1024
CATALOG_SUBMISSION_COVER_MAX_SIZE = (1200, 800)


@dataclass(frozen=True)
class UploadContent:
    upload: Upload
    content: bytes


class UploadObjects:
    """存储、封面编码和附件登记，不依赖账号、反垃圾、后台或空间业务实现。"""

    def __init__(self, session: AsyncSession, settings: Settings | None = None) -> None:
        """Create an upload service bound to one database session.

        Key parameters are the async session and optional settings override. Return
        value is none. Side effect: stores collaborators for later upload work.
        """
        self.session = session
        self.settings = settings or get_settings()

    async def _read_file(self, file: UploadFile, max_bytes: int) -> tuple[bytes, str, str]:
        """只读取一次有上限的文件，按原始后缀和声明校验 MIME。"""
        content = await self._read_limited(file, max_bytes)
        filename = sanitize_filename(file.filename or "upload")
        media_type = sniff_media_type(
            content,
            filename=filename,
            declared_media_type=file.content_type,
        )
        return content, filename, media_type

    async def create_submission_cover(self, file: UploadFile) -> Upload:
        """暂存游客投稿封面；调用方须在同一事务内绑定待审投稿并提交。"""
        content, filename, media_type = await self._read_file(
            file, CATALOG_SUBMISSION_COVER_MAX_BYTES
        )
        if media_type not in IMAGE_MEDIA_TYPES:
            raise ValidationError(
                "catalog_icon_must_be_image", "请上传 PNG、JPG、GIF 或 WebP 图片。"
            )
        # 保留原封面编码规则，文件名不作为实际存储键。
        content = await asyncio.to_thread(self._optimized_catalog_cover, content)
        return await self._store(
            content, f"{Path(filename).stem[:240]}.webp", "image/webp",
            user_id=None, kind="catalog_submission_cover",
        )

    async def _store(
        self, content: bytes, filename: str, media_type: str, *, user_id: str | None, kind: str
    ) -> Upload:
        """根据已校验的内容登记唯一附件并写入对象，保留两次 flush，不提交业务事务。"""
        sha256 = hashlib.sha256(content).hexdigest()
        extension = extension_for_media_type(media_type, filename)
        upload = Upload(
            user_id=user_id,
            original_filename=filename,
            # 普通 S3 桶可能被 CDN 直读，空间图片和新投稿封面只能写私有卷。
            storage_backend=(
                "local"
                if kind in {"space_image", "catalog_submission_cover"}
                else self.settings.upload_storage_backend
            ),
            storage_key=storage_key_for(f"pending-{new_random_suffix(8)}", extension),
            media_type=media_type,
            byte_size=len(content),
            sha256=sha256,
            kind=kind,
            status="temporary",
            is_image=media_type in IMAGE_MEDIA_TYPES,
            expires_at=(
                utcnow() + timedelta(hours=self.settings.upload_temporary_ttl_hours)
                if kind in {"post_attachment", "catalog_icon", "space_image"}
                else None
            ),
        )
        self.session.add(upload)
        await self.session.flush()
        upload.storage_key = (
            f"catalog-submissions/{utcnow():%Y/%m}/{new_random_suffix(16)}{extension}"
            if kind == "catalog_submission_cover"
            else storage_key_for(upload.id, extension)
        )
        storage = self._storage_for_backend(upload.storage_backend)
        await asyncio.to_thread(storage.write, upload.storage_key, content, media_type)
        if kind == "catalog_submission_cover":
            # 待审期间不按普通临时文件清理；审核拒绝时再交给现有过期清理任务。
            upload.status = "catalog_submission_cover"
            upload.expires_at = None
        await self.session.flush()
        return upload

    async def read_upload_content(self, upload: Upload) -> UploadContent:
        """Read original upload bytes from the row's configured storage backend.

        Key parameter is an already authorized upload row. Return value combines
        metadata and bytes. Side effect: performs storage I/O in a worker thread.
        """
        storage = self._storage_for_upload(upload)
        content = await asyncio.to_thread(storage.read, upload.storage_key)
        return UploadContent(upload=upload, content=content)

    def thumbnail_key_for(self, upload: Upload) -> str:
        """Return the cached thumbnail object key for an upload.

        Key parameter is an upload model with a `storage_key`. Return value is the
        relative WebP sidecar key. Side effect: none.
        """
        return f"{THUMBNAIL_DIRECTORY}/{upload.storage_key}.webp"

    def delete_upload_files(self, upload: Upload) -> None:
        """Delete the original object and cached thumbnail for one upload.

        Key parameter is the upload model whose `storage_backend` and `storage_key`
        identify stored objects. Return value is none. Side effect: removes objects
        from local storage or S3-compatible storage.
        """
        storage = self._storage_for_upload(upload)
        storage.delete(upload.storage_key)
        storage.delete(self.thumbnail_key_for(upload))

    def _storage_for_upload(self, upload: Upload) -> LocalUploadStorage | S3UploadStorage:
        """Return the storage adapter recorded on an upload row.

        Key parameter is the upload model. Return value is a local or S3-compatible
        storage adapter. Side effect: validates backend configuration as needed.
        """
        return self._storage_for_backend(upload.storage_backend)

    def _storage_for_backend(self, backend: str) -> LocalUploadStorage | S3UploadStorage:
        """Return a storage adapter for a backend name.

        Key parameter is the backend string from settings or the database. Return
        value is a storage adapter. Side effect: raises a safe service error for
        unsupported or unconfigured backends.
        """
        if backend == "local":
            return LocalUploadStorage(self.settings)
        if backend == "s3":
            return S3UploadStorage(self.settings)
        raise AppError(
            "upload_storage_backend_unavailable",
            "Upload storage backend is not available",
            status_code=503,
        )

    def _optimized_catalog_cover(self, content: bytes) -> bytes:
        """将投稿图片压缩为宽高有界的静态 WebP 封面，返回编码后字节。"""

        try:
            with Image.open(BytesIO(content)) as source_image:
                image = ImageOps.exif_transpose(source_image)
                image.thumbnail(CATALOG_SUBMISSION_COVER_MAX_SIZE, Image.Resampling.LANCZOS)
                image = self._to_thumbnail_rgb(image)
                output = BytesIO()
                image.save(output, "WEBP", quality=78, method=4)
                return output.getvalue()
        except (OSError, UnidentifiedImageError, Image.DecompressionBombError) as exc:
            raise ValidationError(
                "catalog_icon_must_be_image", "请上传 PNG、JPG、GIF 或 WebP 图片。"
            ) from exc

    async def _read_limited(self, file: UploadFile, max_bytes: int) -> bytes:
        content = await file.read(max_bytes + 1)
        if len(content) > max_bytes:
            raise ValidationError(
                "upload_too_large",
                "Upload file is too large",
                {"max_bytes": max_bytes},
            )
        if not content:
            raise ValidationError("upload_empty", "Upload file is empty")
        return content

    def _to_thumbnail_rgb(self, image: Image.Image) -> Image.Image:
        """Convert an image to a WebP-safe RGB thumbnail canvas.

        Key parameter: `image` is a PIL image already resized for thumbnail use.
        Return value: RGB image with transparent pixels composited on white.
        Side effect: none.
        """
        if image.mode in {"RGBA", "LA"} or "transparency" in image.info:
            rgba = image.convert("RGBA")
            background = Image.new("RGBA", rgba.size, (255, 255, 255, 255))
            background.alpha_composite(rgba)
            return background.convert("RGB")
        return image.convert("RGB")
