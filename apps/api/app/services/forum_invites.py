"""Board invitation management."""

from __future__ import annotations

from sqlalchemy import desc, select
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy.orm import selectinload

from app.core.exceptions import NotFoundError, PermissionDeniedError, ValidationError
from app.core.permissions import is_admin
from app.db.base import utcnow
from app.models.forum import (
    Board,
    BoardInvitation,
    BoardMember,
)
from app.models.user import User
from app.schemas.forum import (
    BoardInviteCreateRequest,
)
from app.services.badges import BadgeTrustService
from app.services.board_access import (
    is_admin_only_board,
)
from app.services.forum_notifications import ForumNotifications
from app.services.growth import GrowthService


class ForumInvites:
    def __init__(self, session: AsyncSession, *, notifications: ForumNotifications) -> None:
        self.session = session
        self._notifications = notifications

    async def list_my_board_invites(
        self,
        current_user: User,
    ) -> tuple[list[BoardInvitation], list[BoardInvitation], list[Board]]:
        received = list(
            await self.session.scalars(
                select(BoardInvitation)
                .options(
                    selectinload(BoardInvitation.board),
                    selectinload(BoardInvitation.inviter),
                    selectinload(BoardInvitation.invitee),
                )
                .where(
                    BoardInvitation.invitee_id == current_user.id,
                    BoardInvitation.status == "pending",
                )
                .order_by(desc(BoardInvitation.created_at))
            )
        )
        if not is_admin(current_user):
            received = [
                invitation for invitation in received if not is_admin_only_board(invitation.board)
            ]
        owned_boards = list(
            await self.session.scalars(
                select(Board)
                .where(Board.owner_id == current_user.id, Board.visibility != "public")
                .order_by(Board.name)
            )
        )
        board_ids = [board.id for board in owned_boards]
        managed: list[BoardInvitation] = []
        if board_ids:
            managed = list(
                await self.session.scalars(
                    select(BoardInvitation)
                    .options(
                        selectinload(BoardInvitation.board),
                        selectinload(BoardInvitation.inviter),
                        selectinload(BoardInvitation.invitee),
                    )
                    .where(BoardInvitation.board_id.in_(board_ids))
                    .order_by(desc(BoardInvitation.created_at))
                    .limit(100)
                )
            )
        return received, managed, owned_boards

    async def create_board_invite(
        self,
        payload: BoardInviteCreateRequest,
        current_user: User,
    ) -> BoardInvitation:
        board = await self.session.scalar(select(Board).where(Board.id == payload.board_id))
        if not board or board.visibility == "public" or is_admin_only_board(board):
            raise NotFoundError("board_not_found", "Board not found")
        if board.owner_id != current_user.id:
            raise PermissionDeniedError("board_invite_forbidden", "Board owner permission required")

        invitee = await self.session.scalar(select(User).where(User.username == payload.username))
        if not invitee:
            raise NotFoundError("user_not_found", "User not found")
        if invitee.id == current_user.id:
            raise ValidationError("cannot_invite_self", "Cannot invite yourself")

        existing_member = await self.session.scalar(
            select(BoardMember).where(
                BoardMember.board_id == board.id,
                BoardMember.user_id == invitee.id,
            )
        )
        if existing_member:
            raise ValidationError("board_member_exists", "User is already a board member")

        existing_invite = await self.session.scalar(
            select(BoardInvitation)
            .options(
                selectinload(BoardInvitation.board),
                selectinload(BoardInvitation.inviter),
                selectinload(BoardInvitation.invitee),
            )
            .where(
                BoardInvitation.board_id == board.id,
                BoardInvitation.invitee_id == invitee.id,
                BoardInvitation.status == "pending",
            )
        )
        if existing_invite:
            return existing_invite

        invitation = BoardInvitation(
            board_id=board.id,
            inviter_id=current_user.id,
            invitee_id=invitee.id,
            status="pending",
        )
        self.session.add(invitation)
        await self.session.flush()
        await self._notifications._add_notification(
            user_id=invitee.id,
            kind="board_invite",
            topic_id=None,
            post_id=None,
            actor_id=current_user.id,
            data={
                "board_id": board.id,
                "board_slug": board.slug,
                "board_name": board.name,
                "invite_id": invitation.id,
            },
        )
        await self.session.commit()
        return await self._get_board_invitation(invitation.id)

    async def accept_board_invite(self, invite_id: str, current_user: User) -> BoardInvitation:
        invitation = await self._get_board_invitation(invite_id)
        if is_admin_only_board(invitation.board) and not is_admin(current_user):
            raise NotFoundError("board_invite_not_found", "Board invite not found")
        self._require_invitee(invitation, current_user)
        self._require_pending_invite(invitation)

        existing_member = await self.session.scalar(
            select(BoardMember).where(
                BoardMember.board_id == invitation.board_id,
                BoardMember.user_id == current_user.id,
            )
        )
        if not existing_member:
            self.session.add(
                BoardMember(
                    board_id=invitation.board_id,
                    user_id=current_user.id,
                    role="follower",
                    notification_level=invitation.board.default_notification_level,
                )
            )
            invitation.board.follower_count += 1
        invitation.status = "accepted"
        invitation.responded_at = utcnow()
        growth = GrowthService(self.session)
        await growth.award(
            current_user.id,
            "invite_accepted_invitee",
            source_id=invitation.id,
            actor_id=current_user.id,
            note="接受版块邀请奖励",
        )
        badge_service = BadgeTrustService(self.session)
        await badge_service.recompute_trust(
            current_user,
            source_type="invite_accepted",
            source_id=invitation.id,
            actor_id=current_user.id,
            note="接受邀请后重算信任等级",
        )
        if invitation.inviter_id != current_user.id:
            await growth.award(
                invitation.inviter_id,
                "invite_accepted_inviter",
                source_id=invitation.id,
                actor_id=current_user.id,
                note="邀请被接受奖励",
            )
            inviter = await self.session.get(User, invitation.inviter_id)
            if inviter is not None:
                await badge_service.recompute_trust(
                    inviter,
                    source_type="invite_accepted",
                    source_id=invitation.id,
                    actor_id=current_user.id,
                    note="邀请被接受后重算信任等级",
                )
        await self.session.commit()
        return await self._get_board_invitation(invitation.id)

    async def decline_board_invite(self, invite_id: str, current_user: User) -> BoardInvitation:
        invitation = await self._get_board_invitation(invite_id)
        if is_admin_only_board(invitation.board) and not is_admin(current_user):
            raise NotFoundError("board_invite_not_found", "Board invite not found")
        self._require_invitee(invitation, current_user)
        self._require_pending_invite(invitation)
        invitation.status = "declined"
        invitation.responded_at = utcnow()
        await self.session.commit()
        return await self._get_board_invitation(invitation.id)

    async def revoke_board_invite(self, invite_id: str, current_user: User) -> BoardInvitation:
        invitation = await self._get_board_invitation(invite_id)
        if is_admin_only_board(invitation.board) and not is_admin(current_user):
            raise NotFoundError("board_invite_not_found", "Board invite not found")
        if invitation.board.owner_id != current_user.id:
            raise PermissionDeniedError("board_invite_forbidden", "Board owner permission required")
        self._require_pending_invite(invitation)
        invitation.status = "revoked"
        invitation.revoked_by_id = current_user.id
        invitation.responded_at = utcnow()
        await self.session.commit()
        return await self._get_board_invitation(invitation.id)

    async def _get_board_invitation(self, invite_id: str) -> BoardInvitation:
        invitation = await self.session.scalar(
            select(BoardInvitation)
            .options(
                selectinload(BoardInvitation.board),
                selectinload(BoardInvitation.inviter),
                selectinload(BoardInvitation.invitee),
            )
            .where(BoardInvitation.id == invite_id)
        )
        if not invitation:
            raise NotFoundError("board_invite_not_found", "Board invite not found")
        return invitation

    def _require_invitee(self, invitation: BoardInvitation, current_user: User) -> None:
        if invitation.invitee_id != current_user.id:
            raise PermissionDeniedError(
                "board_invite_forbidden",
                "Board invite permission required",
            )

    def _require_pending_invite(self, invitation: BoardInvitation) -> None:
        if invitation.status != "pending":
            raise ValidationError("board_invite_not_pending", "Board invite is not pending")
