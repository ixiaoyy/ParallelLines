"""主站上传权限、业务绑定、交付与过期清理。"""

from __future__ import annotations

import asyncio
import re
from dataclasses import dataclass
from io import BytesIO
from pathlib import Path
from urllib.parse import quote, unquote, urlsplit, urlunsplit

from fastapi import UploadFile
from PIL import Image, ImageOps, UnidentifiedImageError
from sqlalchemy import or_, select
from sqlalchemy.orm import noload, selectinload
from starlette.requests import Request

from app.core.exceptions import NotFoundError, PermissionDeniedError, ValidationError
from app.core.permissions import is_admin
from app.db.base import utcnow
from app.models.catalog import CatalogCategory, CatalogProject
from app.models.forum import Board, Post, Topic
from app.models.upload import Upload
from app.models.user import User
from app.services.account_commands import set_user_avatar_url
from app.services.admin import SiteSettingService
from app.services.board_access import can_access_board as user_can_access_board
from app.services.space import SpaceService
from app.services.spam import SpamPreventionService
from app.services.upload_formats import ALLOWED_BINARY_SIGNATURES as ALLOWED_BINARY_SIGNATURES
from app.services.upload_formats import ALLOWED_TEXT_EXTENSIONS as ALLOWED_TEXT_EXTENSIONS
from app.services.upload_formats import DISALLOWED_EXTENSIONS as DISALLOWED_EXTENSIONS
from app.services.upload_formats import SAFE_FILENAME_PATTERN as SAFE_FILENAME_PATTERN
from app.services.upload_formats import declared_matches as declared_matches
from app.services.upload_formats import extension_for_media_type as extension_for_media_type
from app.services.upload_formats import sanitize_filename as sanitize_filename
from app.services.upload_formats import sniff_by_extension as sniff_by_extension
from app.services.upload_formats import sniff_media_type as sniff_media_type
from app.services.upload_formats import storage_key_for as storage_key_for
from app.services.upload_objects import (
    CATALOG_SUBMISSION_COVER_MAX_BYTES as CATALOG_SUBMISSION_COVER_MAX_BYTES,
)
from app.services.upload_objects import (
    CATALOG_SUBMISSION_COVER_MAX_SIZE as CATALOG_SUBMISSION_COVER_MAX_SIZE,
)
from app.services.upload_objects import IMAGE_MEDIA_TYPES, UploadContent, UploadObjects
from app.services.upload_objects import THUMBNAIL_DIRECTORY as THUMBNAIL_DIRECTORY
from app.services.upload_storage import LocalUploadStorage
from app.services.upload_storage import S3UploadStorage as S3UploadStorage
from app.services.upload_storage import storage_unavailable_error as storage_unavailable_error

UPLOAD_REFERENCE_PATTERN = re.compile(
    r"(?:/api/v1)?/uploads/("
    r"[1-9][0-9]*|"
    r"[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-"
    r"[0-9a-fA-F]{4}-[0-9a-fA-F]{12}"
    r")/content"
)
CDN_OBJECT_KEY_PATTERN = re.compile(r"^[A-Za-z0-9][A-Za-z0-9._~!$&'()*+,;=:@/%-]*$")
THUMBNAIL_MAX_SIZE = (360, 520)
THUMBNAIL_MEDIA_TYPE = "image/webp"


@dataclass(frozen=True)
class UploadThumbnail:
    upload: Upload
    content: bytes
    media_type: str = THUMBNAIL_MEDIA_TYPE


@dataclass(frozen=True)
class UploadReferences:
    """Upload references extracted from one Markdown body.

    Key fields are API upload IDs and CDN storage keys. Return value is immutable
    data for attachment binding. Side effect: none.
    """

    ids: list[str]
    storage_keys: list[str]

    def count(self) -> int:
        """Return the number of distinct upload references found in Markdown.

        Key parameters: none. Return value is the unique ID/key count. Side
        effect: none.
        """
        return len(self.ids) + len(self.storage_keys)


class UploadService(UploadObjects):
    """主站上传业务入口；目录只依赖底层已授权的对象操作。"""

    async def create_post_upload(
        self,
        file: UploadFile,
        current_user: User,
        request: Request | None = None,
    ) -> Upload:
        return await self._create_upload(
            file, current_user, kind="post_attachment", request=request
        )

    async def create_space_image(
        self, file: UploadFile, current_user: User, request: Request | None = None
    ) -> Upload:
        """按原上传限额和防滥用规则接收本人的空间图片；提交并返回待绑定的临时附件。"""
        upload = await self._create_upload(
            file, current_user, kind="space_image", request=request
        )
        await self.session.commit()
        return upload

    async def update_avatar(
        self,
        file: UploadFile,
        current_user: User,
        request: Request | None = None,
    ) -> Upload:
        upload = await self._create_upload(file, current_user, kind="avatar", request=request)
        upload.status = "avatar"
        set_user_avatar_url(current_user, f"/uploads/{upload.id}/content")
        await self.session.commit()
        return upload

    async def create_catalog_icon(
        self,
        file: UploadFile,
        current_user: User,
        request: Request | None = None,
    ) -> Upload:
        """仅允许管理员暂存目录图标，待分类或项目保存后再公开。"""

        if not is_admin(current_user):
            raise PermissionDeniedError()
        upload = await self._create_upload(
            file, current_user, kind="catalog_icon", request=request
        )
        await self.session.commit()
        return upload

    async def attach_uploads_to_post(
        self,
        raw_md: str,
        *,
        post: Post,
        topic: Topic,
        board: Board,
        current_user: User,
    ) -> None:
        upload_refs = extract_upload_references(
            raw_md,
            cdn_base_url=self.settings.upload_cdn_base_url,
        )
        if upload_refs.count() > self.settings.upload_max_files_per_post:
            raise ValidationError(
                "upload_count_exceeded",
                "Too many uploads referenced by this post",
                {"max_files": self.settings.upload_max_files_per_post},
            )
        if upload_refs.count() == 0:
            return

        predicates = []
        if upload_refs.ids:
            predicates.append(Upload.id.in_(upload_refs.ids))
        if upload_refs.storage_keys:
            predicates.append(Upload.storage_key.in_(upload_refs.storage_keys))
        result = await self.session.scalars(select(Upload).where(or_(*predicates)))
        uploads_by_id = {upload.id: upload for upload in result}
        uploads_by_key = {upload.storage_key: upload for upload in uploads_by_id.values()}
        missing_ids = [upload_id for upload_id in upload_refs.ids if upload_id not in uploads_by_id]
        missing_keys = [
            storage_key
            for storage_key in upload_refs.storage_keys
            if storage_key not in uploads_by_key
        ]
        if missing_ids or missing_keys:
            raise NotFoundError("upload_not_found", "Upload not found")

        for upload in uploads_by_id.values():
            if upload.kind != "post_attachment":
                raise ValidationError("upload_invalid_kind", "Upload cannot be attached to a post")
            if upload.deleted_at is not None or upload.status == "deleted":
                raise NotFoundError("upload_not_found", "Upload not found")
            if upload.user_id != current_user.id and upload.post_id != post.id:
                raise PermissionDeniedError("upload_forbidden", "Upload permission required")
            if upload.post_id and upload.post_id != post.id:
                raise ValidationError(
                    "upload_already_attached",
                    "Upload is attached to another post",
                )

            upload.board_id = board.id
            upload.topic_id = topic.id
            upload.post_id = post.id
            upload.status = "attached"
            upload.expires_at = None

    async def get_upload_content(
        self,
        upload_id: str,
        current_user: User | None,
    ) -> UploadContent:
        upload = await self.get_upload_for_delivery(upload_id, current_user)
        return await self.read_upload_content(upload)

    async def get_upload_for_delivery(
        self,
        upload_id: str,
        current_user: User | None,
    ) -> Upload:
        """Load one upload row after applying its read-access policy.

        Key parameters are the upload ID and optional current user. Return value is
        the upload model with attachment relationships loaded. Side effect: raises
        not-found for deleted or unauthorized objects.
        """
        upload = await self.session.scalar(
            select(Upload)
            .options(
                selectinload(Upload.post).selectinload(Post.topic).selectinload(Topic.board),
                selectinload(Upload.board),
            )
            .where(Upload.id == upload_id)
        )
        if not upload or upload.deleted_at is not None or upload.status == "deleted":
            raise NotFoundError("upload_not_found", "Upload not found")

        if upload.kind == "catalog_submission_cover":
            # 游客封面只走管理员审核预览，不能经通用上传接口或 CDN 重定向读取。
            raise NotFoundError("upload_not_found", "Upload not found")
        if upload.kind == "space_image":
            # 原图与缩略图同一入口，读取存储之前按动态当前可见范围重新检查。
            await SpaceService(self.session).require_image_access(upload, current_user)
        elif upload.kind == "catalog_icon":
            await self._require_catalog_icon_access(upload, current_user)
        elif upload.kind != "avatar":
            await self._require_attachment_access(upload, current_user)

        return upload

    async def get_upload_thumbnail(
        self,
        upload_id: str,
        current_user: User | None,
    ) -> UploadThumbnail:
        """Return or lazily generate a small WebP thumbnail for an uploaded image.

        Key parameters mirror `get_upload_content`, including ACL checks. Return value
        is thumbnail bytes plus upload metadata. A cache hit reads only the thumbnail;
        a miss reads the original and writes the generated thumbnail to storage.
        """
        upload = await self.get_upload_for_delivery(upload_id, current_user)
        if not upload.is_image:
            raise NotFoundError("upload_not_found", "Upload not found")

        storage = self._storage_for_upload(upload)
        thumbnail_key = self.thumbnail_key_for(upload)
        try:
            thumbnail_content = await asyncio.to_thread(storage.read, thumbnail_key)
        except NotFoundError:
            content = await self.read_upload_content(upload)
            thumbnail_content = self._generate_thumbnail(content.content)
            await asyncio.to_thread(
                storage.write,
                thumbnail_key,
                thumbnail_content,
                THUMBNAIL_MEDIA_TYPE,
            )
        return UploadThumbnail(upload=upload, content=thumbnail_content)

    async def cleanup_expired_temporary_uploads(self) -> int:
        now = utcnow()
        result = await self.session.scalars(
            select(Upload).where(
                Upload.status == "temporary",
                Upload.expires_at.is_not(None),
                Upload.expires_at < now,
            )
        )
        uploads = list(result)
        # 已经开始绑定但尚未提交的照片可能在旧快照里显示过期。先处理原有附件，
        # 再锁定并重新核对本批空间图片，避免持有图片锁等待其他附件的远端存储。
        space_ids = [upload.id for upload in uploads if upload.kind == "space_image"]
        for upload in uploads:
            if upload.kind == "space_image":
                continue
            upload.status = "deleted"
            upload.deleted_at = now
            await asyncio.to_thread(self.delete_upload_files, upload)
        count = len(uploads) - len(space_ids)
        if space_ids:
            expired = await self.session.scalars(
                select(Upload)
                .options(noload("*"))
                .where(
                    Upload.id.in_(space_ids),
                    Upload.kind == "space_image",
                    Upload.status == "temporary",
                    Upload.space_journal_id.is_(None),
                    Upload.expires_at < now,
                )
                .order_by(Upload.id)
                .with_for_update(skip_locked=True)
                .execution_options(populate_existing=True)
            )
            for upload in expired:
                upload.status = "deleted"
                upload.deleted_at = now
                await asyncio.to_thread(self.delete_upload_files, upload)
                count += 1
        await self.session.commit()
        return count

    def public_upload_url(self, upload: Upload, *, thumbnail: bool = False) -> str | None:
        """Return the public CDN URL for an S3-backed upload when configured.

        Key parameters are the upload row and whether the cached thumbnail object
        should be addressed. Return value is an absolute CDN URL or none. Side
        effect: none.
        """
        # 不向客户端暴露空间图片的底层对象地址，包含原图、缩略图和上传回执。
        if upload.kind == "space_image":
            return None
        if upload.storage_backend != "s3" or not self.settings.upload_cdn_base_url:
            return None
        storage_key = self.thumbnail_key_for(upload) if thumbnail else upload.storage_key
        return public_storage_url(self.settings.upload_cdn_base_url, storage_key)

    def local_path_for(self, upload: Upload) -> Path:
        """Return the absolute local path for an upload storage key.

        Key parameter: `upload` supplies the stored relative key. Return value is an
        absolute path inside the configured upload root. Side effect: validates path
        containment and raises `upload_not_found` on traversal.
        """
        return LocalUploadStorage(self.settings).path_for(upload.storage_key)

    def thumbnail_path_for(self, upload: Upload) -> Path:
        """Return the absolute cached thumbnail path for an upload.

        Key parameter: `upload` supplies the stored relative key. Return value is a
        WebP sidecar path under `_thumbnails/`. Side effect: validates containment
        before callers create or read the file.
        """
        return LocalUploadStorage(self.settings).path_for(self.thumbnail_key_for(upload))

    async def _create_upload(
        self,
        file: UploadFile,
        current_user: User | None,
        *,
        kind: str,
        request: Request | None = None,
    ) -> Upload:
        # 保留旧入口的匿名投稿约束；任何普通附件都必须经过账号、防滥用和站点限额。
        if kind == "catalog_submission_cover":
            if current_user is not None:
                raise PermissionDeniedError()
            return await self.create_submission_cover(file)
        if current_user is None:
            raise PermissionDeniedError()
        await SpamPreventionService(self.session, self.settings).enforce_upload(
            request, current_user=current_user,
        )
        fallback = (
            self.settings.upload_max_avatar_bytes
            if kind in {"avatar", "catalog_icon"} else self.settings.upload_max_bytes
        )
        max_bytes = await SiteSettingService(self.session, self.settings).upload_limit_bytes(
            kind=kind, fallback=fallback,
        )
        content, filename, media_type = await self._read_file(file, max_bytes)
        if kind == "space_image":
            # 动态只收可解码图片；附件的文件头嗅探不能排除截断文件。
            await asyncio.to_thread(self._verify_space_image, content, media_type)
        if media_type not in IMAGE_MEDIA_TYPES:
            if kind == "avatar":
                raise ValidationError("avatar_must_be_image", "Avatar upload must be an image")
            if kind == "catalog_icon":
                raise ValidationError(
                    "catalog_icon_must_be_image", "请上传 PNG、JPG、GIF 或 WebP 图片。"
                )
        return await self._store(
            content, filename, media_type, user_id=current_user.id, kind=kind
        )

    @staticmethod
    def _verify_space_image(content: bytes, media_type: str) -> None:
        """核对图片字节与声明的格式；失败拒绝写入，不重编码原图或丢弃动画帧。"""
        try:
            with Image.open(BytesIO(content), formats=("JPEG", "PNG", "GIF", "WEBP")) as image:
                if Image.MIME.get(image.format) != media_type:
                    raise ValidationError("space_image_invalid", "图片实际格式与文件类型不符。")
                image.load()
        except (OSError, ValueError, SyntaxError, Image.DecompressionBombError) as exc:
            raise ValidationError(
                "space_image_invalid", "请上传有效的 PNG、JPG、GIF 或 WebP 图片。"
            ) from exc

    async def _require_attachment_access(
        self,
        upload: Upload,
        current_user: User | None,
    ) -> None:
        if upload.status == "temporary" or upload.post_id is None:
            if current_user is None or current_user.id != upload.user_id:
                raise NotFoundError("upload_not_found", "Upload not found")
            return

        post = upload.post
        if not post or post.deleted_at is not None:
            raise NotFoundError("upload_not_found", "Upload not found")
        topic = post.topic
        if not topic or topic.deleted_at is not None:
            raise NotFoundError("upload_not_found", "Upload not found")
        if not await self._can_access_board(topic.board, current_user):
            raise NotFoundError("upload_not_found", "Upload not found")

    async def _require_catalog_icon_access(
        self,
        upload: Upload,
        current_user: User | None,
    ) -> None:
        """仅公开已挂载到可见目录的图标；未挂载图标仅上传管理员可读取。"""

        if (
            current_user is not None
            and is_admin(current_user)
            and current_user.id == upload.user_id
        ):
            return
        if upload.status != "catalog_icon":
            raise NotFoundError("upload_not_found", "Upload not found")
        visible_category = await self.session.scalar(
            select(CatalogCategory.id).where(
                CatalogCategory.icon_upload_id == upload.id,
                CatalogCategory.is_visible.is_(True),
            )
        )
        if visible_category is not None:
            return
        visible_project = await self.session.scalar(
            select(CatalogProject.id)
            .join(CatalogCategory, CatalogCategory.id == CatalogProject.category_id)
            .where(
                CatalogProject.icon_upload_id == upload.id,
                CatalogProject.is_visible.is_(True),
                CatalogCategory.is_visible.is_(True),
            )
        )
        if visible_project is None:
            raise NotFoundError("upload_not_found", "Upload not found")

    def _storage_root(self) -> Path:
        """Return the absolute local upload root for legacy callers.

        Key parameters: none. Return value is a resolved local path. Side effect:
        none.
        """
        return LocalUploadStorage(self.settings).root()

    def _generate_thumbnail(self, source_content: bytes) -> bytes:
        """Generate a constrained WebP thumbnail for stored image bytes.

        Key parameter is the original image content. Return value is WebP bytes.
        Side effect: none beyond PIL decoding and encoding in memory.
        """
        try:
            with Image.open(BytesIO(source_content)) as source_image:
                image = ImageOps.exif_transpose(source_image)
                image.thumbnail(THUMBNAIL_MAX_SIZE, Image.Resampling.LANCZOS)
                image = self._to_thumbnail_rgb(image)
                output = BytesIO()
                image.save(output, "WEBP", quality=82, method=4)
                return output.getvalue()
        except (OSError, UnidentifiedImageError) as exc:
            raise NotFoundError("upload_not_found", "Upload not found") from exc

    async def _can_access_board(self, board: Board, current_user: User | None) -> bool:
        return await user_can_access_board(self.session, board, current_user)


def extract_upload_ids(raw_md: str) -> list[str]:
    """Return API upload IDs referenced by Markdown upload URLs.

    Key parameter is raw Markdown. Return value preserves first-seen order and
    removes duplicates. Side effect: none.
    """
    return extract_upload_references(raw_md).ids


def extract_upload_references(raw_md: str, *, cdn_base_url: str | None = None) -> UploadReferences:
    """Return upload IDs and configured CDN storage keys referenced by Markdown.

    Key parameters are raw Markdown and the optional public CDN base URL. Return
    value keeps unique references in first-seen order. Side effect: none.
    """
    seen: set[str] = set()
    ordered: list[str] = []
    for match in UPLOAD_REFERENCE_PATTERN.finditer(raw_md):
        upload_id = match.group(1).lower()
        if upload_id not in seen:
            seen.add(upload_id)
            ordered.append(upload_id)
    storage_keys = extract_cdn_storage_keys(raw_md, cdn_base_url=cdn_base_url)
    return UploadReferences(ids=ordered, storage_keys=storage_keys)


def extract_cdn_storage_keys(raw_md: str, *, cdn_base_url: str | None = None) -> list[str]:
    """Return storage keys referenced through the configured CDN domain.

    Key parameters are raw Markdown and optional CDN base URL. Return value is a
    unique ordered list of object keys. Side effect: none.
    """
    normalized_base = normalized_cdn_base_url(cdn_base_url)
    if not normalized_base:
        return []
    prefix = f"{re.escape(normalized_base)}/"
    pattern = re.compile(rf"{prefix}(?P<key>[^\s\]\"'<>?#)]+)")
    seen: set[str] = set()
    keys: list[str] = []
    for match in pattern.finditer(raw_md):
        storage_key = unquote(match.group("key")).lstrip("/")
        if (
            storage_key.startswith(f"{THUMBNAIL_DIRECTORY}/")
            or not CDN_OBJECT_KEY_PATTERN.fullmatch(storage_key)
            or storage_key in seen
        ):
            continue
        seen.add(storage_key)
        keys.append(storage_key)
    return keys


def public_storage_url(cdn_base_url: str, storage_key: str) -> str:
    """Build an absolute public CDN URL for one upload storage key.

    Key parameters are the CDN base URL and storage key. Return value is a URL with
    the key safely path-encoded. Side effect: none.
    """
    return f"{cdn_base_url.rstrip('/')}/{quote(storage_key, safe='/-_.~')}"


def normalized_cdn_base_url(cdn_base_url: str | None) -> str | None:
    """Normalize a CDN base URL before matching Markdown references.

    Key parameter is an optional configured base URL. Return value is the normalized
    URL without query, fragment, or trailing slash. Side effect: none.
    """
    if not cdn_base_url:
        return None
    parsed = urlsplit(cdn_base_url.rstrip("/"))
    if not parsed.scheme or not parsed.netloc:
        return None
    return urlunsplit((parsed.scheme, parsed.netloc, parsed.path.rstrip("/"), "", ""))


def content_disposition(filename: str, *, inline: bool) -> str:
    disposition = "inline" if inline else "attachment"
    return f"{disposition}; filename*=UTF-8''{quote(filename)}"
