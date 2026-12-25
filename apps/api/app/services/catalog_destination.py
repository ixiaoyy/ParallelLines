"""游戏目录的站内入口和外链校验，供管理与投稿共用。"""

from urllib.parse import urlsplit

from app.core.exceptions import ValidationError

# 只允许已交付的游戏直达页，后台编辑与隐藏条目也使用同一白名单。
INTERNAL_PROJECT_URLS = frozenset(
    {
        "/play/generals-soldiers",
        "/play/snake-escape",
        "/play/flappy-dunk",
        "/play/minesweeper",
        "/games/illusion-prototype/index.html",
        "/games/birdland/index.html",
        "/games/double-pendulum/index.html",
    }
)


def validate_destination(kind: str, url: str) -> None:
    """校验目录入口类型和完整地址；站内必须精确匹配，非法地址抛出 ValidationError。"""
    if kind == "internal":
        if url not in INTERNAL_PROJECT_URLS:
            raise ValidationError()
        return
    # 外链只允许 HTTPS，不接受反斜杠、空白、内嵌账号或非法端口。
    if kind != "external" or any(char.isspace() or ord(char) < 32 for char in url):
        raise ValidationError()
    if "\\" in url:
        raise ValidationError()
    try:
        parsed = urlsplit(url)
        host = parsed.hostname
        port = parsed.port
    except ValueError as exc:
        raise ValidationError() from exc
    if (
        parsed.scheme != "https"
        or not host
        or parsed.username
        or parsed.password
        or port == 0
    ):
        raise ValidationError()
