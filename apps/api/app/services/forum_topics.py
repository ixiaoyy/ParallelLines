"""Topic and post queries, counters, and per-user read views."""

from __future__ import annotations

from asyncio import gather
from datetime import datetime

from sqlalchemy import desc, func, or_, select
from sqlalchemy.exc import IntegrityError
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy.orm import contains_eager, joinedload, noload, selectinload

from app.core.exceptions import ConflictError, NotFoundError
from app.core.visitors import visitor_key_for_anonymous, visitor_key_for_user
from app.db.base import utcnow
from app.models.forum import (
    Poll,
    PollVote,
    Post,
    Tag,
    Topic,
    TopicRead,
    TopicView,
)
from app.models.social import PrivateMessageParticipant
from app.models.user import User
from app.repositories.forum.topic_feed import TopicFeedRepository
from app.schemas.forum import (
    ImmersiveTopicFeedSort,
    PostSort,
    TopicSort,
)
from app.services.forum_boards import ForumBoards
from app.services.forum_common import (
    TAG_DISPLAY_ORDER,
    calculate_hot_score,
    normalize_tag_name,
    tag_display_order_expression,
)
from app.services.forum_markdown import _topic_list_excerpt


class ForumTopics:
    def __init__(self, session: AsyncSession, *, boards: ForumBoards) -> None:
        self.session = session
        self._boards = boards

    async def list_topics(
        self,
        *,
        board_slug: str | None = None,
        sort: TopicSort = "latest",
        limit: int = 30,
        query: str | None = None,
        tag: str | None = None,
        author: str | None = None,
        cursor: str | datetime | None = None,
        current_user: User | None = None,
        decorate_excerpts: bool = True,
    ) -> list[Topic]:
        board_id: str | None = None
        if board_slug:
            board = await self._boards.get_board_by_slug(board_slug, current_user=current_user)
            board_id = board.id

        normalized_tag = normalize_tag_name(tag) if tag else None
        topics = await TopicFeedRepository(self.session).list_visible_topics(
            board_id=board_id,
            sort=sort,
            limit=limit,
            query=query,
            normalized_tag=normalized_tag,
            author=author,
            cursor=cursor,
            current_user=current_user,
        )
        if decorate_excerpts:
            await self._decorate_topic_excerpts(topics)
        await self._decorate_topics_for_user(topics, current_user)
        return topics

    async def list_immersive_feed(
        self,
        *,
        board_slug: str | None = None,
        sort: ImmersiveTopicFeedSort = "latest",
        limit: int = 20,
        query: str | None = None,
        tag: str | None = None,
        author: str | None = None,
        cursor: str | datetime | None = None,
        current_user: User | None = None,
    ) -> list[tuple[Topic, Post | None, TopicRead | None]]:
        """Return full-screen feed topics with lead posts and read state.

        Key parameters mirror public topic-list filters and cursor pagination.
        Return value preserves topic order as `(topic, first_post, read_state)`
        tuples. Side effect: none; viewing and read tracking are handled by
        dedicated routes.
        """

        topics = await self.list_topics(
            board_slug=board_slug,
            sort=sort,
            limit=limit,
            query=query,
            tag=tag,
            author=author,
            cursor=cursor,
            current_user=current_user,
            decorate_excerpts=False,
        )
        # Parallelize lead posts and read states queries for better performance
        lead_posts_by_topic, read_states_by_topic = await gather(
            self._lead_posts_by_topic(topics, current_user),
            self._topic_read_states_by_topic(topics, current_user),
        )
        for topic in topics:
            lead_post = lead_posts_by_topic.get(topic.id)
            topic.excerpt = _topic_list_excerpt(lead_post.raw_md if lead_post else "")
        await self._decorate_posts_for_user(list(lead_posts_by_topic.values()), current_user)
        return [
            (topic, lead_posts_by_topic.get(topic.id), read_states_by_topic.get(topic.id))
            for topic in topics
        ]

    async def mark_topic_read(
        self,
        topic_id: str,
        current_user: User,
        *,
        post_number: int | None = None,
    ) -> tuple[Topic, TopicRead]:
        """Persist how far the current user has read in a visible topic.

        Key parameters are `topic_id`, `current_user`, and optional
        `post_number`; when omitted the topic is marked read through its latest
        known post. Return value is the visible topic and refreshed read row.
        Side effect: upserts `topic_reads` and commits the transaction.
        """

        topic = await self.get_topic(topic_id, current_user=current_user)
        highest_post_number = max(int(topic.reply_count or 0) + 1, 1)
        target_post_number = highest_post_number if post_number is None else post_number
        target_post_number = max(0, min(target_post_number, highest_post_number))
        await self._upsert_read_state(
            topic.id,
            current_user.id,
            post_number=target_post_number,
        )
        await self.session.commit()
        read_state = await self._topic_read_state(topic.id, current_user)
        if read_state is None:
            raise NotFoundError("topic_read_not_found", "Topic read state not found")
        return topic, read_state

    async def list_tags(
        self,
        *,
        limit: int = 30,
        current_user: User | None = None,
    ) -> list[Tag]:
        visible_tag_ids = (
            select(Tag.id)
            .join(Tag.topics)
            .join(Topic.board)
            .where(
                Tag.topic_count > 0,
                Topic.deleted_at.is_(None),
                Topic.visibility == "public",
                self._boards._board_visible_condition(current_user),
            )
            .distinct()
        )
        result = await self.session.scalars(
            select(Tag)
            .options(noload(Tag.topics))
            .where(or_(Tag.id.in_(visible_tag_ids), Tag.name.in_(TAG_DISPLAY_ORDER)))
            .order_by(tag_display_order_expression(), desc(Tag.topic_count), Tag.name)
            .limit(limit)
        )
        return list(result)

    async def get_user_content_counts(
        self,
        username: str,
        *,
        current_user: User | None = None,
    ) -> tuple[User, int, int]:
        user = await self._boards.get_user_by_username(username)
        topic_count = (
            await self.session.scalar(
                select(func.count(Topic.id))
                .join(Topic.board)
                .where(
                    Topic.user_id == user.id,
                    Topic.deleted_at.is_(None),
                    Topic.visibility == "public",
                    self._boards._board_visible_condition(current_user),
                )
            )
            or 0
        )
        post_count = (
            await self.session.scalar(
                select(func.count(Post.id))
                .join(Post.topic)
                .join(Topic.board)
                .where(
                    Post.user_id == user.id,
                    Post.deleted_at.is_(None),
                    Topic.deleted_at.is_(None),
                    Topic.visibility == "public",
                    self._boards._board_visible_condition(current_user),
                )
            )
            or 0
        )
        return user, topic_count, post_count

    async def list_user_topics(
        self,
        username: str,
        *,
        limit: int = 30,
        current_user: User | None = None,
    ) -> list[Topic]:
        user = await self._boards.get_user_by_username(username)
        statement = (
            select(Topic)
            .join(Topic.board)
            .options(
                contains_eager(Topic.board),
                joinedload(Topic.author),
                selectinload(Topic.tags),
            )
            .where(
                Topic.user_id == user.id,
                Topic.deleted_at.is_(None),
                Topic.visibility == "public",
                self._boards._board_visible_condition(current_user),
            )
            .order_by(desc(Topic.last_posted_at))
            .limit(limit)
        )
        if current_user is not None:
            statement = statement.where(self._boards._visible_author_condition(current_user))
        result = await self.session.scalars(statement)
        return list(result)

    async def get_topic(self, topic_id: str, *, current_user: User | None = None) -> Topic:
        topic = await self.session.scalar(
            select(Topic)
            .options(
                joinedload(Topic.board),
                joinedload(Topic.author),
                selectinload(Topic.tags),
                selectinload(Topic.poll).selectinload(Poll.options),
                noload(Topic.posts),
            )
            .where(Topic.id == topic_id)
        )
        if topic and topic.merged_into_topic_id:
            target_topic = await self.session.scalar(
                select(Topic)
                .options(joinedload(Topic.board))
                .where(Topic.id == topic.merged_into_topic_id)
            )
            if target_topic and await self._boards._can_access_board(
                target_topic.board, current_user
            ):
                raise ConflictError(
                    "topic_merged",
                    "Topic has been merged into another topic",
                    {"target_topic_id": topic.merged_into_topic_id},
                )
        if (
            not topic
            or topic.deleted_at is not None
            or not await self._boards._can_access_topic(topic, current_user)
        ):
            raise NotFoundError("topic_not_found", "Topic not found")
        await self._decorate_topic_excerpts([topic])
        await self._decorate_topics_for_user([topic], current_user)
        return topic

    async def view_topic(
        self,
        topic_id: str,
        *,
        current_user: User | None = None,
        visitor_id: str | None = None,
    ) -> Topic:
        """Return a topic and increment its view count only for a first-time viewer.

        Key parameters: `topic_id` identifies the topic, `current_user` is used
        for logged-in dedupe, and `visitor_id` is the frontend anonymous visitor
        identifier. Return value is the decorated `Topic`. Side effect: inserts
        one `topic_views` row and updates `topics.view_count`/`hot_score` when
        this viewer has not already been counted.
        """

        topic = await self.get_topic(topic_id, current_user=current_user)
        viewer_key = self._topic_viewer_key(current_user=current_user, visitor_id=visitor_id)
        if viewer_key is None:
            return topic

        existing_view_id = await self.session.scalar(
            select(TopicView.id).where(
                TopicView.topic_id == topic.id,
                TopicView.viewer_key == viewer_key,
            )
        )
        if existing_view_id is not None:
            return topic

        self.session.add(TopicView(topic_id=topic.id, viewer_key=viewer_key))
        try:
            await self.session.flush()
        except IntegrityError:
            await self.session.rollback()
            return await self.get_topic(topic_id, current_user=current_user)

        topic.view_count += 1
        topic.hot_score = calculate_hot_score(
            reply_count=topic.reply_count,
            like_count=topic.like_count,
            view_count=topic.view_count,
        )
        await self.session.commit()
        return topic

    @staticmethod
    def _topic_viewer_key(
        *,
        current_user: User | None,
        visitor_id: str | None,
    ) -> str | None:
        """Return the hashed viewer key for a logged-in user or anonymous visitor.

        Key parameters are mutually prioritized: authenticated users use their
        account id, otherwise a frontend-generated visitor id is accepted when
        it matches the allowed stable-id shape. Return value is a prefixed hash,
        or `None` when no reliable viewer identity is available. Side effect:
        none.
        """

        if current_user is not None:
            return visitor_key_for_user(current_user.id)
        return visitor_key_for_anonymous(visitor_id)

    async def list_posts(
        self,
        topic_id: str,
        *,
        current_user: User | None = None,
        sort: PostSort = "chronological",
    ) -> list[Post]:
        topic = await self.get_topic(topic_id, current_user=current_user)
        if topic.visibility == "private_message" and current_user is not None:
            await self._mark_private_message_read(topic, current_user)
        statement = (
            select(Post)
            .options(joinedload(Post.author), joinedload(Post.topic))
            .where(Post.topic_id == topic_id)
            .order_by(Post.post_number)
        )
        if current_user is not None:
            statement = statement.where(
                self._boards._visible_author_condition(current_user, Post.user_id)
            )
        result = await self.session.scalars(statement)
        posts = list(result)
        await self._decorate_posts_for_user(posts, current_user)
        if sort == "qa":
            posts = self._sort_posts_for_qa(posts, topic.accepted_answer_post_id)
        return posts

    async def _mark_private_message_read(self, topic: Topic, current_user: User) -> None:
        participant = await self.session.scalar(
            select(PrivateMessageParticipant).where(
                PrivateMessageParticipant.topic_id == topic.id,
                PrivateMessageParticipant.user_id == current_user.id,
            )
        )
        if participant is None:
            return
        participant.last_read_post_number = topic.reply_count + 1
        participant.last_read_at = utcnow()
        await self.session.commit()

    async def _decorate_topic_excerpts(self, topics: list[Topic]) -> None:
        """Attach first-post excerpts to topic-list rows without loading full post entities."""

        if not topics:
            return
        topic_ids = [topic.id for topic in topics]
        rows = (
            await self.session.execute(
                select(Post.topic_id, func.substr(Post.raw_md, 1, 600)).where(
                    Post.topic_id.in_(topic_ids),
                    Post.post_number == 1,
                    Post.deleted_at.is_(None),
                )
            )
        ).all()
        excerpt_by_topic = {
            str(topic_id): _topic_list_excerpt(str(raw_md or "")) for topic_id, raw_md in rows
        }
        for topic in topics:
            topic.excerpt = excerpt_by_topic.get(topic.id, "")

    async def _lead_posts_by_topic(
        self,
        topics: list[Topic],
        current_user: User | None,
    ) -> dict[str, Post]:
        """Return first visible posts keyed by topic id for immersive feed cards.

        Key parameters are ordered feed `topics` and optional `current_user`
        used for author-visibility filtering. Return value maps topic ids to
        loaded first-post entities. Side effect: none.
        """

        if not topics:
            return {}

        topic_ids = [topic.id for topic in topics]
        statement = (
            select(Post)
            .options(joinedload(Post.author), joinedload(Post.topic))
            .where(
                Post.topic_id.in_(topic_ids),
                Post.post_number == 1,
                Post.deleted_at.is_(None),
            )
        )
        if current_user is not None:
            statement = statement.where(
                self._boards._visible_author_condition(current_user, Post.user_id)
            )
        posts = list(await self.session.scalars(statement))
        return {post.topic_id: post for post in posts}

    async def _topic_read_states_by_topic(
        self,
        topics: list[Topic],
        current_user: User | None,
    ) -> dict[str, TopicRead]:
        """Return current-user read rows keyed by topic id for feed rendering.

        Key parameters are the feed `topics` and optional `current_user`.
        Return value is empty for anonymous users. Side effect: none.
        """

        if current_user is None or not topics:
            return {}

        topic_ids = [topic.id for topic in topics]
        read_states = list(
            await self.session.scalars(
                select(TopicRead).where(
                    TopicRead.topic_id.in_(topic_ids),
                    TopicRead.user_id == current_user.id,
                )
            )
        )
        return {read_state.topic_id: read_state for read_state in read_states}

    async def _topic_read_state(
        self,
        topic_id: str,
        current_user: User,
    ) -> TopicRead | None:
        """Load one current-user topic read row after an upsert.

        Key parameters are the topic id and current user. Return value is the
        matching `TopicRead` row or `None`; the method has no side effects.
        """

        return await self.session.scalar(
            select(TopicRead).where(
                TopicRead.topic_id == topic_id,
                TopicRead.user_id == current_user.id,
            )
        )

    async def _decorate_topics_for_user(
        self,
        topics: list[Topic],
        current_user: User | None,
    ) -> None:
        if not topics:
            return
        for topic in topics:
            if topic.poll:
                await self._decorate_poll_for_user(topic.poll, current_user)
            topic.liked_by_me = False
            topic.bookmarked_by_me = False
            topic.my_vote = 0

        from app.models.interaction import Bookmark, Reaction, Vote

        topic_ids = [topic.id for topic in topics]
        bookmark_counts = {
            target_id: int(count)
            for target_id, count in (
                await self.session.execute(
                    select(Bookmark.target_id, func.count(Bookmark.id))
                    .where(
                        Bookmark.target_type == "topic",
                        Bookmark.target_id.in_(topic_ids),
                    )
                    .group_by(Bookmark.target_id)
                )
            ).all()
        }
        for topic in topics:
            topic.bookmark_count = bookmark_counts.get(topic.id, 0)

        if current_user is None:
            return

        # Parallelize Reaction, Bookmark, and Vote queries for better performance
        liked_result, bookmarked_result, votes_result = await gather(
            self.session.scalars(
                select(Reaction.target_id).where(
                    Reaction.target_type == "topic",
                    Reaction.target_id.in_(topic_ids),
                    Reaction.user_id == current_user.id,
                    Reaction.type == "like",
                )
            ),
            self.session.scalars(
                select(Bookmark.target_id).where(
                    Bookmark.target_type == "topic",
                    Bookmark.target_id.in_(topic_ids),
                    Bookmark.user_id == current_user.id,
                )
            ),
            self.session.scalars(
                select(Vote).where(
                    Vote.target_type == "topic",
                    Vote.target_id.in_(topic_ids),
                    Vote.user_id == current_user.id,
                )
            ),
        )
        liked_topic_ids = set(liked_result)
        bookmarked_topic_ids = set(bookmarked_result)
        votes = list(votes_result)
        vote_by_topic = {vote.target_id: vote.value for vote in votes}
        for topic in topics:
            topic.liked_by_me = topic.id in liked_topic_ids
            topic.bookmarked_by_me = topic.id in bookmarked_topic_ids
            topic.my_vote = vote_by_topic.get(topic.id, 0)

    async def _decorate_posts_for_user(
        self,
        posts: list[Post],
        current_user: User | None,
    ) -> None:
        if not posts:
            return
        accepted_ids = {
            post.topic.accepted_answer_post_id
            for post in posts
            if getattr(post, "topic", None) is not None and post.topic.accepted_answer_post_id
        }
        for post in posts:
            post.accepted_answer = post.id in accepted_ids
            post.liked_by_me = False
            post.my_vote = 0
        if current_user is None:
            return
        from app.models.interaction import Reaction, Vote

        post_ids = [post.id for post in posts]
        # Parallelize Reaction and Vote queries for better performance
        liked_result, votes_result = await gather(
            self.session.scalars(
                select(Reaction.target_id).where(
                    Reaction.target_type == "post",
                    Reaction.target_id.in_(post_ids),
                    Reaction.user_id == current_user.id,
                    Reaction.type == "like",
                )
            ),
            self.session.scalars(
                select(Vote).where(
                    Vote.target_type == "post",
                    Vote.target_id.in_(post_ids),
                    Vote.user_id == current_user.id,
                )
            ),
        )
        liked_post_ids = set(liked_result)
        votes = list(votes_result)
        vote_by_post = {vote.target_id: vote.value for vote in votes}
        for post in posts:
            post.liked_by_me = post.id in liked_post_ids
            post.my_vote = vote_by_post.get(post.id, 0)

    async def _decorate_poll_for_user(self, poll: Poll, current_user: User | None) -> None:
        if current_user is None:
            poll.selected_option_ids = []
            return
        selected_option_ids = list(
            await self.session.scalars(
                select(PollVote.option_id).where(
                    PollVote.poll_id == poll.id,
                    PollVote.user_id == current_user.id,
                )
            )
        )
        poll.selected_option_ids = selected_option_ids

    def _sort_posts_for_qa(
        self, posts: list[Post], accepted_answer_post_id: str | None
    ) -> list[Post]:
        first_posts = [post for post in posts if post.post_number == 1]
        replies = [post for post in posts if post.post_number != 1]
        replies.sort(
            key=lambda post: (
                post.id != accepted_answer_post_id,
                -post.vote_score,
                post.post_number,
            )
        )
        return first_posts + replies

    async def _upsert_read_state(self, topic_id: str, user_id: str, *, post_number: int) -> None:
        """Create or advance a user's topic read marker.

        Key parameters are `topic_id`, `user_id`, and the last read
        `post_number`. Return value is none. Side effect: mutates the current
        session without committing, and never moves an existing marker
        backwards.
        """

        read_state = await self.session.scalar(
            select(TopicRead).where(TopicRead.topic_id == topic_id, TopicRead.user_id == user_id)
        )
        if read_state:
            read_state.last_read_post_number = max(read_state.last_read_post_number, post_number)
            # Only auto-upgrade to tracking if the user hasn't explicitly set a level
            if read_state.notification_level == "normal":
                read_state.notification_level = "tracking"
            return

        self.session.add(
            TopicRead(
                topic_id=topic_id,
                user_id=user_id,
                last_read_post_number=post_number,
                notification_level="tracking",
            )
        )
