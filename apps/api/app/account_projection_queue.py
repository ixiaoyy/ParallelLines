"""Private database queue bridge for the host account-projection runner."""

from __future__ import annotations

import argparse
import asyncio
import json
import re
from datetime import timedelta

from sqlalchemy import case, select, update

from app.core.config import get_settings
from app.db.base import utcnow
from app.db.session import AsyncSessionLocal
from app.models.background_job import BackgroundJob
from app.services.background_jobs import BackgroundJobService

QUEUE = "account_projection"
TASK = "project_verified_account"
LEASE = timedelta(minutes=15)
RETRY = timedelta(minutes=5)
ID = re.compile(r"[1-9][0-9]{0,18}")
OWNER = re.compile(r"account-projection-[a-f0-9]{32}")


async def operate(action: str, owner: str, job_id: str | None, outcome: str | None) -> dict:
    if not get_settings().account_projection_enabled:
        raise SystemExit("account projection is disabled")
    now = utcnow().replace(microsecond=0)
    scope = (BackgroundJob.queue == QUEUE, BackgroundJob.task_name == TASK)
    async with AsyncSessionLocal() as session:
        if action == "claim":
            # A killed host runner leaves a fenced lease. Recover only this queue
            # and let idempotent provider checks discover uncertain prior writes.
            retryable = BackgroundJob.attempts < BackgroundJob.max_attempts
            await session.execute(
                update(BackgroundJob)
                .where(
                    *scope, BackgroundJob.status == "running", BackgroundJob.locked_at < now - LEASE
                )
                .values(
                    status=case((retryable, "queued"), else_="dead"),
                    finished_at=case((retryable, None), else_=now),
                    last_error="account_projection_lease_expired",
                    locked_by=None,
                    locked_at=None,
                )
            )
            await session.commit()
            job = await BackgroundJobService(session).acquire_next(
                worker_id=owner, queues=(QUEUE,), now=now
            )
            if job is None:
                return {"job": None}
            subject = (job.payload or {}).get("subject")
            if job.task_name != TASK or not isinstance(subject, str) or not ID.fullmatch(subject):
                raise SystemExit("invalid account projection job")
            claim = {"job": job.id, "subject": subject}
            if job.payload.get("signup_v1") is True:
                claim["signup_v1"] = True
            return claim

        job = await session.scalar(
            select(BackgroundJob)
            .where(
                *scope,
                BackgroundJob.id == job_id,
                BackgroundJob.status == "running",
                BackgroundJob.locked_by == owner,
                BackgroundJob.locked_at >= now - LEASE,
            )
            .with_for_update()
        )
        if job is None:
            raise SystemExit("account projection lease not owned")
        if outcome == "retry" and job.attempts < job.max_attempts:
            job.status = "queued"
            job.run_at = now + RETRY
            job.last_error = "account_projection_unconfirmed"
        else:
            job.status = "succeeded" if outcome == "success" else "dead"
            job.finished_at = now
            job.last_error = None if outcome == "success" else f"account_projection_{outcome}"
        job.result = {"status": outcome}
        job.locked_by = None
        job.locked_at = None
        await session.commit()
        return {"finished": True}


async def retry_signup(job_id: str, subject: str) -> dict:
    """人工解决故障后只重试一个原始新注册任务；不修改主体、赠额资格或累计尝试数。"""
    if not get_settings().account_projection_enabled:
        raise SystemExit("account projection is disabled")
    async with AsyncSessionLocal() as session:
        job = await session.scalar(
            select(BackgroundJob)
            .where(
                BackgroundJob.id == job_id,
                BackgroundJob.queue == QUEUE,
                BackgroundJob.task_name == TASK,
                BackgroundJob.status == "dead",
                BackgroundJob.idempotency_key == f"account-projection:v1:{subject}",
            )
            .with_for_update()
        )
        if (
            job is None
            or job.payload.get("signup_v1") is not True
            or job.payload.get("subject") != subject
        ):
            raise SystemExit("no matching failed signup")
        job.status, job.run_at, job.finished_at = "queued", utcnow(), None
        job.max_attempts = job.attempts + 1
        await session.commit()
        return {"requeued": True}


def main() -> None:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("action", choices=("claim", "finish", "retry"))
    parser.add_argument("--owner")
    parser.add_argument("--subject")
    parser.add_argument("--job")
    parser.add_argument("--outcome", choices=("success", "retry", "conflict"))
    args = parser.parse_args()
    if args.action == "retry":
        if (
            not ID.fullmatch(args.job or "")
            or not ID.fullmatch(args.subject or "")
            or args.owner is not None
            or args.outcome is not None
        ):
            parser.error("retry requires an exact job and subject")
        print(json.dumps(asyncio.run(retry_signup(args.job, args.subject))))
        return
    if args.subject is not None or not OWNER.fullmatch(args.owner or ""):
        parser.error("invalid lease owner")
    if (
        args.action == "finish" and (not args.job or not ID.fullmatch(args.job) or not args.outcome)
    ) or (args.action == "claim" and (args.job is not None or args.outcome is not None)):
        parser.error("invalid account projection action options")
    print(json.dumps(asyncio.run(operate(args.action, args.owner, args.job, args.outcome))))


if __name__ == "__main__":
    main()
