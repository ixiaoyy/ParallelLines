"""Topic creation, organization, and moderation commands."""

from __future__ import annotations

from collections.abc import Iterable

from sqlalchemy import func, or_, select, update
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy.orm import selectinload
from starlette.requests import Request

from app.core.exceptions import NotFoundError, PermissionDeniedError, ValidationError
from app.core.permissions import is_admin
from app.db.base import utcnow
from app.models.forum import (
    Board,
    Post,
    PostRevision,
    Tag,
    Topic,
    TopicRead,
)
from app.models.interaction import Notification
from app.models.upload import Upload
from app.models.user import User
from app.schemas.forum import (
    TopicCreateRequest,
    TopicLifecycleRequest,
    TopicMergeRequest,
    TopicMoveRequest,
    TopicSolutionRequest,
    TopicSplitRequest,
)
from app.services.badges import BadgeTrustService
from app.services.board_access import (
    is_admin_only_board,
)
from app.services.forum_boards import ForumBoards
from app.services.forum_common import (
    ADMIN_ONLY_TOPIC_BOARD_SLUGS,
    calculate_hot_score,
    normalize_tag_name,
    slugify,
)
from app.services.forum_content import ForumContent
from app.services.forum_notifications import ForumNotifications
from app.services.forum_polls import ForumPolls
from app.services.forum_topics import ForumTopics
from app.services.growth import GrowthService
from app.services.integrations import IntegrationService
from app.services.search import SearchIndexService
from app.services.spam import SpamPreventionService
from app.services.uploads import UploadService


class ForumTopicCommands:
    def __init__(
        self,
        session: AsyncSession,
        *,
        boards: ForumBoards,
        topics: ForumTopics,
        polls: ForumPolls,
        notifications: ForumNotifications,
        content: ForumContent,
    ) -> None:
        self.session = session
        self._boards = boards
        self._topics = topics
        self._polls = polls
        self._notifications = notifications
        self._content = content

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

        board = await self._boards.get_board_by_slug(board_slug, current_user=current_user)
        if not self.can_create_topic_in_board(board, current_user):
            raise PermissionDeniedError(
                "board_topic_create_restricted",
                "Only administrators can create topics in this board.",
            )
        if not skip_spam_checks:
            await SpamPreventionService(self.session).enforce_topic(
                request,
                current_user=current_user,
                title=payload.title,
                raw_md=payload.raw_md,
            )
        normalized_tags = self._boards._normalized_unique_tags(payload.tags)
        self._boards._validate_board_topic_tags(board, normalized_tags)
        try:
            if skip_review_queue:
                filtered = self._content._sanitize_trusted_content(
                    {"title": payload.title, "raw_md": payload.raw_md}
                )
            else:
                filtered = await self._content._moderate_or_queue_content(
                    {"title": payload.title, "raw_md": payload.raw_md},
                    current_user=current_user,
                    reviewable_type="queued_topic",
                    board=board,
                    data={
                        "title": payload.title,
                        "raw_md": payload.raw_md,
                        "tags": normalized_tags,
                        "pinned": payload.pinned,
                        "featured": payload.featured,
                        "board_slug": board.slug,
                    },
                )
        except ValidationError as e:
            if e.code == "content_pending_review":
                from app.services.draft import DraftService

                await DraftService(self.session).delete_draft(
                    user_id=current_user.id,
                    target_type="new_topic",
                    target_id="",
                )
            raise e
        title = filtered["title"].strip()
        raw_md = filtered["raw_md"].strip()
        # 人工发帖使用章节排版，内部定时内容仍按原规则渲染。
        cooked_html = self._content._render_required_markdown(raw_md, article=request is not None)
        topic_slug = await self._unique_topic_slug(board.id, title)
        tags = await self._resolve_tags(normalized_tags)
        now = utcnow()
        topic = Topic(
            board_id=board.id,
            user_id=current_user.id,
            title=title,
            slug=topic_slug,
            pinned=payload.pinned,
            featured=payload.featured,
            hot_score=calculate_hot_score(reply_count=0, like_count=0, view_count=0),
            last_posted_at=now,
            tags=tags,
        )
        self.session.add(topic)
        await self.session.flush()
        first_post = Post(
            topic_id=topic.id,
            user_id=current_user.id,
            post_number=1,
            raw_md=raw_md,
            cooked_html=cooked_html,
        )
        self.session.add(first_post)
        if payload.poll:
            await self._polls._create_poll(topic, payload.poll)
        board.topic_count += 1
        board.post_count += 1
        await self._topics._upsert_read_state(topic.id, current_user.id, post_number=1)
        await self.session.flush()
        await UploadService(self.session).attach_uploads_to_post(
            raw_md,
            post=first_post,
            topic=topic,
            board=board,
            current_user=current_user,
        )
        await self._notifications._queue_board_new_topic_notifications(
            board, topic, first_post, current_user
        )
        await self._notifications._queue_followed_user_new_topic_notifications(
            topic, first_post, current_user
        )
        await GrowthService(self.session).award(
            current_user.id,
            "topic_created",
            source_id=topic.id,
            actor_id=current_user.id,
            note="发布主题奖励",
        )
        badge_service = BadgeTrustService(self.session)
        await badge_service.grant_badge(
            user_id=current_user.id,
            badge_slug="first-topic",
            source_type="topic_created",
            source_id=topic.id,
            actor_id=current_user.id,
            note="发布第一条公开主题",
            idempotency_key=f"badge:first-topic:{current_user.id}",
        )
        await badge_service.recompute_trust(
            current_user,
            source_type="topic_created",
            source_id=topic.id,
            actor_id=current_user.id,
            note="发布主题后重算信任等级",
        )
        await IntegrationService(self.session).enqueue_event(
            "topic.created",
            {
                "topic_id": topic.id,
                "title": topic.title,
                "slug": topic.slug,
                "board_id": topic.board_id,
                "board_slug": board.slug,
                "author_id": current_user.id,
                "author_name": current_user.username,
                "created_at": topic.created_at.isoformat(),
            },
        )
        from app.services.plugins import PluginService

        await PluginService(self.session).emit_event(
            "topic.created",
            {
                "topic_id": topic.id,
                "title": topic.title,
                "slug": topic.slug,
                "board_id": topic.board_id,
                "board_slug": board.slug,
                "author_id": current_user.id,
                "author_name": current_user.username,
                "created_at": topic.created_at.isoformat(),
            },
        )
        await SearchIndexService(self.session).sync_topic(topic.id)
        from app.services.draft import DraftService

        await DraftService(self.session).delete_draft(
            user_id=current_user.id,
            target_type="new_topic",
            target_id="",
        )
        await self.session.commit()
        return await self._topics.get_topic(topic.id, current_user=current_user)

    def can_create_topic_in_board(self, board: Board, current_user: User | None) -> bool:
        if is_admin_only_board(board) or board.slug in ADMIN_ONLY_TOPIC_BOARD_SLUGS:
            return current_user is not None and is_admin(current_user)
        return current_user is None or current_user.status == "active"

    async def set_topic_solution(
        self,
        topic_id: str,
        payload: TopicSolutionRequest,
        current_user: User,
    ) -> Topic:
        topic = await self._topics.get_topic(topic_id, current_user=current_user)
        if not await self._can_manage_solution(topic, current_user):
            raise PermissionDeniedError(
                "solution_forbidden",
                "Topic author or moderator permission required",
            )

        if payload.post_id is None:
            previous_post_id = topic.accepted_answer_post_id
            topic.accepted_answer_post_id = None
            topic.solved_at = None
            topic.solved_by_id = None
            topic.answer_mode = False
            topic.updated_at = utcnow()
            self._content._add_audit_log(
                actor_id=current_user.id,
                action="topic_solution_cleared",
                target_type="topic",
                target_id=topic.id,
                board_id=topic.board_id,
                data={"previous_post_id": previous_post_id or ""},
            )
            await SearchIndexService(self.session).sync_topic(topic.id)
            await self.session.commit()
            return await self._topics.get_topic(topic.id, current_user=current_user)

        post = await self.session.scalar(
            select(Post)
            .options(selectinload(Post.topic))
            .where(Post.id == payload.post_id, Post.topic_id == topic.id)
        )
        if not post or post.deleted_at is not None:
            raise NotFoundError("post_not_found", "Post not found")
        if post.post_number == 1:
            raise ValidationError("solution_must_be_reply", "Solution must be a reply post")

        previous_post_id = topic.accepted_answer_post_id
        topic.accepted_answer_post_id = post.id
        topic.solved_at = utcnow()
        topic.solved_by_id = current_user.id
        topic.answer_mode = True
        topic.updated_at = utcnow()
        self._content._add_audit_log(
            actor_id=current_user.id,
            action="topic_solution_marked",
            target_type="topic",
            target_id=topic.id,
            board_id=topic.board_id,
            data={
                "previous_post_id": previous_post_id or "",
                "accepted_answer_post_id": post.id,
                "post_number": post.post_number,
            },
        )
        await SearchIndexService(self.session).sync_topic(topic.id)
        await self.session.commit()
        return await self._topics.get_topic(topic.id, current_user=current_user)

    async def update_topic_lifecycle(
        self,
        topic_id: str,
        payload: TopicLifecycleRequest,
        current_user: User,
    ) -> Topic:
        topic = await self._get_topic_for_lifecycle(topic_id)
        await self._boards._require_can_moderate_board(current_user, topic.board_id)
        if payload.status is None and payload.pinned is None:
            raise ValidationError(
                "topic_lifecycle_noop",
                "At least one lifecycle field is required",
            )

        if payload.status is not None and topic.status != payload.status:
            previous_status = topic.status
            topic.status = payload.status
            topic.updated_at = utcnow()
            self._content._add_audit_log(
                actor_id=current_user.id,
                action="topic_status_changed",
                target_type="topic",
                target_id=topic.id,
                board_id=topic.board_id,
                data={
                    "from_status": previous_status,
                    "to_status": payload.status,
                    "note": payload.note or "",
                },
            )

        if payload.pinned is not None and topic.pinned != payload.pinned:
            previous_pinned = topic.pinned
            topic.pinned = payload.pinned
            topic.updated_at = utcnow()
            self._content._add_audit_log(
                actor_id=current_user.id,
                action="topic_pinned_changed",
                target_type="topic",
                target_id=topic.id,
                board_id=topic.board_id,
                data={
                    "from_pinned": previous_pinned,
                    "to_pinned": payload.pinned,
                    "note": payload.note or "",
                },
            )

        await SearchIndexService(self.session).sync_topic(topic.id)
        await self.session.commit()
        return await self._topics.get_topic(topic.id, current_user=current_user)

    async def move_topic(
        self,
        topic_id: str,
        payload: TopicMoveRequest,
        current_user: User,
    ) -> Topic:
        topic = await self._get_topic_for_lifecycle(topic_id)
        target_board = await self._resolve_lifecycle_board(payload.board_id, payload.board_slug)
        await self._boards._require_can_moderate_board(current_user, topic.board_id)
        await self._boards._require_can_moderate_board(current_user, target_board.id)
        if topic.board_id == target_board.id:
            raise ValidationError("topic_already_in_board", "Topic is already in the target board")

        source_board = topic.board
        moved_post_count = await self._count_topic_posts(topic.id)
        previous_board_id = topic.board_id
        previous_board_slug = source_board.slug
        topic.board_id = target_board.id
        topic.board = target_board
        if await self.session.scalar(
            select(Topic.id).where(
                Topic.board_id == target_board.id,
                Topic.slug == topic.slug,
                Topic.id != topic.id,
            )
        ):
            topic.slug = await self._unique_topic_slug(target_board.id, topic.title)
        topic.updated_at = utcnow()
        source_board.topic_count = max(source_board.topic_count - 1, 0)
        source_board.post_count = max(source_board.post_count - moved_post_count, 0)
        target_board.topic_count += 1
        target_board.post_count += moved_post_count
        await self._update_topic_related_board(topic.id, target_board.id)
        await SearchIndexService(self.session).sync_topic(topic.id)
        self._content._add_audit_log(
            actor_id=current_user.id,
            action="topic_moved",
            target_type="topic",
            target_id=topic.id,
            board_id=target_board.id,
            data={
                "from_board_id": previous_board_id,
                "from_board_slug": previous_board_slug,
                "to_board_id": target_board.id,
                "to_board_slug": target_board.slug,
                "moved_post_count": moved_post_count,
                "note": payload.note or "",
            },
        )
        await self.session.commit()
        return await self._topics.get_topic(topic.id, current_user=current_user)

    async def split_topic(
        self,
        topic_id: str,
        payload: TopicSplitRequest,
        current_user: User,
    ) -> tuple[Topic, Topic, int]:
        source = await self._get_topic_for_lifecycle(topic_id)
        target_board = (
            await self._resolve_lifecycle_board(payload.board_id, payload.board_slug)
            if payload.board_id or payload.board_slug
            else source.board
        )
        await self._boards._require_can_moderate_board(current_user, source.board_id)
        await self._boards._require_can_moderate_board(current_user, target_board.id)
        post_ids = list(dict.fromkeys(payload.post_ids))
        posts = await self._topic_posts(source.id)
        selected_posts = [post for post in posts if post.id in post_ids]
        selected_ids = {post.id for post in selected_posts}
        if len(selected_posts) != len(post_ids):
            raise NotFoundError("post_not_found", "Post not found")
        if any(post.post_number == 1 for post in selected_posts):
            raise ValidationError("cannot_split_first_post", "First post cannot be split")
        if any(post.deleted_at is not None for post in selected_posts):
            raise NotFoundError("post_not_found", "Post not found")

        selected_posts.sort(key=lambda post: post.post_number)
        new_topic = Topic(
            board_id=target_board.id,
            user_id=selected_posts[0].user_id,
            title=payload.title.strip(),
            slug=await self._unique_topic_slug(target_board.id, payload.title),
            status="open",
            pinned=False,
            featured=False,
            view_count=0,
            like_count=sum(post.like_count for post in selected_posts),
            hot_score=0.0,
            last_posted_at=selected_posts[-1].created_at,
            tags=await self._copy_topic_tags(source),
        )
        self.session.add(new_topic)
        await self.session.flush()

        for index, post in enumerate(selected_posts, start=1):
            post.topic_id = new_topic.id
            post.post_number = index
            if post.parent_id not in selected_ids:
                post.parent_id = None
            post.updated_at = utcnow()

        remaining_posts = [post for post in posts if post.id not in selected_ids]
        self._renumber_posts(remaining_posts)
        await self.session.flush()
        await self._recompute_topic_counters(source)
        await self._recompute_topic_counters(new_topic)
        if target_board.id != source.board_id:
            source.board.post_count = max(source.board.post_count - len(selected_posts), 0)
            target_board.post_count += len(selected_posts)
        target_board.topic_count += 1
        await self._move_post_related_rows(
            [post.id for post in selected_posts],
            topic_id=new_topic.id,
            board_id=target_board.id,
        )
        search_index = SearchIndexService(self.session)
        await search_index.sync_topic(source.id)
        await search_index.sync_topic(new_topic.id)
        self._content._add_audit_log(
            actor_id=current_user.id,
            action="topic_split",
            target_type="topic",
            target_id=source.id,
            board_id=source.board_id,
            data={
                "new_topic_id": new_topic.id,
                "new_topic_title": new_topic.title,
                "post_ids": [post.id for post in selected_posts],
                "moved_post_count": len(selected_posts),
                "target_board_id": target_board.id,
                "note": payload.note or "",
            },
        )
        await self.session.commit()
        return (
            await self._topics.get_topic(source.id, current_user=current_user),
            await self._topics.get_topic(new_topic.id, current_user=current_user),
            len(selected_posts),
        )

    async def merge_topic(
        self,
        source_topic_id: str,
        payload: TopicMergeRequest,
        current_user: User,
    ) -> tuple[Topic, int]:
        source = await self._get_topic_for_lifecycle(source_topic_id)
        target = await self._get_topic_for_lifecycle(payload.target_topic_id)
        if source.id == target.id:
            raise ValidationError("cannot_merge_same_topic", "Cannot merge a topic into itself")
        await self._boards._require_can_moderate_board(current_user, source.board_id)
        await self._boards._require_can_moderate_board(current_user, target.board_id)

        source_posts = await self._topic_posts(source.id)
        if not source_posts:
            raise ValidationError("source_topic_empty", "Source topic has no posts")

        target_posts = await self._topic_posts(target.id)
        next_number = max((post.post_number for post in target_posts), default=0) + 1
        source_post_ids = [post.id for post in source_posts]
        for offset, post in enumerate(source_posts):
            post.topic_id = target.id
            post.post_number = next_number + offset
            post.updated_at = utcnow()

        source.status = "hidden"
        source.deleted_at = utcnow()
        source.merged_into_topic_id = target.id
        source.updated_at = utcnow()
        self._merge_topic_tags(source, target)
        if source.board_id == target.board_id:
            source.board.topic_count = max(source.board.topic_count - 1, 0)
        else:
            source.board.topic_count = max(source.board.topic_count - 1, 0)
            source.board.post_count = max(source.board.post_count - len(source_posts), 0)
            target.board.post_count += len(source_posts)
        await self._move_post_related_rows(
            source_post_ids,
            topic_id=target.id,
            board_id=target.board_id,
            previous_topic_id=source.id,
        )
        await self._merge_topic_reads(source.id, target.id)
        await self._recompute_topic_counters(target)
        source.reply_count = 0
        source.hot_score = 0.0
        search_index = SearchIndexService(self.session)
        await search_index.remove_topic(source.id)
        await search_index.sync_topic(target.id)
        self._content._add_audit_log(
            actor_id=current_user.id,
            action="topic_merged",
            target_type="topic",
            target_id=source.id,
            board_id=source.board_id,
            data={
                "target_topic_id": target.id,
                "moved_post_count": len(source_posts),
                "note": payload.note or "",
            },
        )
        await self.session.commit()
        return await self._topics.get_topic(target.id, current_user=current_user), len(source_posts)

    async def _can_manage_solution(self, topic: Topic, current_user: User) -> bool:
        if topic.user_id == current_user.id:
            return True
        return await self._boards._can_moderate_board(current_user, topic.board_id)

    async def _get_topic_for_lifecycle(self, topic_id: str) -> Topic:
        topic = await self.session.scalar(
            select(Topic)
            .options(
                selectinload(Topic.board),
                selectinload(Topic.author),
                selectinload(Topic.tags),
                selectinload(Topic.posts),
            )
            .where(Topic.id == topic_id)
        )
        if not topic or topic.deleted_at is not None or topic.merged_into_topic_id:
            raise NotFoundError("topic_not_found", "Topic not found")
        return topic

    async def _resolve_lifecycle_board(
        self,
        board_id: str | None,
        board_slug: str | None,
    ) -> Board:
        if board_id:
            board = await self.session.scalar(select(Board).where(Board.id == board_id))
        elif board_slug:
            board = await self.session.scalar(select(Board).where(Board.slug == board_slug))
        else:
            raise ValidationError("target_board_required", "Target board is required")
        if not board:
            raise NotFoundError("board_not_found", "Board not found")
        return board

    async def _count_topic_posts(self, topic_id: str) -> int:
        return int(
            await self.session.scalar(select(func.count(Post.id)).where(Post.topic_id == topic_id))
            or 0
        )

    async def _topic_posts(self, topic_id: str) -> list[Post]:
        return list(
            await self.session.scalars(
                select(Post)
                .options(selectinload(Post.author))
                .where(Post.topic_id == topic_id)
                .order_by(Post.post_number, Post.created_at)
            )
        )

    def _renumber_posts(self, posts: list[Post]) -> None:
        for index, post in enumerate(sorted(posts, key=lambda item: item.post_number), start=1):
            post.post_number = index
            post.updated_at = utcnow()

    async def _recompute_topic_counters(self, topic: Topic) -> None:
        posts = await self._topic_posts(topic.id)
        visible_posts = [post for post in posts if post.deleted_at is None]
        topic.reply_count = max(len(visible_posts) - 1, 0)
        topic.like_count = sum(post.like_count for post in visible_posts)
        if visible_posts:
            topic.last_posted_at = max(post.created_at for post in visible_posts)
        topic.hot_score = calculate_hot_score(
            reply_count=topic.reply_count,
            like_count=topic.like_count,
            view_count=topic.view_count,
        )
        topic.updated_at = utcnow()

    async def _copy_topic_tags(self, source: Topic) -> list[Tag]:
        tags: list[Tag] = []
        for tag in source.tags:
            tag.topic_count += 1
            tags.append(tag)
        return tags

    def _merge_topic_tags(self, source: Topic, target: Topic) -> None:
        target_tag_ids = {tag.id for tag in target.tags}
        for tag in source.tags:
            if tag.id in target_tag_ids:
                tag.topic_count = max(tag.topic_count - 1, 0)
                continue
            target.tags.append(tag)
            target_tag_ids.add(tag.id)

    async def _update_topic_related_board(self, topic_id: str, board_id: str) -> None:
        await self.session.execute(
            update(Upload).where(Upload.topic_id == topic_id).values(board_id=board_id)
        )

    async def _move_post_related_rows(
        self,
        post_ids: list[str],
        *,
        topic_id: str,
        board_id: str,
        previous_topic_id: str | None = None,
    ) -> None:
        if not post_ids:
            return
        await self.session.execute(
            update(Notification).where(Notification.post_id.in_(post_ids)).values(topic_id=topic_id)
        )
        if previous_topic_id:
            await self.session.execute(
                update(Notification)
                .where(Notification.topic_id == previous_topic_id)
                .values(topic_id=topic_id)
            )
        await self.session.execute(
            update(Upload)
            .where(Upload.post_id.in_(post_ids))
            .values(topic_id=topic_id, board_id=board_id)
        )
        await self.session.execute(
            update(PostRevision).where(PostRevision.post_id.in_(post_ids)).values(topic_id=topic_id)
        )

    async def _merge_topic_reads(self, source_topic_id: str, target_topic_id: str) -> None:
        source_reads = list(
            await self.session.scalars(
                select(TopicRead).where(TopicRead.topic_id == source_topic_id)
            )
        )
        for source_read in source_reads:
            target_read = await self.session.scalar(
                select(TopicRead).where(
                    TopicRead.topic_id == target_topic_id,
                    TopicRead.user_id == source_read.user_id,
                )
            )
            if target_read:
                target_read.last_read_post_number = max(
                    target_read.last_read_post_number,
                    source_read.last_read_post_number,
                )
                if target_read.notification_level == "normal":
                    target_read.notification_level = source_read.notification_level
                await self.session.delete(source_read)
                continue
            source_read.topic_id = target_topic_id

    async def _unique_topic_slug(self, board_id: str, title: str) -> str:
        base_slug = slugify(title, fallback_prefix="topic")[:180]
        slug = base_slug
        attempt = 1
        while await self.session.scalar(
            select(Topic.id).where(Topic.board_id == board_id, Topic.slug == slug)
        ):
            attempt += 1
            slug = f"{base_slug}-{attempt}"
        return slug

    async def _resolve_tags(self, tag_names: Iterable[str]) -> list[Tag]:
        normalized_names = []
        for tag_name in tag_names:
            normalized = normalize_tag_name(tag_name)
            if normalized and normalized not in normalized_names:
                normalized_names.append(normalized)

        tags: list[Tag] = []
        for name in normalized_names:
            slug = slugify(name, fallback_prefix="tag")[:64]
            tag = await self.session.scalar(
                select(Tag).where(or_(Tag.slug == slug, Tag.name == name))
            )
            if not tag:
                tag = Tag(name=name, slug=slug, topic_count=0)
                self.session.add(tag)
                await self.session.flush()
            tag.topic_count += 1
            tags.append(tag)
        return tags
