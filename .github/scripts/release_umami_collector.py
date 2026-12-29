#!/usr/bin/env python3
"""仅操作已安装的 PingX 统计适配器；不读取私有报表配置或重启服务。"""

import argparse
import base64
import os
from pathlib import Path
import re
import stat
import subprocess
import tempfile


HOST = "stats.pingxingxian.space"
ASSET = Path("/opt/parallellines/nginx/sites.d/assets/pingx.js")
PRIVATE = Path("/data/services/pingx-umami/private")
LOCK = PRIVATE / "collector.lock"
MARKER = b"__PINGX_UMAMI_WEBSITE_ID__"
WEBSITE = re.compile(
    rb"\bconst website = '([0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12})';", re.I
)
MAX_BYTES = 32 * 1024


def read_script(path):
    """只接受有界的真实脚本文件；拒绝链接及随发布改变的站点身份。"""
    if path.resolve(strict=True) != path or not path.is_file():
        raise ValueError("invalid collector script path")
    with path.open("rb") as stream:
        payload = stream.read(MAX_BYTES + 1)
    if not 0 < len(payload) <= MAX_BYTES or len(WEBSITE.findall(payload)) != 1:
        raise ValueError("invalid collector script")
    return payload


def render(template, current):
    """复用当前静态脚本里已公开的 Website ID；不访问报表密钥。"""
    ids = WEBSITE.findall(current)
    if len(ids) != 1 or template.count(MARKER) != 1 or len(template) > MAX_BYTES:
        raise ValueError("unexpected collector or template identity")
    return template.replace(MARKER, ids[0].lower())


def origin_asset():
    """绕过边缘缓存，仅用源站浏览器入口进行有界的内容和 MIME 核对。"""
    curl = subprocess.run(
        [
            "curl", "--fail", "--silent", "--show-error", "--noproxy", "*",
            "--connect-timeout", "4", "--max-time", "12", "--resolve", f"{HOST}:443:127.0.0.1",
            "-H", "Accept-Encoding: identity", "-H", "Cache-Control: no-cache",
            "--write-out", "\n%{http_code} %{content_type}", f"https://{HOST}/pingx.js",
        ],
        capture_output=True, timeout=15, check=True,
    )
    body, _, response = curl.stdout.rpartition(b"\n")
    if response.split(b";")[0] not in {b"200 application/javascript", b"200 text/javascript"}:
        raise ValueError("unexpected collector origin status or MIME")
    return body


def switch(path, before, after, read_origin):
    """同目录原子切换，拒绝前像漂移；新版本源站验证失败时恢复原内容。"""
    if read_script(path) != before or read_origin() != before:
        raise RuntimeError("collector file and live origin are not the expected preimage")
    if before == after:
        return False
    mode = path.stat()

    def replace(expected, payload):
        fd, name = tempfile.mkstemp(dir=path.parent, prefix=".pingx-release-")
        staged = Path(name)
        try:
            with os.fdopen(fd, "wb") as stream:
                stream.write(payload)
                stream.flush()
                os.fchown(stream.fileno(), mode.st_uid, mode.st_gid)
                os.fchmod(stream.fileno(), stat.S_IMODE(mode.st_mode))
                os.fsync(stream.fileno())
            if read_script(path) != expected:
                raise RuntimeError("collector was changed by another process")
            os.replace(staged, path)
        finally:
            staged.unlink(missing_ok=True)

    replace(before, after)
    try:
        if read_origin() != after:
            raise RuntimeError("collector origin did not activate the new bytes")
    except (RuntimeError, ValueError, subprocess.SubprocessError):
        replace(after, before)
        if read_origin() != before:
            raise RuntimeError("collector rollback did not pass origin verification") from None
        raise RuntimeError("new collector failed origin verification; prior script restored") from None
    return True


def release(args, template):
    """上报操作和回退号，不输出 Website ID、环境文件或脚本正文。"""
    import fcntl

    if not re.fullmatch(r"[0-9]{1,20}-[0-9]{1,8}", args.release):
        raise ValueError("expected a GitHub run ID and attempt")
    if PRIVATE.resolve(strict=True) != PRIVATE or not PRIVATE.is_dir():
        raise ValueError("private collector backup parent is not available")
    record = PRIVATE / f"collector-{args.release}"
    with os.fdopen(os.open(LOCK, os.O_RDWR | os.O_CREAT | os.O_NOFOLLOW, 0o600), "r+b") as lease:
        fcntl.flock(lease, fcntl.LOCK_EX | fcntl.LOCK_NB)
        current = read_script(ASSET)
        if args.operation == "publish":
            desired = render(template, current)
            if current != desired:
                record.mkdir(mode=0o700)
                for file, data in (("before.js", current), ("after.js", desired)):
                    with (record / file).open("xb") as stream:
                        stream.write(data)
        else:
            if current != read_script(record / "after.js"):
                raise ValueError("rollback no longer matches the live release")
            desired = read_script(record / "before.js")
        changed = switch(ASSET, current, desired, origin_asset)
    recovery = args.release if changed or args.operation == "rollback" else "unchanged"
    print(f"collector operation={args.operation} changed={str(changed).lower()} recovery={recovery}")


def main(encoded):
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("operation", choices=("publish", "rollback"))
    parser.add_argument("release")
    release(parser.parse_args(), base64.b64decode(encoded, validate=True))
