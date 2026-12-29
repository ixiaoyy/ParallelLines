"""圈子候选只携带单一提交的私有服务镜像，不包含部署账号或可执行的主机操作器。"""

import os
import re
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[2] / ".github/scripts"))

from deploy_artifacts import checksum, revision, write_json
from frontend_images import COMMUNITY_API, archive_identity

COMMAND = [
    "uvicorn", "community_api.runtime:create_community_app", "--factory", "--workers", "1",
    "--uds", "/run/parallellines-community-api/api.sock", "--no-proxy-headers", "--no-access-log",
]


def check_config(config):
    """核实启动合同，禁止混入其他入口、宿主端口、卷或业务环境。"""
    keys = [entry.partition("=")[0] for entry in config.get("Env", [])]
    base = {"PATH", "LANG", "GPG_KEY", "PYTHON_VERSION", "PYTHON_SHA256",
            "PYTHONDONTWRITEBYTECODE", "PYTHONUNBUFFERED"}
    if (
        config.get("User") != "10003:10003" or config.get("Cmd") != COMMAND
        or config.get("Entrypoint") or config.get("ExposedPorts") or config.get("Healthcheck")
        or config.get("Volumes") or not set(keys) <= base or len(keys) != len(set(keys))
    ):
        raise ValueError("community_candidate_config")


def seal(folder: Path, sha: str, run: str, attempt: str):
    """核对原始归档与版本身份，记录构建尝试；交付时仍须独立核对来源与摘要。"""
    revision(sha)
    if not all(re.fullmatch("[1-9][0-9]*", item) for item in (run, attempt)):
        raise ValueError("community_candidate_run")
    archive = folder / "community-api.tar.gz"
    identity = archive_identity(archive, sha, COMMUNITY_API, check_config=check_config)
    receipt = {
        "service": COMMUNITY_API, "revision": sha, "run_id": run, "attempt": attempt,
        "archive_sha256": checksum(archive), "identity": identity,
    }
    write_json(folder / "community-api.json", receipt)
    print("community_archive_sha256=" + receipt["archive_sha256"])


if __name__ == "__main__":
    seal(Path(sys.argv[1]), os.environ["GITHUB_SHA"],
         os.environ["GITHUB_RUN_ID"], os.environ["GITHUB_RUN_ATTEMPT"])
