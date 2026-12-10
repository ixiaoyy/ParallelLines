"""Forum API facade composing domain services over one database session."""

from __future__ import annotations

from collections.abc import Iterable
from datetime import datetime
from functools import cached_property

from sqlalchemy.ext.asyncio import AsyncSession
from starlette.requests import Request

from app.models.forum import (
    Board,
    BoardInvitation,
    BoardMember,
    NotificationLevel,
    Poll,
    Post,
    PostRevision,
    Tag,
    Topic,
    TopicRead,
)
from app.models.moderation import Reviewable
from app.models.user import User
from app.schemas.forum import (
    BoardCreateRequest,
    BoardInviteCreateRequest,
    BoardMemberUpdateRequest,
    BoardSettingsResponse,
    BoardSettingsUpdateRequest,
    ImmersiveTopicFeedSort,
    PollVoteRequest,
    PostCreateRequest,
    PostRevisionRestoreRequest,
    PostSort,
    PostUpdateRequest,
    TopicCreateRequest,
    TopicLifecycleRequest,
    TopicMergeRequest,
    TopicMoveRequest,
    TopicSolutionRequest,
    TopicSort,
    TopicSplitRequest,
)
from app.schemas.interactions import TopicNotificationLevelResponse
from app.services.forum_boards import ForumBoards
from app.services.forum_common import (
    ADMIN_ONLY_TOPIC_BOARD_SLUGS as ADMIN_ONLY_TOPIC_BOARD_SLUGS,
)
from app.services.forum_common import (
    BOARD_DISPLAY_ORDER as BOARD_DISPLAY_ORDER,
)
from app.services.forum_common import (
    FEEDBACK_BOARD_SLUG as FEEDBACK_BOARD_SLUG,
)
from app.services.forum_common import (
    LIKE_ESCAPE_PATTERN as LIKE_ESCAPE_PATTERN,
)
from app.services.forum_common import (
    MENTION_PATTERN as MENTION_PATTERN,
)
from app.services.forum_common import (
    SLUG_SEPARATOR_PATTERN as SLUG_SEPARATOR_PATTERN,
)
from app.services.forum_common import (
    TAG_DISPLAY_ORDER as TAG_DISPLAY_ORDER,
)
from app.services.forum_common import (
    TAG_SEPARATOR_PATTERN as TAG_SEPARATOR_PATTERN,
)
from app.services.forum_common import (
    board_display_order_expression as board_display_order_expression,
)
from app.services.forum_common import (
    calculate_hot_score as calculate_hot_score,
)
from app.services.forum_common import (
    escape_like as escape_like,
)
from app.services.forum_common import (
    normalize_tag_name as normalize_tag_name,
)
from app.services.forum_common import (
    notification_idempotency_key as notification_idempotency_key,
)
from app.services.forum_common import (
    slugify as slugify,
)
from app.services.forum_common import (
    tag_display_order_expression as tag_display_order_expression,
)
from app.services.forum_content import ForumContent
from app.services.forum_invites import ForumInvites
from app.services.forum_markdown import _topic_list_excerpt as _topic_list_excerpt
from app.services.forum_markdown import render_markdown as render_markdown
from app.services.forum_notifications import ForumNotifications
from app.services.forum_polls import ForumPolls
from app.services.forum_posts import ForumPosts
from app.services.forum_publication import ForumPublication
from app.services.forum_topic_commands import ForumTopicCommands
from app.services.forum_topics import ForumTopics


class ForumService:
    """Stable entry point for routes and jobs; each service shares the same session."""

    def __init__(self, session: AsyncSession) -> None:
        self.session = session

    @cached_property
    def _boards(self) -> ForumBoards:
        return ForumBoards(self.session)

    @cached_property
    def _invites(self) -> ForumInvites:
        return ForumInvites(self.session, notifications=self._notifications)

    @cached_property
    def _topics(self) -> ForumTopics:
        return ForumTopics(self.session, boards=self._boards)

    @cached_property
    def _polls(self) -> ForumPolls:
        return ForumPolls(self.session, topics=self._topics)

    @cached_property
    def _topic_commands(self) -> ForumTopicCommands:
        return ForumTopicCommands(
            self.session,
            boards=self._boards,
            topics=self._topics,
            polls=self._polls,
            notifications=self._notifications,
            content=self._content,
        )

    @cached_property
    def _posts(self) -> ForumPosts:
        return ForumPosts(
            self.session,
            boards=self._boards,
            topics=self._topics,
            notifications=self._notifications,
            content=self._content,
        )

    @cached_property
    def _notifications(self) -> ForumNotifications:
        return ForumNotifications(self.session, topics=self._topics)

    @cached_property
    def _content(self) -> ForumContent:
        return ForumContent(self.session)

    @cached_property
    def _publication(self) -> ForumPublication:
        return ForumPublication(
            self.session,
            boards=self._boards,
            topics=self._topics,
            topic_commands=self._topic_commands,
            posts=self._posts,
            notifications=self._notifications,
            content=self._content,
        )

    async def create_board(self, payload: BoardCreateRequest, current_user: User) -> Board:
        return await self._boards.create_board(payload, current_user)

    async def list_boards(self, current_user: User | None = None) -> list[Board]:
        return await self._boards.list_boards(current_user)

    async def visible_topic_counts_by_board(
        self,
        board_ids: Iterable[str],
        *,
        current_user: User | None = None,
    ) -> dict[str, int]:
        """Return visible public topic counts keyed by board id.

        Key parameter `board_ids` limits the aggregate to known boards and
        `current_user` applies the same board and author visibility rules as
        public topic feeds. Return value is a count map; the method has no side
        effects and does not update counter caches.
        """
        return await self._boards.visible_topic_counts_by_board(
            board_ids, current_user=current_user
        )

    async def batch_board_data(
        self,
        board_ids: list[str],
        *,
        current_user: User | None = None,
    ) -> tuple[dict[str, int], dict[str, BoardMember]]:
        """Batch fetch topic counts and board memberships concurrently.

        Key parameter `board_ids` limits the aggregates to known boards and
        `current_user` applies the same board and author visibility rules as
        public topic feeds. Return value is a tuple of (topic_counts, memberships);
        the method has no side effects.
        """
        return await self._boards.batch_board_data(board_ids, current_user=current_user)

    async def board_memberships_for_user(
        self,
        board_ids: Iterable[str],
        current_user: User | None,
    ) -> dict[str, BoardMember]:
        return await self._boards.board_memberships_for_user(board_ids, current_user)

    async def get_board_by_slug(
        self,
        slug: str,
        *,
        current_user: User | None = None,
        include_private_for_owner: bool = False,
    ) -> Board:
        return await self._boards.get_board_by_slug(
            slug, current_user=current_user, include_private_for_owner=include_private_for_owner
        )

    async def get_board_detail(
        self,
        slug: str,
        *,
        current_user: User | None = None,
    ) -> tuple[Board, list[Topic], list[Board]]:
        board = await self._boards.get_board_by_slug(slug, current_user=current_user)
        topics = await self._topics.list_topics(
            board_slug=board.slug,
            sort="latest",
            limit=5,
            current_user=current_user,
        )
        child_boards = await self._boards.list_child_boards(board.id, current_user=current_user)
        return board, topics, child_boards

    async def list_child_boards(
        self,
        parent_board_id: str,
        *,
        current_user: User | None = None,
    ) -> list[Board]:
        return await self._boards.list_child_boards(parent_board_id, current_user=current_user)

    async def get_board_settings(
        self,
        slug: str,
        current_user: User,
    ) -> BoardSettingsResponse:
        return await self._boards.get_board_settings(slug, current_user)

    async def update_board_settings(
        self,
        slug: str,
        payload: BoardSettingsUpdateRequest,
        current_user: User,
    ) -> Board:
        return await self._boards.update_board_settings(slug, payload, current_user)

    async def list_board_members(self, board_id: str) -> list[BoardMember]:
        return await self._boards.list_board_members(board_id)

    async def update_board_member(
        self,
        slug: str,
        username: str,
        payload: BoardMemberUpdateRequest,
        current_user: User,
    ) -> BoardMember:
        return await self._boards.update_board_member(slug, username, payload, current_user)

    async def remove_board_member(
        self,
        slug: str,
        username: str,
        current_user: User,
    ) -> None:
        return await self._boards.remove_board_member(slug, username, current_user)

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
        return await self._topics.list_topics(
            board_slug=board_slug,
            sort=sort,
            limit=limit,
            query=query,
            tag=tag,
            author=author,
            cursor=cursor,
            current_user=current_user,
            decorate_excerpts=decorate_excerpts,
        )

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
        return await self._topics.list_immersive_feed(
            board_slug=board_slug,
            sort=sort,
            limit=limit,
            query=query,
            tag=tag,
            author=author,
            cursor=cursor,
            current_user=current_user,
        )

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
        return await self._topics.mark_topic_read(topic_id, current_user, post_number=post_number)

    async def get_user_by_username(self, username: str) -> User:
        return await self._boards.get_user_by_username(username)

    async def list_tags(
        self,
        *,
        limit: int = 30,
        current_user: User | None = None,
    ) -> list[Tag]:
        return await self._topics.list_tags(limit=limit, current_user=current_user)

    async def get_user_content_counts(
        self,
        username: str,
        *,
        current_user: User | None = None,
    ) -> tuple[User, int, int]:
        return await self._topics.get_user_content_counts(username, current_user=current_user)

    async def list_user_topics(
        self,
        username: str,
        *,
        limit: int = 30,
        current_user: User | None = None,
    ) -> list[Topic]:
        return await self._topics.list_user_topics(username, limit=limit, current_user=current_user)

    async def create_topic(
        self,
        board_slug: str,
        payload: TopicCreateRequest,
        current_user: User,
        request: Request | None = None,
        *,
        skip_spam_checks: bool = False,
        skip_review_queue: bool = False,
    ) -> Topic:
        """Create a public board topic through the canonical write path.

        Key parameters include the target board slug, validated topic payload,
        actor user, optional request context for human spam checks, and trusted
        internal flags. Return value is the decorated topic. Side effects:
        writes the topic, first post, tags, poll, counters, notifications,
        growth events, integrations, plugin event, search index, and commits.
        """
        return await self._topic_commands.create_topic(
            board_slug,
            payload,
            current_user,
            request,
            skip_spam_checks=skip_spam_checks,
            skip_review_queue=skip_review_queue,
        )

    def can_create_topic_in_board(self, board: Board, current_user: User | None) -> bool:
        return self._topic_commands.can_create_topic_in_board(board, current_user)

    async def get_topic(self, topic_id: str, *, current_user: User | None = None) -> Topic:
        return await self._topics.get_topic(topic_id, current_user=current_user)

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
        return await self._topics.view_topic(
            topic_id, current_user=current_user, visitor_id=visitor_id
        )

    _topic_viewer_key = staticmethod(ForumTopics._topic_viewer_key)

    async def list_posts(
        self,
        topic_id: str,
        *,
        current_user: User | None = None,
        sort: PostSort = "chronological",
    ) -> list[Post]:
        return await self._topics.list_posts(topic_id, current_user=current_user, sort=sort)

    async def set_topic_solution(
        self,
        topic_id: str,
        payload: TopicSolutionRequest,
        current_user: User,
    ) -> Topic:
        return await self._topic_commands.set_topic_solution(topic_id, payload, current_user)

    async def get_topic_poll(
        self,
        topic_id: str,
        *,
        current_user: User | None = None,
    ) -> Poll:
        return await self._polls.get_topic_poll(topic_id, current_user=current_user)

    async def vote_topic_poll(
        self,
        topic_id: str,
        payload: PollVoteRequest,
        current_user: User,
    ) -> Poll:
        return await self._polls.vote_topic_poll(topic_id, payload, current_user)

    async def update_topic_lifecycle(
        self,
        topic_id: str,
        payload: TopicLifecycleRequest,
        current_user: User,
    ) -> Topic:
        return await self._topic_commands.update_topic_lifecycle(topic_id, payload, current_user)

    async def move_topic(
        self,
        topic_id: str,
        payload: TopicMoveRequest,
        current_user: User,
    ) -> Topic:
        return await self._topic_commands.move_topic(topic_id, payload, current_user)

    async def split_topic(
        self,
        topic_id: str,
        payload: TopicSplitRequest,
        current_user: User,
    ) -> tuple[Topic, Topic, int]:
        return await self._topic_commands.split_topic(topic_id, payload, current_user)

    async def merge_topic(
        self,
        source_topic_id: str,
        payload: TopicMergeRequest,
        current_user: User,
    ) -> tuple[Topic, int]:
        return await self._topic_commands.merge_topic(source_topic_id, payload, current_user)

    async def reply_to_topic(
        self,
        topic_id: str,
        payload: PostCreateRequest,
        current_user: User,
        request: Request | None = None,
        *,
        skip_spam_checks: bool = False,
        skip_review_queue: bool = False,
    ) -> Post:
        """Create a reply through the canonical post write path.

        Key parameters include topic id, validated post payload, actor user,
        optional request context for spam checks, and trusted internal flags.
        Return value is the persisted post. Side effects: writes the post,
        counters, read state, uploads, notifications, search index, growth,
        badges, integrations, draft cleanup, and commits.
        """
        return await self._posts.reply_to_topic(
            topic_id,
            payload,
            current_user,
            request,
            skip_spam_checks=skip_spam_checks,
            skip_review_queue=skip_review_queue,
        )

    async def update_post(
        self,
        post_id: str,
        payload: PostUpdateRequest,
        current_user: User,
        request: Request | None = None,
    ) -> Post:
        return await self._posts.update_post(post_id, payload, current_user, request)

    async def list_post_revisions(
        self,
        post_id: str,
        current_user: User,
        *,
        limit: int = 50,
    ) -> list[PostRevision]:
        return await self._posts.list_post_revisions(post_id, current_user, limit=limit)

    async def get_post_revision(
        self,
        post_id: str,
        revision_id: str,
        current_user: User,
    ) -> PostRevision:
        return await self._posts.get_post_revision(post_id, revision_id, current_user)

    async def restore_post_revision(
        self,
        post_id: str,
        revision_id: str,
        payload: PostRevisionRestoreRequest,
        current_user: User,
    ) -> Post:
        return await self._posts.restore_post_revision(post_id, revision_id, payload, current_user)

    async def delete_post(self, post_id: str, current_user: User) -> Post:
        return await self._posts.delete_post(post_id, current_user)

    async def list_my_board_invites(
        self,
        current_user: User,
    ) -> tuple[list[BoardInvitation], list[BoardInvitation], list[Board]]:
        return await self._invites.list_my_board_invites(current_user)

    async def create_board_invite(
        self,
        payload: BoardInviteCreateRequest,
        current_user: User,
    ) -> BoardInvitation:
        return await self._invites.create_board_invite(payload, current_user)

    async def accept_board_invite(self, invite_id: str, current_user: User) -> BoardInvitation:
        return await self._invites.accept_board_invite(invite_id, current_user)

    async def decline_board_invite(self, invite_id: str, current_user: User) -> BoardInvitation:
        return await self._invites.decline_board_invite(invite_id, current_user)

    async def revoke_board_invite(self, invite_id: str, current_user: User) -> BoardInvitation:
        return await self._invites.revoke_board_invite(invite_id, current_user)

    def _validate_board_topic_tags(self, board: Board, normalized_tags: list[str]) -> None:
        return self._boards._validate_board_topic_tags(board, normalized_tags)

    async def get_topic_notification_level(
        self,
        topic_id: str,
        current_user: User,
    ) -> TopicNotificationLevelResponse:
        return await self._notifications.get_topic_notification_level(topic_id, current_user)

    async def set_topic_notification_level(
        self,
        topic_id: str,
        level: NotificationLevel,
        current_user: User,
    ) -> TopicNotificationLevelResponse:
        return await self._notifications.set_topic_notification_level(topic_id, level, current_user)

    async def publish_queued_topic(self, reviewable: Reviewable) -> Topic:
        return await self._publication.publish_queued_topic(reviewable)

    async def publish_queued_post(self, reviewable: Reviewable) -> Post:
        return await self._publication.publish_queued_post(reviewable)

    async def publish_queued_edit(self, reviewable: Reviewable) -> Post:
        return await self._publication.publish_queued_edit(reviewable)
