"""首次分配六个独立名额。只在获准完成平台切换后执行；日常发布不运行此入口。"""

import argparse
import json
import os
from pathlib import Path
import stat
import sys

HERE = Path(__file__).resolve().parent
sys.path[:0] = [str(HERE), str(HERE.parents[1] / ".github/scripts")]

from deploy_artifacts import read_release_state, revision, running_release_containers
from release import ROUTES, persist, private, require
from release_preflight import ROOT, candidate_image, run, verify_pool


def approve(expected: str):
    """核对真实主 API 的镜像、只读挂载和该代连接上限；不得二次分配空间名额。"""
    import fcntl

    require(os.geteuid() == 0 and sys.flags.isolated and Path.cwd() == ROOT, "unexpected_host")
    os.umask(0o077)
    require(ROUTES.resolve(strict=True) == ROUTES and ROUTES.stat().st_uid == 0
            and stat.S_IMODE(ROUTES.stat().st_mode) == 0o700, "invalid_root")
    fd = os.open(ROUTES, os.O_DIRECTORY | os.O_RDONLY | os.O_NOFOLLOW)
    try:
        fcntl.flock(fd, fcntl.LOCK_EX | fcntl.LOCK_NB)
        path = ROUTES / "capacity.json"
        require(not os.path.lexists(path) and not list(ROUTES.glob("*.active"))
                and private(ROUTES / "enabled") == b"v1\n", "slot_not_empty")
        record = read_release_state(ROOT)["backend"]
        require(record and record.get("role_versions", {}).get("api", record["revision"]) == expected,
                "wrong_platform")
        cid = record["containers"]["api"]
        image = candidate_image(expected)
        require(running_release_containers()["api"] == cid, "platform_drift")
        row, = json.loads(run("docker", "inspect", "--type", "container", cid))
        require(row["Id"] == cid and row["Image"] == image["Id"] and row["State"]["Health"]["Status"] == "healthy"
                and "PROJECT_ROUTES=v1" in row["Config"]["Env"] and "COMMUNITY_TRANSPORT=socket" not in row["Config"]["Env"]
                and any(m["Destination"] == "/run/parallellines-projects" and not m["RW"]
                        and m["Source"] == str(ROUTES) for m in row["Mounts"]), "routing_not_ready")
        require(not run("docker", "ps", "-q", "--filter", "label=com.docker.compose.service=community-api"),
                "legacy_space_in_use")
        limit = verify_pool("api", cid)
        require(running_release_containers()["api"] == cid, "platform_changed")
        persist(path, json.dumps(dict(version=expected, api=limit, projects=6, reserve=4)).encode())
        return limit
    finally:
        os.close(fd)


if __name__ == "__main__":
    parser = argparse.ArgumentParser()
    parser.add_argument("--expected", type=revision, required=True)
    try:
        approve(parser.parse_args().expected)
        print("project_capacity_verified=6")
    except Exception as exc:
        raise SystemExit("project_admission_failed:" + type(exc).__name__) from None
