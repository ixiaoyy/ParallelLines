"""私信沿用原用户路径与主题权限，账户资料不随圈子发布。"""

from typing import Annotated

from fastapi import APIRouter, Query

from app.api.v1.dependencies import CurrentUserDep, SessionDep
from app.schemas.common import ApiResponse
from app.schemas.users import PrivateMessageCreateRequest, PrivateMessageTopicResponse
from app.services.social import SocialService

router = APIRouter(prefix="/users", tags=["users"])


@router.get("/messages", response_model=ApiResponse[list[PrivateMessageTopicResponse]])
async def list_private_messages(
    session: SessionDep,
    current_user: CurrentUserDep,
    limit: Annotated[int, Query(ge=1, le=100)] = 30,
) -> ApiResponse[list[PrivateMessageTopicResponse]]:
    messages = await SocialService(session).list_private_messages(current_user, limit=limit)
    return ApiResponse(data=messages)


@router.post("/messages", response_model=ApiResponse[PrivateMessageTopicResponse], status_code=201)
async def create_private_message(
    payload: PrivateMessageCreateRequest,
    session: SessionDep,
    current_user: CurrentUserDep,
) -> ApiResponse[PrivateMessageTopicResponse]:
    message = await SocialService(session).create_private_message(payload, current_user)
    from app.api.v1.topics import invalidate_topic_write_response_caches

    invalidate_topic_write_response_caches()
    return ApiResponse(data=message)
