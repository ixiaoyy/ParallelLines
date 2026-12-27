"""主站访客身份计算。只允许把本次请求的最终摘要交给目录，不传原始地址或密钥。"""

import hashlib
import hmac
import ipaddress
from collections.abc import Callable
from typing import Any, Protocol

from starlette.requests import Request


class CatalogPrincipal(Protocol):
    """目录只消费主站确认的账号标识和角色，不依赖 ORM 用户及其关联表。"""

    id: str
    role: str


class VisitorSettings(Protocol):
    """主站既有的两种用途隔离材料，独立目录配置不持有这些字段。"""

    catalog_rating_ip_secret: str
    jwt_secret_key: str


# 服务入口固定选择主站计算或受控传入，不依据是否缺密钥自动切换信任来源。
DigestProvider = Callable[[Any, Request], str | None]


def _address(request: Request) -> bytes | None:
    """仅使用网关覆盖的 X-Real-IP 或直连地址；映射 IPv6 和原 IPv4 使用同一身份。"""
    value = request.headers.get("x-real-ip") or (request.client.host if request.client else "")
    try:
        address = ipaddress.ip_address(value)
    except ValueError:
        return None  # 读取目录仍可返回公开数据，写入由业务层沿用原不可用错误。
    if isinstance(address, ipaddress.IPv6Address) and address.ipv4_mapped:
        address = address.ipv4_mapped
    return address.compressed.encode("ascii")


def rating_digest(settings: VisitorSettings, request: Request) -> str | None:
    """返回当前来源的评分摘要；空材料或无效地址由评分、只读接口分别处理。"""
    configured = settings.catalog_rating_ip_secret
    if configured:
        if len(configured) < 32:
            return None
        # 既有专用值包括首尾空白，不能清洗或改成二进制编码。
        key = configured.encode("utf-8")
    else:
        secret = settings.jwt_secret_key
        if len(secret) < 32 or secret.startswith("change-me-"):
            return None
        key = hmac.new(
            secret.encode("utf-8"), b"catalog-rating-ip-key-v1", hashlib.sha256
        ).hexdigest().encode("ascii")
    address = _address(request)
    return hmac.new(key, address, hashlib.sha256).hexdigest() if address else None


def submission_digest(settings: VisitorSettings, request: Request) -> str | None:
    """投稿沿用独立用途的原始字节子密钥，保持滚动窗口内的历史身份不变。"""
    secret = settings.jwt_secret_key
    if len(secret) < 32 or secret.startswith("change-me-"):
        return None
    address = _address(request)
    if address is None:
        return None
    key = hmac.new(secret.encode("utf-8"), b"catalog-submission-ip-key-v1", hashlib.sha256).digest()
    return hmac.new(key, address, hashlib.sha256).hexdigest()
