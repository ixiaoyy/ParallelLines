"""Strict same-request JPEG input for optional Workspace vision requests."""

import base64
from io import BytesIO

from PIL import Image

from app.core.exceptions import AppError

IMAGE_PREFIX = "data:image/jpeg;base64,"
MAX_IMAGE_BYTES = 256 * 1024
MAX_IMAGE_SIDE = 1600
MAX_VISION_BODY_BYTES = 448 * 1024


def normalize_workspace_image(value: str) -> str:
    """Validate and re-encode a single JPEG; do not keep EXIF, URLs or image files."""
    try:
        if not value.startswith(IMAGE_PREFIX) or len(value) > len(IMAGE_PREFIX) + (
            (MAX_IMAGE_BYTES + 2) // 3 * 4
        ):
            raise ValueError
        raw = base64.b64decode(value.removeprefix(IMAGE_PREFIX), validate=True)
        if not raw or len(raw) > MAX_IMAGE_BYTES or not raw.endswith(b"\xff\xd9"):
            raise ValueError
        with Image.open(BytesIO(raw), formats=["JPEG"]) as image:
            if min(image.size) < 1 or max(image.size) > MAX_IMAGE_SIDE:
                raise ValueError
            image.load()
            rgb = image.convert("RGB")
            # Copy pixels into a fresh object so no embedded metadata is forwarded.
            clean = Image.new("RGB", rgb.size)
            clean.paste(rgb)
            for quality in (85, 70, 55):
                output = BytesIO()
                clean.save(output, format="JPEG", quality=quality, optimize=True)
                if output.tell() <= MAX_IMAGE_BYTES:
                    return IMAGE_PREFIX + base64.b64encode(output.getvalue()).decode("ascii")
        raise ValueError
    except (
        ValueError, OSError, Image.DecompressionBombError
    ):
        raise AppError(
            "workspace_ai_invalid_image", "仅支持符合尺寸和体积限制的 JPEG 图片。", status_code=422,
        ) from None
