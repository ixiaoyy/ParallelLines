"""从本地 ip2region 源文件与 GeoNames 城市表生成只读天气资源；不访问业务库。"""

import ipaddress
import json
import re
import sys
from pathlib import Path
from zipfile import ZipFile

OUTPUT = Path(__file__).resolve().parents[1] / "app" / "weather_data"


def read_cities(source: Path):
    """按国家和地名建立唯一匹配表；行政中心优先，同级重名不猜测。"""
    cities = {}
    names = {}
    domestic = set()
    with ZipFile(source / "cities15000.zip") as archive:
        rows = archive.read("cities15000.txt").decode("utf-8").splitlines()
    for row in rows:
        fields = row.split("\t")
        code, country = fields[7:9]
        key = int(fields[0])
        name = fields[1]
        aliases = {name, fields[2]}
        rank = int(code in {"PPLC", "PPLA", "PPLA2"})
        if country in {"CN", "HK", "MO", "TW"}:
            domestic.add(key)
            # 两个数据源分区不同；兼容把大连等城市标记成普通聚居地的记录。
            country = "CN"
            labels = [a for a in fields[3].split(",") if re.fullmatch("[一-龥]{2,12}", a)]
            aliases = {a.removesuffix("市") for a in labels if a.endswith("市")}
            if not aliases:
                if not rank and (int(fields[14]) < 100000 or code.startswith("PPLA4")):
                    continue
                aliases = {a for a in labels if not a.endswith(("区", "镇", "县"))}
            if aliases:
                name = min(aliases, key=lambda a: (len(a), a))
            aliases.update({fields[1], fields[2]})
        elif code == "PPLX":
            continue
        cities[key] = [name, float(fields[4]), float(fields[5])]
        for alias in aliases:
            token = country, alias.casefold()
            old_rank, old_key = names.get(token, (-1, 0))
            if rank > old_rank:
                names[token] = rank, key
            elif old_rank == rank and old_key != key:
                names[token] = rank, 0
    return cities, names, domestic


def ranges(source: Path, version: int, names: dict, cities: dict) -> bytearray:
    """连续同城段合并成大端起始地址 + 4 字节城市编号；空段用 0 截断。"""
    size = 4 if version == 4 else 16
    data = bytearray()
    previous_end = -1
    last = 0
    matched = 0
    total = 0
    domestic = {}
    with (source / f"ipv{version}_source.txt").open(encoding="utf-8-sig") as stream:
        for line in stream:
            start, end, _, _, city, _, country = line.strip().split("|")
            address = ipaddress.ip_address(start)
            if address.version != version or int(address) <= previous_end:
                raise ValueError("地址段顺序异常")
            if int(address) > previous_end + 1 and last:
                data.extend((previous_end + 1).to_bytes(size) + bytes(4))
                last = 0
            previous_end = int(ipaddress.ip_address(end))
            if previous_end < int(address):
                raise ValueError("地址段范围异常")
            if country == "CN":
                city = city.removesuffix("市")
                if city in {"香港岛", "新界", "九龙", "湾仔区", "将军澳"}:
                    city = "香港"
                elif city == "澳门半岛":
                    city = "澳门"
            key = names.get((country, city.casefold()), (0, 0))[1]
            if city not in {"0", "", "Reserved"}:
                total += 1
                matched += bool(key)
                if country == "CN":
                    domestic[city] = key
                    # 中文展示沿用地址库的简体市名，不选历史地名、繁体或日文别名。
                    if key and re.fullmatch("[一-龥]{2,12}", city):
                        cities[key][0] = city
            if key != last:
                data.extend(address.packed + key.to_bytes(4))
                last = key
    if last and previous_end < 2 ** (size * 8) - 1:
        data.extend((previous_end + 1).to_bytes(size) + bytes(4))
    print(version, matched, "/", total, "bytes:", len(data))
    print("国内未匹配:", [name for name, key in domestic.items() if not key])
    return data


def write_cities(cities: dict, domestic: set, indexes: dict, *, output: Path = OUTPUT) -> None:
    """国内仅保留地址库里有对应关系的城市，排除上海黄浦等区级驻地。"""
    matched = set()
    for version, data in indexes.items():
        width = 8 if version == 4 else 20
        matched.update(int.from_bytes(data[i - 4 : i]) for i in range(width, len(data) + 1, width))
    for key in domestic - matched:
        cities.pop(key, None)
    (output / "cities.json").write_text(
        json.dumps(cities, ensure_ascii=False, separators=(",", ":")) + "\n", encoding="utf-8"
    )


def build(source: Path, *, output: Path = OUTPUT) -> None:
    """完整校验两类地址后输出同版城市表与索引；交接工具指定新目录，原命令仍写原位置。"""
    cities, names, domestic = read_cities(source)
    indexes = {v: ranges(source, v, names, cities) for v in (4, 6)}
    output.mkdir(exist_ok=True)
    for version, data in indexes.items():
        (output / f"ipv{version}.bin").write_bytes(data)
    write_cities(cities, domestic, indexes, output=output)


if __name__ == "__main__":
    build(Path(sys.argv[1]))
