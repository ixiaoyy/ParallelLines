"""签发分享之后的投稿、管理员审批及撤回规则；使用调用时的主站权限。"""

from typing import Literal

from app.core.exceptions import ConflictError, NotFoundError, PermissionDeniedError
from app.core.permissions import is_admin
from app.models.user import User
from app.schemas.workspace_mini_share import Publication, ShareAction


def next_publication(
    actor: User,
    *,
    author_id: str,
    current: Publication,
    revoked: bool,
    action: ShareAction,
) -> Publication | Literal["revoke"]:
    """只允许作者提交和撤回；审核须由另一位当前管理员完成，状态不允许逆转。"""
    owner = author_id == actor.id
    if action in {"approve", "reject"}:
        if not is_admin(actor) or owner:
            raise PermissionDeniedError("mini_review_forbidden", "需要由其他管理员审核。")
    elif not owner:
        # 不通过管理接口告知非作者某个链接是否仍存在。
        raise NotFoundError()
    if revoked:
        raise NotFoundError()
    if action == "revoke":
        return "revoke"
    if action == "submit" and current == "unlisted":
        return "pending"
    if action in {"approve", "reject"} and current == "pending":
        return "approved" if action == "approve" else "rejected"
    raise ConflictError("mini_share_changed", "分享状态已变化，请重新读取。")
