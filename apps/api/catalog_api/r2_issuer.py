"""主站专有封面授权，独立目录镜像不交付此模块或长期密钥。"""

import time
from urllib.parse import urlsplit

import jwt

from app.core.permissions import is_admin
from app.services.upload_storage import storage_unavailable_error
from catalog_api.r2_access import BUCKET, ENDPOINT, HEADER, KEY_ID, TTL_SECONDS
from catalog_api.submissions import CatalogSubmissionError, CatalogSubmissionService
from catalog_api.uploads import legacy_review_key


async def issue_headers(name: str, values: dict) -> dict[str, str]:
    """主站仅向已认证管理员签发对应投稿的历史原图读取权限。"""
    actor = values.get("current_user")
    if (
        name != "get_catalog_submission_cover" or actor is None
        or actor.status != "active" or not is_admin(actor)
    ):
        return {}
    # 无效 ID、无权预览或非历史图片不取凭据，仍由目录接口返回原业务状态。
    try:
        submission_id = CatalogSubmissionService._numeric_id(values["submission_id"])
    except CatalogSubmissionError:
        return {}
    key = await legacy_review_key(values["session"], submission_id)
    if key is None:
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

    token = jwt.encode(
        {
            "iss": key_id, "sub": provider[1], "aud": urlsplit(endpoint).hostname,
            "iat": issued, "exp": expires, "bucket": bucket, "actions": ["GetObject"],
            "paths": {"prefixPaths": [], "objectPaths": [key]},
        },
        secret, algorithm="HS256",
    )
    return {
        HEADER + "endpoint": endpoint, HEADER + "bucket": bucket, HEADER + "key": key_id,
        HEADER + "expires": str(expires), HEADER + "original": token,
    }
