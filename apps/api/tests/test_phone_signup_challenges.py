import asyncio
from unittest.mock import AsyncMock

import pytest
from redis.exceptions import ConnectionError

from app.core.exceptions import RateLimitError, ValidationError
from app.services.aliyun_phone_verification import SmsUnavailable
from app.services.phone_signup_challenges import PhoneSignupChallenges

fakeredis = pytest.importorskip("fakeredis.aioredis")
IP = "192.0.2.10"


@pytest.mark.asyncio
async def test_budget_reserved_before_send_and_code_is_bound_and_single_use():
    async with fakeredis.FakeRedis() as redis:
        provider = AsyncMock()
        provider.verify.return_value = True
        service = PhoneSignupChallenges(redis, provider, b"x" * 32, 1)
        ticket = await service.send("+8613800000000", IP)
        with pytest.raises(RateLimitError):
            await service.send("13900000000", "192.0.2.11")
        with pytest.raises(ValidationError):
            await service.consume("13900000000", ticket, "000123")
        provider.send.assert_awaited_once()
        provider.verify.assert_not_awaited()

        results = await asyncio.gather(
            service.consume("13800000000", ticket, "000123"),
            service.consume("13800000000", ticket, "000123"),
            return_exceptions=True,
        )
        assert results.count("13800000000") == 1
        assert sum(isinstance(result, ValidationError) for result in results) == 1


@pytest.mark.asyncio
async def test_attempt_cap_and_resend_cooldown():
    async with fakeredis.FakeRedis() as redis:
        provider = AsyncMock()
        provider.verify.return_value = False
        service = PhoneSignupChallenges(redis, provider, b"x" * 32, 20)
        ticket = await service.send("13800000000", IP)
        with pytest.raises(RateLimitError):
            await service.send("+8613800000000", "192.0.2.11")
        for _ in range(6):
            with pytest.raises(ValidationError):
                await service.consume("13800000000", ticket, "000123")
        assert provider.verify.await_count == 5


@pytest.mark.asyncio
async def test_redis_unavailable_never_sends_sms():
    redis = AsyncMock()
    redis.eval.side_effect = ConnectionError("fixture outage")
    provider = AsyncMock()
    service = PhoneSignupChallenges(redis, provider, b"x" * 32, 20)
    with pytest.raises(SmsUnavailable):
        await service.send("13800000000", IP)
    provider.send.assert_not_awaited()


@pytest.mark.asyncio
async def test_purpose_isolated_and_unbound_does_not_send():
    async with fakeredis.FakeRedis() as redis:
        provider = AsyncMock()
        provider.verify.return_value = True
        signup = PhoneSignupChallenges(redis, provider, b"x" * 32, 20)
        reset = PhoneSignupChallenges(redis, provider, b"x" * 32, 20, purpose="reset")
        ticket = await signup.send("13800000000", IP)
        dummy = await reset.send("13900000000", IP, deliver=False)
        with pytest.raises(ValidationError):
            await reset.consume("13800000000", ticket, "000123")
        with pytest.raises(ValidationError):
            await reset.consume("13900000000", dummy, "000123")
        provider.verify.assert_not_awaited()
        provider.send.assert_awaited_once()
        assert await signup.consume("13800000000", ticket, "000123") == "13800000000"
