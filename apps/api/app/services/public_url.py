"""只共用出站地址的语法检查和公网解析，不授予巡检或网页读取权限。"""

import asyncio
import ipaddress
import re
import socket

import httpx

HOST_LABEL = re.compile(r"[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?")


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
