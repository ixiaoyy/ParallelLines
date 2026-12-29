"""工作台天气定位：只查镜像内城市资源，不记录或外发用户位置。"""

import json
from bisect import bisect_right
from collections import defaultdict
from functools import lru_cache
from ipaddress import IPv4Address, IPv6Address, ip_address, ip_network
from math import cos, radians, sin
from mmap import ACCESS_READ, mmap
from pathlib import Path

import structlog

from app.core.exceptions import AppError
from app.schemas.workspace import WeatherArea, WeatherCity

_DATA = Path(__file__).resolve().parents[1] / "app" / "weather_data"
_LOGGER = structlog.get_logger(__name__)
# 仅天气使用。更新来源：https://www.cloudflare.com/ips-v4/ 和 /ips-v6/（2026-12-21）。
_EDGE_NETWORKS = tuple(
    ip_network(cidr)
    for cidr in (
        "173.245.48.0/20", "103.21.244.0/22", "103.22.200.0/22", "103.31.4.0/22",
        "141.101.64.0/18", "108.162.192.0/18", "190.93.240.0/20", "188.114.96.0/20",
        "197.234.240.0/22", "198.41.128.0/17", "162.158.0.0/15", "104.16.0.0/13",
        "104.24.0.0/14", "172.64.0.0/13", "131.0.72.0/22", "2400:cb00::/32",
        "2606:4700::/32", "2803:f800::/32", "2405:b500::/32", "2405:8100::/32",
        "2a06:98c0::/29", "2c0f:f248::/32",
    )
)


@lru_cache(maxsize=1)
def _cities() -> tuple[dict[int, WeatherCity], dict[int, list[WeatherCity]]]:
    """加载一次同版城市中心；按纬度建桶，浏览器定位只找相邻纬度。"""
    rows = json.loads((_DATA / "cities.json").read_bytes())
    cities = {}
    bands = defaultdict(list)
    for key, (name, lat, lon) in rows.items():
        city = WeatherCity(id=int(key), name=name, latitude=lat, longitude=lon)
        cities[city.id] = city
        bands[round(lat)].append(city)
    return cities, bands


@lru_cache(maxsize=2)
def _index(version: int) -> mmap:
    """按协议版本只读映射地址段，共用系统页缓存，不逐请求加载整表。"""
    with (_DATA / f"ipv{version}.bin").open("rb") as stream:
        return mmap(stream.fileno(), 0, access=ACCESS_READ)


def _public_ip(source: str) -> IPv4Address | IPv6Address | None:
    """解析单个公网地址；拒绝无效、局域网和带有接口标识的输入。"""
    if "%" in source:
        return None
    try:
        address = ip_address(source)
    except ValueError:
        return None
    if isinstance(address, IPv6Address) and address.ipv4_mapped:
        address = address.ipv4_mapped
    if not address.is_global or address.is_multicast:
        return None
    return address


def _network_city(source: str, visitor: str | None) -> WeatherCity | None:
    """仅在网关实际对端属于 Cloudflare 时还原访客地址；缺头时不显示节点天气。"""
    address = _public_ip(source)
    if address is None:
        return None
    if any(address in net for net in _EDGE_NETWORKS):
        address = _public_ip(visitor or "")
        if address is None or any(address in net for net in _EDGE_NETWORKS):
            return None
    # 取落在访客地址之前的最后一个起点；编号 0 对应未匹配区间。
    packed = address.packed
    data = _index(address.version)
    size = len(packed) + 4
    end = bisect_right(
        range(0, len(data), size), packed, key=lambda i: data[i : i + len(packed)]
    ) * size
    key = int.from_bytes(data[end - 4 : end]) if end else 0
    return _cities()[0].get(key) if key else None


def _nearest(area: WeatherArea) -> WeatherCity | None:
    """用球面距离比较城市中心，60 公里内无候选则交给用户选城。"""
    lat, lon = area.lat_tenths / 10, area.lon_tenths / 10
    bands = _cities()[1]
    best = sin(60 / (2 * 6371)) ** 2
    match = None
    # 一度纬差超过搜索半径；经度差在日期变更线两侧仍按短弧计算。
    for band in range(round(lat) - 1, round(lat) + 2):
        for city in bands.get(band, ()):
            distance = sin(radians(city.latitude - lat) / 2) ** 2 + (
                cos(radians(lat))
                * cos(radians(city.latitude))
                * sin(radians(city.longitude - lon) / 2) ** 2
            )
            if distance < best:
                match, best = city, distance
    return match


def locate_weather_city(
    source: str, area: WeatherArea | None, visitor: str | None
) -> WeatherCity | None:
    """按来源或用户主动授权的网格定位；授权未命中时不偷偷改用网络地址。"""
    try:
        return _nearest(area) if area is not None else _network_city(source, visitor)
    except (OSError, ValueError) as exc:
        _LOGGER.error("weather_city_data_unavailable", error_type=type(exc).__name__)
        raise AppError("weather_city_unavailable", "暂时无法定位城市", status_code=503) from None
