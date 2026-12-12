"""Reply, edit, delete, and revision workflows."""

from __future__ import annotations

from sqlalchemy import desc, func, select
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy.orm import selectinload
from starlette.requests import Request

from app.core.exceptions import NotFoundError, PermissionDeniedError, ValidationError
from app.core.permissions import BOARD_MODERATOR_ROLES, is_global_moderator
from app.db.base import utcnow
from app.models.forum import (
    BoardMember,
    Post,
    PostRevision,
    Topic,
)
from app.models.user import User
from app.schemas.forum import (
    PostCreateRequest,
    PostRevisionRestoreRequest,
    PostUpdateRequest,
)
from app.services.badges import BadgeTrustService
from app.services.forum_boards import ForumBoards
from app.services.forum_common import (
    calculate_hot_score,
)
from app.services.forum_content import ForumContent
from app.services.forum_notifications import ForumNotifications
from app.services.forum_topics import ForumTopics
from app.services.growth import GrowthService
from app.services.integrations import IntegrationService
from app.services.search import SearchIndexService
from app.services.spam import SpamPreventionService
from app.services.uploads import UploadService


class ForumPosts:
    def __init__(
        self,
        session: AsyncSession,
        *,
        boards: ForumBoards,
        topics: ForumTopics,
        notifications: ForumNotifications,
        content: ForumContent,
    ) -> None:
        self.session = session
        self._boards = boards
        self._topics = topics
        self._notifications = notifications
        self._content = content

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

        topic = await self._topics.get_topic(topic_id, current_user=current_user)
        if topic.status != "open":
            raise ValidationError("topic_closed", "This topic is closed")

        parent_post: Post | None = None
        if payload.parent_post_id:
            parent_post = await self.session.get(Post, payload.parent_post_id)
            if not parent_post or parent_post.topic_id != topic.id:
                raise NotFoundError("post_not_found", "Parent post not found")

        if not skip_spam_checks:
            await SpamPreventionService(self.session).enforce_reply(
                request,
                current_user=current_user,
                raw_md=payload.raw_md,
            )
        try:
            if skip_review_queue:
                filtered = self._content._sanitize_trusted_content({"raw_md": payload.raw_md})
            else:
                filtered = await self._content._moderate_or_queue_content(
                    {"raw_md": payload.raw_md},
                    current_user=current_user,
                    reviewable_type="queued_post",
                    board=topic.board,
                    topic=topic,
                    data={
                        "raw_md": payload.raw_md,
                        "parent_post_id": payload.parent_post_id,
                        "topic_title": topic.title,
                        "topic_slug": topic.slug,
                    },
                )
        except ValidationError as e:
            if e.code == "content_pending_review":
                from app.services.draft import DraftService

                await DraftService(self.session).delete_draft(
                    user_id=current_user.id,
                    target_type="topic",
                    target_id=topic_id,
                )
            raise e
        raw_md = filtered["raw_md"].strip()
        next_number = (
            await self.session.scalar(
                select(func.max(Post.post_number)).where(Post.topic_id == topic.id)
            )
            or 0
        ) + 1
        post = Post(
            topic_id=topic.id,
            user_id=current_user.id,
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
        await self._topics._upsert_read_state(topic.id, current_user.id, post_number=next_number)
        await self.session.flush()
        await UploadService(self.session).attach_uploads_to_post(
            raw_md,
            post=post,
            topic=topic,
            board=topic.board,
            current_user=current_user,
        )
        if topic.visibility == "private_message":
            await self._notifications._queue_private_message_reply_notifications(
                topic, post, current_user
            )
        else:
            await self._notifications._queue_reply_notifications(
                topic, post, current_user, parent_post
            )
            await SearchIndexService(self.session).sync_topic(topic.id)
            await GrowthService(self.session).award(
                current_user.id,
                "post_created",
                source_id=post.id,
                actor_id=current_user.id,
                note="回复主题奖励",
            )
            if topic.user_id != current_user.id:
                await GrowthService(self.session).award(
                    topic.user_id,
                    "topic_replied",
                    source_id=post.id,
                    actor_id=current_user.id,
                    note="主题收到回复奖励",
                    idempotency_key=f"topic_replied:topic:{topic.id}:post:{post.id}:{current_user.id}",
                )
            badge_service = BadgeTrustService(self.session)
            await badge_service.grant_badge(
                user_id=current_user.id,
                badge_slug="first-reply",
                source_type="post_created",
                source_id=post.id,
                actor_id=current_user.id,
                note="完成第一次公开回复",
                idempotency_key=f"badge:first-reply:{current_user.id}",
            )
            await badge_service.recompute_trust(
                current_user,
                source_type="post_created",
                source_id=post.id,
                actor_id=current_user.id,
                note="回复后重算信任等级",
            )
            await IntegrationService(self.session).enqueue_event(
                "post.created",
                {
                    "post_id": post.id,
                    "topic_id": topic.id,
                    "topic_slug": topic.slug,
                    "post_number": post.post_number,
                    "author_id": current_user.id,
                    "author_name": current_user.username,
                    "created_at": post.created_at.isoformat(),
                },
            )
        from app.services.draft import DraftService

        await DraftService(self.session).delete_draft(
            user_id=current_user.id,
            target_type="topic",
            target_id=topic_id,
        )
        await self.session.commit()
        return await self._get_post(post.id)

    async def update_post(
        self,
        post_id: str,
        payload: PostUpdateRequest,
        current_user: User,
        request: Request | None = None,
    ) -> Post:
        post = await self.session.scalar(
            select(Post)
            .options(
                selectinload(Post.author),
                selectinload(Post.topic).selectinload(Topic.board),
            )
            .where(Post.id == post_id)
        )
        if not post or post.deleted_at is not None or post.topic.deleted_at is not None:
            raise NotFoundError("post_not_found", "Post not found")

        if post.post_number != 1:
            raise ValidationError("reply_edit_not_allowed", "Replies cannot be edited")

        if not await self._can_edit_post(post, current_user):
            raise PermissionDeniedError("permission_denied", "Permission denied")

        await SpamPreventionService(self.session).enforce_reply(
            request,
            current_user=current_user,
            raw_md=payload.raw_md,
        )
        filtered = await self._content._moderate_or_queue_content(
            {"raw_md": payload.raw_md},
            current_user=current_user,
            reviewable_type="queued_edit",
            board=post.topic.board,
            topic=post.topic,
            post=post,
            data={
                "raw_md": payload.raw_md,
                "edit_reason": payload.edit_reason,
                "topic_title": post.topic.title,
                "topic_slug": post.topic.slug,
                "post_number": post.post_number,
            },
        )
        stripped = filtered["raw_md"].strip()
        revision = await self._create_post_revision(
            post,
            editor=current_user,
            reason=payload.edit_reason,
            next_raw_md=stripped,
        )
        post.raw_md = stripped
        # 前面已限制首帖，私信首帖不启用文章语法。
        post.cooked_html = self._content._render_required_markdown(
            stripped,
            article=post.topic.topic_type == "regular" and post.topic.visibility == "public",
        )
        post.updated_at = utcnow()
        self._content._add_audit_log(
            actor_id=current_user.id,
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
            stripped,
            post=post,
            topic=post.topic,
            board=post.topic.board,
            current_user=current_user,
        )
        await SearchIndexService(self.session).sync_topic(post.topic_id)
        await self.session.commit()
        return await self._get_post(post.id)

    async def list_post_revisions(
        self,
        post_id: str,
        current_user: User,
        *,
        limit: int = 50,
    ) -> list[PostRevision]:
        post = await self._get_post_for_revision_access(post_id, current_user)
        revisions = await self.session.scalars(
            select(PostRevision)
            .options(selectinload(PostRevision.editor))
            .where(PostRevision.post_id == post.id)
            .order_by(desc(PostRevision.version_number))
            .limit(limit)
        )
        return list(revisions)

    async def get_post_revision(
        self,
        post_id: str,
        revision_id: str,
        current_user: User,
    ) -> PostRevision:
        post = await self._get_post_for_revision_access(post_id, current_user)
        revision = await self.session.scalar(
            select(PostRevision)
            .options(selectinload(PostRevision.editor))
            .where(PostRevision.id == revision_id, PostRevision.post_id == post.id)
        )
        if not revision:
            raise NotFoundError("post_revision_not_found", "Post revision not found")
        return revision

    async def restore_post_revision(
        self,
        post_id: str,
        revision_id: str,
        payload: PostRevisionRestoreRequest,
        current_user: User,
    ) -> Post:
        post = await self._get_post_for_revision_access(
            post_id,
            current_user,
            require_moderator=True,
        )
        revision = await self.session.scalar(
            select(PostRevision)
            .options(selectinload(PostRevision.editor))
            .where(PostRevision.id == revision_id, PostRevision.post_id == post.id)
        )
        if not revision:
            raise NotFoundError("post_revision_not_found", "Post revision not found")

        restore_reason = payload.reason or f"Restore post to revision {revision.version_number}"
        new_revision = await self._create_post_revision(
            post,
            editor=current_user,
            reason=restore_reason,
            next_raw_md=revision.raw_md,
            restored_from_revision_id=revision.id,
        )
        post.raw_md = revision.raw_md
        post.cooked_html = revision.cooked_html
        post.updated_at = utcnow()
        self._content._add_audit_log(
            actor_id=current_user.id,
            action="post_revision_restored",
            target_type="post",
            target_id=post.id,
            board_id=post.topic.board_id,
            data={
                "revision_id": revision.id,
                "created_revision_id": new_revision.id,
                "from_version_number": new_revision.version_number,
                "to_version_number": revision.version_number,
                "reason": restore_reason,
            },
        )
        await UploadService(self.session).attach_uploads_to_post(
            revision.raw_md,
            post=post,
            topic=post.topic,
            board=post.topic.board,
            current_user=current_user,
        )
        await SearchIndexService(self.session).sync_topic(post.topic_id)
        await self.session.commit()
        return await self._get_post(post.id)

    async def delete_post(self, post_id: str, current_user: User) -> Post:
        post = await self.session.scalar(
            select(Post)
            .options(
                selectinload(Post.author),
                selectinload(Post.topic).selectinload(Topic.board),
            )
            .where(Post.id == post_id)
        )
        if not post or post.deleted_at is not None or post.topic.deleted_at is not None:
            raise NotFoundError("post_not_found", "Post not found")

        if post.post_number == 1:
            raise ValidationError(
                "topic_post_delete_not_allowed",
                "Topic posts cannot be deleted here",
            )

        if not await self._can_delete_post(post, current_user):
            raise PermissionDeniedError("permission_denied", "Permission denied")

        post.deleted_at = utcnow()
        post.raw_md = ""
        post.cooked_html = ""
        post.updated_at = utcnow()
        await SearchIndexService(self.session).sync_topic(post.topic_id)
        await self.session.commit()
        return await self._get_post(post.id)

    async def _get_post_for_revision_access(
        self,
        post_id: str,
        current_user: User,
        *,
        require_moderator: bool = False,
    ) -> Post:
        post = await self.session.scalar(
            select(Post)
            .options(
                selectinload(Post.author),
                selectinload(Post.topic).selectinload(Topic.board),
            )
            .where(Post.id == post_id)
        )
        if not post:
            raise NotFoundError("post_not_found", "Post not found")

        can_moderate = await self._can_moderate_post(post, current_user)
        if require_moderator:
            if not can_moderate:
                raise PermissionDeniedError(
                    "moderation_forbidden",
                    "Moderation permission required",
                )
        elif not can_moderate and post.user_id != current_user.id:
            raise PermissionDeniedError("permission_denied", "Permission denied")

        if post.topic.deleted_at is not None or post.deleted_at is not None:
            if not can_moderate:
                raise NotFoundError("post_not_found", "Post not found")

        if not can_moderate and post.user_id != current_user.id:
            if not await self._boards._can_access_board(post.topic.board, current_user):
                raise NotFoundError("post_not_found", "Post not found")

        return post

    async def _can_moderate_post(self, post: Post, current_user: User) -> bool:
        if is_global_moderator(current_user):
            return True
        member = await self.session.scalar(
            select(BoardMember).where(
                BoardMember.board_id == post.topic.board_id,
                BoardMember.user_id == current_user.id,
                BoardMember.role.in_(BOARD_MODERATOR_ROLES),
            )
        )
        if member:
            return True
        return post.topic.board.owner_id == current_user.id

    async def _can_edit_post(self, post: Post, current_user: User) -> bool:
        if post.user_id == current_user.id:
            return True
        return await self._can_moderate_post(post, current_user)

    async def _can_delete_post(self, post: Post, current_user: User) -> bool:
        if post.user_id == current_user.id:
            return True
        return await self._can_edit_post(post, current_user)

    async def _get_post(self, post_id: str) -> Post:
        post = await self.session.scalar(
            select(Post).options(selectinload(Post.author)).where(Post.id == post_id)
        )
        if not post:
            raise NotFoundError("post_not_found", "Post not found")
        return post

    async def _create_post_revision(
        self,
        post: Post,
        *,
        editor: User,
        reason: str | None,
        next_raw_md: str,
        restored_from_revision_id: str | None = None,
    ) -> PostRevision:
        edit_reason = reason.strip() if reason and reason.strip() else None
        version_number = await self._next_post_revision_number(post.id)
        revision = PostRevision(
            post_id=post.id,
            topic_id=post.topic_id,
            editor_id=editor.id,
            version_number=version_number,
            raw_md=post.raw_md,
            cooked_html=post.cooked_html,
            edit_reason=edit_reason,
            summary=self._build_revision_summary(
                previous_raw_md=post.raw_md,
                next_raw_md=next_raw_md,
                reason=edit_reason,
                restored_from_revision_id=restored_from_revision_id,
            ),
            restored_from_revision_id=restored_from_revision_id,
        )
        self.session.add(revision)
        await self.session.flush()
        return revision

    async def _next_post_revision_number(self, post_id: str) -> int:
        latest = await self.session.scalar(
            select(func.max(PostRevision.version_number)).where(PostRevision.post_id == post_id)
        )
        return int(latest or 0) + 1

    def _build_revision_summary(
        self,
        *,
        previous_raw_md: str,
        next_raw_md: str,
        reason: str | None,
        restored_from_revision_id: str | None,
    ) -> str:
        if reason:
            return reason[:500]
        if restored_from_revision_id:
            return "恢复历史版本"
        return f"内容长度 {len(previous_raw_md)} → {len(next_raw_md)}"
