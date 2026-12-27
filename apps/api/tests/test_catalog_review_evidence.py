"""投稿查重仅运行在隔离 SQLite，禁止访问站外地址和真实后台。"""

import pytest
from sqlalchemy import event, update

from app.models.catalog import CatalogCategory, CatalogProject, CatalogSubmission
from app.models.user import User
from tests.test_forum_answers import Stream
from tests.test_workspace_config import _IsolatedSession

pytest_plugins = ["tests.test_workspace_config"]

PATH = "/api/v1/admin/catalog/submissions/1/evidence"


@pytest.fixture
async def queue(workspace, monkeypatch):
    http, auth, db = workspace

    async def stream(self, statement):
        return Stream(self.db.execute(statement))

    monkeypatch.setattr(_IsolatedSession, "stream", stream, raising=False)
    for table in (CatalogCategory, CatalogProject, CatalogSubmission):
        table.__table__.create(db.connection())
    db.execute(update(User).where(User.id == "1").values(role="admin"))
    db.add(CatalogCategory(id="10", slug="old", name="旧区", is_visible=False))
    db.add(CatalogCategory(id="11", slug="new", name="新区"))
    db.add(
        CatalogProject(
            id="31",
            category_id="10",
            name="旧作",
            slug="old-game",
            destination_url="https://PLAY.invalid:443/Play?id=9#room",
        )
    )
    db.add(
        CatalogProject(
            id="32",
            category_id="11",
            name="星海漫游 / Sky",
            slug="game",
            destination_url="https://other.invalid/",
        )
    )

    def submit(n, name, url, status="pending"):
        db.add(
            CatalogSubmission(
                id=str(n),
                category_name="冒险",
                project_name=name,
                destination_url=url,
                status=status,
                contact="private@example.invalid",
                submitter_ip_digest="f" * 64,
                author_name="测试投稿人",
            )
        )

    submit(1, "ＳＫＹ", "https://play.invalid/Play?id=9#room")
    for i in range(2, 130):
        submit(i, "不同游戏 " + str(i), "https://play.invalid/other/" + str(i))
    submit(130, "候选", "https://play.invalid/Play?utm_source=private&id=9#room")
    submit(131, "曾拒", "https://play.invalid/Play?id=8#room", "rejected")
    submit(132, "不重复", "https://play.invalid/play?id=9#room")
    submit(133, "旧投稿", "https://play.invalid/Play?id=9#room", "approved")
    db.commit()
    return http, auth, db


async def test_admin_only_pending_and_complete_queue(queue):
    http, auth, db = queue
    assert (await http.get(PATH)).status_code == 401
    assert (await http.get(PATH, headers=auth("2", "20"))).status_code == 403
    statements = []

    def log(_conn, _cursor, statement, *_):
        statements.append(statement)

    event.listen(db.get_bind(), "before_cursor_execute", log)
    try:
        response = await http.get(PATH, headers=auth())
    finally:
        event.remove(db.get_bind(), "before_cursor_execute", log)
    assert response.status_code == 200, response.text
    assert "no-store" in response.headers["cache-control"]
    assert all(sql.lstrip().startswith("SELECT") for sql in statements)
    rows = response.json()["data"]["matches"]
    assert [(x["source"], x["id"], x["same_name"], x["address"]) for x in rows] == [
        ("hidden", "31", False, "same"),
        ("pending", "130", False, "variant"),
        ("rejected", "131", False, "route"),
        ("catalog", "32", True, "different"),
    ]
    for hidden in ("private", "@", "digest", "测试投稿人", "https://", "contact"):
        assert hidden not in response.text
    assert db.get(CatalogSubmission, "1").status == "pending"


async def test_empty_does_not_mean_already_reviewed(queue):
    http, auth, db = queue
    response = await http.get(PATH.replace("/1/", "/132/"), headers=auth())
    assert response.json()["data"] == {"submission_id": "132", "matches": []}
    db.execute(
        update(CatalogSubmission).where(CatalogSubmission.id == "1").values(status="rejected")
    )
    db.commit()
    assert (await http.get(PATH, headers=auth())).status_code == 404
    assert (await http.get(PATH.replace("/1/", "/bad/"), headers=auth())).status_code == 404
