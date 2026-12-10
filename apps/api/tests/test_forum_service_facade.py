from types import SimpleNamespace
from unittest.mock import AsyncMock

import pytest
from sqlalchemy.ext.asyncio import AsyncSession

from app.services.forum import ForumService
from app.services.forum_boards import ForumBoards
from app.services.forum_topics import ForumTopics


@pytest.mark.asyncio
async def test_board_detail_preserves_scope_and_session_across_services(monkeypatch) -> None:
    board = SimpleNamespace(id="board-id", slug="support")
    viewer = SimpleNamespace(id="viewer-id")
    topics = [object()]
    children = [object()]
    get_board = AsyncMock(return_value=board)
    list_topics = AsyncMock(return_value=topics)
    list_children = AsyncMock(return_value=children)

    async def load_board(domain, *args, **kwargs):
        assert domain.session is session
        return await get_board(*args, **kwargs)

    async def load_topics(domain, *args, **kwargs):
        assert domain.session is session
        return await list_topics(*args, **kwargs)

    async def load_children(domain, *args, **kwargs):
        assert domain.session is session
        return await list_children(*args, **kwargs)

    monkeypatch.setattr(ForumBoards, "get_board_by_slug", load_board)
    monkeypatch.setattr(ForumTopics, "list_topics", load_topics)
    monkeypatch.setattr(ForumBoards, "list_child_boards", load_children)

    async with AsyncSession() as session:
        found = await ForumService(session).get_board_detail("requested-slug", current_user=viewer)

    assert found == (board, topics, children)
    get_board.assert_awaited_once_with("requested-slug", current_user=viewer)
    list_topics.assert_awaited_once_with(
        board_slug=board.slug, sort="latest", limit=5, current_user=viewer
    )
    list_children.assert_awaited_once_with(board.id, current_user=viewer)
