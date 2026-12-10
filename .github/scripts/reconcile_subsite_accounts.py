"""Private operator runner: inspect or reconcile eligible central accounts without exporting profiles."""
from __future__ import annotations

import argparse
from collections import Counter
import json
import re
import shlex
import subprocess
import uuid

SUBJECT = re.compile(r"[1-9][0-9]{0,18}")
STATUSES = {"present", "missing", "created", "conflict"}
SIGNUP_TARGETS = {"chat", "new_api", "tavern"}
MAX_SUBJECTS = 10000


class ProtocolError(RuntimeError):
    pass


def command(value: str) -> list[str]:
    argv = shlex.split(value)
    if not argv:
        raise argparse.ArgumentTypeError("empty operator command")
    return argv


def run(argv: list[str], payload: dict[str, str] | None = None) -> str:
    # These are trusted host-operator argv, not values from accounts or webpages.
    # Never echo provider diagnostics, which can contain private account details.
    try:
        proc = subprocess.run(
            argv, input=None if payload is None else json.dumps(payload) + "\n",
            stdin=subprocess.DEVNULL if payload is None else None,
            capture_output=True, text=True, timeout=45, check=True,
        )
        return proc.stdout
    except (OSError, UnicodeError, subprocess.SubprocessError):
        raise ProtocolError("operator_command_failed") from None


def inventory(output: str) -> list[str]:
    subjects: list[str] = []
    previous = 0
    for line in output.splitlines():
        row = json.loads(line)
        subject = row.get("subject") if isinstance(row, dict) and set(row) == {"subject"} else None
        if not isinstance(subject, str) or not SUBJECT.fullmatch(subject) or int(subject) <= previous:
            raise ProtocolError("invalid_subject_inventory")
        subjects.append(subject)
        previous = int(subject)
        if len(subjects) > MAX_SUBJECTS:
            raise ProtocolError("inventory_exceeded_review_limit")
    return subjects


def provider_status(output: str, *, apply: bool) -> str:
    response = json.loads(output)
    value = response.get("status") if isinstance(response, dict) and set(response) == {"status"} else None
    valid = {"present", "created", "conflict"} if apply else STATUSES - {"created"}
    if not isinstance(value, str) or value not in valid:
        raise ProtocolError("unexpected_provider_response")
    return value


def reconcile(source, adapters, *, apply=False, only_subject=None, invoke=run, confirm_present=False):
    def is_eligible(subject):
        row = json.loads(invoke([*source, "--subject", subject]))
        if not isinstance(row, dict) or set(row) != {"eligible"} or type(row["eligible"]) is not bool:
            raise ProtocolError("unexpected_eligibility_response")
        return row["eligible"]

    if only_subject is None:
        subjects = inventory(invoke(source))
    elif SUBJECT.fullmatch(only_subject):
        # The future verified-account job can reconcile just its subject; it
        # still has to recheck the main database instead of trusting queue data.
        subjects = [only_subject] if is_eligible(only_subject) else []
    else:
        raise ProtocolError("invalid_single_subject")
    results = {name: Counter() for name in adapters}
    preview: dict[str, dict[str, str]] = {}

    def eligible_profile(subject, with_name):
        row = json.loads(invoke([*source, "--subject", subject, "--profile", *(["--include-name"] if with_name else [])]))
        if isinstance(row, dict) and set(row) == {"eligible"} and row["eligible"] is False:
            return None
        if (not isinstance(row, dict) or set(row) != ({"eligible", "subject", "username", "email"} | ({"display_name"} if with_name else set()))
                or row["eligible"] is not True or row["subject"] != subject
                or not isinstance(row["username"], str) or not row["username"] or len(row["username"]) > 32
                or (row["email"] is not None
                    and (not isinstance(row["email"], str) or not row["email"] or len(row["email"]) > 255))):
            raise ProtocolError("unexpected_private_profile_response")
        if with_name and (not isinstance(row["display_name"], str) or not 1 <= len(row["display_name"]) <= 80):
            raise ProtocolError("unexpected_main_display_name")
        return {k: v for k, v in row.items() if k != "eligible"}

    def adapter_call(name, argv, subject, *, write=False):
        payload = eligible_profile(subject, name == "new_api" and confirm_present) if name in {"new_api", "chat"} else {"subject": subject}
        if payload is None:
            return "skipped_ineligible"
        output = invoke([*argv, "--apply"] if write else argv, payload)
        return provider_status(output, apply=write)

    # Read every provider before the first write. Missing/incompatible adapters
    # abort the whole preview rather than silently skipping their service.
    for subject in subjects:
        preview[subject] = {name: adapter_call(name, argv, subject) for name, argv in adapters.items()}

    for subject, statuses in preview.items():
        conflict = any(state in {"conflict", "skipped_ineligible"} for state in statuses.values())
        for name, status in statuses.items():
            if apply and (status == "missing" or (confirm_present and status == "present")):
                if conflict:
                    status = "skipped_conflict"
                else:
                    if is_eligible(subject):
                        try:
                            status = adapter_call(name, adapters[name], subject, write=True)
                        except (ProtocolError, ValueError):
                            # A provider may have committed before a timeout. Do not
                            # retry an uncertain write; a fresh preview resolves it.
                            status = "write_unconfirmed"
                        conflict = status in {"conflict", "write_unconfirmed"}
                    else:
                        status = "skipped_ineligible"
            results[name][status] += 1
    return {"mode": "apply" if apply else "preview", "eligible": len(subjects), "targets": results}


def signup_receipt(source, adapters, subject, invoke):
    """只消费注册队列；普通补号没有赠额参数。各站独立失败并只重试未确认的写入。"""
    if set(adapters) != SIGNUP_TARGETS:
        raise ProtocolError("signup_adapters_incomplete")
    receipt = {}
    for name, argv in adapters.items():
        if name == "new_api":
            argv = [*argv, "--signup-credit"]
        try:
            # 钱包在写后缓存失效失败时仍需确认；已使用的同一赠券不会再增加余额。
            report = reconcile(source, {name: argv}, apply=True, only_subject=subject, invoke=invoke,
                               confirm_present=name == "new_api")
            states = report["targets"][name]
            if report["eligible"] != 1 or states["skipped_ineligible"] or states["conflict"]:
                receipt[name] = "conflict"
            elif states["write_unconfirmed"]:
                receipt[name] = "retry"
            else:
                receipt[name] = "confirmed"
        except (ProtocolError, ValueError, KeyError):
            receipt[name] = "retry"
    return receipt


def receipt_outcome(receipt):
    outcomes = receipt.values()
    return "retry" if "retry" in outcomes else "conflict" if "conflict" in outcomes else "success"


def signup_outcome(source, adapters, subject, invoke):
    return receipt_outcome(signup_receipt(source, adapters, subject, invoke))


def supports_signup_receipts(queue, invoke):
    """An older queue rejects the read-only command; keep its original finish protocol."""
    try:
        capability = json.loads(invoke([*queue, "capabilities"]))
    except (ProtocolError, ValueError):
        return False
    return isinstance(capability, dict) and capability.get("signup_receipts_v1") is True


def drain(queue, source, adapters, *, invoke=run, max_jobs=20):
    owner = "account-projection-" + uuid.uuid4().hex
    totals = Counter()
    accepts_receipts = None
    for _ in range(max_jobs):
        job = json.loads(invoke([*queue, "claim", "--owner", owner]))
        if job == {"job": None}:
            break
        new_signup = isinstance(job, dict) and job.get("signup_v1") is True
        expected = {"job", "subject", "signup_v1"} if new_signup else {"job", "subject"}
        if (not isinstance(job, dict) or set(job) != expected
                or any(not isinstance(job[k], str) or not SUBJECT.fullmatch(job[k]) for k in ("job", "subject"))):
            raise ProtocolError("unexpected_queue_response")
        receipt = None
        try:
            if new_signup:
                if accepts_receipts is None:
                    accepts_receipts = supports_signup_receipts(queue, invoke)
                receipt = signup_receipt(source, adapters, job["subject"], invoke)
                outcome = receipt_outcome(receipt)
            else:
                previous = {k: v for k, v in adapters.items() if k != "chat"}
                results = reconcile(source, previous, apply=True, only_subject=job["subject"], invoke=invoke)
                states = {state for counts in results["targets"].values() for state in counts}
                outcome = (
                    "retry" if "write_unconfirmed" in states else
                    "conflict" if "conflict" in states else "success"
                )
        except (ProtocolError, ValueError):
            outcome = "retry"
        finish = [
            *queue, "finish", "--owner", owner, "--job", job["job"], "--outcome", outcome,
        ]
        if accepts_receipts and receipt is not None:
            finish.extend(("--signup-receipt", json.dumps(receipt, sort_keys=True, separators=(",", ":"))))
        done = json.loads(invoke(finish))
        if not isinstance(done, dict) or set(done) != {"finished"} or done["finished"] is not True:
            raise ProtocolError("queue_finish_unconfirmed")
        totals[outcome] += 1
    return {"mode": "queued", "jobs": totals}


def main() -> None:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--source", type=command, required=True)
    parser.add_argument("--new-api", type=command, required=True)
    parser.add_argument("--chat", type=command, help="Private Open WebUI account adapter")
    parser.add_argument("--tavern", type=command, required=True)
    parser.add_argument("--apply", action="store_true", help="Create missing mappings after preflight")
    parser.add_argument("--only-subject", help="Reconcile only this exact eligible main subject")
    parser.add_argument("--drain", type=command, help="Run the exact registration queue adapter instead of bulk reconciliation")
    args = parser.parse_args()
    if args.drain and (not args.apply or args.only_subject):
        parser.error("--drain requires --apply and cannot be used with --only-subject")
    try:
        adapters = {"new_api": args.new_api, "tavern": args.tavern}
        if args.chat:
            adapters["chat"] = args.chat
        if args.drain:
            result = drain(args.drain, args.source, adapters)
        else:
            result = reconcile(args.source, adapters, apply=args.apply, only_subject=args.only_subject)
    except (ProtocolError, ValueError):
        raise SystemExit("reconciliation stopped; retry read-only preview to determine current state") from None
    print(json.dumps(result, sort_keys=True))
    if result.get("jobs", {}).get("conflict") or result.get("jobs", {}).get("retry") or any(
        counts.get(state)
        for counts in result.get("targets", {}).values()
        for state in ("conflict", "write_unconfirmed")
    ):
        raise SystemExit(2)


if __name__ == "__main__":
    main()
