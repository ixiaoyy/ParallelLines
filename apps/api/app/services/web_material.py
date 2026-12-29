"""单页匿名读取。每跳使用独立连接和已检查的公网地址，不共享调用者的 Cookie。"""

import asyncio
import logging
import re
import secrets
import zlib
from contextlib import asynccontextmanager
from urllib.parse import urljoin

import httpx
from redis.exceptions import RedisError

from app.core.exceptions import AppError, RateLimitError
from app.schemas.workspace_web import WebDocument
from app.services.public_url import https_target, public_address
from app.services.web_document import extract_document, oversized
from app.services.workspace_ai import ai_redis

MAX_BYTES = 5 * 1024 * 1024
MAX_REDIRECTS = 3
DEADLINE = 15
RATE_LIMIT = 30
PARALLEL = 3
logger = logging.getLogger(__name__)

# 同一账号跨进程合计最多三个在途请求。只保留随机租约和分钟计数，不存地址。
_CLAIM = """
local now = tonumber(redis.call('TIME')[1])
redis.call('ZREMRANGEBYSCORE',KEYS[1],'-inf',now)
if redis.call('ZCARD',KEYS[1]) >= tonumber(ARGV[1]) then return 0 end
if tonumber(redis.call('GET',KEYS[2]) or 0) >= tonumber(ARGV[2]) then return 0 end
if redis.call('INCR',KEYS[2]) == 1 then redis.call('EXPIRE',KEYS[2],60) end
redis.call('ZADD',KEYS[1],now+20,ARGV[3])
redis.call('EXPIRE',KEYS[1],21)
return 1
"""


@asynccontextmanager
async def reading_slot(redis_url: str, user_id: str):
    """账号限额与模型额度隔离。不能确认占位时不发出请求，释放只针对本次租约。"""
    client = ai_redis(redis_url)
    token = secrets.token_urlsafe(18)
    prefix = f"workspace:web:{{{user_id}}}:"
    key = prefix + "active"
    try:
        async with asyncio.timeout(2):
            acquired = await client.eval(
                _CLAIM, 2, key, prefix + "count", PARALLEL, RATE_LIMIT, token,
            )
    except (RedisError, TimeoutError) as exc:
        logger.warning("web_limit_unavailable error_type=%s", type(exc).__name__)
        raise AppError(
            "web_unavailable", "无法完成处理，请重新选择文件或重试。", status_code=503,
        ) from None
    if not acquired:
        raise RateLimitError("web_rate_limit", "读取次数过多，请稍后再试。")
    try:
        yield
    finally:
        try:
            async with asyncio.timeout(2):
                await client.zrem(key, token)
        except (RedisError, TimeoutError) as exc:
            # 释放失败的租约会自动到期，已完成的读取不能因此再次触发。
            logger.warning("web_slot_release_pending error_type=%s", type(exc).__name__)


def blocked() -> AppError:
    return AppError("web_not_public", "仅支持读取公开的 HTTPS 网页。", status_code=422)


def restricted() -> AppError:
    return AppError(
        "web_restricted", "这个网站暂时无法直接读取，可以复制网页内容后添加。", status_code=422,
    )


def checked_url(link: str) -> httpx.URL:
    """初始网址和每次跳转均需重新检查，不接收凭据、签名下载链接或自定义端口。"""
    if len(link) > 4096 or not link.strip() or re.search(r"[\s\\\x00-\x1f\x7f]", link):
        raise AppError("web_invalid", "请检查网址是否完整。", status_code=422)
    url = https_target(link)
    if not url or any(
        re.search(r"ticket|jwt|cookie|password|^code$|^sid$|^pwd$|^access$", key, re.I)
        for key in url.params
    ):
        raise blocked()
    return url


async def _body(response: httpx.Response) -> bytes:
    """同时限制线路字节和解压结果；分块解压，不使用可能先膨胀整包的自动解码。"""
    size = response.headers.get("content-length")
    if size and size.isdecimal() and (len(size) > 10 or int(size) > MAX_BYTES):
        raise oversized()
    encoding = response.headers.get("content-encoding", "identity").lower().strip()
    if encoding not in {"gzip", "identity"}:
        raise restricted()
    decoder = zlib.decompressobj(16 + zlib.MAX_WBITS) if encoding == "gzip" else None
    body = bytearray()
    wire = 0
    async for chunk in response.aiter_raw(chunk_size=32768):
        wire += len(chunk)
        if wire > MAX_BYTES:
            raise oversized()
        data = decoder.decompress(chunk, MAX_BYTES - len(body) + 1) if decoder else chunk
        if len(data) + len(body) > MAX_BYTES:
            raise oversized()
        body.extend(data)
    if decoder and (not decoder.eof or decoder.unused_data):
        raise restricted()
    return bytes(body)


def _decode(data: bytes, content_type: str) -> str:
    """只支持常见网页编码，不能正确解码时不以乱码作为有效材料。"""
    match = re.search(
        r"""charset\s*=\s*['"]?([\w.-]+)""",
        content_type + " " + data[:4096].decode("ascii", errors="ignore"),
        re.I,
    )
    encoding = match[1].lower() if match else "utf-8"
    if encoding in {"gbk", "gb2312", "gb18030"}:
        encoding = "gb18030"
    elif encoding in {"utf8", "utf-8"}:
        encoding = "utf-8-sig"
    elif encoding not in {"big5", "iso-8859-1", "windows-1252"}:
        raise restricted()
    return data.decode(encoding).replace("\x00", "")


async def _read(url: httpx.URL) -> WebDocument:
    """仅 GET 一页，拒绝下载附件和非网页内容。重定向不会继承 Cookie 或站内凭据。"""
    for hop in range(MAX_REDIRECTS + 1):
        host = url.raw_host.decode("ascii")
        async with asyncio.timeout(3):
            address = await public_address(host)
        if not address:
            raise blocked()
        # 直接调用传输层，不走代理、重定向、Cookie jar 或带完整查询串的请求日志。
        request = httpx.Request(
            "GET", url.copy_with(host=address),
            headers={
                "Host": host, "User-Agent": "ParallelLines-WebReader/1.0",
                "Accept": "text/html, application/xhtml+xml, text/plain",
                "Accept-Encoding": "gzip, identity",
            },
            extensions={
                "sni_hostname": host,
                "timeout": httpx.Timeout(8, connect=3).as_dict(),
            },
        )
        async with httpx.AsyncHTTPTransport(trust_env=False, retries=0) as transport:
            response = await transport.handle_async_request(request)
            try:
                if response.status_code in {301, 302, 303, 307, 308}:
                    link = response.headers.get("location", "")
                    if not link or hop == MAX_REDIRECTS:
                        raise restricted()
                    url = checked_url(urljoin(str(url), link))
                    continue
                if response.status_code != 200:
                    raise restricted()
                content_type = response.headers.get("content-type", "").lower()
                mime = content_type.split(";", 1)[0].strip()
                if mime not in {"text/html", "application/xhtml+xml", "text/plain"}:
                    raise restricted()
                if "attachment" in response.headers.get("content-disposition", "").lower():
                    raise restricted()
                body = await _body(response)
            finally:
                await response.aclose()
        # 不在响应来源字段中回显查询串。解析不占用事件循环或网络连接。
        source = str(url.copy_with(query=None, fragment=None))
        return await asyncio.to_thread(
            extract_document, _decode(body, content_type), source, mime == "text/plain",
        )
    raise restricted()


async def read_public_page(link: str) -> WebDocument:
    """整个读取含 DNS、所有跳转和解析共 15 秒，不重试，不向调用方泄漏网络细节。"""
    try:
        async with asyncio.timeout(DEADLINE):
            return await _read(checked_url(link))
    except (TimeoutError, httpx.TimeoutException):
        raise AppError("web_timeout", "网页读取超时，请稍后重试。", status_code=504) from None
    except (httpx.HTTPError, httpx.InvalidURL, OSError, ValueError, zlib.error):
        raise restricted() from None
