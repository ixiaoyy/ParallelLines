"""工作台天气定位：只查镜像内城市资源，不记录或外发用户位置。"""

import json
from bisect import bisect_right
from collections import defaultdict
from functools import lru_cache
from ipaddress import IPv6Address, ip_address
from math import cos, radians, sin
from mmap import ACCESS_READ, mmap
from pathlib import Path

import structlog

from app.core.exceptions import AppError
from app.schemas.workspace import WeatherArea, WeatherCity

_DATA = Path(__file__).resolve().parents[1] / "weather_data"
_LOGGER = structlog.get_logger(__name__)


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


def _network_city(source: str) -> WeatherCity | None:
    """取落在访客地址之前的最后一个起点；编号 0 对应未匹配区间。"""
    try:
        address = ip_address(source)
    except ValueError:
        return None
    if isinstance(address, IPv6Address) and address.ipv4_mapped:
        address = address.ipv4_mapped
    if not address.is_global or address.is_multicast:
        return None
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


def locate_weather_city(source: str, area: WeatherArea | None) -> WeatherCity | None:
    """按来源或用户主动授权的网格定位；授权未命中时不偷偷改用网络地址。"""
    try:
        return _nearest(area) if area is not None else _network_city(source)
    except (OSError, ValueError) as exc:
        _LOGGER.error("weather_city_data_unavailable", error_type=type(exc).__name__)
        raise AppError("weather_city_unavailable", "暂时无法定位城市", status_code=503) from None
