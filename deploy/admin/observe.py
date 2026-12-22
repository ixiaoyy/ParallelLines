"""由原主机或登录桌面采样，只能交付观测。脚本与 app/operation_{probe,registry}.py 一同发布。"""

import argparse
import json
import re
import subprocess
import sys
from datetime import UTC, datetime
from pathlib import Path

# 固定副本目录，不依赖可变工作区、当前目录或站点密钥。
sys.path.insert(0, str(Path(__file__).resolve().parent))
from app.operation_probe import NO_CONSOLE, actions, desktop, host  # noqa: E402

IMPORT = [
    "docker",
    "exec",
    "-i",
    "parallellines-api-1",
    "python",
    "-B",
    "-m",
    "app.operation_receipts",
    "observe",
]


def deliver(origin: str, target: str | None) -> None:
    """采样成功才写入；内容是限定字段 JSON，绝不拼入命令。写入结果不明时不重放。"""
    stamp = datetime.now(UTC).isoformat()
    items = {"host": host, "desktop": desktop, "actions": actions}[origin]()
    body = json.dumps({"origin": origin, "observed_at": stamp, "items": items}).encode(
        "ascii"
    )
    if not items or len(body) > 65536:
        raise ValueError("invalid_size")
    command = IMPORT
    if target:
        command = [
            "ssh",
            "-T",
            "-o",
            "BatchMode=yes",
            "-o",
            "ConnectTimeout=12",
            "-o",
            "StrictHostKeyChecking=yes",
            "-o",
            "UpdateHostKeys=no",
            "-o",
            "HostKeyAlgorithms=ssh-ed25519",
            target,
            *IMPORT,
        ]
    result = subprocess.run(
        command, input=body, capture_output=True, timeout=48, creationflags=NO_CONSOLE
    )
    if result.returncode or not re.fullmatch(
        rb"observations: [0-9]+", result.stdout.strip()
    ):
        raise RuntimeError("unconfirmed_delivery")
    print(origin, stamp, len(items), result.stdout.decode("ascii").strip(), flush=True)


def main() -> int:
    """桌面与五仓分开交付；任何一组失败都保留非零状态，等待下一正常周期。"""
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("mode", choices=("host", "local"))
    parser.add_argument("--target")
    args = parser.parse_args()
    if (args.mode == "local") != bool(args.target) or (
        args.target
        and not re.fullmatch(r"[a-zA-Z0-9_][a-zA-Z0-9_.@-]{1,127}", args.target)
    ):
        parser.error("invalid deployment target")
    failed = False
    statuses = {}
    for origin in ("host",) if args.mode == "host" else ("desktop", "actions"):
        try:
            deliver(origin, args.target)
            statuses[origin] = "delivered"
        except (
            OSError,
            subprocess.SubprocessError,
            KeyError,
            ValueError,
            RuntimeError,
        ) as exc:
            print(origin, "observation_failed", type(exc).__name__, file=sys.stderr)
            statuses[origin] = type(exc).__name__
            failed = True
    # pythonw 没有终端；仅保留最近一次摘要，不记录地址、原始响应或身份信息。
    if args.mode == "local" and sys.stdout is None:
        path = Path(__file__).with_name("last-run.json")
        path.with_suffix(".tmp").write_text(
            json.dumps({"at": datetime.now(UTC).isoformat(), **statuses}), encoding="utf-8"
        )
        path.with_suffix(".tmp").replace(path)
    return int(failed)


if __name__ == "__main__":
    raise SystemExit(main())
