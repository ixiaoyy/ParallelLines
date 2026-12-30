"""由模型网关发布和恢复工作流装配，只检查本机网关，不使用主站进程。"""

import contextlib
import hashlib
import http.client
import json
import re
import sqlite3
from decimal import Decimal


@contextlib.contextmanager
def gateway_image_locks():
    """只切换网关镜像，不写网关路由或证书；保留网关旧运维和真实账号投影的同一组排他锁。"""
    import fcntl
    import os
    import stat

    with contextlib.ExitStack() as stack:
        for path in ("/data/deployment/.newapi-tavern-reply-rollout.lock",
                     "/data/deployment/parallellines-flux-pkce11/newapi/private/operation.lock",
                     "/run/parallellines-account-projection.lock"):
            fd = os.open(path, os.O_RDONLY | os.O_NOFOLLOW | os.O_NONBLOCK)
            stack.callback(os.close, fd)
            if not stat.S_ISREG(os.fstat(fd).st_mode):
                raise RuntimeError("invalid_gateway_lock")
            fcntl.flock(fd, fcntl.LOCK_EX | fcntl.LOCK_NB)
        yield


def gateway_policy_status():
    """沿用已部署的本机服务端口；只读取非计费模型清单，拒绝重定向和错误的默认模型。"""
    conn = http.client.HTTPConnection("127.0.0.1", 13000, timeout=5)
    try:
        conn.request("GET", "/workspace-ai/v1/policy")
        response = conn.getresponse()
        if response.status != 200:
            return response.status
        body = response.read(4097)
        if len(body) > 4096:
            raise RuntimeError("gateway_policy_size_changed")
        data = json.loads(body)
        models = data["models"]
        if (not isinstance(models, list) or not 1 <= len(models) <= 32
                or not all(isinstance(m, str) and re.fullmatch(r"[a-zA-Z0-9][a-zA-Z0-9._/-]{0,79}", m) for m in models)
                or len(set(models)) != len(models) or data["default_model"] not in models):
            raise RuntimeError("gateway_policy_invalid")
        return response.status
    finally:
        conn.close()


def require_wallet_idle():
    """沿用原网关的只读在途金额保护。只判断是否尚有预留，不读取用户额度或会话。"""
    if DB.resolve(strict=True) != DB or not DB.is_file():
        raise RuntimeError("invalid_gateway_db")
    with contextlib.closing(sqlite3.connect(DB.as_uri() + "?mode=ro", uri=True, timeout=4)) as db:
        db.execute("PRAGMA query_only=ON")
        if db.execute(
            "SELECT EXISTS(SELECT 1 FROM tavern_flux_invocations WHERE state='wallet_reserved') "
            "OR EXISTS(SELECT 1 FROM tavern_flux_grants WHERE quota_reserved<>0)"
        ).fetchone() != (0,):
            raise RuntimeError("wallet_not_drained")


def billing_terms():
    """保留启用模型的计费政策、倍率和额度换算，用十进制值逐项对照，禁止静默改变单价。"""
    conn = http.client.HTTPConnection("127.0.0.1", 13000, timeout=5)
    try:
        conn.request("GET", "/api/pricing")
        response = conn.getresponse()
        if response.status != 200:
            raise RuntimeError("pricing_unavailable")
        raw = response.read(4 * 1024**2 + 1)
        if len(raw) > 4 * 1024**2:
            raise RuntimeError("pricing_response_too_large")
        value = json.loads(raw, parse_float=Decimal)
        if value.get("success") is not True:
            raise RuntimeError("pricing_unavailable")
        terms = {}
        for row in value["data"]:
            name = row["model_name"]
            policy = row.get("standard_pricing")
            standard = row.get("standard_pricing_state") == "enabled"
            if name in terms or (standard and (not isinstance(policy, dict)
                    or not {"policy_version", "currency", "unit", "input", "output"} <= policy.keys())):
                raise RuntimeError("ambiguous_pricing")
            terms[name] = {k: row.get(k) for k in (
                "standard_pricing_state", "standard_pricing", "quota_type", "model_price", "model_ratio",
                "completion_ratio", "cache_ratio",
            )}
            terms[name]["enable_groups"] = sorted(row.get("enable_groups") or [])
        if not terms:
            raise RuntimeError("pricing_missing")
        return terms
    finally:
        conn.close()


def verify_terms(previous, *, allow_new=False):
    """正常升级允许添加已审批的新模型；回退不能让在用模型、额度换算或单价消失。"""
    current = billing_terms()
    if (not allow_new and current.keys() != previous.keys()) or any(
        current.get(name) != terms for name, terms in previous.items()
    ):
        raise RuntimeError("gateway_pricing_changed")


def original_projection(directory, record):
    """早期 VERSION 对齐只保留了 previous.json；只能按它绑定的原镜像和完整链追溯投影。"""
    saved = directory / "dispatch.after"
    if saved.exists():
        return saved
    if not re.fullmatch(r"newapi-version-[0-9]+-[0-9]+", directory.name):
        raise RuntimeError("missing_projection")
    meta = directory / "previous.json"
    if meta.resolve(strict=True) != meta or meta.stat().st_uid or meta.stat().st_mode & 0o022:
        raise RuntimeError("invalid_version_record")
    previous = json.loads(meta.read_bytes())
    old_chain = previous["files"]
    overlay = Path(old_chain[-1])
    if (record["target"] != previous["receipt"]["image"]
            or record["files"] != old_chain[:-1] + [str(directory / "version.yaml"), str(directory / "image.yaml")]
            or overlay.parent.parent != Path("/data/deployment") or overlay.name != "image.yaml"
            or overlay.resolve(strict=True) != overlay or overlay.read_bytes() != (directory / "image.yaml").read_bytes()):
        raise RuntimeError("unexpected_version_preimage")
    return overlay.parent / "dispatch.after"


def gateway_guard(directory, record, content):
    """只容许个人聊天独立更换自己的精确镜像约束；其他字节仍与已签收的网关前像一致。"""
    if DISPATCH.resolve(strict=True) != DISPATCH or DISPATCH.stat().st_uid or DISPATCH.stat().st_mode & 0o022:
        return False
    if hashlib.sha256(content).hexdigest() == record["dispatch"]:
        return True
    saved = original_projection(directory, record)
    if saved.resolve(strict=True) != saved or saved.stat().st_uid or saved.stat().st_mode & 0o022:
        return False
    original = saved.read_bytes()
    if hashlib.sha256(original).hexdigest() != record["dispatch"]:
        return False
    chat = re.compile(
        rb"(?m)^  assert docker\('inspect','-f','\{\{\.Image\}\}',name\)=='sha256:[a-f0-9]{64}'$"
    )
    return (len(chat.findall(original)) == len(chat.findall(content)) == 1
            and chat.sub(b"CHAT_IMAGE", original) == chat.sub(b"CHAT_IMAGE", content))
