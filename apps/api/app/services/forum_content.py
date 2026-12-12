"""Forum content moderation, rendering, and audit support."""

from __future__ import annotations

from collections.abc import Mapping

from sqlalchemy.ext.asyncio import AsyncSession

from app.core.exceptions import ValidationError
from app.db.base import utcnow
from app.models.forum import (
    Board,
    Post,
    Topic,
)
from app.models.moderation import AuditLog
from app.models.user import User
from app.services.content_safety import moderate_text_fields
from app.services.forum_markdown import render_markdown


class ForumContent:
    def __init__(self, session: AsyncSession) -> None:
        self.session = session

    async def _moderate_or_queue_content(
        self,
        fields: Mapping[str, str],
        *,
        current_user: User,
        reviewable_type: str,
        board: Board,
        topic: Topic | None = None,
        post: Post | None = None,
        data: dict[str, object] | None = None,
    ) -> dict[str, str]:
        result = moderate_text_fields(fields)
        if result.blocked_fields:
            raise ValidationError(
                "content_policy_violation",
                "Content violates community safety rules; please edit and retry",
                {
                    "action": "blocked",
                    "fields": list(result.blocked_fields),
                },
            )
        if result.review_fields:
            from app.services.moderation import ModerationService

            reviewable = await ModerationService(self.session).create_content_reviewable(
                current_user=current_user,
                reviewable_type=reviewable_type,
                board=board,
                topic=topic,
                post=post,
                sanitized_fields=result.sanitized_fields,
                matched_fields=result.review_fields,
                data=data or {},
            )
            await self.session.commit()
            raise ValidationError(
                "content_pending_review",
                "Content was queued for moderator review",
                {
                    "action": "review",
                    "reviewable_id": reviewable.id,
                    "fields": list(result.review_fields),
                    "appeal_available": True,
                },
            )
        return result.sanitized_fields

    def _sanitize_trusted_content(self, fields: Mapping[str, str]) -> dict[str, str]:
        """Apply block/mask content safety for trusted internal publishers.

        Key parameter `fields` contains raw title/body text. Return value is the
        sanitized text mapping. Side effect: none. Unlike normal user writes,
        review-only matches are allowed so scheduled persona content can publish
        without creating moderation queue work during cold start.
        """

        result = moderate_text_fields(fields)
        if result.blocked_fields:
            raise ValidationError(
                "content_policy_violation",
                "Content violates community safety rules; please edit and retry",
                {
                    "action": "blocked",
                    "fields": list(result.blocked_fields),
                },
            )
        return result.sanitized_fields

    def _render_required_markdown(self, raw_md: str, *, article: bool = False) -> str:
        """拒绝空正文并返回安全 HTML；普通回复等共享调用默认保持原渲染规则。"""
        if not raw_md.strip():
            raise ValidationError("empty_post", "Post content cannot be empty")
        return render_markdown(raw_md, article=article)

    def _add_audit_log(
        self,
        *,
        actor_id: str | None,
        action: str,
        target_type: str,
        target_id: str,
        board_id: str | None,
        data: dict[str, object],
    ) -> None:
        self.session.add(
            AuditLog(
                actor_id=actor_id,
                action=action,
                target_type=target_type,
                target_id=target_id,
                board_id=board_id,
                data=data,
                created_at=utcnow(),
            )
        )
