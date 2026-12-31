from __future__ import annotations

import argparse
import sys
from dataclasses import dataclass
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))

from app.core.config import Settings
from app.services.uploads import S3UploadStorage, public_storage_url

STATIC_WEB_PREFIX = "static/web"
ASTRA_COVER_DIR = (
    Path(__file__).resolve().parents[3] / "static/web/catalog/2026-09-26-v1/covers"
)
ASTRA_ILLUSTRATION_DIR = (
    Path(__file__).resolve().parents[3] / "static/web/catalog/2026-09-26-v2/covers"
)


@dataclass(frozen=True)
class StaticAsset:
    """One frontend static file that should be published under the CDN static prefix."""

    source: str
    key: str
    media_type: str


# 本地快照生成的独立卡面集中放在新版目录，只在指定版本时上传。
CATALOG_ASTRA_COVER_KEYS = tuple(
    f"catalog/2026-09-26-v1/covers/{path.name}"
    for path in sorted(ASTRA_COVER_DIR.glob("astra-*.svg"))
)
# 逐张制作的游戏插画只发布已完成的 WebP，旧 SVG 仍保留为未完成项目的兜底。
CATALOG_ASTRA_ILLUSTRATION_KEYS = tuple(
    f"catalog/2026-09-26-v2/covers/{path.name}"
    for path in sorted(ASTRA_ILLUSTRATION_DIR.glob("astra-*.webp"))
)

CATALOG_ASSET_KEYS = (
    # 0136 的六张正式封面按同一版本发布，神速保留作者页的 JPEG。
    "catalog/2027-01-01-v1/covers/erba-beijing.webp",
    "catalog/2027-01-01-v1/covers/harbor-shop.webp",
    "catalog/2027-01-01-v1/covers/makimore.webp",
    "catalog/2027-01-01-v1/covers/lingxi-tower-defense.webp",
    "catalog/2027-01-01-v1/covers/godspeed.jpg",
    "catalog/2027-01-01-v1/covers/neon-breach.webp",
    # 经典扫雷 v2 正式 3D 插画封面（640x480 WebP），保留 v1 用于兼容回退。
    "catalog/2026-12-25-v2/covers/minesweeper.webp",
    # 0133 只发布本地实玩截图的无损 WebP，保留 PNG 原件。
    "catalog/2026-12-25-v1/covers/minesweeper.webp",
    # 0123 使用两个封面版本，发布目录前须核对 v2 的十张和 v1 的四张。
    "catalog/2026-12-12-v2/covers/sunhop.webp",
    "catalog/2026-12-12-v2/covers/portal-maze.webp",
    "catalog/2026-12-12-v2/covers/endless-tower.webp",
    "catalog/2026-12-12-v2/covers/disk-defragmenter-demo.webp",
    "catalog/2026-12-12-v2/covers/one-more-cast.webp",
    "catalog/2026-12-12-v2/covers/reconnecting.webp",
    "catalog/2026-12-12-v2/covers/windbell-island.jpg",
    "catalog/2026-12-12-v2/covers/dirt-groove.jpg",
    "catalog/2026-12-12-v2/covers/fallen-sirius.webp",
    "catalog/2026-12-12-v2/covers/pang-treat-match.webp",
    "catalog/2026-12-12-v1/covers/handle.webp",
    "catalog/2026-12-12-v1/covers/meowkan.webp",
    "catalog/2026-12-12-v1/covers/xiangqi.webp",
    "catalog/2026-12-12-v1/covers/match-and-ruin.webp",
    "catalog/2026-12-04-v1/covers/open-late.webp",
    "catalog/2026-12-04-v1/covers/speeddating.webp",
    "catalog/2026-09-24-v1/chibi-cat-explorer.webp",
    "catalog/2026-09-24-v1/hero-sky.webp",
    "catalog/2026-09-24-v1/covers/cf-transport.webp",
    "catalog/2026-09-24-v1/covers/clock-out.webp",
    "catalog/2026-09-24-v1/covers/csgo-desert.webp",
    "catalog/2026-09-24-v1/covers/discover.webp",
    "catalog/2026-09-24-v1/covers/fablespace.webp",
    "catalog/2026-09-24-v1/covers/fruit-ninja.webp",
    "catalog/2026-09-24-v1/covers/generals-soldiers.webp",
    "catalog/2026-09-24-v1/covers/infinite-garden.webp",
    "catalog/2026-09-24-v1/covers/merge-watermelon.webp",
    "catalog/2026-09-24-v1/covers/pelican-bike.webp",
    "catalog/2026-09-24-v1/covers/qin-imperial-factory.webp",
    "catalog/2026-09-24-v1/covers/qq-racing.webp",
    "catalog/2026-09-24-v1/covers/super-mario.webp",
    "catalog/2026-09-25-v1/covers/encounter-command-console.webp",
    "catalog/2026-09-25-v1/covers/geodesic-explorer.webp",
    "catalog/2026-09-25-v1/covers/hyperbolic-room.webp",
    "catalog/2026-09-25-v1/covers/liuxin-watermelon.webp",
    "catalog/2026-09-25-v1/covers/non-euclidean-lab.webp",
    "catalog/2026-09-25-v1/covers/sanguo-zhengshi.webp",
    "catalog/2026-09-25-v1/covers/secondhand-3c-store.webp",
    "catalog/2026-09-25-v1/covers/sneaky-thief.webp",
    "catalog/2026-09-25-v1/covers/voxel-tides.webp",
    "catalog/2026-09-25-v1/covers/xing-lei-shou-wei.webp",
    "catalog/2026-09-25-v1/covers/yeyu-tanglou.webp",
    "catalog/2026-09-25-v1/covers/yongyao-crystal-tower.webp",
    "catalog/2026-09-25-v1/covers/yu-gi-oh-destiny-duel.webp",
    "catalog/2026-09-25-v1/covers/zhi-guai-lu.webp",
    "catalog/2026-09-27-v2/covers/shi-yu-yuanfang.webp",
    "catalog/2026-09-27-v2/covers/hongloumeng-haitang-shishe.webp",
    "catalog/2026-09-27-v3/covers/fengling-town.webp",
    "catalog/2026-09-28-v1/covers/double-feature.webp",
    "catalog/2026-09-29-v1/covers/backrooms.webp",
    "catalog/2026-09-30-v1/covers/snake-escape.webp",
    "catalog/2026-09-30-v1/covers/flappy-dunk.webp",
    "catalog/2026-10-06-v1/covers/soulforge.webp",
    "catalog/2026-10-06-v1/covers/achroma.webp",
    "catalog/2026-10-06-v1/covers/pelican-rider.webp",
    "catalog/2026-10-06-v1/covers/shousui.webp",
    "catalog/2026-10-06-v1/covers/sketch-rts.webp",
    "catalog/2026-10-06-v1/covers/bubble-tank.webp",
    # 本次新增游戏的封面随同版本发布，避免映射已上线但素材遗漏。
    "catalog/2026-10-08-v1/covers/hollowmark.webp",
    "catalog/2026-10-08-v1/covers/canyon-overdrive.webp",
    "catalog/2026-10-08-v1/covers/flight-1073.webp",
    "catalog/2026-10-08-v1/covers/foe-to-fleet.webp",
    "catalog/2026-10-08-v1/covers/moxride.webp",
    "catalog/2026-10-08-v1/covers/midway-1942.webp",
    "catalog/2026-10-08-v1/covers/sandline.webp",
    "catalog/2026-10-08-v1/covers/surge-for-oinja.webp",
    "catalog/2026-10-08-v1/covers/jellyblob.webp",
    "catalog/2026-10-08-v1/covers/astra-2048-eddy.webp",
    "catalog/2026-10-08-v1/covers/the-fourth-knock.webp",
    "catalog/2026-10-08-v1/covers/saber-descent.webp",
    "catalog/2026-10-08-v1/covers/sulli-run.webp",
    # 烬落封面与前端映射同批交付，可按独立版本发布。
    "catalog/2026-10-08-v2/covers/greyfall.webp",
    # 三款外部游戏的正式封面随本批次交付，可按版本定向发布。
    "catalog/2026-10-09-v1/covers/entropy-blade.webp",
    "catalog/2026-10-09-v1/covers/nexus.webp",
    "catalog/2026-10-09-v1/covers/emberfall.webp",
    # NANBEIDOU 封面与前端映射同批交付，可按独立版本发布。
    "catalog/2026-10-09-v2/covers/nanbeidou.webp",
    # 忍界纪行的正式封面与映射同批交付，可按独立版本发布。
    "catalog/2026-10-09-v3/covers/shinobi-chronicles.webp",
    # 回廊彼岸的实机封面与目录收录同批交付，可按独立版本定向发布。
    "catalog/2026-10-09-v4/covers/illusion-prototype.webp",
    # 黄金右脚正式封面与目录映射同批交付，支持按独立版本发布。
    "catalog/2026-10-10-v1/covers/1589n-golden-right-foot.webp",
    # 妖潮渡劫正式封面与目录映射同批交付，支持按独立版本发布。
    "catalog/2026-10-14-v1/covers/yaochao-dujie.webp",
    # 反向贪吃蛇正式封面与目录映射同批交付，支持按独立版本发布。
    "catalog/2026-10-14-v2/covers/reverse-snake-3d.webp",
    # 空王座正式封面与目录映射同批交付，支持按独立版本发布。
    "catalog/2026-10-19-v1/covers/empty-throne.webp",
    # 我的星露谷换图与目录映射同批交付，保留旧版本以便回滚。
    "catalog/2026-10-21-v1/covers/fablespace.webp",
    # 本批正式封面与目录映射同批交付，可定向发布，保留旧版本素材。
    "catalog/2026-10-22-v1/covers/moxriding.webp",
    "catalog/2026-10-22-v1/covers/within.webp",
    "catalog/2026-10-22-v1/covers/miami-flap.webp",
    "catalog/2026-10-22-v1/covers/dont-speak-chinese.webp",
    # PokéBonk 正式封面可按独立版本单图发布。
    "catalog/2026-10-22-v2/covers/pokebonk.webp",
    # 群英逐鹿正式封面与目录映射同批交付，可按本版本定向发布。
    "catalog/2026-10-23-v1/covers/qunying-zhulu.webp",
    # 遗迹：破巢正式封面与目录映射同批交付，可按独立版本定向发布。
    "catalog/2026-10-24-v1/covers/yiji-pochao.webp",
    # 本批四款外链游戏的正式封面按独立版本上传，不重传旧资源。
    "catalog/2026-11-03-v1/covers/gd-spectrum.webp",
    "catalog/2026-11-03-v1/covers/gd-fungi-run.webp",
    "catalog/2026-11-03-v1/covers/gd-super-chicken-td.webp",
    "catalog/2026-11-03-v1/covers/gd-golf-adventures-2.webp",
    # 旧地址已有边缘缓存，压缩版本使用新文件名，避免清全局缓存或发布后继续下载旧字节。
    "catalog/2026-11-03-v1/covers/gd-super-chicken-td-optimized.webp",
    # 0103 收录的四张正式图片先按新版本上传，再发布目录数据和前端引用。
    "catalog/2026-11-05-v1/covers/gd-helicopter-sos.webp",
    "catalog/2026-11-05-v1/covers/gd-rocket-racers.webp",
    "catalog/2026-11-05-v1/covers/itch-six-cats-under.webp",
    "catalog/2026-11-05-v1/covers/itch-the-final-earth-2.webp",
    # 0104 的真实游戏画面先按独立新版本上传，不覆盖同日上一批素材。
    "catalog/2026-11-05-v2/covers/choppy-orc.webp",
    "catalog/2026-11-05-v2/covers/0hh1.webp",
    "catalog/2026-11-05-v2/covers/0hn0.webp",
    # 0106三款单游戏直站的正式封面先上传新版本，不覆盖之前隐藏项目的旧图。
    "catalog/2026-11-05-v3/covers/yorg-io.webp",
    "catalog/2026-11-05-v3/covers/shapez-demo.webp",
    "catalog/2026-11-05-v3/covers/ztype.jpg",
    # BIRDLAND 鸟群正式封面独立发布，署名与封面许可随前端一起公开。
    "catalog/2026-11-05-v4/covers/birdland.jpg",
    # 0108 五张新版本缩略图先发布，既有图片路径与媒体类型不变。
    "catalog/2026-11-05-v5/covers/her-tears-were-my-light.webp",
    "catalog/2026-11-05-v5/covers/farmhand.webp",
    "catalog/2026-11-05-v5/covers/exhibit-of-sorrows.webp",
    "catalog/2026-11-05-v5/covers/known-unknowns.webp",
    "catalog/2026-11-05-v5/covers/crosscode-demo.webp",
    # 0110 六款精选的正式封面独立版本发布；获准后先核图片，再发布目录与推荐引用。
    "catalog/2026-11-10-v1/covers/dragonsweeper.webp",
    "catalog/2026-11-10-v1/covers/growmi.webp",
    "catalog/2026-11-10-v1/covers/sort-the-court.webp",
    "catalog/2026-11-10-v1/covers/solitomb.webp",
    "catalog/2026-11-10-v1/covers/slipways-classic.webp",
    "catalog/2026-11-10-v1/covers/die-in-the-dungeon-classic.webp",
    # 0114 本批正式封面独立版本；发布时定向上传，再核图片与目录引用。
    "catalog/2026-11-24-v1/covers/polytrack.webp",
    "catalog/2026-11-24-v1/covers/space-huggers.webp",
    "catalog/2026-11-24-v1/covers/a-dark-room.svg",
    "catalog/2026-11-24-v1/covers/evolution-of-trust.webp",
    # 0115 三款外链的正式封面，发布时单独核对并上传本批。
    "catalog/2026-11-26-v1/covers/sandspiel.webp",
    "catalog/2026-11-26-v1/covers/we-become-what-we-behold.webp",
    "catalog/2026-11-26-v1/covers/net-puzzle.webp",
    "catalog/2026-11-29-v1/covers/clear-field.webp",
    "catalog/2026-11-29-v1/covers/crowd-wisdom.webp",
    "catalog/2026-11-29-v1/covers/untangle.webp",
    "catalog/2026-11-30-v1/covers/double-pendulum.webp",
) + CATALOG_ASTRA_COVER_KEYS + CATALOG_ASTRA_ILLUSTRATION_KEYS

# 压缩后的目录装饰来自 Web public；仍用原版本目录，保留 PNG 和旧对象便于恢复。
PUBLIC_CATALOG_ASSET_KEYS = (
    "catalog/2026-10-29-ui/bridge-spring.webp",
    "catalog/2026-10-29-ui/story-tails-a.webp",
    "catalog/2026-10-29-ui/story-tails-b.webp",
    "catalog/2026-10-29-ui/story-tails-c.webp",
    "catalog/2026-10-30-folklore/buffalo-boy-rice-transparent.webp",
    "catalog/2026-10-30-folklore/casual-vermilion-leaves-transparent.webp",
    "catalog/2026-10-30-folklore/exploration-brass-compass-transparent.webp",
    "catalog/2026-10-30-folklore/exploration-scroll-transparent.webp",
    "catalog/2026-10-30-folklore/fox-pinwheel-transparent.webp",
    "catalog/2026-10-30-folklore/garden-pavilion-bridge-transparent.webp",
    "catalog/2026-10-30-folklore/horror-bride-lantern-transparent.webp",
    "catalog/2026-10-30-folklore/horror-plum-paper-tags-transparent.webp",
    "catalog/2026-10-30-micro/folklore-micro-objects-atlas.webp",
    "catalog/jade-folklore-v1/atlas-a.webp",
    "catalog/jade-folklore-v1/atlas-b.webp",
    "catalog/jade-folklore-v1/atlas-c.webp",
    "catalog/pixel-arcade/button-frame.webp",
    "catalog/pixel-arcade/frame-card.webp",
)

# Birdland 本体插画独立版本发布，原 PNG 留在汉化源目录，不上传或覆盖旧资源。
BIRDLAND_ASSET_KEYS = tuple(
    f"games/birdland/2026-11-05-v1/{name}.webp"
    for name in (
        "alishasail", "assistant", "bell", "bridget", "cassidywoods", "coach",
        "dancanoe", "deputy", "fellowstudent", "firstmate", "heatherropes", "liz",
        "logancrafts", "mackenzie", "manager", "taylorc", "taylorm", "title", "tjswim", "zoe",
    )
)

STATIC_ASSETS = (
    StaticAsset(
        source="static/web/auth-visual/parallel-auth-pc-bg.png",
        key="auth-visual/parallel-auth-pc-bg.png",
        media_type="image/png",
    ),
    StaticAsset(
        source="static/web/auth-visual/parallel-auth-h5-bg.png",
        key="auth-visual/parallel-auth-h5-bg.png",
        media_type="image/png",
    ),
    StaticAsset(
        source="static/web/auth-visual/auth-mark.png",
        key="auth-visual/auth-mark.png",
        media_type="image/png",
    ),
    StaticAsset(
        source="static/web/private-space-entry-b7d15288.png",
        key="private-space-entry-b7d15288.png",
        media_type="image/png",
    ),
    # 新格式使用独立地址，先上传新图再发布前端引用，不覆盖旧 PNG。
    StaticAsset(
        source="static/web/auth-visual/parallel-auth-pc-bg.webp",
        key="auth-visual/parallel-auth-pc-bg.webp",
        media_type="image/webp",
    ),
    StaticAsset(
        source="static/web/auth-visual/parallel-auth-h5-bg.webp",
        key="auth-visual/parallel-auth-h5-bg.webp",
        media_type="image/webp",
    ),
    StaticAsset(
        source="static/web/private-space-entry-b7d15288.webp",
        key="private-space-entry-b7d15288.webp",
        media_type="image/webp",
    ),
    StaticAsset(
        source="static/web/avatar-frames/level-1.webp",
        key="avatar-frames/level-1.webp",
        media_type="image/webp",
    ),
    StaticAsset(
        source="static/web/avatar-frames/level-2.webp",
        key="avatar-frames/level-2.webp",
        media_type="image/webp",
    ),
    StaticAsset(
        source="static/web/avatar-frames/level-3.webp",
        key="avatar-frames/level-3.webp",
        media_type="image/webp",
    ),
    StaticAsset(
        source="static/web/avatar-frames/level-4.webp",
        key="avatar-frames/level-4.webp",
        media_type="image/webp",
    ),
    StaticAsset(
        source="static/web/avatar-frames/level-5.webp",
        key="avatar-frames/level-5.webp",
        media_type="image/webp",
    ),
    StaticAsset(
        source="static/web/avatar-frames/ultimate-animated.webp",
        key="avatar-frames/ultimate-animated.webp",
        media_type="image/webp",
    ),
) + tuple(
    StaticAsset(
        source=f"static/web/{key}",
        key=key,
        # 原JPEG小于无损WebP时保留编码；既有SVG和WebP发布类型保持不变。
        media_type=(
            "image/svg+xml" if key.endswith(".svg") else
            "image/jpeg" if key.endswith(".jpg") else "image/webp"
        ),
    )
    for key in CATALOG_ASSET_KEYS
) + tuple(
    StaticAsset(
        source=f"apps/web/public/{key}",
        key=key,
        media_type="image/webp",
    )
    for key in PUBLIC_CATALOG_ASSET_KEYS
) + tuple(
    StaticAsset(source=f"static/web/{key}", key=key, media_type="image/webp")
    for key in BIRDLAND_ASSET_KEYS
)


# Returns the repository root so this script can be launched from apps/api or the repo root.
def repo_root() -> Path:
    """Return the absolute repository root inferred from this script path."""

    return Path(__file__).resolve().parents[3]


# Builds the object key for one static asset under the configured CDN directory prefix.
def object_key(asset: StaticAsset, prefix: str) -> str:
    """Return the normalized object key for one static asset and directory prefix."""

    return f"{prefix.strip('/')}/{asset.key.lstrip('/')}"


# Uploads all declared frontend static assets without creating upload database rows.
def upload_static_assets(
    *, prefix: str, dry_run: bool, verify: bool,
    catalog_only: bool = False, catalog_version: str | None = None,
    asset_prefix: str | None = None,
) -> None:
    """上传清单资源；asset_prefix 仅筛选指定键目录，旧目录筛选与默认行为保持不变。"""

    # 定向发布不可与目录专用筛选混用，避免误以为限制已生效而上传其他资源。
    if asset_prefix is not None and (catalog_only or catalog_version is not None):
        raise ValueError("asset-prefix cannot be combined with catalog filters")

    # 本次发布只写入新版目录图片，避免重传已有的认证页和头像资源。
    assets = (
        (
            asset for asset in STATIC_ASSETS
            if asset.key in CATALOG_ASSET_KEYS or asset.key in PUBLIC_CATALOG_ASSET_KEYS
        )
        if catalog_only
        else STATIC_ASSETS
    )
    # 指定版本时只发布该版本新图，不重传其他目录版本或站点资源。
    if catalog_version:
        if catalog_version == "2026-09-26-v1" and len(CATALOG_ASTRA_COVER_KEYS) != 157:
            raise RuntimeError("expected 157 generated Astra cover files")
        version_prefix = f"catalog/{catalog_version.strip('/')}/"
        assets = tuple(asset for asset in assets if asset.key.startswith(version_prefix))
        if not assets:
            raise ValueError(f"no catalog assets for version {catalog_version}")
    if asset_prefix is not None:
        parts = asset_prefix.strip("/").split("/")
        if any(part in ("", ".", "..") for part in parts):
            raise ValueError("asset-prefix must name a nonempty asset directory")
        selected_prefix = f"{'/'.join(parts)}/"
        assets = tuple(asset for asset in assets if asset.key.startswith(selected_prefix))
        if not assets:
            raise ValueError(f"no static assets for prefix {asset_prefix}")

    settings = Settings()
    storage = None if dry_run else S3UploadStorage(settings)
    root = repo_root()
    if not settings.upload_cdn_base_url:
        raise RuntimeError("UPLOAD_CDN_BASE_URL is required to print public static asset URLs")
    for asset in assets:
        source_path = root / asset.source
        if not source_path.is_file():
            raise FileNotFoundError(source_path)
        key = object_key(asset, prefix)
        content = source_path.read_bytes()
        public_url = public_storage_url(settings.upload_cdn_base_url, key)
        action = "would upload" if dry_run else "uploaded"
        if storage is not None:
            storage.write(key, content, asset.media_type)
            if verify and storage.read(key) != content:
                raise RuntimeError(f"verification failed for {key}")
        print(f"{action} {asset.source} -> {key} ({len(content)} bytes)")
        print(public_url)


# Parses CLI flags while keeping the default prefix stable for production deploys.
def parse_args() -> argparse.Namespace:
    """Parse command-line options for static frontend asset upload."""

    parser = argparse.ArgumentParser(
        description="Upload built-in frontend static assets to the CDN bucket."
    )
    parser.add_argument(
        "--prefix",
        default=STATIC_WEB_PREFIX,
        help="Object key prefix for frontend static assets.",
    )
    parser.add_argument(
        "--dry-run",
        action="store_true",
        help="Print planned uploads without writing objects.",
    )
    parser.add_argument(
        "--verify",
        action="store_true",
        help="Read each object back after upload and compare bytes.",
    )
    parser.add_argument(
        "--catalog-only",
        action="store_true",
        help="Upload only the versioned catalog images.",
    )
    parser.add_argument(
        "--catalog-version",
        help="Upload only catalog images in this version directory.",
    )
    parser.add_argument(
        "--asset-prefix",
        help="Only upload this key directory, e.g. games/birdland/2026-11-05-v1.",
    )
    return parser.parse_args()


# Console entrypoint for `uv --directory apps/api run python scripts/upload_static_web_assets.py`.
def main() -> None:
    """Run the static asset upload command using runtime environment settings."""

    args = parse_args()
    upload_static_assets(
        prefix=args.prefix,
        dry_run=args.dry_run,
        verify=args.verify,
        catalog_only=args.catalog_only,
        catalog_version=args.catalog_version,
        asset_prefix=args.asset_prefix,
    )


if __name__ == "__main__":
    main()

