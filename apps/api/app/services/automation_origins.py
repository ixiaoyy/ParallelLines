"""现有目录的只读原站巡检。目标只能来自当前可见的外部游戏，不接收用户提供的网址。"""

import asyncio
import ipaddress
import re
import socket
from dataclasses import dataclass

import httpx
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.exceptions import ValidationError
from app.models.catalog import CatalogCategory, CatalogProject
from app.schemas.automation_workflows import MAX_ORIGINS

PARALLEL_CHECKS = 3
HOST_LABEL = re.compile(r"[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?")


@dataclass(frozen=True)
class Origin:
    """查询时的公开目录快照，不持有数据库会话或 ORM 实体。"""

    id: str
    title: str
    category: str
    destination: str


async def selected_origins(db: AsyncSession, ids: list[str]) -> list[Origin]:
    """批量读取勾选项。已隐藏、分类停用、转站内或删除的编号只报告不可用，不取其地址。"""
    if not ids or len(ids) > MAX_ORIGINS:
        raise ValidationError("origin_selection_required", "请先在目录中选择巡检项目")
    records = await db.execute(
        select(
            CatalogProject.id,
            CatalogProject.name,
            CatalogCategory.name,
            CatalogProject.destination_url,
        )
        .join(CatalogCategory, CatalogCategory.id == CatalogProject.category_id)
        .where(
            CatalogProject.id.in_(ids),
            CatalogProject.is_visible.is_(True),
            CatalogCategory.is_visible.is_(True),
            CatalogProject.destination_kind == "external",
        )
    )
    found = {row[0]: Origin(*row) for row in records}
    return [found.get(key) or Origin(key, "#" + key, "", "") for key in ids]


def https_target(link: str) -> httpx.URL | None:
    """只允许常规 HTTPS 公网域名和默认端口，不将片段、签名或用户信息发给来源。"""
    if (
        not link.lower().startswith("https://")
        or "\\" in link
        or any(char.isspace() or ord(char) < 32 or ord(char) == 127 for char in link)
    ):
        return None
    try:
        url = httpx.URL(link)
    except (httpx.InvalidURL, UnicodeError):
        return None
    host = url.raw_host.decode("ascii")
    labels = host.split(".")
    if (
        url.scheme != "https"
        or url.port is not None
        or url.userinfo
        or len(host) > 253
        or len(labels) < 2
        or not all(HOST_LABEL.fullmatch(label) for label in labels)
        or not re.search("[a-z]", labels[-1])
        or labels[-1] in {"local", "localhost", "internal", "onion", "arpa"}
        or len(url.params.multi_items()) > 40
        or any(
            re.search(
                "token|secret|sign|credential|password|session|auth|key|^sig$|^pass$", key, re.I
            )
            for key in url.params
        )
    ):
        return None
    return url.copy_with(fragment=None)


async def public_address(host: str) -> str | None:
    """一次解析并限定此次连接所用地址，混有非公网解析结果时整项跳过。"""
    entries = await asyncio.get_running_loop().getaddrinfo(
        host, 443, type=socket.SOCK_STREAM, proto=socket.IPPROTO_TCP
    )
    for entry in entries:
        address = ipaddress.ip_address(entry[4][0])
        if not address.is_global or address.is_multicast or address.is_reserved:
            return None
    return entries[0][4][0] if entries else None


def response_state(code: int) -> str:
    """状态仅表示这次 HEAD 的结果，不能据此断定游戏可玩或需要下架。"""
    if 200 <= code < 300:
        return "responded"
    if 300 <= code < 400:
        return "redirect"
    if code in (404, 410):
        return "not_found"
    if code in (401, 403, 429):
        return "restricted"
    if code in (405, 501):
        return "head_unsupported"
    return "http_error"


async def inspect_origin(url: httpx.URL) -> dict[str, str]:
    """每个地址只读一次响应头，独立客户端不跨站复用 Cookie 或 TLS 会话。"""
    host = url.raw_host.decode("ascii")
    try:
        async with asyncio.timeout(5):
            address = await public_address(host)
            if not address:
                return {"state": "address_excluded"}
            # 连接固定到已验证的公网地址，证书与虚拟主机仍校验原始域名；不跟随跳转。
            async with httpx.AsyncClient(
                timeout=httpx.Timeout(3, connect=2),
                follow_redirects=False,
                trust_env=False,
            ) as client:
                async with client.stream(
                    "HEAD",
                    url.copy_with(host=address),
                    headers={"Host": host, "User-Agent": "ParallelLines-Admin/1.0"},
                    extensions={"sni_hostname": host},
                ) as response:
                    code = response.status_code
                    return {"state": response_state(code), "http_status": str(code)}
    except (TimeoutError, httpx.TimeoutException):
        return {"state": "timed_out"}
    except (OSError, httpx.TransportError):
        # 单项网络失败也要进入本次对照，不把异常原文、网络地址或服务器响应写入候选。
        return {"state": "unreachable"}


async def check_origins(origins: list[Origin]) -> list[dict[str, str]]:
    """同一个公开地址在本批只访问一次，保留不同项目各自的复核记录与选择顺序。"""
    rows: list[dict[str, str]] = []
    targets: dict[httpx.URL, list[dict[str, str]]] = {}
    for origin in origins:
        row = {"key": origin.id, "title": origin.title, "category": origin.category}
        rows.append(row)
        if not origin.destination:
            row["state"] = "not_public"
            continue
        target = https_target(origin.destination)
        if target is None:
            row["state"] = "address_excluded"
            continue
        row["url"] = str(target)
        targets.setdefault(target, []).append(row)

    # 每轮最多三个并发；工作流约束至多十二个项目，最坏四轮，仍受来源总时限约束。
    urls = list(targets)
    for offset in range(0, len(urls), PARALLEL_CHECKS):
        batch = urls[offset : offset + PARALLEL_CHECKS]
        results = await asyncio.gather(*(inspect_origin(url) for url in batch))
        for url, result in zip(batch, results, strict=True):
            for row in targets[url]:
                row.update(result)
                if result["state"] == "address_excluded":
                    row.pop("url", None)
    return rows
