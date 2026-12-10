"""Registration queue contract on an isolated SQLite database, with no network or site data."""

import pytest
from sqlalchemy import Integer, MetaData, create_engine
from sqlalchemy.orm import Session

from app import account_projection_queue as queue
from app.core.config import Settings
from app.db.base import utcnow
from app.models.background_job import BackgroundJob, BackgroundJobLog
from app.services.auth import AuthService
from tests.test_unified_auth import MemoryAsyncSession


class QueueSession(MemoryAsyncSession):
    async def __aenter__(self):
        return self

    async def __aexit__(self, *_exc):
        self.sync.close()


@pytest.mark.asyncio
async def test_exact_signup_claim_completion_and_private_retry(monkeypatch):
    engine = create_engine("sqlite:///:memory:")

    def sessions():
        return QueueSession(Session(engine, expire_on_commit=False))

    monkeypatch.setattr(queue, "AsyncSessionLocal", sessions)
    now = utcnow().replace(microsecond=0)
    monkeypatch.setattr(queue, "utcnow", lambda: now)
    config = Settings(_env_file=None, account_projection_enabled=True)
    monkeypatch.setattr(queue, "get_settings", lambda: config)
    owner = "account-projection-" + "1" * 32
    try:
        # SQLite 只有原生 INTEGER 主键会自增；只调整隔离夹具的 DDL，不改生产模型。
        metadata = MetaData()
        for model in (BackgroundJob, BackgroundJobLog):
            table = model.__table__.to_metadata(metadata)
            table.c.id.type = Integer()
        metadata.create_all(engine)
        async with sessions() as db:
            for job_id, subject, marker in (("1", "19", True), ("2", "20", False)):
                db.add(
                    BackgroundJob(
                        id=job_id,
                        queue=queue.QUEUE,
                        task_name=queue.TASK,
                        status="dead",
                        attempts=3,
                        max_attempts=3,
                        run_at=utcnow(),
                        idempotency_key=f"account-projection:v1:{subject}",
                        payload={"subject": subject, **({"signup_v1": True} if marker else {})},
                    )
                )
            await db.commit()
            auth = AuthService(db, config)
            assert await auth.signup_readiness("19") == "failed"
            assert await auth.signup_readiness("20") == "unavailable"
            assert await auth.signup_readiness("999") == "unavailable"
        for wrong in (("1", "20"), ("2", "20")):
            with pytest.raises(SystemExit, match="no matching failed signup"):
                await queue.retry_signup(*wrong)
        assert await queue.retry_signup("1", "19") == {"requeued": True}
        claim = await queue.operate("claim", owner, None, None)
        assert claim == {"job": "1", "subject": "19", "signup_v1": True}
        async with sessions() as db:
            assert await AuthService(db, config).signup_readiness("19") == "pending"
        partial = {"chat": "confirmed", "new_api": "confirmed", "tavern": "retry"}
        assert await queue.operate("finish", owner, "1", "retry", partial) == {"finished": True}
        async with sessions() as db:
            assert await AuthService(db, config).signup_readiness("19") == "failed"
            assert (await db.get(BackgroundJob, "1")).result == {
                "status": "retry",
                "targets": partial,
            }
        assert await queue.retry_signup("1", "19") == {"requeued": True}
        assert await queue.operate("claim", owner, None, None) == claim
        complete = {name: "confirmed" for name in partial}
        assert await queue.operate("finish", owner, "1", "success", complete) == {"finished": True}
        async with sessions() as db:
            assert await AuthService(db, config).signup_readiness("19") == "ready"
            final_job = await db.get(BackgroundJob, "1")
            assert final_job.attempts == 5
            assert final_job.result == {"status": "success", "targets": complete}
        with pytest.raises(SystemExit):
            await queue.retry_signup("1", "19")
    finally:
        engine.dispose()


@pytest.mark.parametrize(
    ("receipt", "outcome"),
    [
        ({"chat": "confirmed", "tavern": "confirmed"}, "success"),
        ({"chat": "user@example.invalid", "new_api": "confirmed", "tavern": "retry"}, "retry"),
        ({"chat": "confirmed", "new_api": "confirmed", "tavern": "retry"}, "success"),
    ],
)
def test_signup_receipt_rejects_unapproved_states_and_mismatched_outcomes(receipt, outcome):
    with pytest.raises(ValueError, match="^invalid signup receipt$"):
        queue.validate_signup_receipt(receipt, outcome)
