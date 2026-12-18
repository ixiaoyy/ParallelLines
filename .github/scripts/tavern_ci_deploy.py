#!/usr/bin/env python3
"""CI 受控发布 Tavern Element 静态叠加层与 Synapse 邀请模块（含备份、健康核验与自动回退）。"""

import argparse
import hashlib
import json
import os
from pathlib import Path
import shutil
import subprocess
import sys
import tarfile
import tempfile
import time


ROOT = Path("/data/services/parallellines-entertainment")
ELEMENT_CONTAINER = "parallellines-entertainment-element-1"
SYNAPSE_CONTAINER = "parallellines-entertainment-synapse-1"
SYNAPSE_MODULE = ROOT / "data/synapse/tavern_invites.py"
ROLLBACK_DIR = ROOT / "runtime/ci-tavern-rollback"


def sha256_bytes(data: bytes) -> str:
    return hashlib.sha256(data).hexdigest()


def run(args, *, input_bytes=None, timeout=180, check=True):
    return subprocess.run(
        [str(a) for a in args],
        input=input_bytes,
        capture_output=True,
        timeout=timeout,
        check=check,
    )


def curl_origin(host: str, path: str, *, method: str = "GET", headers=()):
    cmd = [
        "curl", "-sS", "--noproxy", "*",
        "--connect-timeout", "4", "--max-time", "15",
        "--resolve", f"{host}:443:127.0.0.1",
        "-H", "Accept-Encoding: identity",
        "-H", "Cache-Control: no-cache",
        "-X", method,
        "-w", "\n%{http_code}",
    ]
    for h in headers:
        cmd += ["-H", h]
    cmd.append(f"https://{host}{path}")
    proc = run(cmd, timeout=20, check=False)
    if proc.returncode != 0:
        return 0, b""
    body, _, code = proc.stdout.rpartition(b"\n")
    return int(code.decode("ascii", "ignore") or "0"), body


def atomic_switch_element_index(index_bytes: bytes) -> None:
    expected = sha256_bytes(index_bytes)
    script = r"""
set -eu
expected=$1
tmp=$(mktemp /app/.tavern-index.XXXXXXXX)
trap 'rm -f "$tmp"' EXIT
cat > "$tmp"
chmod 644 "$tmp"
seen=$(sha256sum "$tmp" | awk '{print $1}')
[ "$seen" = "$expected" ]
mv -f "$tmp" /app/index.html
trap - EXIT
"""
    run(["docker", "exec", "-i", "--user", "0:0", ELEMENT_CONTAINER, "sh", "-c", script, "switch-index", expected],
        input_bytes=index_bytes, timeout=30)


def deploy_element(tarball: Path) -> dict:
    inspect = run(["docker", "inspect", "--format", "{{.State.Running}}", ELEMENT_CONTAINER], timeout=15)
    if inspect.stdout.decode().strip() != "true":
        raise RuntimeError("element_container_not_running")

    previous_index = run(["docker", "exec", ELEMENT_CONTAINER, "cat", "/app/index.html"], timeout=20).stdout
    if not (0 < len(previous_index) < 131072):
        raise RuntimeError("unexpected_previous_element_index")

    ROLLBACK_DIR.mkdir(parents=True, exist_ok=True)
    os.chmod(ROLLBACK_DIR, 0o700)
    backup_path = ROLLBACK_DIR / "index.before.html"
    backup_path.write_bytes(previous_index)
    os.chmod(backup_path, 0o600)

    with tempfile.TemporaryDirectory(prefix="tavern-element-extract-") as tmp:
        stage = Path(tmp)
        with tarfile.open(tarball, "r:gz") as archive:
            archive.extractall(stage, filter="data")

        new_index_path = stage / "index.html"
        if not new_index_path.is_file():
            raise RuntimeError("missing_index_html_in_archive")
        new_index = new_index_path.read_bytes()
        new_index_path.unlink()

        # 先复制所有非 index.html 资源，保留旧版本哈希文件以免在线标签页 404。
        for entry in sorted(stage.iterdir()):
            run(["docker", "cp", str(entry), f"{ELEMENT_CONTAINER}:/app/"], timeout=180)

        atomic_switch_element_index(new_index)
        code, live_body = curl_origin("tavern.pingxingxian.space", "/")
        if code != 200 or sha256_bytes(live_body) != sha256_bytes(new_index):
            atomic_switch_element_index(previous_index)
            raise RuntimeError(f"element_origin_verify_failed_http_{code}")

    return {
        "deployed": True,
        "before_sha256": sha256_bytes(previous_index),
        "after_sha256": sha256_bytes(new_index),
        "restarted": False,
    }


def write_synapse_module(content: bytes) -> None:
    tmp = SYNAPSE_MODULE.parent / f".tavern_invites.{os.getpid()}.tmp"
    try:
        tmp.write_bytes(content)
        os.chmod(tmp, 0o644)
        os.chown(tmp, 0, 0)
        os.replace(tmp, SYNAPSE_MODULE)
    finally:
        tmp.unlink(missing_ok=True)


def wait_synapse_ready() -> None:
    deadline = time.time() + 65
    while time.time() < deadline:
        code, _ = curl_origin("matrix.pingxingxian.space", "/_matrix/client/versions")
        if code == 200:
            r_code, _ = curl_origin(
                "matrix.pingxingxian.space",
                "/_synapse/client/tavern-invites/v1/redeem",
                method="POST",
                headers=("Origin: https://tavern.pingxingxian.space", "Content-Type: application/json"),
            )
            if r_code in (400, 401, 403):
                return
        time.sleep(2)
    raise RuntimeError("synapse_health_timeout")


def deploy_synapse_invites(module_file: Path) -> dict:
    new_bytes = module_file.read_bytes()
    if not SYNAPSE_MODULE.is_file():
        raise RuntimeError("existing_synapse_invite_module_missing")
    old_bytes = SYNAPSE_MODULE.read_bytes()
    if old_bytes == new_bytes:
        return {"deployed": False, "unchanged": True, "sha256": sha256_bytes(old_bytes)}

    ROLLBACK_DIR.mkdir(parents=True, exist_ok=True)
    os.chmod(ROLLBACK_DIR, 0o700)
    backup_path = ROLLBACK_DIR / "tavern_invites.before.py"
    backup_path.write_bytes(old_bytes)
    os.chmod(backup_path, 0o600)

    write_synapse_module(new_bytes)
    try:
        run([
            "docker", "exec", "--user", "991:991", SYNAPSE_CONTAINER,
            "python", "-B", "-c",
            'from data.tavern_invites import TavernInvites; assert TavernInvites.__name__ == "TavernInvites"',
        ], timeout=35)
        run(["docker", "restart", SYNAPSE_CONTAINER], timeout=90)
        wait_synapse_ready()
    except Exception:
        write_synapse_module(old_bytes)
        run(["docker", "restart", SYNAPSE_CONTAINER], timeout=90, check=False)
        raise

    return {
        "deployed": True,
        "before_sha256": sha256_bytes(old_bytes),
        "after_sha256": sha256_bytes(new_bytes),
        "restarted": True,
    }


def main() -> int:
    parser = argparse.ArgumentParser()
    parser.add_argument("--element-tar", type=Path, default=None)
    parser.add_argument("--synapse-invites", type=Path, default=None)
    args = parser.parse_args()
    if os.geteuid() != 0:
        raise RuntimeError("root_required")
    result = {}
    if args.element_tar is not None:
        result["element"] = deploy_element(args.element_tar)
    if args.synapse_invites is not None:
        result["synapse_invites"] = deploy_synapse_invites(args.synapse_invites)
    print(json.dumps(result, sort_keys=True))
    return 0


if __name__ == "__main__":
    try:
        raise SystemExit(main())
    except Exception as exc:
        print(json.dumps({"error": str(exc)}, sort_keys=True), file=sys.stderr)
        raise SystemExit(1)
