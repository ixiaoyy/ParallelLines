"""Strict same-request JPEG input for optional Workspace vision requests."""

import base64
from io import BytesIO

from PIL import Image

from app.core.exceptions import AppError

IMAGE_PREFIX = "data:image/jpeg;base64,"
MAX_IMAGE_BYTES = 256 * 1024
MAX_IMAGE_SIDE = 1600
MAX_VISION_BODY_BYTES = 448 * 1024


def normalize_workspace_image(value: str, *, reference: bool = False) -> str:
    """重编码 JPEG 去除元数据；专属形象用较小上限，为同一请求中的新照片留出空间。"""
    limit = 64 * 1024 if reference else MAX_IMAGE_BYTES
    side = 640 if reference else MAX_IMAGE_SIDE
    try:
        if not value.startswith(IMAGE_PREFIX) or len(value) > len(IMAGE_PREFIX) + (
            (limit + 2) // 3 * 4
        ):
            raise ValueError
        raw = base64.b64decode(value.removeprefix(IMAGE_PREFIX), validate=True)
        if not raw or len(raw) > limit or not raw.endswith(b"\xff\xd9"):
            raise ValueError
        with Image.open(BytesIO(raw), formats=["JPEG"]) as image:
            if min(image.size) < 1 or max(image.size) > side:
                raise ValueError
            image.load()
            rgb = image.convert("RGB")
            # Copy pixels into a fresh object so no embedded metadata is forwarded.
            clean = Image.new("RGB", rgb.size)
            clean.paste(rgb)
            for quality in (85, 70, 55):
                output = BytesIO()
                clean.save(output, format="JPEG", quality=quality, optimize=True)
                if output.tell() <= limit:
                    return IMAGE_PREFIX + base64.b64encode(output.getvalue()).decode("ascii")
        raise ValueError
    except (ValueError, OSError, Image.DecompressionBombError):
        if reference:
            raise AppError(
                "life_reference_invalid",
                "形象副本无效，请重新保存或选择自由探索。",
                status_code=422,
            ) from None
        raise AppError(
            "workspace_ai_invalid_image",
            "仅支持符合尺寸和体积限制的 JPEG 图片。",
            status_code=422,
        ) from None
