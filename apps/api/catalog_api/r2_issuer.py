"""主站专有封面授权，独立目录镜像不交付此模块或长期密钥。"""

import time
from urllib.parse import urlsplit

import jwt

from app.core.permissions import is_admin
from app.services.uploads import storage_unavailable_error
from catalog_api.r2_access import BUCKET, ENDPOINT, HEADER, KEY_ID, ORIGINAL, THUMBNAIL, TTL_SECONDS


def issue_headers(name: str, values: dict) -> dict[str, str]:
    """仅向含图投稿和已认证管理员的封面读取签发会话。域名、动作和前缀不能来自用户输入。"""
    submit = name == "submit_catalog_project" and values.get("cover") is not None
    actor = values.get("current_user")
    read = (
        name == "get_catalog_submission_cover" and actor is not None
        and actor.status == "active" and is_admin(actor)
    )
    if not submit and not read:
        return {}
    settings = values["settings"]
    endpoint = (settings.upload_s3_endpoint_url or "").rstrip("/")
    provider = ENDPOINT.fullmatch(endpoint)
    bucket = settings.upload_s3_bucket or ""
    key_id = settings.upload_s3_access_key_id or ""
    secret = settings.upload_s3_secret_access_key
    if (
        settings.upload_storage_backend != "s3" or not provider
        or not BUCKET.fullmatch(bucket) or not KEY_ID.fullmatch(key_id) or not secret
    ):
        raise storage_unavailable_error()
    issued = int(time.time())
    expires = issued + TTL_SECONDS

    def sign(prefix: str, actions: list[str]) -> str:
        """按 Cloudflare R2 本地签发协议绑定账号、桶、有效期和单个前缀；禁止列举对象。"""
        return jwt.encode(
            {
                "iss": key_id, "sub": provider[1], "aud": urlsplit(endpoint).hostname,
                "iat": issued, "exp": expires, "bucket": bucket, "actions": actions,
                "paths": {"prefixPaths": [prefix], "objectPaths": []},
            },
            secret, algorithm="HS256",
        )

    headers = {
        HEADER + "endpoint": endpoint, HEADER + "bucket": bucket, HEADER + "key": key_id,
        HEADER + "expires": str(expires),
        HEADER + "original": sign(
            ORIGINAL, ["PutObject", "DeleteObject"] if submit else ["GetObject"]
        ),
    }
    if submit:
        headers[HEADER + "cleanup"] = sign(THUMBNAIL, ["DeleteObject"])
    return headers
