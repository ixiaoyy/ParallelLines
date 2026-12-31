from datetime import UTC, datetime, time
from functools import lru_cache
from typing import Annotated, Literal
from urllib.parse import urlsplit

from pydantic import (
    BaseModel,
    ConfigDict,
    Field,
    SecretStr,
    computed_field,
    field_validator,
    model_validator,
)
from pydantic_settings import BaseSettings, SettingsConfigDict

CloudTranslateEngine = Literal[
    "libretranslate", "indextranslate", "google", "microsoft",
    "rapidapi", "baidu", "aliyun", "youdao",
]


class CloudTranslateDailyLimit(BaseModel):
    """生产按引擎分配 UTC 日内请求和原文 UTF-8 字节上限。"""

    model_config = ConfigDict(extra="forbid")
    requests: Annotated[int, Field(strict=True, gt=0, le=2**63 - 1)]
    utf8_bytes: Annotated[int, Field(strict=True, gt=0, le=2**63 - 1)]


class Settings(BaseSettings):
    """Runtime settings loaded from environment variables and optional .env."""

    app_name: str = "ParallelLines"
    environment: Literal["local", "test", "staging", "production"] = "local"
    api_v1_prefix: str = "/api/v1"
    public_site_url: str | None = None
    web_app_shell_url: str | None = None
    # 仅显式启用独立论坛或独立游戏站时使用；缺省不改变主站与旧入口行为。
    public_forum_url: str | None = None
    forum_web_app_shell_url: str | None = None
    public_games_url: str | None = None
    # 未登记后台来源时，保留原站登录，拒绝签发后台授权码。
    public_admin_url: str | None = None
    games_legacy_redirect_enabled: bool = False
    games_web_app_shell_url: str | None = None
    baidu_site_verification: str | None = None
    # 报表只在管理员请求时使用；未部署 Umami 的环境仍能启动并正常访问其他模块。
    umami_report_website_id: str | None = None
    umami_report_api_key: SecretStr | None = None
    # 可选监控只读账号，只交付给主 API，未接入不影响启动。
    beszel_system_id: str | None = None
    beszel_reader: str | None = None
    beszel_password: SecretStr | None = None

    database_url: str = "mysql+asyncmy://root:root@localhost:3306/parallellines?charset=utf8mb4"
    redis_url: str = "redis://localhost:6379/0"
    # 工作台 AI 默认关闭；只通过受信服务路径访问模型网关。
    workspace_resume_review_enabled: bool = False
    workspace_ai_gateway_url: str | None = None
    workspace_ai_service_secret: SecretStr | None = None
    workspace_ai_vision_enabled: bool = False
    # 浏览器扩展 AI 翻译可信回调白名单：正式与开发分开登记，缺省为空即默认拒绝。
    ext_translate_allowed_redirect_uris: list[str] = Field(default_factory=list)
    ext_translate_dev_allowed_redirect_uris: list[str] = Field(default_factory=list)
    # 开发与正式开关独立；生产只列出已配置凭据或地址且有日上限的引擎。
    cloud_translate_local_enabled: bool = False
    cloud_translate_server_enabled: bool = False
    cloud_translate_daily_limits: dict[CloudTranslateEngine, CloudTranslateDailyLimit] = Field(
        default_factory=dict
    )
    cloud_translate_requests_per_minute_per_source: int = Field(default=10, ge=1, le=600)
    # 只允许官方地址或部署约定的 Docker 服务名，禁止把项目 Key 发往任意地址。
    cloud_translate_libretranslate_url: Literal[
        "https://libretranslate.com", "http://libretranslate:5000"
    ] = "https://libretranslate.com"
    cloud_translate_libretranslate_key: SecretStr | None = None
    # 仅在显式开启后提供 B 站公开免费文本翻译，不影响其它厂商的凭据。
    cloud_translate_index_enabled: bool = False
    cloud_translate_google_key: SecretStr | None = None
    cloud_translate_microsoft_key: SecretStr | None = None
    cloud_translate_microsoft_region: str | None = None
    cloud_translate_rapidapi_key: SecretStr | None = None
    cloud_translate_baidu_app_id: str | None = None
    cloud_translate_baidu_api_key: SecretStr | None = None
    cloud_translate_aliyun_access_key_id: str | None = None
    cloud_translate_aliyun_access_key_secret: SecretStr | None = None
    cloud_translate_youdao_app_key: str | None = None
    cloud_translate_youdao_app_secret: SecretStr | None = None
    # 待办解析单独启用；不影响手动待办或原有问答。
    workspace_ai_todo_enabled: bool = False
    # 待办云清单与 AI、布局分别启用。未配置推送凭证时仍可同步和使用本机提醒。
    workspace_todo_cloud_enabled: bool = False
    # 私人信息订阅独立开关；迁移完成前 API 和 worker 均不访问订阅表。
    workspace_research_enabled: bool = False
    # 本机小应用始终可用；仅分享、审核和从目录复制依赖此开关及分享表。
    workspace_mini_share_enabled: bool = False
    workspace_todo_vapid_private_key: SecretStr | None = None
    workspace_todo_vapid_subject: str | None = None
    # 阿废模型预览默认关闭；模拟网关只接回环地址，不复用工作台令牌。
    afei_model_preview_enabled: bool = False
    afei_model_preview_url: str | None = None
    afei_model_preview_token: SecretStr | None = None
    afei_model_preview_name: str | None = None
    # 只有 local 显式开启实模且配置阿废专用令牌，才允许一次付费试调。
    afei_model_preview_live_enabled: bool = False
    afei_model_preview_luna_token: SecretStr | None = None
    # 生产房间开关与本地预览独立，关闭时只用模拟。
    afei_room_luna_enabled: bool = False
    account_projection_enabled: bool = False
    # 只为开始时间后创建并完成验证的账号登记开户和一次性赠额；不改变历史任务。
    unified_signup_starts_at: datetime | None = None
    phone_signup_enabled: bool = False
    phone_reset_enabled: bool = False
    phone_signup_digest_key: SecretStr | None = None
    phone_signup_daily_limit: int = Field(default=30, ge=1, le=1000)
    pnvs_access_key_id: SecretStr | None = None
    pnvs_access_key_secret: SecretStr | None = None
    pnvs_sign_name: str = ""
    pnvs_template_code: str = ""
    pnvs_reset_template_code: str = ""
    slow_request_ms: int = 500
    background_job_poll_seconds: int = 5
    background_job_batch_size: int = 25
    background_job_retry_delay_seconds: int = 60
    background_hot_rank_interval_seconds: int = 0
    background_upload_cleanup_interval_seconds: int = 3600
    background_session_cleanup_interval_seconds: int = 3600
    background_digest_interval_seconds: int = 0
    background_frontier_news_interval_seconds: int = 0
    background_living_forum_interval_seconds: int = 0
    daily_reading_publish_times: tuple[str, str] = ("08:00", "08:30")
    living_forum_publish_mode: Literal["auto", "review", "sample_review", "off"] = "off"
    living_forum_daily_topic_limit: int = 1
    living_forum_daily_reply_limit: int = 0
    daily_reading_publish_mode: Literal["auto", "preview", "off"] = "off"
    daily_reading_ai_provider: Literal["opencode", "openai_compatible", "local"] = "opencode"
    daily_reading_ai_model: str = "deepseek-v4-flash-free"
    daily_reading_ai_base_url: str = "https://opencode.ai/zen"
    daily_reading_ai_api_key: str = ""
    daily_reading_ai_timeout_seconds: float = 30.0
    daily_reading_ai_temperature: float = 0.9
    daily_reading_ai_max_tokens: int = 2200
    frontier_news_board_slug: str = "frontier"
    frontier_news_bot_username: str = "小小资讯"
    frontier_news_bot_email: str = "xiaoxiao-zixun@pingxingxian.space"
    frontier_news_ai_provider: str = "local"
    frontier_news_ai_model: str = "local-deterministic-v1"
    frontier_news_request_timeout_seconds: float = 15.0
    daily_report_ai_provider: Literal["opencode", "openai_compatible", "local"] = "opencode"
    daily_report_ai_model: str = "deepseek-v4-flash-free"
    daily_report_ai_base_url: str = "https://opencode.ai/zen"
    daily_report_ai_api_key: str = ""
    opencode_api_key: str = ""
    daily_report_ai_timeout_seconds: float = 30.0
    daily_report_ai_temperature: float = 0.8
    daily_report_ai_max_tokens: int = 1600

    cors_origins: list[str] = Field(
        default_factory=lambda: [
            "http://localhost:5173",
            "http://127.0.0.1:5173",
            "http://localhost:5174",
            "http://127.0.0.1:5174",
        ]
    )

    jwt_secret_key: str = "change-me-in-production-with-at-least-32-bytes"
    catalog_rating_ip_secret: str = ""
    jwt_algorithm: str = "HS256"
    access_token_minutes: int = 360
    refresh_token_days: int = 30
    # 新统一浏览器会话显式启用；旧登录、刷新及已存在的桥协议不依赖此开关。
    unified_auth_enabled: bool = False
    unified_auth_allow_loopback_http: bool = False

    # 新流程功能需先确认 0129 迁移；外部来源单独开放。历史任务查询不依赖这些开关。
    admin_automation_enabled: bool = False
    admin_automation_network_enabled: bool = False
    admin_automation_ai_enabled: bool = False
    # 原任务总览默认只读；0131 和原执行器就绪后才启用策略、采样及申请。
    admin_operations_enabled: bool = False

    # Disabled until the owner approves the separate OP/client trust setup.
    chat_sso_enabled: bool = False
    chat_sso_client_id: str = "parallellines-chat"
    chat_sso_login_policy: Literal["disabled", "active_main", "allowlist"] = "disabled"
    chat_sso_allowed_user_ids: list[str] = Field(default_factory=list)
    chat_sso_finish_url: str = ""
    chat_sso_bridge_secret: str = ""
    chat_sso_approval_ttl_seconds: int = 60

    # FableSpace SSO uses a one-time ticket plus a backend-only shared secret.
    fablespace_base_url: str = "http://127.0.0.1:3000"
    fablespace_sso_service_secret: str = ""
    fablespace_sso_ticket_ttl_seconds: int = 60

    email_delivery_mode: Literal["memory", "smtp"] = "memory"
    smtp_host: str | None = None
    smtp_port: int = 587
    smtp_username: str | None = None
    smtp_password: str | None = None
    smtp_from_email: str = "noreply@parallellines.local"
    smtp_use_tls: bool = True
    smtp_use_ssl: bool = False
    smtp_timeout_seconds: float = 10.0
    email_webhook_secret: str | None = None
    email_verification_code_ttl_minutes: int = 5
    email_verification_resend_seconds: int = 60
    email_verification_max_attempts: int = 5
    password_reset_token_ttl_minutes: int = 5
    password_reset_code_max_attempts: int = 5
    email_change_token_ttl_minutes: int = 30
    two_factor_challenge_minutes: int = 5
    two_factor_issuer: str = "ParallelLines"
    oauth_enabled_providers: list[str] = Field(default_factory=list)
    rate_limit_window_seconds: int = 60
    rate_limit_register_ip: int = 5
    rate_limit_register_email: int = 3
    rate_limit_login_ip: int = 10
    rate_limit_login_account: int = 10
    rate_limit_topic_user: int = 5
    rate_limit_topic_ip: int = 10
    rate_limit_reply_user: int = 10
    rate_limit_reply_ip: int = 20
    rate_limit_upload_user: int = 20
    rate_limit_upload_ip: int = 30
    rate_limit_flag_user: int = 10
    rate_limit_flag_ip: int = 20
    rate_limit_daily_report_user: int = 12
    new_user_link_limit: int = 5
    new_user_screening_days: int = 7

    upload_storage_backend: Literal["local", "s3"] = "local"
    upload_storage_path: str = "var/uploads"
    upload_cdn_base_url: str | None = None
    upload_public_cdn_urls: bool = False
    upload_s3_bucket: str | None = None
    upload_s3_region: str | None = None
    upload_s3_endpoint_url: str | None = None
    upload_s3_access_key_id: str | None = None
    upload_s3_secret_access_key: str | None = None
    upload_s3_request_timeout_seconds: float = 10.0
    upload_max_bytes: int = 5 * 1024 * 1024
    upload_max_avatar_bytes: int = 2 * 1024 * 1024
    upload_max_files_per_post: int = 10
    upload_temporary_ttl_hours: int = 24
    backup_storage_path: str = "var/backups"

    model_config = SettingsConfigDict(
        env_file=".env",
        env_file_encoding="utf-8",
        extra="ignore",
    )

    @computed_field
    @property
    def sync_database_url(self) -> str:
        return self.database_url.replace("+asyncmy", "")

    @model_validator(mode="after")
    def validate_signup_rollout(self):
        """启用注册赠额前必须有私有队列及明确时区，避免误发历史账号。"""
        start = self.unified_signup_starts_at
        if start is not None and (not self.account_projection_enabled or start.utcoffset() is None):
            raise ValueError(
                "UNIFIED_SIGNUP_STARTS_AT needs a timezone and ACCOUNT_PROJECTION_ENABLED"
            )
        return self

    def includes_new_signup(self, created_at: datetime) -> bool:
        """以主站账号创建时间判断资格，旧待激活账号不会因后来验证而领新客赠额。"""
        if self.unified_signup_starts_at is None:
            return False
        stamp = created_at if created_at.tzinfo else created_at.replace(tzinfo=UTC)
        return stamp >= self.unified_signup_starts_at

    @field_validator("public_site_url")
    @classmethod
    def validate_public_site_url(cls, value: str | None) -> str | None:
        """Validate and normalize the configured canonical site origin.

        The optional ``value`` must be an absolute HTTP(S) origin without path,
        query, or fragment components. The normalized return value has no
        trailing slash; validation has no side effects.
        """

        if value is None:
            return None
        normalized = value.strip().rstrip("/")
        parsed = urlsplit(normalized)
        if (
            parsed.scheme not in {"http", "https"}
            or not parsed.netloc
            or parsed.path
            or parsed.query
            or parsed.fragment
        ):
            raise ValueError("PUBLIC_SITE_URL must be an absolute HTTP(S) origin")
        return normalized

    @field_validator("public_forum_url")
    @classmethod
    def validate_public_forum_url(cls, value: str | None) -> str | None:
        """校验可选论坛规范来源；仅接受无凭据、路径、查询和片段的 HTTP(S) origin。"""

        if value is None:
            return None
        normalized = value.strip().rstrip("/")
        parsed = urlsplit(normalized)
        if (
            parsed.scheme not in {"http", "https"}
            or not parsed.netloc
            or parsed.username is not None
            or parsed.password is not None
            or parsed.path
            or parsed.query
            or parsed.fragment
        ):
            raise ValueError("PUBLIC_FORUM_URL must be an absolute HTTP(S) origin")
        return normalized

    @field_validator("daily_reading_publish_times")
    @classmethod
    def validate_daily_reading_publish_times(
        cls,
        value: tuple[str, str],
    ) -> tuple[str, str]:
        """Validate the two ordered Asia/Shanghai reading publication times.

        Key parameter ``value`` contains two ``HH:MM`` strings. The normalized
        pair is returned in ascending order as supplied; validation performs no
        I/O and rejects equal, reversed, or second-precision values.
        """

        normalized = tuple(item.strip() for item in value)
        try:
            parsed = tuple(time.fromisoformat(item) for item in normalized)
        except ValueError as exc:
            raise ValueError("DAILY_READING_PUBLISH_TIMES must contain two HH:MM times") from exc
        if any(
            len(item) != 5 or parsed_time.second or parsed_time.microsecond
            for item, parsed_time in zip(normalized, parsed, strict=True)
        ):
            raise ValueError("DAILY_READING_PUBLISH_TIMES must contain two HH:MM times")
        if parsed[0] >= parsed[1]:
            raise ValueError("DAILY_READING_PUBLISH_TIMES must be distinct and ascending")
        return (normalized[0], normalized[1])

    @field_validator("web_app_shell_url", "forum_web_app_shell_url")
    @classmethod
    def validate_web_app_shell_url(cls, value: str | None) -> str | None:
        """Validate the trusted internal URL used to load the compiled Web shell.

        The optional ``value`` may include an HTTP(S) path such as
        ``http://web/index.html``. The stripped URL is returned, and validation
        performs no network request or other side effect.
        """

        if value is None:
            return None
        normalized = value.strip()
        parsed = urlsplit(normalized)
        if parsed.scheme not in {"http", "https"} or not parsed.netloc or parsed.fragment:
            raise ValueError("WEB_APP_SHELL_URL must be an absolute HTTP(S) URL")
        return normalized

    @field_validator("baidu_site_verification")
    @classmethod
    def validate_baidu_site_verification(cls, value: str | None) -> str | None:
        """Normalize optional Baidu verification meta content.

        The configured ``value`` is the public content token issued by Baidu
        Search Resource Platform. Blank values become ``None``; printable values
        up to 256 characters are returned stripped for safe renderer escaping.
        """

        if value is None:
            return None
        normalized = value.strip()
        if not normalized:
            return None
        if len(normalized) > 256 or any(
            ord(character) < 32 or ord(character) == 127 for character in normalized
        ):
            raise ValueError(
                "BAIDU_SITE_VERIFICATION must be printable and at most 256 characters"
            )
        return normalized


@lru_cache
def get_settings() -> Settings:
    return Settings()
