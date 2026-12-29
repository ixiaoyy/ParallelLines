"""空间图片的无库回归：真实图片编解码和临时卷，数据库使用会话替身。"""

from datetime import timedelta
from io import BytesIO
from unittest.mock import AsyncMock, MagicMock

import pytest
from fastapi import UploadFile
from PIL import Image
from sqlalchemy.dialects import mysql
from sqlalchemy.ext.asyncio import AsyncSession

from app.api.v1.uploads import get_upload_content, get_upload_thumbnail, upload_file
from app.core.config import Settings
from app.core.exceptions import NotFoundError, ValidationError
from app.db.base import utcnow
from app.migrate_uploads_to_s3 import batch_statement, count_statement, parse_args
from app.models.space import SpaceJournalEntry
from app.models.upload import Upload
from app.models.user import User
from app.schemas.space import SpaceJournalCreateRequest, SpaceJournalUpdateRequest
from app.services.admin import SiteSettingService
from app.services.spam import SpamPreventionService
from app.services.uploads import UploadService
from community_api.space.service import SpaceWorkspaceService

URL = "/uploads/12/content"


def sql(statement):
    """只编译 MySQL 查询形状，验证锁与过滤条件，不执行 SQL。"""
    return str(statement.compile(dialect=mysql.dialect(), compile_kwargs={"literal_binds": True}))


def picture(format_name="PNG"):
    """生成小尺寸图片字节，避免使用远端样例。"""
    data = BytesIO()
    Image.new("RGB", (12, 8), "#388cce").save(data, format_name)
    return data.getvalue()


@pytest.fixture
def session():
    """模拟数据库分配主键与时间戳，其他读结果由各用例提供。"""
    fake = MagicMock(spec=AsyncSession)

    def flush():
        obj = fake.add.call_args.args[0]
        obj.id = "12" if isinstance(obj, Upload) else "8"
        obj.created_at = obj.updated_at = utcnow()

    fake.flush.side_effect = flush
    return fake


@pytest.fixture
def owner():
    return User(id="7", username="owner", status="active", level=1)


@pytest.fixture
def pending():
    return Upload(
        id="12", kind="space_image", user_id="7", status="temporary", storage_backend="local",
        is_image=True, expires_at=utcnow() + timedelta(hours=1),
    )


@pytest.fixture
def entry():
    return SpaceJournalEntry(
        id="8", user_id="7", visibility="public", media_urls=[URL], entry_date="2026-12-12",
        title="", content="正文", created_at=utcnow(), updated_at=utcnow(),
    )


@pytest.mark.parametrize("format_name", ["PNG", "JPEG", "GIF", "WEBP"])
async def test_private_storage_even_with_public_s3(
    session, owner, tmp_path, monkeypatch, format_name
):
    """真实走上传、原图、缩略图和绑定入口；公开存储配置也不能返回 CDN 直链。"""
    settings = Settings(
        _env_file=None, upload_storage_backend="s3", upload_public_cdn_urls=True,
        upload_storage_path=str(tmp_path), upload_cdn_base_url="https://example.invalid",
    )
    enforce = AsyncMock()
    monkeypatch.setattr(SpamPreventionService, "enforce_upload", enforce)
    monkeypatch.setattr(SiteSettingService, "upload_limit_bytes", AsyncMock(return_value=4096))
    data = picture(format_name)
    original = UploadFile(BytesIO(data), filename="upload." + format_name.lower())
    result = await upload_file(None, session, settings, owner, original, kind="space_image")
    image = session.add.call_args.args[0]
    enforce.assert_awaited_once()
    assert result.data.url == URL
    assert image.storage_backend == "local" and image.status == "temporary"
    assert image.expires_at > utcnow()
    session.scalar.return_value = image
    with pytest.raises(NotFoundError):
        await get_upload_thumbnail("12", session, settings, None)
    preview = await get_upload_content("12", session, settings, owner, False)
    assert preview.body == data and preview.headers["cache-control"] == "private, no-store"

    session.scalars.return_value = [image]
    created = await SpaceWorkspaceService(session).create_journal(
        owner, SpaceJournalCreateRequest(
            entry_date="2026-12-12", content="新动态", visibility="public", media_urls=[URL]
        ),
    )
    bound_entry = session.add.call_args.args[0]
    assert image.space_journal_id == created.id == "8"
    assert image.status == "attached" and image.expires_at is None
    assert created.media_urls == [URL]
    session.scalar.side_effect = [image, bound_entry, image, bound_entry]
    content = await get_upload_content("12", session, settings, None, False)
    thumb = await get_upload_thumbnail("12", session, settings, None)
    assert content.body == data
    assert thumb.body.startswith(b"RIFF") and thumb.body[8:12] == b"WEBP"
    for response in [content, thumb]:
        assert response.status_code == 200
        assert response.headers["cache-control"] == "private, no-store"
        assert "location" not in response.headers


@pytest.mark.parametrize(
    ("name", "data"), [("fake.png", b"\x89PNG\r\n\x1a\n"), ("book.pdf", b"%PDF-1.4")]
)
async def test_non_image_not_stored(session, owner, monkeypatch, name, data):
    """附件可收的 PDF 或只有签名字节的文件，不能用作空间图。"""
    monkeypatch.setattr(SpamPreventionService, "enforce_upload", AsyncMock())
    monkeypatch.setattr(SiteSettingService, "upload_limit_bytes", AsyncMock(return_value=1024))
    with pytest.raises(ValidationError):
        await UploadService(session, Settings(_env_file=None)).create_space_image(
            UploadFile(BytesIO(data), filename=name), owner
        )
    session.add.assert_not_called()


@pytest.mark.parametrize(
    ("scope", "viewer_id", "mutual_count", "locked", "allowed"),
    [
        ("public", None, None, False, True),
        ("public", "7", None, True, False),
        ("public", "9", None, True, False),
        ("friends", None, None, False, False),
        ("friends", "9", 1, False, False),
        ("friends", "9", 2, False, True),
        ("private", None, None, False, False),
        ("private", "9", None, False, False),
        ("private", "7", None, False, True),
    ],
)
async def test_visibility_at_read_time(
    session, pending, entry, scope, viewer_id, mutual_count, locked, allowed
):
    """动态收回、互关解除或尚未拆封时，旧链接不得读取图片。"""
    pending.status, pending.space_journal_id, pending.expires_at = "attached", entry.id, None
    entry.visibility = scope
    entry.unlock_at = "9999-12-31" if locked else None
    viewer = User(id=viewer_id) if viewer_id else None
    session.scalar.side_effect = [pending, entry, mutual_count]
    service = UploadService(session, Settings(_env_file=None))
    if allowed:
        assert await service.get_upload_for_delivery(pending.id, viewer) is pending
    else:
        with pytest.raises(NotFoundError) as failure:
            await service.get_upload_for_delivery(pending.id, viewer)
        assert failure.value.code == "upload_not_found"
    query = sql(session.scalar.await_args_list[1].args[0])
    assert "users.status = 'active'" in query and "space_journal_entries.user_id = 7" in query


async def test_only_own_new_files_may_bind(session, owner, pending):
    """单批核对所有新增图片，拒绝过期、其他用途、已绑定及不可用的图片。"""
    payload = SpaceJournalCreateRequest(
        entry_date="2026-12-12", content="图文", media_urls=[URL, "/uploads/13/content"]
    )
    service = SpaceWorkspaceService(session)
    # 其他用户或用途的图片由数据库条件过滤；首图也不能在第二张失败前提交。
    session.scalars.return_value = [pending]
    with pytest.raises(ValidationError):
        await service.create_journal(owner, payload)
    query = sql(session.scalars.await_args.args[0])
    assert "uploads.id IN (12, 13)" in query and "FOR UPDATE" in query
    assert "uploads.storage_key" not in query and "uploads.original_filename" not in query
    assert "uploads.user_id = 7" in query and "uploads.kind = 'space_image'" in query
    assert pending.status == "temporary" and pending.space_journal_id is None
    payload.media_urls = [URL]
    pending.expires_at = utcnow() - timedelta(hours=1)
    with pytest.raises(ValidationError):
        await service.create_journal(owner, payload)
    with pytest.raises(NotFoundError):
        await service.require_image_access(pending, owner)
    pending.status, pending.space_journal_id, pending.expires_at = "attached", "55", None
    with pytest.raises(ValidationError):
        await service.create_journal(owner, payload)
    session.commit.assert_not_called()


async def test_replacement_and_delete_preserve_legacy(session, owner, pending, entry):
    """编辑不认领历史 URL；仅移除已绑定的空间图片，删除动态时也需解绑。"""
    legacy = "https://example.invalid/old.jpg"
    entry.media_urls = [legacy]
    session.get.return_value = entry
    service = SpaceWorkspaceService(session)
    session.scalars.return_value = [pending]
    await service.update_journal(
        owner, entry.id, SpaceJournalUpdateRequest(media_urls=[legacy, URL])
    )
    assert entry.media_urls == [legacy, URL]
    assert pending.space_journal_id == entry.id and pending.expires_at is None
    assert session.get.await_args.kwargs["with_for_update"] is True
    await service.update_journal(owner, entry.id, SpaceJournalUpdateRequest(media_urls=[URL]))
    assert pending.status == "attached"
    for bad in [[URL, URL], [legacy], ["https://example.invalid" + URL]]:
        with pytest.raises(ValidationError):
            await service.update_journal(
                owner, entry.id, SpaceJournalUpdateRequest(media_urls=bad)
            )
    assert entry.media_urls == [URL]
    await service.delete_journal(owner, entry.id)
    assert pending.space_journal_id is None and pending.expires_at <= utcnow()
    assert pending.status == "temporary"
    with pytest.raises(NotFoundError):
        await service.require_image_access(pending, owner)
    session.delete.assert_awaited_once_with(entry)


async def test_cleanup_rechecks_only_unbound_and_expired(session, pending, monkeypatch):
    """并发已绑定的图片跳过；仍过期的临时图和现有附件按原流程回收。"""
    existing = Upload(id="10", kind="post_attachment", status="temporary")
    claimed = Upload(id="11", kind="space_image", status="attached", space_journal_id="7")
    session.scalars.side_effect = [[existing, claimed, pending], [pending]]
    service = UploadService(session, Settings(_env_file=None))
    remove = MagicMock()
    monkeypatch.setattr(service, "delete_upload_files", remove)
    assert await service.cleanup_expired_temporary_uploads() == 2
    assert [call.args[0].id for call in remove.call_args_list] == ["10", "12"]
    sql_text = sql(session.scalars.await_args.args[0])
    assert "FOR UPDATE SKIP LOCKED" in sql_text
    assert "space_journal_id IS NULL" in sql_text and "expires_at <" in sql_text
    assert "status = 'temporary'" in sql_text


def test_space_media_excluded_from_s3_migration():
    """只检查计数与查询形态，不执行迁移。"""
    options = parse_args(["--all-files", "--include-deleted"])
    for statement in [count_statement(options), batch_statement(options, None, 10)]:
        assert "uploads.kind != 'space_image'" in sql(statement)
