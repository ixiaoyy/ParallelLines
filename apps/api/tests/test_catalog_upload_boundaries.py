"""独立运行：仅使用内存合成数据；不读取项目数据库或访问对象存储。"""

import base64
import unittest
from io import BytesIO
from types import SimpleNamespace
from unittest.mock import AsyncMock, patch

from fastapi import UploadFile
from sqlalchemy import create_engine, insert, update
from sqlalchemy.exc import InvalidRequestError
from sqlalchemy.orm import Session

from app.core.exceptions import NotFoundError
from app.models.catalog import CatalogSubmission
from app.models.upload import Upload
from app.services.uploads import S3UploadStorage
from catalog_api.uploads import (
    CatalogUploadService,
    catalog_icon,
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

    async def test_cover_storage_and_compensation_are_prefix_scoped(self):
        """合成 PNG 沿用主站处理，模拟 S3 传输并检查补偿范围，不发网络请求。"""
        settings = SimpleNamespace(
            model_fields_set={"upload_storage_backend"}, upload_storage_backend="s3",
            upload_s3_region="auto", upload_s3_bucket="test",
            upload_s3_endpoint_url="https://storage.invalid",
            upload_s3_access_key_id="offline", upload_s3_secret_access_key="offline",
            upload_s3_request_timeout_seconds=1,
        )
        require_catalog_storage(settings)
        # SQLite 不自增 BIGINT；显式分配测试 ID 模拟 MySQL。
        def add_upload(upload):
            """仅在内存表中为新封面分配主键。"""
            upload.id = "6"
            self.db.add(upload)

        service = CatalogUploadService(
            SimpleNamespace(add=add_upload, flush=AsyncMock(side_effect=self.db.flush)), settings
        )
        with patch.object(S3UploadStorage, "_request", return_value=b"") as request:
            upload = await service.create_submission_cover(
                UploadFile(file=BytesIO(PNG), filename="cover.png")
            )
            self.assertEqual(upload.status, "catalog_submission_cover")
            self.assertEqual(upload.media_type, "image/webp")
            self.assertIsNone(upload.user_id)
            self.assertEqual(request.call_args.kwargs["body"][8:12], b"WEBP")
            service.delete_upload_files(upload)
            self.assertEqual(
                [call.args for call in request.call_args_list],
                [("PUT", upload.storage_key), ("DELETE", upload.storage_key),
                 ("DELETE", f"_thumbnails/{upload.storage_key}.webp")],
            )
            request.reset_mock()
            for key in ("avatars/1.png", "catalog-submissions/../other", f"_thumbnails/{COVER}"):
                with self.assertRaises(NotFoundError):
                    service._storage_for_backend("s3").read(key)
            request.assert_not_called()

    def test_local_keys_reject_alternate_roots(self):
        """在文件访问前拒绝无关目录、编码转义和绝对路径。"""
        storage = CatalogUploadService(
            self.session, SimpleNamespace(upload_storage_path="uploads")
        )._storage_for_backend("local")
        for key in ("/" + COVER, "../" + COVER, "catalog-submissions/%2e%2e/foo", "posts/1.jpg"):
            with self.assertRaises(NotFoundError):
                storage.path_for(key)
