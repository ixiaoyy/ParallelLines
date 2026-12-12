import importlib.util
from pathlib import Path
from types import SimpleNamespace

import pytest
import sqlalchemy as sa

MIGRATION = (
    Path(__file__).resolve().parents[1] / "alembic/versions/0123_add_chinese_browser_games.py"
)
GAMES = (
    (
        "puzzle", "handle", "汉兜", "https://handle.antfu.me/",
        "Anthony Fu 与 Inès", "https://github.com/antfu/handle",
    ),
    (
        "casual", "meowkan", "Meowkan", "https://nonozone.itch.io/meowkan",
        "nonozone", "https://nonozone.itch.io/",
    ),
    (
        "rts", "xiangqi", "XiangQi 中国象棋", "https://hezhaoyun.itch.io/xiangqi",
        "hezhaoyun", "https://hezhaoyun.itch.io/",
    ),
    (
        "cards", "match-and-ruin", "Match & Ruin", "https://id187.itch.io/matchandruin",
        "id187", "https://id187.itch.io/",
    ),
    (
        "stages", "sunhop", "阳光跳跳 · Sunhop", "https://ybwangrogger.itch.io/sunhop",
        "ybwangRogger", "https://ybwangrogger.itch.io/",
    ),
    (
        "puzzle", "portal-maze", "传送门迷宫", "https://potencodubens.itch.io/portal-maze",
        "potencodubens", "https://potencodubens.itch.io/",
    ),
    (
        "cards", "endless-tower", "无限塔 · Endless Tower",
        "https://mo-mystery.itch.io/endless-tower", "mo-mystery", "https://mo-mystery.itch.io/",
    ),
    (
        "simulation", "disk-defragmenter-demo", "磁盘碎片整理（试玩版）",
        "https://bold-move.itch.io/disk-defragmenter", "LICHAO（bold move）",
        "https://bold-move.itch.io/",
    ),
    (
        "action", "one-more-cast", "再钓一竿", "https://ywangeq.itch.io/fishagain",
        "ywangeq", "https://ywangeq.itch.io/",
    ),
    (
        "romance", "reconnecting", "重连状态 Reconnecting",
        "https://irisblackcat.itch.io/reconnecting", "IrisBlackCat",
        "https://irisblackcat.itch.io/",
    ),
    (
        "exploration", "windbell-island", "躲猫猫 · 风铃岛",
        "https://susyimes.itch.io/windbell-island", "Susyimes", "https://susyimes.itch.io/",
    ),
    (
        "racing", "dirt-groove", "DIRT GROOVE", "https://hara-k.itch.io/dirt-g",
        "HARA-K（HARAKEN）", "https://hara-k.itch.io/",
    ),
    (
        "action", "fallen-sirius", "Fallen Sirius", "https://jesse-njx.itch.io/fallen-sirius",
        "Catgirl Studio（Jesse-njx 发布）", "https://jesse-njx.itch.io/",
    ),
    (
        "casual", "pang-treat-match", "胖橘贪吃消消乐",
        "https://mofupang.itch.io/pang-treat-match", "mofupang", "https://mofupang.itch.io/",
    ),
)


@pytest.fixture
def store(monkeypatch):
    """只用内存库模拟迁移涉及的字段和已有数据，不加载 API 配置。"""
    spec = importlib.util.spec_from_file_location("catalog_chinese_browser_games", MIGRATION)
    migration = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(migration)
    engine = sa.create_engine("sqlite://")
    with engine.begin() as connection:
        connection.exec_driver_sql(
            "CREATE TABLE catalog_categories (id INTEGER PRIMARY KEY, slug TEXT UNIQUE)"
        )
        connection.exec_driver_sql(
            "INSERT INTO catalog_categories VALUES "
            "(1, 'puzzle'), (2, 'casual'), (3, 'rts'), (4, 'cards'), (5, 'stages'), "
            "(6, 'simulation'), (7, 'action'), (8, 'romance'), (9, 'exploration'), (10, 'racing')"
        )
        connection.exec_driver_sql(
            "CREATE TABLE catalog_projects (id INTEGER PRIMARY KEY, category_id INTEGER, "
            "slug TEXT UNIQUE, name TEXT, destination_url TEXT, destination_kind TEXT, "
            "description TEXT, author_name TEXT, author_url TEXT, icon_upload_id INTEGER, "
            "sort_order INTEGER, is_visible BOOLEAN, created_at TEXT, updated_at TEXT, "
            "view_count INTEGER NOT NULL DEFAULT 0)"
        )
        connection.exec_driver_sql(
            "INSERT INTO catalog_projects VALUES "
            "(31, 1, 'old-game', '旧游戏', 'https://example.test/play', 'external', "
            "'人工简介', '原作者', 'https://example.test/author', 6, 7, 1, 'old', 'old', 13), "
            "(32, 1, 'hidden-game', '隐藏游戏', '/play/hidden', 'internal', "
            "NULL, NULL, NULL, NULL, 10, 0, 'old', 'old', 26)"
        )
        connection.exec_driver_sql(
            "CREATE TABLE catalog_ratings (project_id INTEGER, score INTEGER)"
        )
        connection.exec_driver_sql("INSERT INTO catalog_ratings VALUES (31, 4), (32, 5)")
        monkeypatch.setattr(migration, "op", SimpleNamespace(get_bind=lambda: connection))
        yield migration, connection
    engine.dispose()


def test_new_entries_and_user_data_survive_rerun_and_downgrade(store):
    migration, connection = store
    before = connection.exec_driver_sql("SELECT * FROM catalog_projects ORDER BY id").all()
    migration.upgrade()
    added = connection.exec_driver_sql(
        "SELECT c.slug, p.slug, p.name, p.destination_url, p.author_name, p.author_url, "
        "p.destination_kind, p.icon_upload_id, p.sort_order, p.is_visible, p.view_count "
        "FROM catalog_projects p JOIN catalog_categories c ON c.id = p.category_id "
        "WHERE p.id > 32 ORDER BY p.id"
    ).all()
    # 解谜分类先有隐藏项目排在 10；同分类的后续游戏接着前一款排。
    expected_orders = (11, 0, 0, 0, 0, 12, 1, 0, 0, 0, 0, 0, 1, 1)
    assert added == [
        (*game, "external", None, order, 1, 0)
        for game, order in zip(GAMES, expected_orders, strict=True)
    ]
    descriptions = dict(
        connection.exec_driver_sql(
            "SELECT slug, description FROM catalog_projects WHERE id > 32"
        ).all()
    )
    assert all(0 < len(description) <= 300 for description in descriptions.values())
    assert "电脑端原型版" in descriptions["match-and-ruin"]
    assert "前五台电脑" in descriptions["disk-defragmenter-demo"]
    assert "繁体中文" in descriptions["pang-treat-match"]

    # 模拟新增后产生的真实浏览、评分和人工修改，重跑与降级都不得重置。
    connection.exec_driver_sql(
        "UPDATE catalog_projects SET view_count = 21, description = '已编辑', is_visible = 0 "
        "WHERE slug = 'handle'"
    )
    connection.exec_driver_sql(
        "INSERT INTO catalog_ratings SELECT id, 3 FROM catalog_projects WHERE slug = 'handle'"
    )
    after = connection.exec_driver_sql("SELECT * FROM catalog_projects ORDER BY id").all()
    assert after[:2] == before
    migration.upgrade()
    migration.downgrade()
    assert connection.exec_driver_sql("SELECT * FROM catalog_projects ORDER BY id").all() == after
    assert connection.exec_driver_sql(
        "SELECT * FROM catalog_ratings ORDER BY project_id"
    ).all() == [(31, 4), (32, 5), (33, 3)]


def test_existing_first_four_are_preserved_and_only_ten_are_added(store):
    migration, connection = store
    # 假设前四款已有人工资料，将它们作为旧数据插入，不依赖本次迁移生成预期。
    connection.exec_driver_sql(
        "INSERT INTO catalog_projects "
        "(category_id, slug, name, destination_url, description, sort_order, "
        "view_count, is_visible) "
        "VALUES (?, ?, ?, ?, '人工简介', 17, 31, 0)",
        [(index, *game[1:4]) for index, game in enumerate(GAMES[:4], start=1)],
    )
    before = connection.exec_driver_sql("SELECT * FROM catalog_projects ORDER BY id").all()
    migration.upgrade()
    after = connection.exec_driver_sql("SELECT * FROM catalog_projects ORDER BY id").all()
    assert after[:6] == before
    assert [row.slug for row in after[6:]] == [game[1] for game in GAMES[4:]]
    assert [row.sort_order for row in after[6:]] == [0, 18, 18, 0, 0, 0, 0, 0, 1, 18]


def test_hidden_slug_and_cross_category_urls_are_not_overwritten(store):
    migration, connection = store
    connection.exec_driver_sql("UPDATE catalog_projects SET slug = 'xiangqi' WHERE id = 32")
    connection.exec_driver_sql(
        "UPDATE catalog_projects SET destination_url = 'https://nonozone.itch.io/meowkan/' "
        "WHERE id = 31"
    )
    connection.exec_driver_sql(
        "INSERT INTO catalog_projects (category_id, slug, destination_url, is_visible, sort_order) "
        "VALUES (2, 'other-handle', 'https://handle.antfu.me', 0, 1)"
    )
    before = connection.exec_driver_sql("SELECT * FROM catalog_projects ORDER BY id").all()
    migration.upgrade()
    after = connection.exec_driver_sql("SELECT * FROM catalog_projects ORDER BY id").all()
    assert after[:3] == before
    assert [row.slug for row in after[3:]] == [game[1] for game in GAMES[3:]]


@pytest.mark.parametrize("category", ["cards", "exploration"])
def test_missing_category_stops_before_writing(store, category):
    migration, connection = store
    connection.exec_driver_sql("DELETE FROM catalog_categories WHERE slug = ?", (category,))
    with pytest.raises(RuntimeError, match=f"requires catalog categories: {category}"):
        migration.upgrade()
    assert connection.exec_driver_sql("SELECT COUNT(*) FROM catalog_projects").scalar_one() == 2
    assert connection.exec_driver_sql("SELECT COUNT(*) FROM catalog_categories").scalar_one() == 9


def test_last_insert_failure_rolls_back_whole_batch(store):
    migration, connection = store
    connection.exec_driver_sql(
        "CREATE TRIGGER fail_last BEFORE INSERT ON catalog_projects "
        "WHEN NEW.slug = 'pang-treat-match' BEGIN SELECT RAISE(ABORT, 'fixture failure'); END"
    )
    before = connection.exec_driver_sql("SELECT * FROM catalog_projects ORDER BY id").all()
    with pytest.raises(sa.exc.IntegrityError, match="fixture failure"):
        migration.upgrade()
    assert connection.exec_driver_sql("SELECT * FROM catalog_projects ORDER BY id").all() == before
