"""向既有分类追加十四款网页游戏原站入口，不覆盖人工维护的资料。

Revision ID: 0123_add_chinese_browser_games
Revises: 0122_wish_guest_owner
Create Date: 2026-12-12
"""

from __future__ import annotations

from collections.abc import Sequence
from datetime import UTC, datetime

import sqlalchemy as sa

from alembic import op

revision: str = "0123_add_chinese_browser_games"
down_revision: str | None = "0122_wish_guest_owner"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None

PROJECTS = (
    {
        "category_slug": "puzzle",
        "slug": "handle",
        "name": "汉兜",
        "url": "https://handle.antfu.me/",
        "description": (
            "每天猜一个四字成语。先填一个成语，再根据汉字、声母、韵母和声调的颜色提示缩小范围。"
        ),
        "author_name": "Anthony Fu 与 Inès",
        "author_url": "https://github.com/antfu/handle",
    },
    {
        "category_slug": "casual",
        "slug": "meowkan",
        "name": "Meowkan",
        "url": "https://nonozone.itch.io/meowkan",
        "description": (
            "把猫咪投进橘皮碗，让相同的两只碰在一起，合成更大的猫。"
            "卡住时可以颠一颠碗，或接外卖订单腾出空间。支持简体中文。"
        ),
        "author_name": "nonozone",
        "author_url": "https://nonozone.itch.io/",
    },
    {
        "category_slug": "rts",
        "slug": "xiangqi",
        "name": "XiangQi 中国象棋",
        "url": "https://hezhaoyun.itch.io/xiangqi",
        "description": (
            "以游客身份和真人在线对弈，或挑一道残局练习收官。"
            "支持简体中文，可用电脑、平板或手机下棋。"
        ),
        "author_name": "hezhaoyun",
        "author_url": "https://hezhaoyun.itch.io/",
    },
    {
        "category_slug": "cards",
        "slug": "match-and-ruin",
        "name": "Match & Ruin",
        "url": "https://id187.itch.io/matchandruin",
        "description": (
            "指挥三人小队，按花色或点数接牌。看准敌人的行动倒计时，决定何时进攻、防守或施放技能。"
            "电脑端原型版，支持简体中文，建议全屏游玩。"
        ),
        "author_name": "id187",
        "author_url": "https://id187.itch.io/",
    },
    {
        "category_slug": "stages",
        "slug": "sunhop",
        "name": "阳光跳跳 · Sunhop",
        "url": "https://ybwangrogger.itch.io/sunhop",
        "description": (
            "把怪物冻成雪球，推下平台撞开前路，再搭上弹回来的雪球起跳。"
            "原型版共四关，支持键盘和横屏触控。"
        ),
        "author_name": "ybwangRogger",
        "author_url": "https://ybwangrogger.itch.io/",
    },
    {
        "category_slug": "puzzle",
        "slug": "portal-maze",
        "name": "传送门迷宫",
        "url": "https://potencodubens.itch.io/portal-maze",
        "description": (
            "棋子一滑就停不下来。让它们相互挡停、穿过成对的传送门，依次点亮目标。"
            "简体中文，共 50 关，不限时，随时可以撤销或查看提示。"
        ),
        "author_name": "potencodubens",
        "author_url": "https://potencodubens.itch.io/",
    },
    {
        "category_slug": "cards",
        "slug": "endless-tower",
        "name": "无限塔 · Endless Tower",
        "url": "https://mo-mystery.itch.io/endless-tower",
        "description": (
            "选好职业，在四幕塔层中规划路线。每回合打出手牌，收集能相互配合的遗物，一路闯到塔心。"
            "仅简体中文，进度保存在当前浏览器。"
        ),
        "author_name": "mo-mystery",
        "author_url": "https://mo-mystery.itch.io/",
    },
    {
        "category_slug": "simulation",
        "slug": "disk-defragmenter-demo",
        "name": "磁盘碎片整理（试玩版）",
        "url": "https://bold-move.itch.io/disk-defragmenter",
        "description": (
            "用鼠标扫过彩色碎片，升级磁头，找回旧电脑里的故事文件。"
            "试玩版含前五台电脑和 40 份文件，支持简体中文，建议用电脑游玩。"
        ),
        "author_name": "LICHAO（bold move）",
        "author_url": "https://bold-move.itch.io/",
    },
    {
        "category_slug": "action",
        "slug": "one-more-cast",
        "name": "再钓一竿",
        "url": "https://ywangeq.itch.io/fishagain",
        "description": (
            "驾船穿过八片海域，看准鱼影抛竿，交替收线和放线。把遗物装在船上或鱼竿上，试出不同搭配。"
            "开发中，支持简体中文，建议电脑横屏游玩。关闭页面后无法续玩未结算的航次。"
        ),
        "author_name": "ywangeq",
        "author_url": "https://ywangeq.itch.io/",
    },
    {
        "category_slug": "romance",
        "slug": "reconnecting",
        "name": "重连状态 Reconnecting",
        "url": "https://irisblackcat.itch.io/reconnecting",
        "description": (
            "两位久别的前职业选手在酒店电梯里重逢。那些当年没说出口的话，这次要不要告诉对方？"
            "支持简体中文和手机游玩，单周目约 30 分钟，可返回重选分支。"
        ),
        "author_name": "IrisBlackCat",
        "author_url": "https://irisblackcat.itch.io/",
    },
    {
        "category_slug": "exploration",
        "slug": "windbell-island",
        "name": "躲猫猫 · 风铃岛",
        "url": "https://susyimes.itch.io/windbell-island",
        "description": (
            "选一只小动物上岛，借助风铃提示，在三分钟内找到五位藏起来的伙伴。"
            "单人户外原型版，支持简体中文、键盘和触控，浏览器需支持 WebGL。"
        ),
        "author_name": "Susyimes",
        "author_url": "https://susyimes.itch.io/",
    },
    {
        "category_slug": "racing",
        "slug": "dirt-groove",
        "name": "DIRT GROOVE",
        "url": "https://hara-k.itch.io/dirt-g",
        "description": (
            "开越野车跟着节拍过弯。等路标到达白线，按准时机稳住车身或跃过岩石。"
            "原型版，支持简体中文，可用键盘双键或触控操作。"
        ),
        "author_name": "HARA-K（HARAKEN）",
        "author_url": "https://hara-k.itch.io/",
    },
    {
        "category_slug": "action",
        "slug": "fallen-sirius",
        "name": "Fallen Sirius",
        "url": "https://jesse-njx.itch.io/fallen-sirius",
        "description": (
            "踩着节拍敲下音符，遇到长音就按住。左右两侧的按键还会带动角色移动，留意预警躲开陨石。"
            "开发中，支持简体中文，使用键盘操作。"
        ),
        "author_name": "Catgirl Studio（Jesse-njx 发布）",
        "author_url": "https://jesse-njx.itch.io/",
    },
    {
        "category_slug": "casual",
        "slug": "pang-treat-match",
        "name": "胖橘贪吃消消乐",
        "url": "https://mofupang.itch.io/pang-treat-match",
        "description": (
            "交换相邻的猫咪，排成三连或 2×2 方块来消除，在限定步数内收集点心。"
            "共 80 关，支持繁体中文和触控操作。"
        ),
        "author_name": "mofupang",
        "author_url": "https://mofupang.itch.io/",
    },
)


def upgrade() -> None:
    """仅向现有分类末尾追加原站入口，缺少任一分类时整批停止。"""
    bind = op.get_bind()
    # 从当批项目提取分类，一次核对齐全后才写入，不自行补建或改动分类。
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
        raise RuntimeError(f"0123 requires catalog categories: {', '.join(sorted(missing))}")

    # 用一个保存点保护整批新增，任一条写入失败均不留下部分记录。
    with bind.begin_nested():
        now = datetime.now(UTC)
        for project in PROJECTS:
            # 隐藏项目也参与查重；本批原站链接仅有路径尾斜线的差异可忽略。
            url = project["url"].rstrip("/")
            existing = bind.scalar(
                sa.text(
                    "SELECT id FROM catalog_projects WHERE slug = :slug "
                    "OR destination_url IN (:url, :url_slash) LIMIT 1"
                ),
                {"slug": project["slug"], "url": url, "url_slash": f"{url}/"},
            )
            if existing is not None:
                continue

            # 保留隐藏项目的排序位置，新项目沿用零浏览默认值，不写评分表。
            category_id = categories[project["category_slug"]]
            next_order = int(
                bind.scalar(
                    sa.text(
                        "SELECT COALESCE(MAX(sort_order), -1) FROM catalog_projects "
                        "WHERE category_id = :category_id"
                    ),
                    {"category_id": category_id},
                )
            ) + 1
            bind.execute(
                sa.text(
                    "INSERT INTO catalog_projects "
                    "(category_id, slug, name, destination_url, destination_kind, description, "
                    "author_name, author_url, sort_order, is_visible, created_at, updated_at) "
                    "VALUES (:category_id, :slug, :name, :url, 'external', :description, "
                    ":author_name, :author_url, :sort_order, TRUE, :now, :now)"
                ).bindparams(sa.bindparam("now", type_=sa.DateTime(timezone=True))),
                {**project, "category_id": category_id, "sort_order": next_order, "now": now},
            )


def downgrade() -> None:
    """仅回退版本号，保留目录和用户记录；需下架时单独隐藏本批新增项目。"""
    pass
