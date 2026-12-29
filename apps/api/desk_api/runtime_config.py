"""工作台专用配置。不加载主站环境文件、会话签名或投递凭据。"""

import os
from urllib.parse import urlsplit

from pydantic import Field, SecretStr
from pydantic_settings import BaseSettings, SettingsConfigDict
from sqlalchemy.engine import make_url

from app.core.config import Settings


class DeskRuntime(BaseSettings):
    """独立入口只接收自己的版本、存储连接与主站一致的功能开关和设备有效期。"""

    model_config = SettingsConfigDict(
        env_file=None, extra="ignore", hide_input_in_errors=True, frozen=True
    )

    desk_api_revision: str = Field(pattern=r"^[a-f0-9]{40}$")
    desk_database_url: SecretStr
    desk_redis_url: SecretStr
    workspace_todo_cloud_enabled: bool
    # 早期四键和五键版本缺少的功能均独立视为关闭，不要求对应表的授权。
    workspace_mini_share_enabled: bool = False
    workspace_research_enabled: bool = False
    refresh_token_days: int = Field(gt=0)

    @property
    def redis_url(self) -> str:
        """沿用热榜缓存的连接接口，禁止回落到主站的 Redis 默认账号。"""
        return self.desk_redis_url.get_secret_value()


def runtime_settings() -> DeskRuntime:
    """拒绝整份平台环境、非专属账号和可篡改连接参数的 URL。"""
    forbidden = Settings.model_fields.keys() - DeskRuntime.model_fields.keys()
    if any(name.lower() in forbidden for name in os.environ):
        raise RuntimeError("desk_unexpected_platform_environment")
    try:
        settings = DeskRuntime()
        db = make_url(settings.desk_database_url.get_secret_value())
        cache = urlsplit(settings.redis_url)
        if (
            db.drivername != "mysql+asyncmy" or db.host != "db" or db.port not in (None, 3306)
            or db.database != "parallellines" or db.username != "pl_desk" or not db.password
            or dict(db.query) not in ({}, {"charset": "utf8mb4"})
            or cache.scheme != "redis" or cache.hostname != "redis"
            or cache.port not in (None, 6379) or cache.path != "/0"
            or cache.username != "pl_desk" or not cache.password or cache.query or cache.fragment
        ):
            raise ValueError
    except Exception:
        # 驱动与验证器的异常可能包含原始连接串。
        raise RuntimeError("desk_runtime_settings_invalid") from None
    return settings
