from datetime import UTC, datetime
from types import SimpleNamespace
from unittest.mock import AsyncMock, Mock

import pytest
from sqlalchemy.exc import IntegrityError

from app.core.config import Settings
from app.core.exceptions import ConflictError
from app.schemas.auth import LoginRequest, PhoneResetRequest, PhoneSignupRequest, TokenPair
from app.services import auth

PAYLOAD = PhoneSignupRequest(
    phone="13800000000",
    challenge="ab" * 16,
    code="010203",
    username="fixture-user",
    password="fixture-password",
)


@pytest.fixture
def signup(monkeypatch):
    session = AsyncMock()
    session.scalar.return_value = None
    session.add = Mock()

    async def flush():
        row = session.add.call_args.args[0]
        row.id = "101"
        row.created_at = datetime.now(UTC)

    session.flush.side_effect = flush
    challenges = Mock()
    challenges.consume = AsyncMock(return_value=PAYLOAD.phone)
    challenges.identity_digest.return_value = "0" * 64
    event = AsyncMock()
    queue = AsyncMock()
    monkeypatch.setattr(
        auth,
        "SiteSettingService",
        lambda *_: SimpleNamespace(registration_enabled=AsyncMock(return_value=True)),
    )
    monkeypatch.setattr(auth, "IntegrationService", lambda *_: SimpleNamespace(enqueue_event=event))
    monkeypatch.setattr(auth, "BackgroundJobService", lambda *_: SimpleNamespace(enqueue=queue))
    svc = auth.AuthService(session, Settings(account_projection_enabled=True))
    svc._token_pair = AsyncMock(return_value=Mock())
    return svc, session, challenges, event, queue


@pytest.mark.asyncio
async def test_verified_phone_creates_single_unified_subject_without_email(signup):
    svc, session, challenges, event, queue = signup
    result = await svc.register_verified_phone(PAYLOAD, Mock(), challenges)
    row = session.add.call_args.args[0]
    assert result is svc._token_pair.return_value
    assert row.email is None
    assert row.phone_digest == "0" * 64
    assert row.status == "active"
    assert row.hashed_password != PAYLOAD.password
    assert [call.args[0] for call in event.await_args_list] == ["user.created", "user.verified"]
    assert queue.await_args.kwargs["payload"] == {"subject": "101"}
    assert "13800000000" not in str(event.await_args_list + queue.await_args_list)


@pytest.mark.asyncio
async def test_duplicate_phone_cannot_get_session_or_queue(signup):
    svc, session, challenges, event, queue = signup
    session.flush.side_effect = IntegrityError("fixture", {}, Exception())
    with pytest.raises(ConflictError):
        await svc.register_verified_phone(PAYLOAD, Mock(), challenges)
    session.rollback.assert_awaited_once()
    svc._token_pair.assert_not_awaited()
    event.assert_not_awaited()
    queue.assert_not_awaited()


@pytest.mark.asyncio
async def test_phone_password_login_uses_same_digest_and_bypasses_no_2fa(monkeypatch):
    session = AsyncMock()
    account = SimpleNamespace(
        id="101", status="active", hashed_password="hash", two_factor_enabled=False
    )
    session.scalar.side_effect = [None, account, None, account]
    enforce = AsyncMock()
    monkeypatch.setattr(
        auth, "SpamPreventionService", lambda *_: SimpleNamespace(enforce_login=enforce)
    )
    monkeypatch.setattr(
        auth, "verify_password", lambda candidate, _: candidate == "fixture-password"
    )
    service = auth.AuthService(session, Settings(phone_signup_digest_key="x" * 32))
    service._award_daily_login = AsyncMock()
    service._token_pair = AsyncMock(
        return_value=TokenPair.model_construct(
            access_token="fixture-access", refresh_token="fixture-refresh", user=None
        )
    )
    for number in ("13800000000", "+8613800000000"):
        response = await service.login(LoginRequest(account=number, password="fixture-password"))
        assert response.access_token == "fixture-access"
    keys = [call.kwargs["account"] for call in enforce.await_args_list]
    assert keys[0] == keys[1] and "13800000000" not in keys[0]
    assert service._token_pair.await_args.args[0] is account
    account.two_factor_enabled = True
    session.scalar.side_effect = [None, account]
    response = await service.login(
        LoginRequest(account="+8613800000000", password="fixture-password")
    )
    assert response.two_factor_required and response.challenge_token
    assert service._token_pair.await_count == 2


@pytest.mark.asyncio
async def test_phone_reset_changes_password_revokes_old_sessions_and_preserves_2fa(signup):
    service, session, challenges, _event, _queue = signup
    user = SimpleNamespace(
        id="101", status="active", hashed_password="old", two_factor_enabled=True
    )
    session.scalar.return_value = user
    service._consume_open_security_tokens = AsyncMock()
    service._revoke_sessions = AsyncMock()
    await service.reset_password_by_phone(
        PhoneResetRequest(
            phone=PAYLOAD.phone,
            challenge=PAYLOAD.challenge,
            code=PAYLOAD.code,
            new_password="new-fixture-password",
        ),
        challenges,
    )
    assert auth.verify_password("new-fixture-password", user.hashed_password)
    assert user.two_factor_enabled is True
    service._revoke_sessions.assert_awaited_once_with("101")
    service._consume_open_security_tokens.assert_awaited_once_with(
        "101", auth.PASSWORD_RESET_PURPOSE
    )
    session.commit.assert_awaited_once()
    service._token_pair.assert_not_awaited()

@pytest.mark.asyncio
async def test_only_new_verified_signup_gets_bundle_marker(signup):
    svc, _, challenges, _, queue = signup
    svc.settings.unified_signup_starts_at = datetime(2020, 1, 1, tzinfo=UTC)
    await svc.register_verified_phone(PAYLOAD, None, challenges)
    assert queue.await_args.kwargs["payload"] == {"subject": "101", "signup_v1": True}


def test_signup_cutoff_keeps_older_pending_accounts_out():
    start = datetime(2026, 12, 9, tzinfo=UTC)
    cfg = Settings(account_projection_enabled=True, unified_signup_starts_at=start)
    assert cfg.includes_new_signup(start)
    assert not cfg.includes_new_signup(datetime(2026, 12, 8, 23, 59, 59))
