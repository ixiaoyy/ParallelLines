"""Plan a Desk release from its verified live revision, not from the latest push diff."""

import re
import subprocess
import sys

REVISION = re.compile(r"[0-9a-f]{40}")
DESK_INPUTS = ("apps/desk/", ".dockerignore")


def git(*args):
    return subprocess.run(["git", *args], capture_output=True, timeout=45, check=True).stdout


def needs_deploy(target, live, automatic):
    if not REVISION.fullmatch(target):
        raise ValueError("invalid target revision")
    git("merge-base", "--is-ancestor", target, "refs/remotes/origin/main")
    if not automatic:
        return True
    if live == "disabled":
        return False
    pending = live.startswith("pending:")
    if pending:
        _, live, running = live.split(":")
        if running != "none":
            if not REVISION.fullmatch(running):
                raise ValueError("invalid interrupted Desk revision")
            git("merge-base", "--is-ancestor", running, target)
    if not REVISION.fullmatch(live):
        raise ValueError("invalid live Desk revision")
    git("merge-base", "--is-ancestor", live, target)
    return pending or bool(git("diff", "--name-only", live, target, "--", *DESK_INPUTS))


if __name__ == "__main__":
    target, live, automatic = sys.argv[1:]
    if automatic not in {"true", "false"}:
        raise SystemExit("invalid automatic mode")
    try:
        needed = needs_deploy(target, live, automatic == "true")
    except (ValueError, subprocess.CalledProcessError, subprocess.TimeoutExpired, OSError):
        raise SystemExit("Desk release scope could not be verified") from None
    print(f"needed={str(needed).lower()}")
