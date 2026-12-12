"""Publication of approved forum content."""

from __future__ import annotations

from sqlalchemy import func, select
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.exceptions import NotFoundError
from app.db.base import utcnow
from app.models.forum import (
    Post,
    Topic,
)
from app.models.moderation import Reviewable
from app.models.user import User
from app.services.forum_boards import ForumBoards
from app.services.forum_common import (
    calculate_hot_score,
)
from app.services.forum_content import ForumContent
from app.services.forum_notifications import ForumNotifications
from app.services.forum_posts import ForumPosts
from app.services.forum_topic_commands import ForumTopicCommands
from app.services.forum_topics import ForumTopics
from app.services.search import SearchIndexService
from app.services.uploads import UploadService


class ForumPublication:
    def __init__(
        self,
        session: AsyncSession,
        *,
        boards: ForumBoards,
        topics: ForumTopics,
        topic_commands: ForumTopicCommands,
        posts: ForumPosts,
        notifications: ForumNotifications,
        content: ForumContent,
    ) -> None:
        self.session = session
        self._boards = boards
        self._topics = topics
        self._topic_commands = topic_commands
        self._posts = posts
        self._notifications = notifications
        self._content = content

    async def publish_queued_topic(self, reviewable: Reviewable) -> Topic:
        board = await self._boards.get_board_by_slug(reviewable.data["board_slug"])
        creator = await self.session.get(User, reviewable.created_by_id)
        if not creator:
            raise NotFoundError("user_not_found", "Creator not found")

        title = str(reviewable.data["title"]).strip()
        raw_md = str(reviewable.data["raw_md"]).strip()
        # 仅正常内容审核的首帖使用文章格式；资讯和种子导入有各自的审核来源。
        cooked_html = self._content._render_required_markdown(
            raw_md, article=reviewable.source == "content_safety"
        )
        topic_slug = await self._topic_commands._unique_topic_slug(board.id, title)
        normalized_tags = self._boards._normalized_unique_tags(reviewable.data["tags"])
        self._boards._validate_board_topic_tags(board, normalized_tags)
        tags = await self._topic_commands._resolve_tags(normalized_tags)
        now = utcnow()
        topic = Topic(
            board_id=board.id,
            user_id=creator.id,
            title=title,
            slug=topic_slug,
            pinned=reviewable.data["pinned"],
            featured=reviewable.data["featured"],
            hot_score=calculate_hot_score(reply_count=0, like_count=0, view_count=0),
            last_posted_at=now,
            tags=tags,
        )
        self.session.add(topic)
        await self.session.flush()
        first_post = Post(
            topic_id=topic.id,
            user_id=creator.id,
            post_number=1,
            raw_md=raw_md,
            cooked_html=cooked_html,
        )
        self.session.add(first_post)
        board.topic_count += 1
        board.post_count += 1
        await self._topics._upsert_read_state(topic.id, creator.id, post_number=1)
        await self.session.flush()
        await UploadService(self.session).attach_uploads_to_post(
            raw_md,
            post=first_post,
            topic=topic,
            board=board,
            current_user=creator,
        )
        await self._notifications._queue_board_new_topic_notifications(
            board, topic, first_post, creator
        )
        await SearchIndexService(self.session).sync_topic(topic.id)

        reviewable.target_type = "topic"
        reviewable.target_id = topic.id
        reviewable.topic_id = topic.id
        reviewable.post_id = first_post.id
        return topic

    async def publish_queued_post(self, reviewable: Reviewable) -> Post:
        topic = await self.session.get(Topic, reviewable.topic_id)
        if not topic:
            raise NotFoundError("topic_not_found", "Topic not found")
        creator = await self.session.get(User, reviewable.created_by_id)
        if not creator:
            raise NotFoundError("user_not_found", "Creator not found")

        parent_post = None
        if reviewable.data.get("parent_post_id"):
            parent_post = await self.session.get(Post, reviewable.data["parent_post_id"])

        raw_md = str(reviewable.data["raw_md"]).strip()
        next_number = (
            await self.session.scalar(
                select(func.max(Post.post_number)).where(Post.topic_id == topic.id)
            )
            or 0
        ) + 1
        post = Post(
            topic_id=topic.id,
            user_id=creator.id,
            parent_id=parent_post.id if parent_post else None,
            post_number=next_number,
            raw_md=raw_md,
            cooked_html=self._content._render_required_markdown(raw_md),
        )
        self.session.add(post)

        if parent_post:
            parent_post.reply_count += 1
        topic.reply_count += 1
        topic.last_posted_at = utcnow()
        topic.hot_score = calculate_hot_score(
            reply_count=topic.reply_count,
            like_count=topic.like_count,
            view_count=topic.view_count,
        )
        topic.board.post_count += 1
        await self._topics._upsert_read_state(topic.id, creator.id, post_number=next_number)
        await self.session.flush()
        await UploadService(self.session).attach_uploads_to_post(
            raw_md,
            post=post,
            topic=topic,
            board=topic.board,
            current_user=creator,
        )
        await self._notifications._queue_reply_notifications(topic, post, creator, parent_post)
        await SearchIndexService(self.session).sync_topic(topic.id)

        reviewable.target_type = "post"
        reviewable.target_id = post.id
        reviewable.post_id = post.id
        return post

    async def publish_queued_edit(self, reviewable: Reviewable) -> Post:
        post = await self.session.get(Post, reviewable.post_id)
        if not post:
            raise NotFoundError("post_not_found", "Post not found")
        editor = await self.session.get(User, reviewable.created_by_id)
        if not editor:
            raise NotFoundError("user_not_found", "Editor not found")

        raw_md = str(reviewable.data["raw_md"]).strip()
        revision = await self._posts._create_post_revision(
            post,
            editor=editor,
            reason=reviewable.data.get("edit_reason"),
            next_raw_md=raw_md,
        )
        post.raw_md = raw_md
        # 审核期间楼层归属可能变化，按当前楼层及话题类型决定是否使用文章语法。
        post.cooked_html = self._content._render_required_markdown(
            raw_md,
            article=(
                post.post_number == 1
                and post.topic.topic_type == "regular"
                and post.topic.visibility == "public"
            ),
        )
        post.updated_at = utcnow()
        self._content._add_audit_log(
            actor_id=editor.id,
            action="post_edited",
            target_type="post",
            target_id=post.id,
            board_id=post.topic.board_id,
            data={
                "revision_id": revision.id,
                "version_number": revision.version_number,
                "post_number": post.post_number,
                "reason": revision.edit_reason or "",
            },
        )
        await UploadService(self.session).attach_uploads_to_post(
            raw_md,
            post=post,
            topic=post.topic,
            board=post.topic.board,
            current_user=editor,
        )
        await SearchIndexService(self.session).sync_topic(post.topic_id)

        reviewable.target_type = "post"
        reviewable.target_id = post.id
        return post
