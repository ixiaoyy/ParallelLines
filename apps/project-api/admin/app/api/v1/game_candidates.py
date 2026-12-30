"""管理中心只读游戏发布回执，不扫描源码、不领取部署锁，也不改变目录记录。"""

import asyncio
import logging
import os
from pathlib import Path
import re
import stat

from fastapi import APIRouter, Response
from pydantic import BaseModel, ConfigDict, Field

from app.api.v1.dependencies import CurrentUserDep, SessionDep
from app.core.exceptions import PermissionDeniedError
from app.core.permissions import is_admin
from app.schemas.common import ApiResponse
from app.services.catalog_destination import INTERNAL_PROJECT_URLS

router = APIRouter(prefix="/admin", tags=["admin"])
REGISTRY = Path("/run/accepted-games")
MAX_MANIFEST = 8192
LOG = logging.getLogger("admin.game_candidates")


class InstalledGame(BaseModel):
    """与独立构建产物同一字段约束；不接受外部地址、入口脚本或上传凭据。"""

    model_config = ConfigDict(strict=True, extra="forbid", str_strip_whitespace=True)
    slug: str = Field(max_length=80, pattern=r"^[a-z0-9]+(-[a-z0-9]+)*$")
    name: str = Field(min_length=1, max_length=120)
    description: str = Field(min_length=1, max_length=300)
    category: str = Field(max_length=80, pattern=r"^[a-z0-9]+(-[a-z0-9]+)*$")
    cover: str
    cover_aspect: float = Field(gt=0, le=4_000_000)
    revision: str = Field(pattern=r"^[a-f0-9]{40}$")


class GameCandidates(BaseModel):
    """缺失的单款代表尚未登记；损坏或不可读时保留其他结果，并允许单独刷新。"""

    games: list[InstalledGame]
    incomplete: bool


def read_accepted() -> GameCandidates:
    """按目录批准的精确 /play 地址逐款读取，禁止跟随链接或信任清单提供的路径。"""
    result = GameCandidates(games=[], incomplete=False)
    if not REGISTRY.is_dir():
        return GameCandidates(games=[], incomplete=True)
    for url in sorted(INTERNAL_PROJECT_URLS):
        match = re.fullmatch(r"/play/([a-z0-9]+(?:-[a-z0-9]+)*)", url)
        if not match:
            continue
        slug = match[1]
        try:
            fd = os.open(REGISTRY / (slug + ".json"), os.O_RDONLY | os.O_NOFOLLOW | os.O_NONBLOCK)
            with os.fdopen(fd, "rb") as stream:
                info = os.fstat(stream.fileno())
                if (not stat.S_ISREG(info.st_mode) or info.st_uid or info.st_nlink != 1
                        or info.st_mode & 0o022 or not 0 < info.st_size <= MAX_MANIFEST):
                    raise ValueError("unsafe_manifest")
                game = InstalledGame.model_validate_json(stream.read(MAX_MANIFEST + 1))
            if game.slug != slug or not re.fullmatch(
                r"/catalog/[0-9]{4}-[0-9]{2}-[0-9]{2}-v[1-9][0-9]*/covers/" + slug + r"[.]webp",
                game.cover,
            ):
                raise ValueError("unexpected_game")
            result.games.append(game)
        except FileNotFoundError:
            # 预置未接管、首次未登记及切换窗口均没有可展示的已验收版本。
            continue
        except (OSError, ValueError) as exc:
            result.incomplete = True
            LOG.warning("game_manifest_unavailable slug=%s reason=%s", slug, type(exc).__name__)
    return result


@router.get("/game-candidates", response_model=ApiResponse[GameCandidates])
async def game_candidates(
    current_user: CurrentUserDep, session: SessionDep, response: Response,
) -> ApiResponse[GameCandidates]:
    """仅管理员读取已确认的正式版本，先归还管理中心唯一数据库连接。"""
    if not is_admin(current_user):
        raise PermissionDeniedError("admin_required", "Admin role required")
    await session.close()
    response.headers["Cache-Control"] = "private, no-store"
    return ApiResponse(data=await asyncio.to_thread(read_accepted))
