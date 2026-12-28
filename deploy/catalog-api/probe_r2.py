"""仅验证一个无用户内容的随机 WebP。固定候选的签发和传输代码只在 API 容器内存使用。"""

import asyncio
from io import BytesIO
import json
import os
import re
import secrets
import signal
import subprocess
from datetime import datetime, timezone
from pathlib import Path
from types import SimpleNamespace
from urllib.parse import urlsplit

# 两版线上镜像的目录模块、存储适配、配置和依赖相同；只允许这两份已审核候选。
BASES = ("8c1e64d658701188ee9670f6869aa21942fd82ac", "56f59629064b22b3a3ee4d4db301b4a3cac6544d")
STAGED = "dbde50c84826d3e628dfa2ac2ba9114dc1c31a1e"


def storage(settings):
    """用固定内存样例分别走投稿和审核签发分支；不登录用户、不调用审核接口。"""
    from fastapi import Request

    from catalog_api.dependencies import SOCKET_PATH
    from catalog_api.r2_access import request_access
    from catalog_api.r2_issuer import issue_headers
    from catalog_api.r2_transport import ScopedR2Storage

    class NewOnly(ScopedR2Storage):
        def _signed_headers(self, method, *args, **kwargs):
            """只给本次探针增加创建条件；已存在时绝不覆盖。"""
            headers = super()._signed_headers(method, *args, **kwargs)
            if method == "PUT":
                headers.update({"if-none-match": "*", "cache-control": "private, no-store"})
            return headers

    def grant(upload):
        """验证当前候选的两套请求域。合成上下文仅用于内存函数，不发送到实际服务。"""
        if upload:
            fields = {"settings": settings, "cover": True}
            headers = issue_headers("submit_catalog_project", fields)
            method, path = "POST", "/api/v1/catalog/submissions"
        else:
            actor = SimpleNamespace(role="admin", status="active")
            fields = {"settings": settings, "current_user": actor}
            headers = issue_headers("get_catalog_submission_cover", fields)
            headers.update({"x-catalog-actor-role": "admin", "x-catalog-actor-status": "active"})
            method, path = "GET", "/api/v1/admin/catalog/submissions/1/cover"
        request = Request({
            "type": "http", "server": (SOCKET_PATH, None), "client": None,
            "method": method, "path": path,
            "headers": [(k.encode(), v.encode()) for k, v in headers.items()],
        })
        return NewOnly(request_access(request).original)

    return grant(True), grant(False)


async def anonymous(url, image):
    """只读本次对象的无认证第一跳；不能将跳转、错误页面或超时当成访问受限。"""
    import httpx

    try:
        async with asyncio.timeout(6), httpx.AsyncClient(
            timeout=httpx.Timeout(5, connect=2), trust_env=False, follow_redirects=False,
        ) as client:
            async with client.stream(
                "GET", url, headers={"Cache-Control": "no-store", "Accept-Encoding": "identity"}
            ) as response:
                if response.status_code in (401, 403, 404):
                    return "denied"
                if response.status_code == 200:
                    body = bytearray()
                    async for block in response.aiter_raw(4096):
                        body.extend(block)
                        if len(body) > 8192:
                            return "unexpected"
                    return "readable" if body == image else "unexpected"
                return "unexpected"
    except (httpx.HTTPError, TimeoutError):
        return "unconfirmed"


def inspect_image(result):
    """只写一次，读回后对照匿名访问；即使 PUT 结果未知也要按唯一内容核实清理。"""
    from PIL import Image

    from app.core.config import get_settings
    from app.core.exceptions import AppError, NotFoundError
    from app.services.uploads import public_storage_url

    settings = get_settings()
    writer, reader = storage(settings)
    key = f"catalog-submissions/{datetime.now(timezone.utc):%Y/%m}/{secrets.token_hex(16)}.webp"
    buffer = BytesIO()
    Image.frombytes("RGB", (8, 8), secrets.token_bytes(192)).save(buffer, "WEBP", lossless=True)
    image = buffer.getvalue()
    urls = {"origin": reader._object_url(key), "img": public_storage_url("https://img.pingxingxian.space", key)}
    if settings.upload_cdn_base_url:
        base = urlsplit(settings.upload_cdn_base_url)
        if (base.scheme != "https" or not re.fullmatch(
                r"[a-z0-9-]+[.](?:pingxingxian[.]space|r2[.]dev)", base.netloc
        ) or base.query or base.fragment or ".." in base.path):
            result["cdn"] = "unverified_host"
        else:
            url = public_storage_url(settings.upload_cdn_base_url, key)
            if url not in urls.values():
                urls["cdn"] = url
            else:
                result["cdn"] = "same"
    # 写前确认临时读令牌能辨认对象缺失，避免写后无法核实清理。
    result["phase"] = "precheck"
    try:
        reader.read(key)
    except NotFoundError:
        pass
    else:
        result["phase"] = "collision"
        return
    result["phase"] = "put"
    result["cleanup"] = "unconfirmed"
    # 仅当清理不能确认时，才将本次随机键随密文交给授权方，禁止抛出原始异常。
    result["key"] = key
    try:
        try:
            writer.write(key, image, "image/webp")
        except AppError as exc:
            code = exc.details.get("status_code")
            if code in (409, 412):
                result.update(phase="collision", cleanup="not_written")
            elif code in (400, 401, 403):
                result.update(phase="put_denied", cleanup="not_written")
            return
        result["phase"] = "read"
        if reader.read(key) != image:
            return
        result["phase"] = "anonymous"
        for name, url in urls.items():
            result[name] = asyncio.run(anonymous(url, image))
        result["phase"] = "checked"
    finally:
        if result["cleanup"] == "unconfirmed":
            # 不把超时等同失败。清理仅允许使用相同对象键，删除前必须逐字匹配本次随机内容。
            try:
                if reader.read(key) == image:
                    writer.delete(key)
                    reader.read(key)
            except NotFoundError:
                result["cleanup"] = "absent"
            except Exception:
                # 仅当清理失败时使用主站存储复核本次对象，不据此宣称临时授权通过。
                from app.services.uploads import S3UploadStorage

                primary = S3UploadStorage(settings)
                try:
                    if primary.read(key) == image:
                        primary.delete(key)
                        primary.read(key)
                except NotFoundError:
                    result["cleanup"] = "primary_absent"
        if result["cleanup"] != "unconfirmed":
            del result["key"]


def inside():
    """输出只有阶段、匿名检查和清理结论；凭据和对象内容不离开容器。"""
    signal.alarm(105)
    result = dict(phase="setup", cleanup="not_written", origin="none", img="none", cdn="none")
    try:
        inspect_image(result)
    except Exception:
        # 失败时保留原阶段和清理结论，驱动异常可能包含请求头，不能转发。
        result["failed"] = True
    print(json.dumps(result))


def docker(*args, program=None):
    """只读容器的运行身份，或将固定脚本经标准输入交给 API 进程环境。"""
    return subprocess.run(["docker", *args], input=program, capture_output=True,
                          encoding="utf8", timeout=115, check=True).stdout.strip()


def host(program):
    """在主站锁内核对旧 API 和未接管的候选，版本变化则拒绝探测。"""
    import fcntl
    import stat

    path = Path("/opt/parallellines-tools/ops/tls.lock")
    with os.fdopen(os.open(path, os.O_RDONLY | os.O_NOFOLLOW | os.O_NONBLOCK), "rb") as lock:
        info = os.fstat(lock.fileno())
        if not stat.S_ISREG(info.st_mode) or info.st_uid or info.st_mode & 0o022:
            raise ValueError
        fcntl.flock(lock, fcntl.LOCK_SH | fcntl.LOCK_NB)
        if not os.path.samestat(info, path.lstat()):
            raise ValueError
        root = Path("/opt/parallellines/.deployment/catalog-api")
        state = json.loads((root / "state.json").read_bytes())
        if (state["current"]["revision"] != STAGED or state["pending"]
                or os.path.lexists(root / "run/active")):
            raise ValueError
        cid = docker("ps", "--no-trunc", "-q", "--filter", "label=com.docker.compose.project=parallellines",
                     "--filter", "label=com.docker.compose.service=api",
                     "--filter", "label=com.docker.compose.oneoff=False", "--filter", "health=healthy")
        if (not re.fullmatch("[0-9a-f]{64}", cid)
                or docker("inspect", "-f", '{{index .Config.Labels "org.opencontainers.image.revision"}}', cid) not in BASES):
            raise ValueError
        raw = docker("exec", "-i", cid, "python", "-B", "-", program=program)
        if len(raw) > 410:
            raise ValueError
        print(json.dumps(json.loads(raw)))


def pack():
    """送入主机的仅限本仓固定候选源码和探针，不从调用者接收对象名、地址或密钥。"""
    # 主站与预置目录交付的四个模块必须相同，直接使用容器内的代码，不向它注入另一个版本。
    modules = ("dependencies", "r2_access", "r2_issuer", "r2_transport")
    inputs = ["apps/api/catalog_api/" + name + ".py" for name in modules]
    for sha in BASES:
        subprocess.run(["git", "diff", "--quiet", STAGED, sha, "--", *inputs], check=True, timeout=12)
        subprocess.run(["git", "diff", "--quiet", sha, "HEAD", "--", *inputs,
                        "apps/api/app/services/uploads.py", "apps/api/app/core/config.py",
                        "apps/api/uv.lock"], check=True, timeout=12)
    code = Path(__file__).read_text(encoding="utf8").split("\nif __name__ ==")[0]
    probe = code + "\ninside()\n"
    print(code + "\nhost(" + repr(probe) + ")")


if __name__ == "__main__":
    pack()
