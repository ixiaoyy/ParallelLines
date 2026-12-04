"""Shared, fail-closed rate limits and single-use signup challenges."""

import hashlib
import hmac
import ipaddress
import secrets
from typing import Protocol

from redis.asyncio import Redis
from redis.exceptions import RedisError

from app.core.exceptions import RateLimitError, ValidationError
from app.services.aliyun_phone_verification import CHALLENGE, CODE, SmsUnavailable, mainland_number

PREFIX = "{phone-signup}:v1:"
LIFETIME = 300
ATTEMPTS = 5
COOLDOWN = 60


def phone_identity_digest(secret: bytes, number: str) -> str:
    normalized = mainland_number(number)
    return hmac.new(secret, f"identity:{normalized}".encode(), hashlib.sha256).hexdigest()


# Reserve all budgets atomically before any billable provider call. Aborted or
# ambiguous sends still count, so worker retries cannot overrun the site's cap.
_RESERVE = """
if redis.call('EXISTS', KEYS[1]) == 1 then return 0 end
for i = 2, 4 do
    local count = tonumber(redis.call('GET', KEYS[i]) or '0')
    if count >= tonumber(ARGV[i]) then return 0 end
end
redis.call('SET', KEYS[1], '1', 'EX', ARGV[1])
for i = 2, 4 do
    if redis.call('INCR', KEYS[i]) == 1 then
        redis.call('EXPIRE', KEYS[i], tonumber(ARGV[i + 3]))
    end
end
return 1
"""

# A challenge is the random Redis key plus a keyed digest of its number. The
# attempt count and challenge share one expiration, including across workers.
_ATTEMPT = """
if redis.call('HGET', KEYS[1], 'phone') ~= ARGV[1] then return 0 end
local attempts = tonumber(redis.call('HGET', KEYS[1], 'attempts') or '0')
if attempts >= tonumber(ARGV[2]) then return 0 end
redis.call('HINCRBY', KEYS[1], 'attempts', 1)
return 1
"""

_CONSUME = """
if redis.call('HGET', KEYS[1], 'phone') ~= ARGV[1] then return 0 end
return redis.call('DEL', KEYS[1])
"""


class Verifier(Protocol):
    async def send(self, number: str, challenge: str) -> None: ...
    async def verify(self, number: str, challenge: str, code: str) -> bool: ...


class PhoneSignupChallenges:
    def __init__(
        self,
        redis: Redis,
        provider: Verifier,
        secret: bytes,
        daily_limit: int,
        *,
        purpose: str = "signup",
    ) -> None:
        if len(secret) < 32 or not 1 <= daily_limit <= 1000:
            raise SmsUnavailable("Invalid registration safety limits")
        if purpose not in {"signup", "reset"}:
            raise SmsUnavailable("Invalid phone verification purpose")
        self.redis = redis
        self.provider = provider
        self.secret = secret
        self.daily_limit = daily_limit
        self.purpose = purpose

    def _challenge_key(self, challenge: str) -> str:
        return f"{PREFIX}challenge:{self.purpose}:{challenge}"

    def _digest(self, scope: str, value: str) -> str:
        return hmac.new(self.secret, f"{scope}:{value}".encode(), hashlib.sha256).hexdigest()

    def identity_digest(self, number: str) -> str:
        return phone_identity_digest(self.secret, number)

    async def send(self, number: str, source_ip: str, *, deliver: bool = True) -> str:
        phone = self._number(number)
        # source_ip must come from the trusted proxy boundary, not an arbitrary
        # X-Forwarded-For header supplied by the requester.
        try:
            source = str(ipaddress.ip_address(source_ip))
        except ValueError:
            raise SmsUnavailable("Invalid registration request source") from None
        phone_digest = self._digest("number", phone)
        source_digest = self._digest("ip", source)
        challenge = secrets.token_hex(16)
        try:
            allowed = await self.redis.eval(
                _RESERVE,
                4,
                PREFIX + "cooldown:" + phone_digest,
                PREFIX + "number:" + phone_digest,
                PREFIX + "ip:" + source_digest,
                PREFIX + "total",
                COOLDOWN,
                5,
                10,
                self.daily_limit,
                86400,
                3600,
                86400,
            )
            if allowed != 1:
                raise RateLimitError("phone_signup_limited", "Please try again later")
            if not deliver:
                return challenge
            await self.provider.send(phone, challenge)
            async with self.redis.pipeline(transaction=True) as pipe:
                key = self._challenge_key(challenge)
                await (
                    pipe.hset(key, mapping={"phone": phone_digest, "attempts": 0})
                    .expire(key, LIFETIME)
                    .execute()
                )
        except RedisError:
            raise SmsUnavailable("Phone registration temporarily unavailable") from None
        return challenge

    async def consume(self, number: str, challenge: str, code: str) -> str:
        phone = self._number(number)
        if not CHALLENGE.fullmatch(challenge) or not CODE.fullmatch(code):
            raise self._invalid()
        key = self._challenge_key(challenge)
        phone_digest = self._digest("number", phone)
        try:
            if await self.redis.eval(_ATTEMPT, 1, key, phone_digest, ATTEMPTS) != 1:
                raise self._invalid()
            if not await self.provider.verify(phone, challenge, code):
                raise self._invalid()
            if await self.redis.eval(_CONSUME, 1, key, phone_digest) != 1:
                raise self._invalid()
        except RedisError:
            raise SmsUnavailable("Phone registration temporarily unavailable") from None
        return phone

    @staticmethod
    def _number(value: str) -> str:
        try:
            return mainland_number(value)
        except ValueError:
            raise ValidationError(
                "invalid_phone_number", "A mainland mobile number is required"
            ) from None

    @staticmethod
    def _invalid() -> ValidationError:
        return ValidationError("invalid_phone_code", "The code is incorrect or no longer valid")
