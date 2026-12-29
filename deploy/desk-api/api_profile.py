"""工作台独立进程的固定配方：不接受主站身份凭据、上传卷或其他 API 的账号。"""

import re

from frontend_images import DESK_API as IMAGE

PROJECT = "parallellines-desk-api"
SERVICE = "desk-api"
UID = 10002
USER = "10002:10002"
RUNTIME = "/run/parallellines-desk-api"
HEADER = "x-desk-api-revision"
ERROR_PREFIX = "desk_api_release_failed:"
CMD = ["uvicorn", "desk_api.runtime:create_desk_app", "--factory", "--workers", "1",
       "--uds", RUNTIME + "/api.sock", "--no-proxy-headers", "--no-access-log"]
PASSWORD = r"(?:[A-Za-z0-9._~-]|%[a-fA-F0-9]{2})+"


def validate(values, require):
    """只接受两个独立账号、设备有效期及云待办开关；不接收邮件、模型和账号签名密钥。"""
    require(set(values) == {"DESK_DATABASE_URL", "DESK_REDIS_URL", "WORKSPACE_TODO_CLOUD_ENABLED",
                            "REFRESH_TOKEN_DAYS"}, "unexpected_desk_configuration")
    require(re.fullmatch(
        r"mysql\+asyncmy://pl_desk:" + PASSWORD + r"@db(?::3306)?/parallellines(?:\?charset=utf8mb4)?",
        values["DESK_DATABASE_URL"],
    ), "unexpected_database")
    require(re.fullmatch(r"redis://pl_desk:" + PASSWORD + r"@redis(?::6379)?/0",
                         values["DESK_REDIS_URL"]), "unexpected_cache")
    require(values["WORKSPACE_TODO_CLOUD_ENABLED"] in ("true", "false")
            and re.fullmatch("[1-9][0-9]*", values["REFRESH_TOKEN_DAYS"]), "unexpected_desk_policy")


def injected(sha):
    """只注入已核准的本服务版本。"""
    return {"DESK_API_REVISION": sha}


def check_operation(get_json, sha, require):
    """实际验证私有接口的匿名拒绝，不访问用户数据，不触发热榜刷新或设备测试。"""
    result = get_json("/api/v1/workspace/config", sha, expected_status=401)
    require(result["error"]["code"] == "unified_login_required", "desk_auth_contract_changed")
