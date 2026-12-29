"""文件名、媒体识别和存储键格式，供原上传服务与目录投稿沿用。"""

from __future__ import annotations

import re
from datetime import datetime
from pathlib import Path

from app.core.exceptions import ValidationError
from app.db.base import utcnow

SAFE_FILENAME_PATTERN = re.compile(r"[^A-Za-z0-9._-]+")
ALLOWED_BINARY_SIGNATURES: dict[str, tuple[str, tuple[bytes, ...]]] = {
    ".png": ("image/png", (b"\x89PNG\r\n\x1a\n",)),
    ".jpg": ("image/jpeg", (b"\xff\xd8\xff",)),
    ".jpeg": ("image/jpeg", (b"\xff\xd8\xff",)),
    ".gif": ("image/gif", (b"GIF87a", b"GIF89a")),
    ".webp": ("image/webp", (b"RIFF",)),
    ".pdf": ("application/pdf", (b"%PDF-",)),
    ".zip": ("application/zip", (b"PK\x03\x04", b"PK\x05\x06", b"PK\x07\x08")),
}
ALLOWED_TEXT_EXTENSIONS = {
    ".txt": "text/plain",
    ".md": "text/markdown",
    ".markdown": "text/markdown",
    ".csv": "text/csv",
    ".log": "text/plain",
}
DISALLOWED_EXTENSIONS = {
    ".bat",
    ".cmd",
    ".com",
    ".dll",
    ".exe",
    ".html",
    ".htm",
    ".js",
    ".mjs",
    ".php",
    ".ps1",
    ".sh",
    ".svg",
}


def sanitize_filename(filename: str) -> str:
    name = Path(filename.replace("\\", "/")).name.strip().strip(".")
    sanitized = SAFE_FILENAME_PATTERN.sub("-", name)[:255].strip("-._")
    return sanitized or "upload"


def storage_key_for(upload_id: str, extension: str, now: datetime | None = None) -> str:
    safe_extension = extension if extension.startswith(".") else f".{extension}"
    stored_at = now or utcnow()
    return f"{stored_at:%Y/%m}/{upload_id}{safe_extension}"


def sniff_media_type(
    content: bytes,
    *,
    filename: str,
    declared_media_type: str | None,
) -> str:
    extension = Path(filename).suffix.lower()
    if extension in DISALLOWED_EXTENSIONS:
        raise ValidationError("upload_type_not_allowed", "This file type is not allowed")

    media_type = sniff_by_extension(content, extension)
    if media_type is None:
        raise ValidationError("upload_type_not_allowed", "This file type is not allowed")

    declared = (declared_media_type or "").split(";", 1)[0].strip().lower()
    if (
        declared
        and declared != "application/octet-stream"
        and not declared_matches(declared, media_type)
    ):
        raise ValidationError(
            "upload_mime_mismatch",
            "Upload file content does not match its declared MIME type",
            {"declared": declared, "detected": media_type},
        )
    return media_type


def sniff_by_extension(content: bytes, extension: str) -> str | None:
    if extension in ALLOWED_BINARY_SIGNATURES:
        media_type, signatures = ALLOWED_BINARY_SIGNATURES[extension]
        if extension == ".webp":
            if content.startswith(b"RIFF") and content[8:12] == b"WEBP":
                return media_type
            return None
        if any(content.startswith(signature) for signature in signatures):
            return media_type
        return None

    if extension in ALLOWED_TEXT_EXTENSIONS:
        try:
            content.decode("utf-8")
        except UnicodeDecodeError:
            return None
        return ALLOWED_TEXT_EXTENSIONS[extension]

    return None


def declared_matches(declared: str, detected: str) -> bool:
    if declared == detected:
        return True
    if declared == "image/jpg" and detected == "image/jpeg":
        return True
    if declared == "text/plain" and detected in {"text/markdown", "text/csv"}:
        return True
    if declared == "application/x-zip-compressed" and detected == "application/zip":
        return True
    return False


def extension_for_media_type(media_type: str, filename: str) -> str:
    extension = Path(filename).suffix.lower()
    if extension and extension not in DISALLOWED_EXTENSIONS:
        return extension
    mapping = {
        "image/png": ".png",
        "image/jpeg": ".jpg",
        "image/gif": ".gif",
        "image/webp": ".webp",
        "application/pdf": ".pdf",
        "application/zip": ".zip",
        "text/markdown": ".md",
        "text/csv": ".csv",
        "text/plain": ".txt",
    }
    return mapping.get(media_type, ".bin")
