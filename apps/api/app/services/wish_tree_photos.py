"""把访客选择的静态图片转换为有边界、不带元数据的共享照片。"""

from io import BytesIO

from PIL import Image, ImageOps, UnidentifiedImageError

from app.core.exceptions import ValidationError
from app.schemas.wish_tree import MAX_WISH_PHOTO_BYTES

PHOTO_MEDIA_TYPE = "image/webp"
MAX_PHOTO_PIXELS = 24_000_000
PHOTO_TARGET_EDGE = 1600
PHOTO_INPUT_FORMATS = {"JPEG", "PNG", "WEBP"}


def encode_wish_photo(content: bytes) -> bytes:
    """校验真实图片格式、像素和体积，按方向缩边后返回静态 WebP；不写文件。"""
    if len(content) > MAX_WISH_PHOTO_BYTES:
        raise ValidationError("wish_photo_too_large", "照片不能超过 5 MB。")
    try:
        with Image.open(BytesIO(content)) as source:
            if source.format not in PHOTO_INPUT_FORMATS or getattr(source, "is_animated", False):
                raise ValidationError("wish_photo_invalid", "请选择静态 JPG、PNG 或 WebP 照片。")
            if source.width * source.height > MAX_PHOTO_PIXELS:
                raise ValidationError("wish_photo_dimensions", "照片最多支持 2400 万像素。")
            image = ImageOps.exif_transpose(source)
            image.thumbnail((PHOTO_TARGET_EDGE, PHOTO_TARGET_EDGE), Image.Resampling.LANCZOS)
            image = image.convert("RGBA" if image.has_transparency_data else "RGB")
            image.info.clear()
            output = BytesIO()
            image.save(output, "WEBP", quality=80)
            return output.getvalue()
    except (OSError, UnidentifiedImageError, Image.DecompressionBombError) as exc:
        raise ValidationError("wish_photo_invalid", "无法读取这张照片。") from exc
