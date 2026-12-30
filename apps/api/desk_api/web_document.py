"""解析静态 HTML 的文字、列表和表格。不执行脚本，不加载 CSS、图片或其他子资源。"""

import re
from dataclasses import dataclass, field
from html.parser import HTMLParser

from app.core.exceptions import AppError
from app.schemas.workspace_web import TextBlock, WebDocument, WebList, WebTable

MAX_TEXT = 100_000
MAX_TABLES = 20
MAX_COLUMNS = 100
VOID = set("area base br col embed hr img input link meta param source track wbr".split())
IGNORED = set(
    "script style noscript template svg form textarea button select iframe object canvas "
    "audio video nav footer aside".split()
)
HEADINGS = {"h1", "h2", "h3", "h4", "h5", "h6"}
BREAKS = {"p", "div", "section", "article", "blockquote", "pre", "main", "hr"} | HEADINGS


def oversized() -> AppError:
    return AppError(
        "web_material_large", "网页内容超过本次处理范围，请选择需要的部分后添加。", status_code=413,
    )


def no_body() -> AppError:
    return AppError(
        "web_material_empty",
        "没有读取到网页正文，可以复制页面内容或使用浏览器扩展。",
        status_code=422,
    )


@dataclass
class Node:
    name: str
    attrs: dict[str, str]
    children: list["Node | str"] = field(default_factory=list)


class StaticTree(HTMLParser):
    """只保留提取必需的节点，给嵌套、节点和文本分别设置预算。"""

    def __init__(self) -> None:
        super().__init__(convert_charrefs=True)
        self.root = Node("root", {})
        self.stack = [self.root]
        self.hidden: list[str] = []
        self.count = 0
        self.title = ""
        self.main: Node | None = None
        self.articles: list[Node] = []

    def _pop(self, names: set[str], boundary: set[str]) -> None:
        for i in range(len(self.stack) - 1, 0, -1):
            tag = self.stack[i].name
            if tag in boundary:
                return
            if tag in names:
                del self.stack[i:]
                return

    def handle_starttag(self, tag: str, attrs: list[tuple[str, str | None]]) -> None:
        self.count += 1
        if self.count > 100_000 or len(self.stack) + len(self.hidden) > 128:
            raise oversized()
        if tag in VOID:
            if not self.hidden and tag in {"br", "hr"}:
                self.stack[-1].children.append(Node(tag, {}))
            return
        props = {k: v or "" for k, v in attrs if k in {
            "style", "hidden", "aria-hidden", "inert", "role", "contenteditable",
            "rowspan", "colspan",
        }}
        if (
            self.hidden or tag in IGNORED or "hidden" in props or "inert" in props
            or props.get("aria-hidden", "").lower() == "true"
            or props.get("role") in {"textbox", "navigation", "searchbox"}
            or props.get("contenteditable", "false") != "false"
            or re.search(
                r"display\s*:\s*none|visibility\s*:\s*hidden", props.get("style", ""), re.I,
            )
        ):
            self.hidden.append(tag)
            return
        # 标准表格和列表允许省略上一格、上一行的结束标签。
        if tag == "tr":
            self._pop({"tr"}, {"table"})
        if tag in {"td", "th"}:
            self._pop({"td", "th"}, {"tr", "table"})
        if tag == "li":
            self._pop({"li"}, {"ol", "ul"})
        node = Node(tag, props)
        self.stack[-1].children.append(node)
        self.stack.append(node)
        if not self.main and (tag == "main" or props.get("role") == "main"):
            self.main = node
        if tag == "article":
            self.articles.append(node)

    def handle_endtag(self, tag: str) -> None:
        if self.hidden:
            if tag in self.hidden:
                del self.hidden[len(self.hidden) - 1 - self.hidden[::-1].index(tag):]
            return
        self._pop({tag}, set())

    def handle_data(self, data: str) -> None:
        if self.hidden:
            return
        if self.stack[-1].name == "title":
            self.title = (self.title + data)[:240]
        elif self.stack[-1].name != "head":
            self.stack[-1].children.append(data)


def _text(node: Node, *, cell: bool = False) -> str:
    """行内保留原文；单元格内仅显式换行生效，不尝试读取任何公式属性。"""
    parts = []
    for child in node.children:
        if isinstance(child, str):
            parts.append(child if cell else re.sub(r"\s+", " ", child))
        elif child.name == "br":
            parts.append("\n")
        else:
            if child.name in BREAKS or child.name == "li":
                parts.append("\n")
            parts.append(_text(child, cell=cell))
    return "".join(parts).strip()


def _dimension(value: str) -> int:
    if not re.fullmatch("[0-9]{1,5}", value):
        return 1
    return int(value)


def _grid(table: Node) -> WebTable | None:
    """跨行列只占位，不把合并区的值重复算成多份。"""
    rows: list[list[str]] = []
    width = header = 0
    merged = False
    occupied = [0] * MAX_COLUMNS
    for group in table.children:
        if isinstance(group, str):
            continue
        if group.name == "tr":
            group_rows = [group]
        elif group.name in {"thead", "tbody", "tfoot"}:
            group_rows = [c for c in group.children if isinstance(c, Node) and c.name == "tr"]
        else:
            continue
        end = len(rows) + len(group_rows)
        for tr in group_rows:
            cells = [c for c in tr.children if isinstance(c, Node) and c.name in {"td", "th"}]
            values: list[str] = []
            for cell in cells:
                while len(values) < MAX_COLUMNS and occupied[len(values)] > len(rows):
                    values.append("")
                span = max(1, _dimension(cell.attrs.get("colspan", "1")))
                down = _dimension(cell.attrs.get("rowspan", "1"))
                merged |= down != 1 or span != 1
                stop = len(values) + span
                if stop > MAX_COLUMNS:
                    raise oversized()
                for col in range(len(values), stop):
                    if occupied[col] > len(rows):
                        raise no_body()
                    occupied[col] = len(rows) + down if down else end
                values.extend([_text(cell, cell=True)] + [""] * (span - 1))
            if group.name == "thead" or (
                header == len(rows) and cells and all(c.name == "th" for c in cells)
            ):
                header += 1
            width = max(width, len(values))
            rows.append(values)
            if len(rows) > 25001 or width * len(rows) > 500_000:
                raise oversized()
    if not width:
        return None
    for row in rows:
        row.extend([""] * (width - len(row)))
    return WebTable(rows=rows, header_rows=header if header < len(rows) else 0, merged=merged)


def extract_document(html: str, source: str, plain: bool = False) -> WebDocument:
    """输出受限结构块，超限整页失败，不返回截断快照。"""
    if plain:
        if len(html) > MAX_TEXT:
            raise oversized()
        if not html.strip():
            raise no_body()
        return WebDocument(
            source=source, title="", blocks=[TextBlock(type="paragraph", text=html)],
        )
    parser = StaticTree()
    parser.feed(html)
    parser.close()
    result = WebDocument(title=parser.title.strip(), source=source, blocks=[])
    chunks: list[str] = []
    size = table_count = cells = 0

    def spend(n: int) -> None:
        nonlocal size
        size += n
        if size > MAX_TEXT or len(result.blocks) >= 5000:
            raise oversized()

    def flush(heading: bool = False) -> None:
        raw = "".join(chunks).strip()
        chunks.clear()
        if raw:
            spend(len(raw))
            result.blocks.append(TextBlock(type="heading" if heading else "paragraph", text=raw))

    def collect(node: Node) -> None:
        nonlocal table_count, cells
        if node.name in {"head", "title"}:
            return
        if node.name in BREAKS or node.name in {"table", "ul", "ol"}:
            flush()
        if node.name == "table":
            table_count += 1
            if table_count > MAX_TABLES:
                raise oversized()
            grid = _grid(node)
            if grid:
                cells += len(grid.rows) * len(grid.rows[0])
                if cells > 500_000:
                    raise oversized()
                spend(sum(len(value) for row in grid.rows for value in row))
                result.blocks.append(grid)
            return
        if node.name in {"ul", "ol"}:
            items = [_text(c) for c in node.children if isinstance(c, Node) and c.name == "li"]
            if items:
                spend(sum(map(len, items)))
                result.blocks.append(WebList(items=items))
            return
        if node.name == "br":
            chunks.append("\n")
        for child in node.children:
            if isinstance(child, str):
                chunks.append(re.sub(r"\s+", " ", child))
            else:
                collect(child)
        if node.name in BREAKS:
            flush(node.name in HEADINGS)

    collect(parser.main or (parser.articles[0] if len(parser.articles) == 1 else parser.root))
    flush()
    if not result.blocks:
        raise no_body()
    return result
