"""Regression coverage for moderation callbacks crossing the frontier news facade."""

from unittest.mock import AsyncMock, Mock

import pytest

from app.core.config import Settings
from app.models.moderation import Reviewable
from app.models.news import FrontierNewsItem
from app.models.user import User
from app.services.frontier_news import FrontierNewsService


@pytest.mark.parametrize(
    ("action", "expected_status", "expected_topic_id"),
    [("approve", "published", "81"), ("reject", "rejected", None)],
)
async def test_review_decision_stays_in_moderation_transaction(
    action: str,
    expected_status: str,
    expected_topic_id: str | None,
) -> None:
    item = FrontierNewsItem(id="61", status="review_pending")
    reviewable = Reviewable(topic_id="81", data={"frontier_news_item_id": item.id})
    actor = User(id="51")
    session = Mock(get=AsyncMock(return_value=item), commit=AsyncMock(), rollback=AsyncMock())
    service = FrontierNewsService(session, Settings(_env_file=None))

    await service.record_reviewable_decision(reviewable, action=action, actor=actor, note="checked")

    session.get.assert_awaited_once_with(FrontierNewsItem, "61")
    assert item.status == expected_status
    assert item.topic_id == expected_topic_id
    assert item.reviewed_by_id == actor.id
    assert item.reviewed_at is not None
    assert item.review_note == "checked"
    session.commit.assert_not_awaited()
    session.rollback.assert_not_awaited()
