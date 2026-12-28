"""独立目录的配置边界：只接受目录账号与受限封面存储，不加载主站环境文件。"""

import os
from typing import Literal

from pydantic import Field, PrivateAttr, SecretStr
from pydantic_settings import BaseSettings, SettingsConfigDict
from sqlalchemy.engine import make_url

from catalog_api.r2_access import CoverAccess


class CatalogRuntime(BaseSettings):
    """独立进程显式提供版本、最小数据库账号和上传后端，禁止使用登录签名或主站连接。"""

    model_config = SettingsConfigDict(
        env_file=None, extra="ignore", hide_input_in_errors=True, frozen=True
    )

    catalog_r2_scoped: bool = False
    # 只有当前请求副本可携带临时凭据，配置解析和序列化均不得包含它。
    _cover_access: CoverAccess | None = PrivateAttr(default=None)
    catalog_revision: str = Field(pattern=r"^[a-f0-9]{40}$")
    catalog_database_url: SecretStr
    upload_storage_backend: Literal["local", "s3"]
    upload_storage_path: Literal["/var/lib/parallellines/uploads"]
    upload_s3_bucket: str | None = None
    upload_s3_region: str | None = None
    upload_s3_endpoint_url: str | None = None
    upload_s3_access_key_id: str | None = Field(default=None, repr=False)
    upload_s3_secret_access_key: str | None = Field(default=None, repr=False)
    upload_s3_request_timeout_seconds: float = Field(default=10, gt=0, le=15)


def runtime_settings() -> CatalogRuntime:
    """仅用于独立入口；不改变原主站或本地开发加载设置的方式。"""
    forbidden = {"DATABASE_URL", "JWT_SECRET_KEY", "CATALOG_RATING_IP_SECRET"}
    if any(name.upper() in forbidden for name in os.environ):
        raise RuntimeError("catalog_unexpected_platform_environment")
    try:
        settings = CatalogRuntime()
        url = make_url(settings.catalog_database_url.get_secret_value())
        if (
            url.drivername != "mysql+asyncmy" or url.host != "db"
            or url.port not in (None, 3306) or url.database != "parallellines"
            or url.username != "pl_catalog" or not url.password
            or dict(url.query) not in ({}, {"charset": "utf8mb4"})
        ):
            raise ValueError
        if settings.catalog_r2_scoped and settings.upload_storage_backend != "s3":
            raise ValueError
        if (settings.catalog_r2_scoped or settings.upload_storage_backend == "local") and any(
            key.startswith("upload_s3_") for key in settings.model_fields_set
        ):
            raise ValueError
    except Exception:
        # 驱动及配置解析错误可能含原始 URL；启动失败只报告类别。
        raise RuntimeError("catalog_runtime_settings_invalid") from None
    return settings
