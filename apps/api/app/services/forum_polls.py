"""Topic poll creation, voting, and tallies."""

from __future__ import annotations

from collections.abc import Iterable
from datetime import UTC, datetime

from sqlalchemy import func, select
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy.orm import selectinload

from app.core.exceptions import NotFoundError, ValidationError
from app.db.base import utcnow
from app.models.forum import (
    Poll,
    PollOption,
    PollVote,
    Topic,
)
from app.models.user import User
from app.schemas.forum import (
    PollVoteRequest,
)
from app.services.forum_topics import ForumTopics


class ForumPolls:
    def __init__(self, session: AsyncSession, *, topics: ForumTopics) -> None:
        self.session = session
        self._topics = topics

    async def get_topic_poll(
        self,
        topic_id: str,
        *,
        current_user: User | None = None,
    ) -> Poll:
        await self._topics.get_topic(topic_id, current_user=current_user)
        poll = await self._get_poll_for_topic(topic_id)
        await self._topics._decorate_poll_for_user(poll, current_user)
        return poll

    async def vote_topic_poll(
        self,
        topic_id: str,
        payload: PollVoteRequest,
        current_user: User,
    ) -> Poll:
        await self._topics.get_topic(topic_id, current_user=current_user)
        poll = await self._get_poll_for_topic(topic_id)
        if poll.closes_at is not None:
            closes_at = (
                poll.closes_at if poll.closes_at.tzinfo else poll.closes_at.replace(tzinfo=UTC)
            )
            if closes_at <= utcnow():
                raise ValidationError("poll_closed", "Poll is closed")
        option_ids = list(dict.fromkeys(payload.option_ids))
        if not option_ids:
            raise ValidationError("poll_option_required", "At least one option is required")
        if not poll.multiple_choice and len(option_ids) != 1:
            raise ValidationError("poll_single_choice_required", "Poll requires exactly one option")
        valid_option_ids = {option.id for option in poll.options}
        if any(option_id not in valid_option_ids for option_id in option_ids):
            raise NotFoundError("poll_option_not_found", "Poll option not found")

        existing_votes = list(
            await self.session.scalars(
                select(PollVote).where(
                    PollVote.poll_id == poll.id,
                    PollVote.user_id == current_user.id,
                )
            )
        )
        existing_option_ids = {vote.option_id for vote in existing_votes}
        next_option_ids = set(option_ids)
        if existing_votes:
            if existing_option_ids == next_option_ids:
                return await self.get_topic_poll(topic_id, current_user=current_user)
            raise ValidationError("poll_already_voted", "Poll vote cannot be changed")
        for vote in existing_votes:
            if vote.option_id not in next_option_ids:
                await self.session.delete(vote)
        for option_id in next_option_ids - existing_option_ids:
            self.session.add(
                PollVote(poll_id=poll.id, option_id=option_id, user_id=current_user.id)
            )
        await self.session.flush()
        await self._recompute_poll_counts(poll)
        await self.session.commit()
        return await self.get_topic_poll(topic_id, current_user=current_user)

    async def _create_poll(self, topic: Topic, payload) -> Poll:
        closes_at = self._normalize_poll_closes_at(payload.closes_at)
        option_labels = self._normalized_poll_options(payload.options)
        poll = Poll(
            topic=topic,
            question=payload.question.strip(),
            multiple_choice=payload.multiple_choice,
            closes_at=closes_at,
        )
        self.session.add(poll)
        await self.session.flush()
        for index, label in enumerate(option_labels, start=1):
            self.session.add(PollOption(poll_id=poll.id, label=label, position=index))
        return poll

    def _normalize_poll_closes_at(self, closes_at: datetime | None) -> datetime | None:
        if closes_at is None:
            return None
        normalized = closes_at if closes_at.tzinfo else closes_at.replace(tzinfo=UTC)
        if normalized <= utcnow():
            raise ValidationError("poll_closes_at_past", "Poll close time must be in the future")
        return normalized

    def _normalized_poll_options(self, options: Iterable[str]) -> list[str]:
        labels: list[str] = []
        for option in options:
            label = option.strip()
            if label and label not in labels:
                labels.append(label)
        if len(labels) < 2:
            raise ValidationError("poll_options_required", "Poll requires at least two options")
        return labels

    async def _get_poll_for_topic(self, topic_id: str) -> Poll:
        poll = await self.session.scalar(
            select(Poll).options(selectinload(Poll.options)).where(Poll.topic_id == topic_id)
        )
        if poll is None:
            raise NotFoundError("poll_not_found", "Poll not found")
        return poll

    async def _recompute_poll_counts(self, poll: Poll) -> None:
        option_counts = {
            option_id: count
            for option_id, count in (
                await self.session.execute(
                    select(PollVote.option_id, func.count(PollVote.id))
                    .where(PollVote.poll_id == poll.id)
                    .group_by(PollVote.option_id)
                )
            ).all()
        }
        for option in poll.options:
            option.vote_count = int(option_counts.get(option.id, 0))
        poll.total_votes = int(
            await self.session.scalar(
                select(func.count(func.distinct(PollVote.user_id))).where(
                    PollVote.poll_id == poll.id
                )
            )
            or 0
        )
        poll.updated_at = utcnow()
