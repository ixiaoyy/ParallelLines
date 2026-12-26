"""真实工作台邮箱校验配合内存账本替身，无新表、真实上游或 SMTP。"""

from datetime import UTC, datetime

import pytest
from sqlalchemy import select

from app.core.exceptions import AppError
from app.models.email import UserEmailPreference
from app.models.user import EmailVerificationCode, User
from app.services.email import EmailService
from app.services.research_delivery import ResearchMailNotice, run_research_check, run_research_mail
from app.services.research_release_source import ResearchRelease, UnreadRelease
from app.services.todo_channels import send_mail

pytest_plugins = ["tests.test_workspace_todos"]

NOW = datetime(2026, 12, 25, 6, tzinfo=UTC)
RELEASE = ResearchRelease(
    42, "v2.3", NOW, "https://github.com/open-sample/tool/releases/tag/v2.3"
)


class LedgerFixture:
    """只模拟将来由订阅表兑现的领取条件；不以此证明数据库锁已接通。"""

    def __init__(self, session, *, owner="1"):
        self.session = session
        self.notice = ResearchMailNotice(owner, "open-sample/tool", RELEASE)
        self.current = True
        self.has_budget = True
        self.check = "queued"
        self.mail = "queued"
        self.observation = None
        self.trace = []

    async def claim_check(self, event_id, at):
        assert event_id == "103" and at == NOW
        self.trace.append("claim_check")
        await self.session.scalar(select(User.id).where(User.id == self.notice.owner_id))
        if not self.current or self.check != "queued":
            return None
        if not self.has_budget:
            self.check = "quota_exhausted"
            return None
        self.check = "reading"
        return self.notice.repository

    async def complete_check(self, event_id, value, at):
        assert event_id == "103" and at == NOW
        self.trace.append("complete_check")
        if not self.current:
            self.check = "obsolete"
            return False
        assert self.check == "reading"
        self.observation = value
        self.check = "recorded"
        return True

    async def claim_mail(self, event_id, at):
        assert event_id == "103" and at == NOW
        self.trace.append("claim_mail")
        if not self.current or self.mail != "queued":
            return None
        self.mail = "sending"
        return self.notice

    async def complete_mail(self, event_id, state, at):
        assert event_id == "103" and at == NOW and self.mail == "sending"
        self.trace.append("complete_mail:" + state)
        self.mail = state


def clock():
    return NOW


def watch_commit(desk, ledger, monkeypatch):
    original = desk.session.commit

    async def commit():
        await original()
        ledger.trace.append("commit:" + ledger.check + ":" + ledger.mail)

    monkeypatch.setattr(desk.session, "commit", commit)


def setup_smtp(desk):
    desk.settings.email_delivery_mode = "smtp"
    desk.settings.smtp_host = "smtp.invalid"
    desk.settings.public_site_url = "https://desk.fixture.invalid"


def verify_address(desk, uid="1"):
    desk.db.add(EmailVerificationCode(
        id=uid, user_id=uid, email=f"user-{uid}@example.com",
        code_hash="fixture", sent_at=NOW, consumed_at=NOW, expires_at=desk.due,
    ))
    desk.db.commit()


@pytest.mark.parametrize("late", [False, True])
async def test_read_requires_committed_claim_and_rechecks_snapshot(desk, monkeypatch, late):
    ledger = LedgerFixture(desk.session)
    watch_commit(desk, ledger, monkeypatch)

    async def read(repository):
        assert repository == "open-sample/tool"
        assert not desk.db.in_transaction()
        assert ledger.trace[-1] == "commit:reading:queued"
        ledger.trace.append("external_read")
        if late:
            ledger.current = False
        return UnreadRelease("rate_limited")

    outcome = await run_research_check(desk.session, ledger, "103", clock=clock, read=read)
    assert outcome == ("obsolete" if late else "recorded")
    assert ledger.observation == (None if late else UnreadRelease("rate_limited"))
    assert ledger.trace[:4] == [
        "claim_check", "commit:reading:queued", "external_read", "complete_check",
    ]
    repeated = await run_research_check(desk.session, ledger, "103", clock=clock, read=read)
    assert repeated == "not_claimed"
    assert ledger.trace.count("external_read") == 1


async def test_quota_or_uncommitted_claim_never_runs_external_read(desk, monkeypatch):
    ledger = LedgerFixture(desk.session)
    ledger.has_budget = False

    async def forbid(_repository):
        pytest.fail("a check without a durable permit must not read")

    result = await run_research_check(desk.session, ledger, "103", clock=clock, read=forbid)
    assert result == "not_claimed"
    assert ledger.check == "quota_exhausted"
    ledger.check = "queued"
    ledger.has_budget = True

    async def fail_commit():
        raise RuntimeError("test commit unavailable")

    monkeypatch.setattr(desk.session, "commit", fail_commit)
    with pytest.raises(RuntimeError, match="test commit unavailable"):
        await run_research_check(desk.session, ledger, "103", clock=clock, read=forbid)


@pytest.mark.parametrize("mode", ["unverified_owner", "bounced", "all_day_quiet", "stale"])
async def test_no_send_when_owner_mail_check_or_subscription_gate_fails(desk, monkeypatch, mode):
    setup_smtp(desk)
    verify_address(desk, "2")
    if mode != "unverified_owner":
        verify_address(desk)
    if mode == "bounced":
        desk.db.add(UserEmailPreference(id="1", user_id="1", delivery_status="bounced"))
    if mode == "all_day_quiet":
        desk.db.add(UserEmailPreference(
            id="1", user_id="1", quiet_hours_start=8, quiet_hours_end=8
        ))
    desk.db.commit()
    ledger = LedgerFixture(desk.session)
    ledger.current = mode != "stale"

    async def forbidden(*_args, **_kwargs):
        pytest.fail("a blocked notification must not reach SMTP")

    monkeypatch.setattr(EmailService, "_send_via_smtp", forbidden)
    result = await run_research_mail(desk.session, desk.settings, ledger, "103", clock=clock)
    assert result == ("not_claimed" if mode == "stale" else "skipped")
    assert ledger.mail == ("queued" if mode == "stale" else "skipped")


@pytest.mark.parametrize("interrupted", [False, True])
async def test_verified_mail_after_commit_and_only_one_attempt(desk, monkeypatch, interrupted):
    setup_smtp(desk)
    verify_address(desk)
    ledger = LedgerFixture(desk.session)
    watch_commit(desk, ledger, monkeypatch)
    attempts = []

    async def smtp(_service, *, to_email, subject, body):
        assert not desk.db.in_transaction()
        assert ledger.trace[-1] == "commit:queued:sending"
        assert to_email == "user-1@example.com"
        assert subject == "平行线 · 私人订阅有更新"
        assert "open-sample/tool" in body and "v2.3" in body
        assert "https://desk.fixture.invalid/desk/" in body
        assert "github.com" not in body and "user-1@example.com" not in body
        attempts.append(to_email)
        if interrupted:
            raise AppError("fixture_smtp_uncertain", "SMTP lost test confirmation", status_code=503)

    monkeypatch.setattr(EmailService, "_send_via_smtp", smtp)
    expected = "unknown" if interrupted else "accepted"
    result = await run_research_mail(desk.session, desk.settings, ledger, "103", clock=clock)
    assert result == expected == ledger.mail
    repeated = await run_research_mail(desk.session, desk.settings, ledger, "103", clock=clock)
    assert repeated == "not_claimed"
    assert attempts == ["user-1@example.com"]


async def test_lost_receipt_after_smtp_never_reopens_the_attempt(desk, monkeypatch):
    setup_smtp(desk)
    verify_address(desk)
    ledger = LedgerFixture(desk.session)
    watch_commit(desk, ledger, monkeypatch)
    attempts = []

    async def smtp(_service, **_fields):
        assert ledger.trace[-1] == "commit:queued:sending"
        attempts.append("submitted")

    async def lost_result(_id, _state, _at):
        raise RuntimeError("fixture receipt write interrupted")

    monkeypatch.setattr(EmailService, "_send_via_smtp", smtp)
    monkeypatch.setattr(ledger, "complete_mail", lost_result)
    with pytest.raises(RuntimeError, match="receipt write interrupted"):
        await run_research_mail(desk.session, desk.settings, ledger, "103", clock=clock)
    assert ledger.mail == "sending"
    repeated = await run_research_mail(desk.session, desk.settings, ledger, "103", clock=clock)
    assert repeated == "not_claimed"
    assert attempts == ["submitted"]


async def test_workspace_todo_mail_keeps_exact_payload_and_unknown_status(desk, monkeypatch):
    setup_smtp(desk)

    async def smtp(_service, *, to_email, subject, body):
        assert to_email == "user-1@example.com"
        assert subject == "平行线 · 待办提醒"
        assert body == "09:00 · 私人会议\n\n查看待办：https://desk.fixture.invalid/desk/"
        raise TimeoutError("fixture SMTP timeout")

    monkeypatch.setattr(EmailService, "_send_via_smtp", smtp)
    assert await send_mail(desk.settings, "user-1@example.com", "私人会议", "09:00") == {
        "status": "unknown", "reason": "smtp_interrupted"
    }
