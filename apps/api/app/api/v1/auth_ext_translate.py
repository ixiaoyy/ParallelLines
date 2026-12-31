"""浏览器扩展 AI 翻译授权路由：PKCE 审批、换取短期令牌、安全续期与撤销。"""

from fastapi import APIRouter, Request, Response
from fastapi.exceptions import RequestValidationError
from fastapi.responses import JSONResponse
from fastapi.routing import APIRoute
from pydantic import BaseModel, ConfigDict

from app.api.v1.dependencies import SessionDep, SettingsDep, TokenDep
from app.core.exceptions import AppError
from app.schemas.common import ApiResponse
from app.services.ext_translate_auth import (
    approve_extension_auth,
    exchange_extension_code,
    is_allowed_extension_redirect,
    renew_extension_token,
    revoke_extension_grant,
)


class ExtAuthRoute(APIRoute):
    def get_route_handler(self):
        handler = super().get_route_handler()

        async def protected(request: Request) -> Response:
            try:
                response = await handler(request)
            except RequestValidationError:
                response = JSONResponse(
                    status_code=400,
                    content={
                        "error": {
                            "code": "invalid_ext_auth_request",
                            "message": "登录请求无效。",
                            "details": {},
                        }
                    },
                )
            except AppError as error:
                response = JSONResponse(
                    status_code=error.status_code,
                    content={
                        "error": {
                            "code": error.code,
                            "message": error.message,
                            "details": error.details,
                        }
                    },
                )
            response.headers["Cache-Control"] = "no-store"
            response.headers["Referrer-Policy"] = "no-referrer"
            return response

        return protected


router = APIRouter(
    prefix="/auth/extension-translate", tags=["auth"], route_class=ExtAuthRoute
)


class ExtApproveRequest(BaseModel):
    model_config = ConfigDict(extra="forbid")
    client_id: str
    redirect_uri: str
    code_challenge: str
    code_challenge_method: str
    state: str
    expected_sub: str


class ExtApproveResponse(BaseModel):
    code: str
    redirect_url: str


class ExtExchangeRequest(BaseModel):
    model_config = ConfigDict(extra="forbid")
    client_id: str
    code: str
    code_verifier: str
    redirect_uri: str


class ExtTokenResponse(BaseModel):
    access_token: str
    expires_at: int
    grant_id: str
    sub: str
    display_name: str
    default_model: str


class ExtGrantRequest(BaseModel):
    model_config = ConfigDict(extra="forbid")
    grant_id: str


@router.get("/check", response_model=ApiResponse[dict[str, bool]])
async def check_redirect(
    client_id: str,
    redirect_uri: str,
    settings: SettingsDep,
) -> ApiResponse[dict[str, bool]]:
    """供主站授权页在渲染和取消跳转前核验扩展回调地址是否已登记。"""
    return ApiResponse(
        data={"valid": is_allowed_extension_redirect(client_id, redirect_uri, settings)}
    )


@router.post("/approve", response_model=ApiResponse[ExtApproveResponse])
async def approve(
    payload: ExtApproveRequest,
    session: SessionDep,
    settings: SettingsDep,
    token: TokenDep,
) -> ApiResponse[ExtApproveResponse]:
    """由主站已登录用户明确批准。核对展示账号后返回一次性审批码和已登记的回调地址。"""
    result = await approve_extension_auth(
        session,
        settings,
        token,
        client_id=payload.client_id,
        redirect_uri=payload.redirect_uri,
        code_challenge=payload.code_challenge,
        code_challenge_method=payload.code_challenge_method,
        state=payload.state,
        expected_sub=payload.expected_sub,
    )
    return ApiResponse(data=ExtApproveResponse(**result))


@router.post("/exchange", response_model=ApiResponse[ExtTokenResponse])
async def exchange(
    payload: ExtExchangeRequest,
    session: SessionDep,
    settings: SettingsDep,
) -> ApiResponse[ExtTokenResponse]:
    """用一次性审批码和本次 PKCE 校验串换取仅供翻译使用的短期授权。"""
    result = await exchange_extension_code(
        session,
        settings,
        client_id=payload.client_id,
        code=payload.code,
        code_verifier=payload.code_verifier,
        redirect_uri=payload.redirect_uri,
    )
    return ApiResponse(data=ExtTokenResponse(**result))


@router.post("/renew", response_model=ApiResponse[ExtTokenResponse])
async def renew(
    payload: ExtGrantRequest,
    session: SessionDep,
    settings: SettingsDep,
    token: TokenDep,
) -> ApiResponse[ExtTokenResponse]:
    """复核原主站会话与授权，续期不切换消费账号。"""
    result = await renew_extension_token(session, settings, token, payload.grant_id)
    return ApiResponse(data=ExtTokenResponse(**result))


@router.post("/revoke", response_model=ApiResponse[dict[str, bool]])
async def revoke(
    payload: ExtGrantRequest,
    session: SessionDep,
    settings: SettingsDep,
    token: TokenDep,
) -> ApiResponse[dict[str, bool]]:
    """仅撤销当前扩展授权，不注销主站或其他设备。"""
    await revoke_extension_grant(session, settings, token, payload.grant_id)
    return ApiResponse(data={"revoked": True})
