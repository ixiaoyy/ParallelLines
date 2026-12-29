"""独立运行：仅使用内存合成数据；不读取项目数据库或访问对象存储。"""

import base64
import unittest
from io import BytesIO
from pathlib import Path
from tempfile import TemporaryDirectory
from types import SimpleNamespace
from unittest.mock import AsyncMock, patch

from fastapi import UploadFile
from sqlalchemy import create_engine, insert, update
from sqlalchemy.exc import InvalidRequestError
from sqlalchemy.orm import Session

from app.core.config import Settings
from app.core.exceptions import AppError, NotFoundError
from app.models.catalog import CatalogSubmission
from app.models.upload import Upload
from app.services.uploads import S3UploadStorage
from catalog_api.uploads import (
    CatalogUploadService,
    catalog_icon,
    legacy_review_key,
    pending_cover,
    require_catalog_storage,
    review_cover,
)

COVER = "catalog-submissions/2026/01/" + "a" * 32 + ".webp"
PNG = base64.b64decode(
    "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+/p9sAAAAASUVORK5CYII="
)


class CatalogUploadBoundaries(unittest.IsolatedAsyncioTestCase):
    def setUp(self):
        """只创建两张关联表；若 ORM 尝试加载用户或圈子数据，查询会失败。"""
        engine = create_engine("sqlite://")
        self.addCleanup(engine.dispose)
        Upload.__table__.create(engine)
        CatalogSubmission.__table__.create(engine)
        self.db = Session(engine)
        self.addCleanup(self.db.close)
        self.session = SimpleNamespace(scalar=AsyncMock(side_effect=self.db.scalar))
        self.db.execute(
            insert(Upload.__table__).values(
                id="1", original_filename="cover.webp", storage_key=COVER,
                media_type="image/webp", byte_size=32, sha256="0" * 64,
                kind="catalog_submission_cover", status="catalog_submission_cover", is_image=True,
            )
        )
        self.db.execute(
            insert(CatalogSubmission.__table__).values(
                id="2", category_name="category", project_name="project",
                destination_url="https://example.org", submitter_ip_digest="1" * 64,
                cover_upload_id="1", status="pending",
            )
        )

    async def test_approval_preserves_cover_and_does_not_load_accounts(self):
        """待审到通过只变身份和种类，保留原文件及管理员预览。"""
        self.assertIsNone(await pending_cover(self.session, "3", "1"))
        self.assertIsNone(await review_cover(self.session, "2", "3"))
        upload = await pending_cover(self.session, "2", "1")
        self.assertEqual(upload.storage_key, COVER)
        with self.assertRaises(InvalidRequestError):
            _ = upload.owner
        preview = await review_cover(self.session, "2", "1")
        self.assertEqual((preview.storage_backend, preview.media_type), ("local", "image/webp"))
        upload.kind = upload.status = "catalog_icon"
        upload.user_id = "4"
        self.db.execute(
            update(CatalogSubmission).values(status="approved", reviewed_by_id="4")
        )
        self.db.expunge_all()
        self.assertIsNone(await pending_cover(self.session, "2", "1"))
        self.assertEqual((await review_cover(self.session, "2", "1")).storage_key, COVER)
        self.assertIsNone(await catalog_icon(self.session, "1", "5"))
        self.assertEqual((await catalog_icon(self.session, "1", "4")).id, "1")
        self.db.execute(update(CatalogSubmission).values(reviewed_by_id="5"))
        self.assertIsNone(await review_cover(self.session, "2", "1"))

    async def test_reject_cross_scope_and_preserve_temporary_admin_icon(self):
        """拒绝误绑及跨类读取；主站普通临时图标仍可绑定但无需取文件。"""
        self.db.execute(update(Upload).values(user_id="5"))
        self.assertIsNone(await pending_cover(self.session, "2", "1"))
        self.assertIsNone(await review_cover(self.session, "2", "1"))
        self.db.execute(update(Upload).values(
            kind="catalog_icon", status="temporary", storage_key="2026/01/1.png"
        ))
        icon = await catalog_icon(self.session, "1", "5")
        with self.assertRaises(InvalidRequestError):
            _ = icon.storage_key
        self.db.execute(update(Upload).values(board_id="8"))
        self.assertIsNone(await catalog_icon(self.session, "1", "5"))
        self.assertIsNone(await review_cover(self.session, "2", "1"))

    async def test_legacy_key_follows_review_visibility(self):
        """只有真正的旧 S3 附件且通过现有归属检查才能进入签发链路。"""
        self.assertIsNone(await legacy_review_key(self.session, "2"))
        self.db.execute(update(Upload).values(storage_backend="s3"))
        self.assertEqual(await legacy_review_key(self.session, "2"), COVER)
        self.db.execute(update(CatalogSubmission).values(status="approved", reviewed_by_id="3"))
        self.assertIsNone(await legacy_review_key(self.session, "2"))
        self.db.execute(
            update(Upload).values(user_id="3", kind="catalog_icon", status="catalog_icon")
        )
        self.assertEqual(await legacy_review_key(self.session, "2"), COVER)
        self.db.execute(update(Upload).values(space_journal_id="4"))
        self.assertIsNone(await legacy_review_key(self.session, "2"))

    async def test_cover_storage_and_compensation_are_prefix_scoped(self):
        """全站默认 S3 时投稿仍保存本地 WebP，不回写配置、不发网络请求。"""
        with TemporaryDirectory() as folder, patch.object(S3UploadStorage, "_request") as cloud:
            settings = Settings(
                _env_file=None, environment="test", upload_storage_backend="s3",
                upload_storage_path=folder, upload_cdn_base_url="https://example.invalid",
            )
            # SQLite 不自增 BIGINT；显式分配测试 ID 模拟 MySQL。
            def add_upload(upload):
                upload.id = "6"
                self.db.add(upload)

            service = CatalogUploadService(
                SimpleNamespace(add=add_upload, flush=AsyncMock(side_effect=self.db.flush)),
                settings,
            )
            upload = await service.create_submission_cover(
                UploadFile(file=BytesIO(PNG), filename="cover.png")
            )
            self.assertEqual(upload.status, "catalog_submission_cover")
            self.assertEqual(upload.media_type, "image/webp")
            self.assertIsNone(upload.user_id)
            self.assertEqual(upload.storage_backend, "local")
            self.assertEqual(settings.upload_storage_backend, "s3")
            self.assertIsNone(service.public_upload_url(upload))
            path = Path(folder) / upload.storage_key
            self.assertEqual(path.read_bytes()[8:12], b"WEBP")
            preview = await service.read_upload_content(upload)
            self.assertEqual(preview.content, path.read_bytes())
            thumb = Path(folder) / service.thumbnail_key_for(upload)
            thumb.parent.mkdir(parents=True)
            thumb.write_bytes(preview.content)
            # 不覆盖已有图片。
            with self.assertRaises(AppError):
                storage = service._storage_for_backend("local")
                storage.write(upload.storage_key, b"other", "image/webp")
            self.assertEqual(path.read_bytes(), preview.content)
            service.delete_upload_files(upload)
            self.assertFalse(path.exists())
            self.assertFalse(thumb.exists())
            cloud.assert_not_called()

    async def test_post_write_flush_failure_recovers_only_new_file(self):
        """文件写完而附件最终写回失败时，投稿层尚无对象可清理，必须原处补偿。"""
        with TemporaryDirectory() as folder:
            settings = Settings(_env_file=None, environment="test", upload_storage_path=folder)
            session = SimpleNamespace(
                add=lambda _: None, flush=AsyncMock(side_effect=[None, RuntimeError("flush")]),
            )
            original = Path(folder) / COVER
            original.parent.mkdir(parents=True)
            original.write_bytes(b"existing")
            with self.assertRaisesRegex(RuntimeError, "flush"):
                await CatalogUploadService(session, settings).create_submission_cover(
                    UploadFile(file=BytesIO(PNG), filename="cover.png")
                )
            self.assertEqual(list(Path(folder).rglob("*.webp")), [original])
            self.assertEqual(original.read_bytes(), b"existing")

    async def test_storage_failure_never_writes_cloud(self):
        """生产环境未准备专属目录时停止，不代建、不回落到默认桶。"""
        with TemporaryDirectory() as folder, patch.object(S3UploadStorage, "_request") as cloud:
            settings = Settings(_env_file=None, environment="production",
                                upload_storage_backend="s3", upload_storage_path=folder)
            service = CatalogUploadService(
                SimpleNamespace(add=lambda row: None, flush=AsyncMock()), settings
            )
            with self.assertRaises(AppError):
                await service.create_submission_cover(
                    UploadFile(file=BytesIO(PNG), filename="cover.png")
                )
            self.assertEqual(list(Path(folder).iterdir()), [])
            cloud.assert_not_called()

    def test_standalone_rejects_s3_as_primary(self):
        """不能把旧配方自动解释成私有卷。"""
        with self.assertRaises(RuntimeError):
            require_catalog_storage(SimpleNamespace(upload_storage_backend="s3"))

    def test_local_keys_reject_alternate_roots(self):
        """在文件访问前拒绝无关目录、编码转义和绝对路径。"""
        storage = CatalogUploadService(
            self.session, SimpleNamespace(upload_storage_path="uploads")
        )._storage_for_backend("local")
        for key in ("/" + COVER, "../" + COVER, "catalog-submissions/%2e%2e/foo", "posts/1.jpg"):
            with self.assertRaises(NotFoundError):
                storage.path_for(key)
