"""在现有六个分类各追加一款支持简体中文的网页游戏。"""

from datetime import UTC, datetime

import sqlalchemy as sa

from alembic import op

revision = "0136_add_six_browser_games"
down_revision = "0135_cloud_translate_daily"
branch_labels = None
depends_on = None

# 卡片打开作者维护的网页；核实过的独立游戏入口仅用于识别早期直达链接。
PROJECTS = (
    {
        "category_slug": "exploration",
        "slug": "erba-beijing",
        "name": "二八漫游记",
        "url": "https://dayphosphor.itch.io/erba-beijing",
        "embed": "https://html-classic.itch.zone/html/21684440/index.html?v=1797806067",
        "description": (
            "骑着二八大杠穿过北京胡同，换道躲开果筐，沿途集章、做明信片。"
            "北京篇有五站，部分街巷要再骑一趟才能逛完。简体中文，开发中，推荐用电脑键盘游玩。"
        ),
        "author_name": "dayphosphor",
        "author_url": "https://dayphosphor.itch.io/",
    },
    {
        "category_slug": "simulation",
        "slug": "harbor-shop",
        "name": "灯火便利店",
        "url": "https://vincentlbj.itch.io/harbor-shop",
        "embed": "https://html-classic.itch.zone/html/21591923/index.html?v=1797622727",
        "description": (
            "港口只剩你这一家便利店。白天决定把稀缺的货物卖给谁、送给谁，"
            "夜里算好返程步数，出门找补给。七天后，看看街坊们过得怎么样。简体中文。"
        ),
        "author_name": "vincentlbj",
        "author_url": "https://vincentlbj.itch.io/",
    },
    {
        "category_slug": "casual",
        "slug": "makimore",
        "name": "卷卷棉花糖 · MakiMore",
        "url": "https://virtuoasis.itch.io/makimore",
        "embed": "https://html-classic.itch.zone/html/19628314/index.html?v=1791425456",
        "description": (
            "把彩色糖丝卷成小熊、兔子或熊猫，给它们贴上表情，再拍张照。"
            "可以自由创作，也能按客人的心愿接单。支持触控，首次进入可从英文切换到简体中文。"
        ),
        "author_name": "VirtuOasis",
        "author_url": "https://virtuoasis.itch.io/",
    },
    {
        "category_slug": "tower-defense",
        "slug": "lingxi-tower-defense",
        "name": "Lingxi Tower Defense",
        "url": "https://wangzerun.itch.io/lingxi-tower-defense",
        "embed": "https://html-classic.itch.zone/html/21146677/index.html?v=1796559863",
        "description": (
            "用路障把空地围成迷宫，让怪物沿着炮塔的火力网绕远路。"
            "五张地图各有 30 波敌人，守住后可继续挑战无尽模式。支持简体中文、鼠标和触控。"
        ),
        "author_name": "wangzerun",
        "author_url": "https://wangzerun.itch.io/",
    },
    {
        "category_slug": "racing",
        "slug": "godspeed",
        "name": "神速 · GODSPEED",
        "url": "https://susyimes.itch.io/godspeed",
        "embed": "https://html-classic.itch.zone/html/19756344/index.html?v=1791975751",
        "description": (
            "选哪吒、赫尔墨斯或灯神，借助坡道、滑轨和角色技能，在三条立体赛道刷新单圈纪录。"
            "单人计时原型版，支持简体中文，使用键盘操作，成绩仅保存在当前浏览器。"
        ),
        "author_name": "Susyimes",
        "author_url": "https://susyimes.itch.io/",
    },
    {
        "category_slug": "shooting",
        "slug": "neon-breach",
        "name": "次元回廊 · NEON BREACH",
        "url": "https://showgames-fujii.itch.io/neon-breach",
        "embed": "https://html-classic.itch.zone/html/19699451/NeonBreach/index.html?v=1791743465",
        "description": (
            "在霓虹走廊里冲刺、瞄准，拾取护盾和连射道具，迎战关底首领。"
            "第一人称射击，共 12 关。菜单可切换简体中文，支持键鼠和手机横屏触控。"
        ),
        "author_name": "ShowGames",
        "author_url": "https://showgames-fujii.itch.io/",
    },
)


def upgrade() -> None:
    """整批预检分类后追加外链；已有项目即使隐藏也不覆盖，写入失败则整批撤回。"""
    bind = op.get_bind()
    required = {project["category_slug"] for project in PROJECTS}
    categories = dict(
        bind.execute(
            sa.text("SELECT slug, id FROM catalog_categories WHERE slug IN :slugs").bindparams(
                sa.bindparam("slugs", expanding=True)
            ),
            {"slugs": sorted(required)},
        ).all()
    )
    missing = required - categories.keys()
    if missing:
        raise RuntimeError(f"0136 requires catalog categories: {', '.join(sorted(missing))}")

    # 同一条语句内取分类尾号并跨分类查重，隐藏记录同样保留。只匹配已核对的入口变体。
    insert = sa.text(
        "INSERT INTO catalog_projects "
        "(category_id, slug, name, destination_url, destination_kind, description, "
        "author_name, author_url, sort_order, is_visible, created_at, updated_at) "
        "SELECT :category_id, :slug, :name, :url, 'external', :description, "
        ":author_name, :author_url, COALESCE(MAX(CASE WHEN category_id = :category_id "
        "THEN sort_order END), -1) + 1, TRUE, :now, :now FROM catalog_projects "
        "HAVING COUNT(CASE WHEN slug = :slug OR destination_url IN "
        "(:url, :url_slash, :embed, :embed_path) THEN 1 END) = 0"
    ).bindparams(sa.bindparam("now", type_=sa.DateTime(timezone=True)))

    # 单个保存点覆盖本批六款；不改人工资料、浏览量或任何评分记录。
    with bind.begin_nested():
        now = datetime.now(UTC)
        for project in PROJECTS:
            bind.execute(
                insert,
                {
                    **project,
                    "category_id": categories[project["category_slug"]],
                    "url_slash": project["url"] + "/",
                    "embed_path": project["embed"].partition("?")[0],
                    "now": now,
                },
            )


def downgrade() -> None:
    """仅回退版本号；如需下架，单独隐藏本批实际新增项，保留用户评分和浏览记录。"""
    pass
