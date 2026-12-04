import asyncio
from types import SimpleNamespace

import pytest

from app.services.aliyun_phone_verification import (
    AliyunPhoneVerification,
    SmsUnavailable,
    mainland_number,
)

CHALLENGE = "ab" * 16


class MockClient:
    def __init__(self):
        self.code = "OK"
        self.success = True
        self.result = "PASS"
        self.out_id = CHALLENGE
        self.calls = []

    async def send_sms_verify_code_with_options_async(self, request, runtime):
        self.calls.append((request, runtime))
        return SimpleNamespace(body=SimpleNamespace(code=self.code, success=self.success))

    async def check_sms_verify_code_with_options_async(self, request, runtime):
        self.calls.append((request, runtime))
        return SimpleNamespace(
            body=SimpleNamespace(
                code=self.code,
                success=self.success,
                model=SimpleNamespace(verify_result=self.result, out_id=self.out_id),
            )
        )


def test_send_uses_provider_generated_code_and_disables_retries():
    client = MockClient()
    adapter = AliyunPhoneVerification(client, "test-sign", "test-template")
    asyncio.run(adapter.send("+8613800000000", CHALLENGE))
    request, runtime = client.calls[0]
    assert (request.country_code, request.phone_number, request.out_id) == (
        "86",
        "13800000000",
        CHALLENGE,
    )
    assert "##code##" in request.template_param
    assert "Code" not in request.to_map()
    assert request.code_type == 1
    assert request.return_verify_code is False
    assert request.auto_retry == 0
    assert request.valid_time == 300
    assert runtime.autoretry is False


@pytest.mark.parametrize(
    ("result", "out_id", "success"),
    [
        ("UNKNOWN", CHALLENGE, True),
        ("PASS", "b" * 32, True),
        ("PASS", CHALLENGE, False),
    ],
)
def test_verify_rejects_nonmatching_provider_result(result, out_id, success):
    client = MockClient()
    client.result, client.out_id, client.success = result, out_id, success
    adapter = AliyunPhoneVerification(client, "test-sign", "test-template")
    assert asyncio.run(adapter.verify("13800000000", CHALLENGE, "012340")) is False


def test_verify_binds_code_to_same_number_and_challenge():
    client = MockClient()
    adapter = AliyunPhoneVerification(client, "test-sign", "test-template")
    assert asyncio.run(adapter.verify("13800000000", CHALLENGE, "012340")) is True
    request, _runtime = client.calls[0]
    assert request.phone_number == "13800000000"
    assert request.verify_code == "012340"
    assert request.out_id == CHALLENGE


def test_send_fails_closed_if_provider_refuses():
    client = MockClient()
    client.code = "FREQUENCY_FAIL"
    adapter = AliyunPhoneVerification(client, "test-sign", "test-template")
    with pytest.raises(SmsUnavailable, match="did not accept"):
        asyncio.run(adapter.send("13800000000", CHALLENGE))
    assert len(client.calls) == 1


@pytest.mark.parametrize("number", ["+12025550123", "1380000000", "１３８００００００００"])
def test_invalid_phone_is_rejected(number):
    with pytest.raises(ValueError):
        mainland_number(number)
