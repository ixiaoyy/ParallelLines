"""《什么动静》本地选片：读公开检索结果，生成去重索引、看片队列和同源对照。

用法：python screen_dongjing.py results.tsv --history old.tsv --out new-batch
输入为 UTF-8 制表符文件；必填主键链接、标题，可选摘要、入口、选题键、图证线索。
选题键用于标记已知同一件事或同一张图的不同网址，不要用泛题材名。
图证线索只写 有 / 无 / 未知，表示摘要有无线索，不能代替看片。
只处理本地文件，不抓网页、不保存正文、不给出任何授权结论。
"""

from __future__ import annotations

import argparse
import csv
import random
import re
import unicodedata
from collections import Counter, defaultdict
from collections.abc import Iterable, Iterator, Sequence
from dataclasses import dataclass, field
from pathlib import Path
from urllib.parse import parse_qsl, unquote_plus, urlsplit

INDEX = (
    "批次内编号",
    "入口",
    "主键链接",
    "检索出现次数",
    "自动初筛",
    "人工处置",
    "图上问答已核",
    "站内许可已核",
    "选题键",
    "代表链接",
    "优先分",
    "筛选依据",
)
LINK = "主键链接"
TOPIC = "选题键"
SIGNALS = (
    ("追评或再接话", 4, r"追评|追加评价|再次回复|又回[了复]|反问|接着回|连回|楼中楼"),
    (
        "图片回应",
        4,
        r"回图|回复[^，。；、]{0,10}(?:照片|图片|表情)|晒出[^，。；、]{0,8}(?:图|照)|实拍|附上.{0,5}图",
    ),
    ("身份线索", 3, r"本人|本尊|亲自下场|官方账号|原博主|作者回复|作者标识|现身评论区"),
    ("三方接话", 3, r"三方|群聊|骑手.{0,35}商家|商家.{0,35}骑手|第三人"),
    ("上下文细节", 2, r"备注|撤回|自动回复|已读|表情|聊天时间|时间戳|气泡"),
)
RISK = re.compile(
    r"自杀|自残|自尽|暴力威胁|去世|死亡|未成年人|色情|低俗|性暗示|隐私泄露|辱骂|"
    r"人身攻击|歧视|病危|遇难|猥亵|开盒|食物中毒|粗俗|脏话|性骚扰|骚扰|验证码|下毒"
)
SKIP = re.compile(
    r"游戏(?:账号|交易|评论|玩家|截图)|王者荣耀|原神|电竞|Steam|段子编造|自曝瞎编|模拟聊天", re.I
)
PAIR = re.compile(r"回复|回话|回应|反问|回怼|追评|对话|问答|聊天|答复|回图|接话|互动|调侃道")
PICTURE = re.compile(r"截图|聊天记录|实拍|回图|配图|附图|组图|气泡|评论图|原图")
TRACKING = {"fbclid", "gclid", "spm", "igshid", "mc_cid", "mc_eid"}
PRIVATE = {
    "token",
    "access_token",
    "api_key",
    "password",
    "signature",
    "sessionid",
    "x-amz-signature",
}


def canonical(value: str) -> str:
    """只去通用追踪参数和默认端口，保留文章 ID、原查询顺序和定位回复的片段。"""
    if re.search(r"[\s\\\x00-\x1f\x7f]", value):
        raise ValueError(LINK)
    parts = urlsplit(value)
    if parts.scheme not in {"http", "https"} or not parts.hostname or parts.username is not None:
        raise ValueError(LINK)
    if any(k.lower() in PRIVATE for k, _ in parse_qsl(parts.query, keep_blank_values=True)):
        raise ValueError(LINK)
    host = parts.hostname
    if ":" in host:
        host = f"[{host}]"
    if parts.port is not None and parts.port != {"https": 443, "http": 80}[parts.scheme]:
        host += f":{parts.port}"
    keep = []
    for pair in parts.query.split("&"):
        key = unquote_plus(pair.partition("=")[0]).lower()
        if not key.startswith("utm_") and key not in TRACKING:
            keep.append(pair)
    return parts._replace(netloc=host, path=parts.path or "/", query="&".join(keep)).geturl()


def rows(path: Path, *, history: bool = False) -> Iterator[dict[str, str]]:
    """旧索引按链接和选题键判重，核图记录只用于复查分流，不读取许可结论。"""
    with path.open("r", encoding="utf-8-sig", newline="") as f:
        table = csv.DictReader(f, delimiter="\t", strict=True)
        headers = table.fieldnames or []
        required = {LINK} if history else {LINK, "标题"}
        if not required.issubset(headers) or len(headers) != len(set(headers)):
            raise ValueError(f"{path.name}: {sorted(required)}")
        for row in table:
            try:
                if None in row or None in row.values():
                    raise ValueError
                values = {k: v.strip() for k, v in row.items()}
                values[LINK] = canonical(values[LINK])
                # 键会进入下轮索引，避免导出后变成不同的选题键。
                if TOPIC in values:
                    values[TOPIC] = " ".join(values[TOPIC].split())
                    if values[TOPIC].startswith(("=", "+", "-", "@")):
                        raise ValueError
                if not history and (
                    not values["标题"] or values.get("图证线索", "") not in {"有", "无", "未知", ""}
                ):
                    raise ValueError
                yield values
            except ValueError:
                raise ValueError(f"{path.name}:{table.line_num}") from None


@dataclass
class Hit:
    """每个链接一行；重复命中合并结构信号，同时保留任一次命中的风险提示。"""

    url: str
    entry: str
    topic: str = ""
    count: int = 0
    signals: set[str] = field(default_factory=set)
    holds: set[str] = field(default_factory=set)
    pair: bool = False
    image: bool = False
    missing: bool = False

    def add(self, row: dict[str, str]) -> None:
        """合并检索元数据；显式缺图优先于机器根据摘要推断的图片。"""
        self.count += 1
        text = unicodedata.normalize("NFKC", row["标题"] + " " + row.get("摘要", ""))
        if RISK.search(text):
            self.holds.add("风险词")
        if SKIP.search(text):
            self.holds.add("题材暂排")
        self.pair |= bool(PAIR.search(text))
        hint = row.get("图证线索")
        self.missing |= hint == "无"
        self.image |= hint == "有" or bool(PICTURE.search(text))
        self.signals.update(name for name, _, pattern in SIGNALS if re.search(pattern, text))

    @property
    def score(self) -> int:
        """只表示优先看片顺序，不使用热度，也不预测真实性、授权或用户评分。"""
        return sum(weight for name, weight, _ in SIGNALS if name in self.signals)

    @property
    def gap(self) -> str:
        """待补证的具体原因；仅通过图、应答两项粗筛的候选才参与排序。"""
        if not self.pair:
            return "缺应答线索"
        if self.missing or not self.image:
            return "缺图证线索"
        return ""


def screen(source: Path, history: Sequence[Path]) -> tuple[list[dict], list[dict], list[dict]]:
    """跨批去重，按可核选题键合并多来源；每题只有一个代表进入抽样。"""
    topics: dict[str, str] = {}
    prior: set[str] = set()
    reviewed: set[str] = set()
    unviewed: set[str] = set()
    hits: dict[str, Hit] = {}
    for position, path in enumerate([*history, source]):
        historical = position < len(history)
        for row in rows(path, history=historical):
            url = row[LINK]
            key = row.get(TOPIC, "")
            if key and topics.setdefault(url, key) != key:
                raise ValueError(f"{path.name}: {TOPIC}")
            if historical:
                prior.add(url)
                # 只有明确未核图、未选片的旧线索可进入复查；不重推已审或风险项。
                excluded = {"题材暂排", "风险词"} & set(row.get("自动初筛", "").split("、"))
                if (
                    row.get("图上问答已核") == "是"
                    or excluded
                    or row.get("人工处置", "").startswith(("淘汰", "暂排"))
                ):
                    reviewed.add(url)
                elif row.get("图上问答已核") == "未核":
                    unviewed.add(url)
            else:
                hits.setdefault(url, Hit(url, row.get("入口", ""))).add(row)

    # 先归并全批再判断历史命中，防止同一旧题的新转载先进入盲看。
    old_keys = {topics[url] for url in prior if url in topics}
    checked_keys = {topics[url] for url in reviewed if url in topics}
    groups = defaultdict(list)
    for hit in hits.values():
        hit.topic = topics.get(hit.url, "")
        groups[(bool(hit.topic), hit.topic or hit.url)].append(hit)
    index, pool, revisit = [], [], []
    for members in groups.values():
        ordered = sorted(members, key=lambda h: (bool(h.gap), -h.score, h.url))
        best = ordered[0]
        holds = set().union(*(h.holds for h in ordered))
        if best.topic in old_keys or any(h.url in prior for h in ordered):
            status = "历史命中"
        elif holds:
            status = "、".join(sorted(holds))
        elif best.gap:
            status = best.gap
        else:
            status = "待看片"
        for h in ordered:
            reason = "、".join(sorted(h.signals)) or h.gap or "基础问答"
            data = [
                f"D{len(index) + 1:04}",
                h.entry,
                h.url,
                h.count,
                status if h is best else "同题合并",
                "未选入本轮",
                "未核",
                "未核",
                h.topic,
                best.url,
                h.score,
                reason,
            ]
            line = dict(zip(INDEX, data, strict=True))
            index.append(line)
            if h is best and status == "待看片":
                pool.append(line)
            # 只从边缘项中挑出可补查的代表，绝不按新的候选数回填盲看。
            if h is not best or holds:
                continue
            if status == "缺图证线索" and not h.missing:
                revisit.append({**line, "复查原因": "有回话，摘要未提图"})
            elif (
                status == "历史命中"
                and not h.gap
                and h.url in unviewed
                and h.topic not in checked_keys
                and h.url not in reviewed
            ):
                revisit.append({**line, "复查原因": "旧链接未核图，不计新增"})
    return index, sorted(pool, key=lambda r: (-r["优先分"], r[LINK])), revisit


def sample(pool: list[dict], seed: int) -> tuple[list[dict], list[dict], list[str]]:
    """按主机分池，先随机留出对照，再对剩余排序。小池只做预演，保留挑选余量。"""
    groups = defaultdict(list)
    for row in pool:
        groups[urlsplit(row[LINK]).hostname].append(row)
    rng = random.Random(seed)
    picked, summary = [], []
    for domain, candidates in sorted(groups.items()):
        size = min(20, (len(candidates) - 1) // 2)
        control = set(rng.sample(range(len(candidates)), size))
        ranked = [r for j, r in enumerate(candidates) if j not in control]
        # 同分先打乱，避免字母顺序或检索返回顺序决定同分入选。
        rng.shuffle(ranked)
        ranked.sort(key=lambda r: -r["优先分"])
        picked.extend((r, "排序") for r in ranked[:size])
        picked.extend((candidates[j], "随机") for j in sorted(control))
        label = "足量，待盲看" if size == 20 else "不足，仅预演"
        summary.append(f"{domain}：候选 {len(candidates)}，两组各 {size}，{label}")
    rng.shuffle(picked)
    blind, key = [], []
    for j, (r, arm) in enumerate(picked, 1):
        ident = f"B{j:03}"
        blind.append({"盲号": ident, LINK: r[LINK]})
        key.append({"盲号": ident, "批次内编号": r["批次内编号"], "组别": arm})
    return blind, key, summary


def write_table(path: Path, columns: Sequence[str], records: Iterable[dict]) -> None:
    """新建可供表格软件读取的 TSV；对检索文本禁用公式前缀。"""
    with path.open("x", encoding="utf-8-sig", newline="") as f:
        out = csv.DictWriter(f, fieldnames=columns, delimiter="\t", lineterminator="\n")
        out.writeheader()
        for row in records:
            cleaned = {}
            for k in columns:
                s = " ".join(str(row.get(k, "")).split())
                cleaned[k] = "'" + s if s.startswith(("=", "+", "-", "@")) else s
            out.writerow(cleaned)


def main(argv: Sequence[str] | None = None) -> int:
    """本地生成新批次；已有目录不覆盖，摘要不写入结果，不修改输入。"""
    cli = argparse.ArgumentParser(description=__doc__)
    cli.add_argument("source", type=Path)
    cli.add_argument("--history", action="append", default=[], type=Path)
    cli.add_argument("--out", required=True, type=Path)
    cli.add_argument("--seed", type=int, default=0, help="同一组输入和种子产生同一批盲号")
    args = cli.parse_args(argv)
    index, pool, revisit = screen(args.source, args.history)
    blind, key, summary = sample(pool, args.seed)
    if not index:
        cli.error(str(args.source))
    dest = args.out
    dest.mkdir(exist_ok=False)
    write_table(dest / "筛选索引.tsv", INDEX, index)
    write_table(dest / "优先看片.tsv", INDEX, pool)
    write_table(dest / "复查.tsv", ("批次内编号", LINK, "复查原因", "站内许可已核"), revisit)
    write_table(
        dest / "盲看.tsv", ("盲号", LINK, "独立笑点", "看图结论", "缺口", "审核分钟"), blind
    )
    write_table(dest / "揭组.tsv", ("盲号", "批次内编号", "组别"), key)
    missing = []
    for r in index:
        state = r["自动初筛"]
        if state in ("待看片", "缺应答线索", "缺图证线索"):
            gap = "核实上下文、原帖、脱敏、站内许可"
            missing.append({**r, "待补": (state + "；" if state != "待看片" else "") + gap})
    write_table(dest / "待补证.tsv", ("批次内编号", LINK, "待补", "站内许可已核"), missing)
    stats = Counter(r["自动初筛"] for r in index)
    total = sum(r["检索出现次数"] for r in index)
    print(f"输入 {total}，唯一链接 {len(index)}，随机种子 {args.seed}")
    print(f"另列复查 {len(revisit)}，不计入盲看")
    for state, count in sorted(stats.items()):
        print(f"{state}：{count}")
    for line in summary:
        print(line)
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
