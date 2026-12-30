"""在现有网页入口锁内完成网关网页切换、二次核验和前像留存，不修改任何服务镜像。"""

import fcntl
import json
import os
from pathlib import Path
import re
import runpy
import sys
import tempfile

WEB_RECORD = Path("/data/deployment/newapi-web-current.json")


def store_web_receipt(active, previous, pending=None):
    """只记两侧已核实提交，不把回执放到可公开下载的静态目录。"""
    with tempfile.TemporaryDirectory(dir=WEB_RECORD.parent) as temp:
        path = Path(temp) / "state"
        with path.open("xb") as stream:
            os.fchmod(stream.fileno(), 0o600)
            stream.write(json.dumps(dict(active=active, previous=previous, pending=pending)).encode())
            stream.flush()
            os.fsync(stream.fileno())
        path.replace(WEB_RECORD)
    fd = os.open(WEB_RECORD.parent, os.O_RDONLY | os.O_DIRECTORY | os.O_NOFOLLOW)
    try:
        os.fsync(fd)
    finally:
        os.close(fd)


def switch_web(target, *, expected=None, archive=None, checksum=None):
    """显式回退按在用版及封存前像确认；历史未登记版本仍需核对原入口与静态清单。"""
    operator = Path("/data/services/parallellines-new-api/ops/release-web.py")
    if (operator.resolve(strict=True) != operator or operator.stat().st_uid or operator.stat().st_mode & 0o022
            or not re.fullmatch("[a-f0-9]{40}", target)):
        raise RuntimeError("invalid_gateway_web_request")
    web = runpy.run_path(str(operator))
    root = web["ROOT"]
    if root.resolve(strict=True) != root or WEB_RECORD.parent.resolve(strict=True) != WEB_RECORD.parent:
        raise RuntimeError("invalid_gateway_web_root")
    with (root / ".publish.lock").open("a") as lock:
        fcntl.flock(lock, fcntl.LOCK_EX | fcntl.LOCK_NB)
        page = (root / "index.html").read_bytes()
        marker, = re.findall(rb"<!--gateway-ui:([a-f0-9]{40})-->", page)
        live = marker.decode()
        current = root / "releases" / live
        if current.resolve(strict=True) != current or page != (current / "index.html").read_bytes():
            raise RuntimeError("web_preimage_changed")
        state = None
        if os.path.lexists(WEB_RECORD):
            if (WEB_RECORD.resolve(strict=True) != WEB_RECORD or WEB_RECORD.stat().st_uid
                    or WEB_RECORD.stat().st_mode & 0o077 or WEB_RECORD.stat().st_size > 1024):
                raise RuntimeError("invalid_gateway_web_receipt")
            state = json.loads(WEB_RECORD.read_bytes())
            if state.get("pending") == live:
                # 上次切换已写入口但未写完成回执。只能按原在用版交还，不能越过它发布下一版。
                if expected != live or target != state["active"]:
                    raise RuntimeError("gateway_web_recovery_required")
            elif state["active"] != live or (expected and state["previous"] and state["previous"] != target):
                raise RuntimeError("gateway_web_receipt_drift")
        if expected and (live != expected or target == live):
            raise RuntimeError("newer_gateway_ui")
        verify_public_image()
        if expected:
            selected = root / "releases" / target
        else:
            # 与已安装的 release-web.py 保持相同的公开资源权限；运维回执仍为 0600。
            old_mask = os.umask(0o022)
            try:
                selected = web["stage"](root, Path(archive), checksum, target)
            finally:
                os.umask(old_mask)
        if live != target:
            store_web_receipt(live, state.get("previous") if state else None, target)
        web["activate"](root, selected)
        try:
            verify_public_image()
            if live != target:
                store_web_receipt(target, live)
        except Exception:
            if live != target:
                web["activate"](root, current)
                store_web_receipt(live, state.get("previous") if state else None)
            raise
        return {"active": target, "previous": live, "restarted": False}


def publish_web():
    """正式发布只消费来源已核验的静态归档，不接受回退参数。"""
    target, archive, checksum = sys.argv[1:]
    if os.geteuid() or not re.fullmatch("[0-9a-f]{64}", checksum):
        raise SystemExit("invalid_web_input")
    try:
        print(json.dumps(switch_web(target, archive=archive, checksum=checksum)))
    except Exception as exc:
        raise SystemExit("web_switch_failed:" + type(exc).__name__) from None
