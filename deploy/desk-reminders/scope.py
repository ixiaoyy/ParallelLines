"""提醒部署入口只接管限定的调度接线，不会夹带其他平台发布。"""

import re
import subprocess
import sys

CONTROL = "deploy/desk-reminders/handoff_reminders.py"
WIRING = {
    ".github/workflows/ci.yml", "apps/api/Dockerfile", ".github/ops-domains.json",
    ".github/scripts/deploy_artifacts.py", ".github/scripts/frontend_images.py",
    ".github/scripts/release_preflight.py", ".github/scripts/select_compose_files.sh",
    "apps/api/app/db/reminder_owner.py", "apps/api/app/services/reminder_contract.py",
    "apps/api/app/services/workspace_email.py", "apps/api/app/services/background_jobs.py",
    "apps/api/app/workers/background_jobs.py", "apps/api/app/workers/worker_state.py",
}


def mode(changes, initial):
    """首装必须成套。后续仅专属代码独立换版；普通共享输入仍走原有发布。"""
    control = {p for p in changes if p.startswith("deploy/desk-reminders/")
               or p == ".github/workflows/reminders.yml"}
    service = {p for p in changes if p.startswith("apps/api/desk_reminders/")
               or p == "apps/api/Dockerfile.reminders"}
    if not initial:
        if changes and (changes == control or CONTROL in control and service | control == changes):
            return "handoff"
        return "service" if service and service | control == changes else "platform"
    if (not {CONTROL, "apps/api/app/workers/background_jobs.py", "apps/api/Dockerfile.reminders"}
            <= changes or changes - service - control - WIRING):
        raise ValueError("incomplete_or_mixed_reminder_handoff")
    return "handoff"


if __name__ == "__main__":
    before, after = sys.argv[1:]
    if not (before == "HEAD" or re.fullmatch("[a-f0-9]{40}", before)) or not re.fullmatch("[a-f0-9]{40}", after):
        raise SystemExit("invalid_reminder_revision")
    files = subprocess.check_output(
        ["git", "diff", "--name-only", "-z", "--no-renames", before, after, "--"],
        timeout=25,
    ).decode("utf-8", errors="surrogateescape").split(chr(0))
    initial = subprocess.run(["git", "cat-file", "-e", before + ":" + CONTROL],
                             stderr=subprocess.DEVNULL, timeout=10).returncode != 0
    print(mode(set(files[:-1]), initial))
