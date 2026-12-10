"""Topic subscriptions and forum notifications."""

from __future__ import annotations

from sqlalchemy import or_, select
from sqlalchemy.ext.asyncio import AsyncSession

from app.models.forum import (
    Board,
    NotificationLevel,
    Post,
    Topic,
    TopicRead,
)
from app.models.social import PrivateMessageParticipant, UserRelationship
from app.models.user import User
from app.schemas.interactions import TopicNotificationLevelResponse
from app.services.background_jobs import BackgroundJobService
from app.services.forum_common import (
    MENTION_PATTERN,
    notification_idempotency_key,
)
from app.services.forum_topics import ForumTopics


class ForumNotifications:
    def __init__(self, session: AsyncSession, *, topics: ForumTopics) -> None:
        self.session = session
        self._topics = topics

    async def get_topic_notification_level(
        self,
        topic_id: str,
        current_user: User,
    ) -> TopicNotificationLevelResponse:
        await self._topics.get_topic(topic_id, current_user=current_user)
        read_state = await self.session.scalar(
            select(TopicRead).where(
                TopicRead.topic_id == topic_id,
                TopicRead.user_id == current_user.id,
            )
        )
        if read_state:
            return TopicNotificationLevelResponse(
                topic_id=topic_id,
                notification_level=read_state.notification_level,
                last_read_post_number=read_state.last_read_post_number,
            )
        return TopicNotificationLevelResponse(
            topic_id=topic_id,
            notification_level="normal",
            last_read_post_number=0,
        )

    async def set_topic_notification_level(
        self,
        topic_id: str,
        level: NotificationLevel,
        current_user: User,
    ) -> TopicNotificationLevelResponse:
        await self._topics.get_topic(topic_id, current_user=current_user)
        read_state = await self.session.scalar(
            select(TopicRead).where(
                TopicRead.topic_id == topic_id,
                TopicRead.user_id == current_user.id,
            )
        )
        if read_state:
            read_state.notification_level = level
        else:
            read_state = TopicRead(
                topic_id=topic_id,
                user_id=current_user.id,
                last_read_post_number=0,
                notification_level=level,
            )
            self.session.add(read_state)
        await self.session.commit()
        return TopicNotificationLevelResponse(
            topic_id=topic_id,
            notification_level=read_state.notification_level,
            last_read_post_number=read_state.last_read_post_number,
        )

    async def _queue_board_new_topic_notifications(
        self,
        board: Board,
        topic: Topic,
        first_post: Post,
        current_user: User,
    ) -> None:
        # Board-level topic subscriptions are retired in the product UI. Keep the method as a
        # compatibility no-op because BoardMember rows still represent private-board access
        # and roles.
        return

    async def _queue_followed_user_new_topic_notifications(
        self,
        topic: Topic,
        first_post: Post,
        current_user: User,
    ) -> None:
        followers = await self.session.scalars(
            select(UserRelationship).where(
                UserRelationship.target_user_id == current_user.id,
                UserRelationship.actor_user_id != current_user.id,
                UserRelationship.relationship_type == "follow",
            )
        )
        for follower in followers:
            await self._add_notification(
                user_id=follower.actor_user_id,
                kind="user_new_topic",
                topic_id=topic.id,
                post_id=first_post.id,
                actor_id=current_user.id,
                data={
                    "topic_title": topic.title,
                    "topic_slug": topic.slug,
                    "board_slug": topic.board.slug,
                    "post_number": first_post.post_number,
                    "actor_name": current_user.username,
                },
            )

    async def _queue_reply_notifications(
        self,
        topic: Topic,
        post: Post,
        current_user: User,
        parent_post: Post | None,
    ) -> None:
        notified_user_ids: set[str] = set()

        if topic.user_id != current_user.id:
            if await self._add_reply_notification(topic.user_id, topic, post, current_user):
                notified_user_ids.add(topic.user_id)

        if parent_post and parent_post.user_id != current_user.id:
            if await self._add_reply_notification(parent_post.user_id, topic, post, current_user):
                notified_user_ids.add(parent_post.user_id)

        mentioned_users = await self._find_mentioned_users(post.raw_md)
        for mentioned_user in mentioned_users:
            if mentioned_user.id == current_user.id:
                continue
            if await self._is_topic_muted_for_user(topic.id, mentioned_user.id):
                continue
            await self._add_notification(
                user_id=mentioned_user.id,
                kind="mentioned",
                topic_id=topic.id,
                post_id=post.id,
                actor_id=current_user.id,
                data={
                    "topic_title": topic.title,
                    "topic_slug": topic.slug,
                    "post_number": post.post_number,
                    "actor_name": current_user.username,
                },
            )
            notified_user_ids.add(mentioned_user.id)

        read_states = await self.session.scalars(
            select(TopicRead).where(
                TopicRead.topic_id == topic.id,
                TopicRead.user_id != current_user.id,
                TopicRead.notification_level.in_(("watching", "tracking")),
            )
        )
        for read_state in read_states:
            if read_state.user_id in notified_user_ids:
                continue
            await self._add_notification(
                user_id=read_state.user_id,
                kind="topic_new_post",
                topic_id=topic.id,
                post_id=post.id,
                actor_id=current_user.id,
                data={
                    "topic_title": topic.title,
                    "topic_slug": topic.slug,
                    "post_number": post.post_number,
                    "actor_name": current_user.username,
                },
            )

    async def _queue_private_message_reply_notifications(
        self,
        topic: Topic,
        post: Post,
        current_user: User,
    ) -> None:
        participants = await self.session.scalars(
            select(PrivateMessageParticipant).where(
                PrivateMessageParticipant.topic_id == topic.id,
                PrivateMessageParticipant.user_id != current_user.id,
                PrivateMessageParticipant.muted.is_(False),
            )
        )
        for participant in participants:
            await self._add_notification(
                user_id=participant.user_id,
                kind="private_message",
                topic_id=topic.id,
                post_id=post.id,
                actor_id=current_user.id,
                data={
                    "topic_title": topic.title,
                    "topic_slug": topic.slug,
                    "post_number": post.post_number,
                    "actor_name": current_user.username,
                },
            )

    async def _add_reply_notification(
        self,
        user_id: str,
        topic: Topic,
        post: Post,
        current_user: User,
    ) -> bool:
        if await self._is_topic_muted_for_user(topic.id, user_id):
            return False
        await self._add_notification(
            user_id=user_id,
            kind="replied",
            topic_id=topic.id,
            post_id=post.id,
            actor_id=current_user.id,
            data={
                "topic_title": topic.title,
                "topic_slug": topic.slug,
                "post_number": post.post_number,
                "actor_name": current_user.username,
            },
        )
        return True

    async def _is_topic_muted_for_user(self, topic_id: str, user_id: str) -> bool:
        read_state = await self.session.scalar(
            select(TopicRead.notification_level).where(
                TopicRead.topic_id == topic_id,
                TopicRead.user_id == user_id,
            )
        )
        return read_state == "muted"

    async def _find_mentioned_users(self, raw_md: str) -> list[User]:
        mentioned_names = {match.group(1) for match in MENTION_PATTERN.finditer(raw_md)}
        if not mentioned_names:
            return []
        result = await self.session.scalars(select(User).where(User.username.in_(mentioned_names)))
        return list(result)

    async def _add_notification(
        self,
        *,
        user_id: str,
        kind: str,
        topic_id: str | None,
        post_id: str | None,
        actor_id: str | None,
        data: dict[str, object],
    ) -> None:
        if actor_id and await self._relationship_blocks_notification(user_id, actor_id):
            return
        await BackgroundJobService(self.session).enqueue_notification(
            user_id=user_id,
            kind=kind,
            topic_id=topic_id,
            post_id=post_id,
            actor_id=actor_id,
            data=data,
            idempotency_key=notification_idempotency_key(
                kind=kind,
                user_id=user_id,
                topic_id=topic_id,
                post_id=post_id,
                actor_id=actor_id,
                data=data,
            ),
            commit=False,
        )

    async def _relationship_blocks_notification(self, recipient_id: str, actor_id: str) -> bool:
        relationship_id = await self.session.scalar(
            select(UserRelationship.id).where(
                or_(
                    (
                        (UserRelationship.actor_user_id == recipient_id)
                        & (UserRelationship.target_user_id == actor_id)
                        & (UserRelationship.relationship_type.in_(("ignore", "block")))
                    ),
                    (
                        (UserRelationship.actor_user_id == actor_id)
                        & (UserRelationship.target_user_id == recipient_id)
                        & (UserRelationship.relationship_type == "block")
                    ),
                )
            )
        )
        return relationship_id is not None
