"""Board membership, settings, and visibility policies."""

from __future__ import annotations

from collections.abc import Iterable

from sqlalchemy import desc, func, not_, select
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy.orm import noload, selectinload

from app.core.exceptions import ConflictError, NotFoundError, PermissionDeniedError, ValidationError
from app.core.permissions import BOARD_MODERATOR_ROLES, is_admin, is_global_moderator
from app.db.base import utcnow
from app.models.forum import (
    Board,
    BoardMember,
    Topic,
)
from app.models.social import PrivateMessageParticipant, UserRelationship
from app.models.user import User
from app.schemas.forum import (
    BoardCreateRequest,
    BoardMemberUpdateRequest,
    BoardSettingsResponse,
    BoardSettingsUpdateRequest,
)
from app.services.board_access import (
    board_visible_condition as build_board_visible_condition,
)
from app.services.board_access import (
    can_access_board as user_can_access_board,
)
from app.services.forum_common import (
    board_display_order_expression,
    normalize_tag_name,
)


class ForumBoards:
    def __init__(self, session: AsyncSession) -> None:
        self.session = session

    async def create_board(self, payload: BoardCreateRequest, current_user: User) -> Board:
        existing = await self.session.scalar(select(Board).where(Board.slug == payload.slug))
        if existing:
            raise ConflictError(
                "board_slug_exists",
                "Board slug is already in use",
                {"slug": payload.slug},
            )
        parent_board = await self._resolve_parent_board(
            parent_board_id=payload.parent_board_id,
            parent_board_slug=payload.parent_board_slug,
            current_user=current_user,
        )
        required_tags = self._normalized_unique_tags(payload.required_tags)
        allowed_tags = self._normalized_unique_tags(payload.allowed_tags)
        self._validate_board_tag_policy(required_tags, allowed_tags)

        board = Board(
            slug=payload.slug,
            name=payload.name,
            description=payload.description,
            color=payload.color,
            owner_id=current_user.id,
            parent_board_id=parent_board.id if parent_board else None,
            visibility=payload.visibility,
            required_tags=required_tags,
            allowed_tags=allowed_tags,
            post_template=self._clean_optional_text(payload.post_template),
            default_notification_level=payload.default_notification_level,
            default_sort=payload.default_sort,
            follower_count=1,
        )
        self.session.add(board)
        await self.session.flush()
        self.session.add(
            BoardMember(
                board_id=board.id,
                user_id=current_user.id,
                role="owner",
                notification_level="watching",
            )
        )
        await self.session.commit()
        return await self.get_board_by_slug(board.slug, current_user=current_user)

    async def list_boards(self, current_user: User | None = None) -> list[Board]:
        statement = (
            select(Board)
            .options(
                noload(Board.topics),
                noload(Board.owner),
                noload(Board.child_boards),
                selectinload(Board.parent_board).options(
                    noload(Board.topics),
                    noload(Board.owner),
                    noload(Board.child_boards),
                    noload(Board.parent_board),
                ),
            )
            .where(self._board_visible_condition(current_user))
        )
        result = await self.session.scalars(
            statement.order_by(
                board_display_order_expression(),
                desc(Board.topic_count),
                Board.name,
            )
        )
        return list(result)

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

        ids = list(dict.fromkeys(board_ids))
        if not ids:
            return {}

        statement = (
            select(Topic.board_id, func.count(Topic.id))
            .join(Topic.board)
            .where(
                Topic.board_id.in_(ids),
                Topic.deleted_at.is_(None),
                Topic.visibility == "public",
                self._board_visible_condition(current_user),
            )
            .group_by(Topic.board_id)
        )
        if current_user is not None:
            statement = statement.where(self._visible_author_condition(current_user))

        rows = await self.session.execute(statement)
        return {str(board_id): int(count) for board_id, count in rows.all()}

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
        import asyncio

        ids = list(dict.fromkeys(board_ids))
        if not ids:
            return {}, {}

        # Execute both queries concurrently
        topic_counts_task = self._visible_topic_counts_query(ids, current_user)
        memberships_task = self._board_memberships_query(ids, current_user)

        topic_counts_raw, memberships_raw = await asyncio.gather(
            topic_counts_task,
            memberships_task,
        )

        topic_counts = {str(board_id): int(count) for board_id, count in topic_counts_raw}
        memberships = {member.board_id: member for member in memberships_raw}

        return topic_counts, memberships

    async def _visible_topic_counts_query(
        self,
        board_ids: list[str],
        current_user: User | None,
    ) -> list[tuple[str, int]]:
        """Return raw visible topic counts for the supplied boards.

        Key parameters are `board_ids` and optional `current_user` visibility.
        Return value is SQL row tuples of board id and count. Side effect:
        performs one read query through the current session.
        """
        statement = (
            select(Topic.board_id, func.count(Topic.id))
            .join(Topic.board)
            .where(
                Topic.board_id.in_(board_ids),
                Topic.deleted_at.is_(None),
                Topic.visibility == "public",
                self._board_visible_condition(current_user),
            )
            .group_by(Topic.board_id)
        )
        if current_user is not None:
            statement = statement.where(self._visible_author_condition(current_user))
        rows = await self.session.execute(statement)
        return rows.all()

    async def _board_memberships_query(
        self,
        board_ids: list[str],
        current_user: User | None,
    ) -> list[BoardMember]:
        """Return membership rows for the current user across supplied boards.

        Key parameters are `board_ids` and `current_user`; anonymous users
        return an empty list. Return value is a list of matching memberships.
        Side effect: performs one read query when a user is present.
        """
        if current_user is None:
            return []
        result = await self.session.scalars(
            select(BoardMember).where(
                BoardMember.board_id.in_(board_ids),
                BoardMember.user_id == current_user.id,
            )
        )
        return list(result)

    async def board_memberships_for_user(
        self,
        board_ids: Iterable[str],
        current_user: User | None,
    ) -> dict[str, BoardMember]:
        if current_user is None:
            return {}
        ids = list(dict.fromkeys(board_ids))
        if not ids:
            return {}
        result = await self.session.scalars(
            select(BoardMember).where(
                BoardMember.board_id.in_(ids),
                BoardMember.user_id == current_user.id,
            )
        )
        return {member.board_id: member for member in result}

    async def get_board_by_slug(
        self,
        slug: str,
        *,
        current_user: User | None = None,
        include_private_for_owner: bool = False,
    ) -> Board:
        board = await self.session.scalar(
            select(Board)
            .options(
                noload(Board.topics),
                noload(Board.owner),
                noload(Board.child_boards),
                selectinload(Board.parent_board).options(
                    noload(Board.topics),
                    noload(Board.owner),
                    noload(Board.child_boards),
                    noload(Board.parent_board),
                ),
            )
            .where(Board.slug == slug)
        )
        if not board or (
            not include_private_for_owner and not await self._can_access_board(board, current_user)
        ):
            raise NotFoundError("board_not_found", "Board not found")
        return board

    async def list_child_boards(
        self,
        parent_board_id: str,
        *,
        current_user: User | None = None,
    ) -> list[Board]:
        result = await self.session.scalars(
            select(Board)
            .options(
                noload(Board.topics),
                noload(Board.owner),
                noload(Board.child_boards),
                selectinload(Board.parent_board).options(
                    noload(Board.topics),
                    noload(Board.owner),
                    noload(Board.child_boards),
                    noload(Board.parent_board),
                ),
            )
            .where(
                Board.parent_board_id == parent_board_id,
                self._board_visible_condition(current_user),
            )
            .order_by(board_display_order_expression(), desc(Board.topic_count), Board.name)
        )
        return list(result)

    async def get_board_settings(
        self,
        slug: str,
        current_user: User,
    ) -> BoardSettingsResponse:
        board = await self.get_board_by_slug(slug, current_user=current_user)
        await self._require_can_manage_board_settings(current_user, board)
        memberships = await self.board_memberships_for_user([board.id], current_user)
        members = await self.list_board_members(board.id)
        from app.schemas.forum import BoardMemberResponse, BoardResponse

        return BoardSettingsResponse(
            board=BoardResponse.from_board(board, memberships.get(board.id)),
            members=[BoardMemberResponse.from_member(member) for member in members],
        )

    async def update_board_settings(
        self,
        slug: str,
        payload: BoardSettingsUpdateRequest,
        current_user: User,
    ) -> Board:
        board = await self.get_board_by_slug(slug, current_user=current_user)
        await self._require_can_manage_board_settings(current_user, board)
        parent_board = await self._resolve_parent_board(
            parent_board_id=payload.parent_board_id,
            parent_board_slug=payload.parent_board_slug,
            current_user=current_user,
        )
        if parent_board and parent_board.id == board.id:
            raise ValidationError("board_parent_invalid", "Board cannot be its own parent")
        if parent_board and await self._would_create_board_parent_cycle(board.id, parent_board.id):
            raise ValidationError("board_parent_cycle", "Board parent would create a cycle")

        required_tags = self._normalized_unique_tags(payload.required_tags)
        allowed_tags = self._normalized_unique_tags(payload.allowed_tags)
        self._validate_board_tag_policy(required_tags, allowed_tags)

        board.parent_board_id = parent_board.id if parent_board else None
        board.required_tags = required_tags
        board.allowed_tags = allowed_tags
        board.post_template = self._clean_optional_text(payload.post_template)
        board.default_notification_level = payload.default_notification_level
        board.default_sort = payload.default_sort
        board.updated_at = utcnow()
        await self.session.commit()
        return await self.get_board_by_slug(board.slug, current_user=current_user)

    async def list_board_members(self, board_id: str) -> list[BoardMember]:
        result = await self.session.scalars(
            select(BoardMember)
            .options(selectinload(BoardMember.user))
            .where(BoardMember.board_id == board_id)
            .order_by(BoardMember.role.desc(), BoardMember.joined_at)
        )
        return list(result)

    async def update_board_member(
        self,
        slug: str,
        username: str,
        payload: BoardMemberUpdateRequest,
        current_user: User,
    ) -> BoardMember:
        board = await self.get_board_by_slug(slug, current_user=current_user)
        await self._require_can_manage_board_settings(current_user, board)
        target_user = await self.get_user_by_username(username)
        if target_user.id == board.owner_id:
            raise ValidationError(
                "board_owner_role_protected",
                "Board owner membership cannot be demoted through member management.",
            )

        member = await self.session.scalar(
            select(BoardMember).where(
                BoardMember.board_id == board.id,
                BoardMember.user_id == target_user.id,
            )
        )
        if member is None:
            member = BoardMember(
                board_id=board.id,
                user_id=target_user.id,
                role=payload.role,
                notification_level=payload.notification_level or board.default_notification_level,
            )
            self.session.add(member)
            board.follower_count += 1
        else:
            if member.role == "owner":
                raise ValidationError(
                    "board_owner_role_protected",
                    "Board owner membership cannot be demoted through member management.",
                )
            member.role = payload.role
            if payload.notification_level is not None:
                member.notification_level = payload.notification_level
        await self.session.commit()
        return await self.session.scalar(
            select(BoardMember)
            .options(selectinload(BoardMember.user))
            .where(BoardMember.id == member.id)
        )

    async def remove_board_member(
        self,
        slug: str,
        username: str,
        current_user: User,
    ) -> None:
        board = await self.get_board_by_slug(slug, current_user=current_user)
        await self._require_can_manage_board_settings(current_user, board)
        target_user = await self.get_user_by_username(username)
        member = await self.session.scalar(
            select(BoardMember).where(
                BoardMember.board_id == board.id,
                BoardMember.user_id == target_user.id,
            )
        )
        if member is None:
            raise NotFoundError("board_member_not_found", "Board member not found")
        if member.role == "owner" or target_user.id == board.owner_id:
            raise ValidationError(
                "board_owner_role_protected",
                "Board owner membership cannot be removed.",
            )
        await self.session.delete(member)
        board.follower_count = max(0, board.follower_count - 1)
        await self.session.commit()

    async def get_user_by_username(self, username: str) -> User:
        user = await self.session.scalar(select(User).where(User.username == username))
        if not user:
            raise NotFoundError("user_not_found", "User not found")
        return user

    def _board_visible_condition(self, current_user: User | None):
        return build_board_visible_condition(current_user)

    def _visible_author_condition(self, current_user: User, author_id_column=Topic.user_id):
        hidden_author_exists = (
            select(UserRelationship.id)
            .where(
                UserRelationship.actor_user_id == current_user.id,
                UserRelationship.target_user_id == author_id_column,
                UserRelationship.relationship_type.in_(("ignore", "block")),
            )
            .exists()
        )
        return not_(hidden_author_exists)

    async def _author_visible_to_user(self, author_id: str, current_user: User | None) -> bool:
        if current_user is None or author_id == current_user.id:
            return True
        hidden_relationship_id = await self.session.scalar(
            select(UserRelationship.id).where(
                UserRelationship.actor_user_id == current_user.id,
                UserRelationship.target_user_id == author_id,
                UserRelationship.relationship_type.in_(("ignore", "block")),
            )
        )
        return hidden_relationship_id is None

    async def _can_access_topic(self, topic: Topic, current_user: User | None) -> bool:
        if topic.visibility == "private_message":
            if current_user is None:
                return False
            return await self._is_private_message_participant(topic.id, current_user.id)
        if not await self._author_visible_to_user(topic.user_id, current_user):
            return False
        return await self._can_access_board(topic.board, current_user)

    async def _is_private_message_participant(self, topic_id: str, user_id: str) -> bool:
        participant_id = await self.session.scalar(
            select(PrivateMessageParticipant.id).where(
                PrivateMessageParticipant.topic_id == topic_id,
                PrivateMessageParticipant.user_id == user_id,
            )
        )
        return participant_id is not None

    async def _can_access_board(self, board: Board, current_user: User | None) -> bool:
        return await user_can_access_board(self.session, board, current_user)

    async def _require_can_manage_board_settings(self, current_user: User, board: Board) -> None:
        if is_admin(current_user) or board.owner_id == current_user.id:
            return
        raise PermissionDeniedError(
            "board_settings_forbidden",
            "Board owner or admin permission required",
        )

    async def _resolve_parent_board(
        self,
        *,
        parent_board_id: str | None,
        parent_board_slug: str | None,
        current_user: User,
    ) -> Board | None:
        if not parent_board_id and not parent_board_slug:
            return None
        statement = select(Board).options(selectinload(Board.parent_board))
        if parent_board_id:
            statement = statement.where(Board.id == parent_board_id)
        else:
            statement = statement.where(Board.slug == parent_board_slug)
        parent = await self.session.scalar(statement)
        if not parent or not await self._can_access_board(parent, current_user):
            raise NotFoundError("board_not_found", "Board not found")
        return parent

    async def _would_create_board_parent_cycle(
        self,
        board_id: str,
        proposed_parent_id: str,
    ) -> bool:
        cursor_id: str | None = proposed_parent_id
        visited: set[str] = set()
        while cursor_id:
            if cursor_id == board_id:
                return True
            if cursor_id in visited:
                return True
            visited.add(cursor_id)
            cursor_id = await self.session.scalar(
                select(Board.parent_board_id).where(Board.id == cursor_id)
            )
        return False

    def _normalized_unique_tags(self, tag_names: Iterable[str]) -> list[str]:
        normalized_names: list[str] = []
        for tag_name in tag_names:
            normalized = normalize_tag_name(tag_name)
            if normalized and normalized not in normalized_names:
                normalized_names.append(normalized)
        return normalized_names

    def _validate_board_tag_policy(
        self,
        required_tags: list[str],
        allowed_tags: list[str],
    ) -> None:
        if not allowed_tags:
            return
        missing_from_allowed = [tag for tag in required_tags if tag not in allowed_tags]
        if missing_from_allowed:
            raise ValidationError(
                "required_tags_not_allowed",
                "Required tags must be included in allowed tags.",
                {"tags": missing_from_allowed},
            )

    def _validate_board_topic_tags(self, board: Board, normalized_tags: list[str]) -> None:
        required_tags = list(board.required_tags or [])
        allowed_tags = list(board.allowed_tags or [])
        missing_tags = [tag for tag in required_tags if tag not in normalized_tags]
        if missing_tags:
            raise ValidationError(
                "required_tags_missing",
                "Topic is missing required board tags.",
                {"required_tags": required_tags, "missing_tags": missing_tags},
            )
        if allowed_tags:
            disallowed_tags = [tag for tag in normalized_tags if tag not in allowed_tags]
            if disallowed_tags:
                raise ValidationError(
                    "tag_not_allowed",
                    "Topic includes tags that are not allowed in this board.",
                    {"allowed_tags": allowed_tags, "disallowed_tags": disallowed_tags},
                )

    def _clean_optional_text(self, value: str | None) -> str | None:
        if value is None:
            return None
        stripped = value.strip()
        return stripped or None

    async def _require_can_moderate_board(self, current_user: User, board_id: str) -> None:
        if not await self._can_moderate_board(current_user, board_id):
            raise PermissionDeniedError(
                "moderation_forbidden",
                "Moderation permission required",
            )

    async def _can_moderate_board(self, current_user: User, board_id: str) -> bool:
        if is_global_moderator(current_user):
            return True
        member = await self.session.scalar(
            select(BoardMember).where(
                BoardMember.board_id == board_id,
                BoardMember.user_id == current_user.id,
                BoardMember.role.in_(BOARD_MODERATOR_ROLES),
            )
        )
        return member is not None
