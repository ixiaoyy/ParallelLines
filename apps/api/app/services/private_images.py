"""非公开表单共用的单张静态图片存储，不注册公共上传或生成 CDN 链接。"""

import asyncio
from contextlib import asynccontextmanager
from secrets import token_hex
from typing import Literal

from fastapi import UploadFile

from app.core.config import Settings
from app.schemas.wish_tree import MAX_WISH_PHOTO_BYTES
from app.services.uploads import LocalUploadStorage
from app.services.wish_tree_photos import PHOTO_MEDIA_TYPE, encode_wish_photo


@asynccontextmanager
async def stored_image(
    settings: Settings, image: UploadFile | None, folder: Literal["dongjing", "feedback"]
):
    """按业务目录写入脱敏图并返回私有键；无图返回 None，落库失败只清本次文件。"""
    if image is None:
        yield None
        return
    data = await image.read(MAX_WISH_PHOTO_BYTES + 1)
    encoded = await asyncio.to_thread(encode_wish_photo, data)
    storage = LocalUploadStorage(settings)
    key = f"{folder}/{token_hex(24)}.webp"
    saved = False
    try:
        await asyncio.to_thread(storage.write, key, encoded, PHOTO_MEDIA_TYPE)
        yield key
        saved = True
    finally:
        if not saved:
            await asyncio.to_thread(storage.delete, key)
