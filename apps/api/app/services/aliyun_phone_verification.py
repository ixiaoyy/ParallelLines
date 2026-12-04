"""Aliyun PNVS adapter for mainland mobile-number verification."""

import json
import re
from typing import Protocol

from alibabacloud_dypnsapi20170525 import models
from alibabacloud_dypnsapi20170525.client import Client
from alibabacloud_tea_openapi.models import Config
from alibabacloud_tea_util.models import RuntimeOptions

PHONE = re.compile(r"(?:\+86)?(1[3-9][0-9]{9})")
CODE = re.compile(r"[0-9]{6}")
CHALLENGE = re.compile(r"[0-9a-f]{32}")


def mainland_number(value: str) -> str:
    match = PHONE.fullmatch(value.strip())
    if not match:
        raise ValueError("Expected a mainland China mobile number")
    return match[1]


class SmsUnavailable(Exception):
    """A provider failure that must not leak secrets or personal data."""


class VerificationClient(Protocol):
    async def send_sms_verify_code_with_options_async(
        self, request: models.SendSmsVerifyCodeRequest, runtime: RuntimeOptions
    ) -> models.SendSmsVerifyCodeResponse: ...

    async def check_sms_verify_code_with_options_async(
        self, request: models.CheckSmsVerifyCodeRequest, runtime: RuntimeOptions
    ) -> models.CheckSmsVerifyCodeResponse: ...


class AliyunPhoneVerification:
    def __init__(self, client: VerificationClient, sign_name: str, template_code: str) -> None:
        self.client = client
        self.sign_name = sign_name
        self.template_code = template_code

    @classmethod
    def from_credentials(
        cls, access_key_id: str, access_key_secret: str, sign_name: str, template_code: str
    ) -> "AliyunPhoneVerification":
        if not all(
            value.strip() for value in (access_key_id, access_key_secret, sign_name, template_code)
        ):
            raise SmsUnavailable("Phone verification is not configured")
        return cls(
            Client(
                Config(
                    endpoint="dypnsapi.aliyuncs.com",
                    access_key_id=access_key_id,
                    access_key_secret=access_key_secret,
                    protocol="HTTPS",
                )
            ),
            sign_name,
            template_code,
        )

    @staticmethod
    def _runtime() -> RuntimeOptions:
        # An ambiguous timeout must not automatically send another billable SMS.
        return RuntimeOptions(connect_timeout=3000, read_timeout=5000, autoretry=False)

    async def send(self, number: str, challenge: str) -> None:
        phone = mainland_number(number)
        if not CHALLENGE.fullmatch(challenge):
            raise ValueError("Invalid phone challenge")
        request = models.SendSmsVerifyCodeRequest(
            country_code="86",
            phone_number=phone,
            sign_name=self.sign_name,
            template_code=self.template_code,
            template_param=json.dumps({"code": "##code##", "min": "5"}),
            code_length=6,
            code_type=1,
            return_verify_code=False,
            auto_retry=0,
            valid_time=300,
            interval=60,
            duplicate_policy=1,
            out_id=challenge,
        )
        try:
            body = (
                await self.client.send_sms_verify_code_with_options_async(request, self._runtime())
            ).body
        except Exception:
            raise SmsUnavailable("SMS provider request failed") from None
        if not body or body.code != "OK" or body.success is not True:
            raise SmsUnavailable("SMS provider did not accept the request")

    async def verify(self, number: str, challenge: str, code: str) -> bool:
        phone = mainland_number(number)
        if not CHALLENGE.fullmatch(challenge) or not CODE.fullmatch(code):
            return False
        request = models.CheckSmsVerifyCodeRequest(
            country_code="86",
            phone_number=phone,
            out_id=challenge,
            verify_code=code,
            case_auth_policy=2,
        )
        try:
            body = (
                await self.client.check_sms_verify_code_with_options_async(request, self._runtime())
            ).body
        except Exception:
            raise SmsUnavailable("SMS provider request failed") from None
        return bool(
            body
            and body.code == "OK"
            and body.success is True
            and body.model
            and body.model.verify_result == "PASS"
            and body.model.out_id == challenge
        )
