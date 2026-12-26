"""仅验证订阅基础规则；不读取测试库、生产服务、真实 GitHub 或邮件。"""

import asyncio
import gzip
import json
from datetime import UTC, datetime

import httpx
import pytest
from pydantic import ValidationError

from app.schemas.workspace_research import (
    ChangeResearchSubscription,
    CreateResearchSubscription,
    EditResearchSubscription,
    ResearchReceiptPage,
    ResearchSchedule,
    ResearchSubscriptionList,
    ResearchSubscriptionPlan,
)
from app.services.public_json import PublicJsonTooLarge, read_public_json
from app.services.research_release_source import (
    MAX_RESPONSE_BYTES,
    ResearchRelease,
    UnreadRelease,
    fetch_latest_public_release,
    parse_public_release,
)
from app.services.research_subscription_policy import (
    compare_research_release,
    next_research_budget_window,
    next_research_slot,
    reserve_research_check,
    transition_research_status,
)


def version(**changes):
    return {
        "id": 112, "draft": False, "prerelease": False, "tag_name": "maintenance/v1.3",
        "published_at": "2026-12-25T00:01:30Z",
        "html_url": "https://github.com/Open-Example/Library/releases/tag/maintenance%2Fv1.3",
        **changes,
    }


def test_plan_rejects_arbitrary_urls_unknown_fields_and_inexact_schedule():
    plan = ResearchSubscriptionPlan(repository="Open-Example/Library", checks_per_month=0)
    assert plan.repository == "open-example/library"
    assert plan.delivery == "inbox"
    assert plan.checks_per_month == 0
    assert plan.schedule == ResearchSchedule()
    for invalid in ("https://github.com/a/b", "a/%2e%2e", "a/..", "a/b?token=foo", "a/b.zip/path"):
        with pytest.raises(ValidationError):
            ResearchSubscriptionPlan(repository=invalid)
    for invalid_input in (
        {"source_url": "https://example.test"},
        {"delivery": "any_email"},
        {"checks_per_month": True},
        {"checks_per_month": 32},
        {"schedule": {"frequency": "weekly", "weekday": None}},
        {"schedule": {"frequency": "daily", "weekday": 2}},
        {"schedule": {"frequency": "weekly", "weekday": 0}},
        {"schedule": {"local_time": "9:00"}},
        {"schedule": {"timezone": "../UTC"}},
        {"schedule": {"timezone": "Area/Unknown"}},
    ):
        with pytest.raises(ValidationError):
            ResearchSubscriptionPlan(repository="a/b", **invalid_input)


def test_write_contract_does_not_allow_injected_owner_mailbox_or_initial_baseline():
    parts = {"plan": {"repository": "Open-Example/Library", "delivery": "inbox_email"}}
    saved = CreateResearchSubscription.model_validate(parts)
    assert saved.plan.repository == "open-example/library"
    assert saved.plan.delivery == "inbox_email"
    for forbidden in (
        {"owner_id": "2"},
        {"to_email": "other@example.test"},
        {"latest": {"tag": "x"}},
        {"status": "active"},
        {"next_at": "2027-01-01T00:00:00Z"},
    ):
        with pytest.raises(ValidationError):
            CreateResearchSubscription.model_validate({**parts, **forbidden})
    for invalid in (None, "0", 7, "abc", "9223372036854775808"):
        with pytest.raises(ValidationError):
            EditResearchSubscription.model_validate({**parts, "expected_revision": invalid})
    update = EditResearchSubscription.model_validate({**parts, "expected_revision": "7"})
    assert update.expected_revision == "7"
    with pytest.raises(ValidationError):
        ChangeResearchSubscription.model_validate({"expected_revision": "7", "action": "send_now"})


def test_plan_actions_never_resume_cancelled_or_reapply_a_transition():
    assert transition_research_status("paused", "enable") == "active"
    assert transition_research_status("active", "pause") == "paused"
    assert transition_research_status("active", "cancel") == "cancelled"
    assert transition_research_status("paused", "cancel") == "cancelled"
    for action in ("enable", "pause", "cancel"):
        assert transition_research_status("cancelled", action) is None
    assert transition_research_status("active", "enable") is None
    assert transition_research_status("paused", "pause") is None


def test_read_contract_keeps_private_fields_out_and_preserves_unread_cause():
    summary = ResearchSubscriptionList.model_validate({
        "email_available": True, "email": "private@example.test", "items": [{
            "id": "8", "revision": "1", "status": "paused", "plan": {"repository": "repo/work"},
            "next_at": None, "checks_used": 0, "latest": None, "owner_id": "900",
        }],
    }).model_dump(mode="json")
    assert set(summary) == {"items", "email_available"}
    assert set(summary["items"][0]) == {
        "id", "revision", "status", "plan", "next_at", "checks_used", "latest",
    }
    event = {
        "id": "45", "scheduled_at": "2026-12-25T06:00:00Z", "checked_at": "2026-12-25T06:03:00Z",
        "finding": "source_unread", "source_issue": "rate_limited",
        "previous": None, "release": None,
        "email": "not_requested", "email_at": None,
    }
    receipt = ResearchReceiptPage.model_validate({
        "items": [event], "next_before_id": "45",
    }).model_dump(mode="json")
    assert receipt["items"][0]["source_issue"] == "rate_limited"
    assert receipt["next_before_id"] == "45"
    with pytest.raises(ValidationError):
        ResearchReceiptPage.model_validate({
            "items": [{**event, "finding": "unchanged"}], "next_before_id": None,
        })
    with pytest.raises(ValidationError):
        ResearchReceiptPage.model_validate({"items": [], "next_before_id": "45"})


def test_next_slot_is_strictly_future_and_anchors_weekday_in_local_zone():
    schedule = ResearchSchedule(weekday=1, local_time="09:00", timezone="Asia/Shanghai")
    just_before_monday = datetime(2026, 12, 27, 23, 59, tzinfo=UTC)
    at_slot = datetime(2026, 12, 28, 1, 0, tzinfo=UTC)
    assert next_research_slot(schedule, just_before_monday) == at_slot
    assert next_research_slot(schedule, at_slot) == datetime(2027, 1, 4, 1, 0, tzinfo=UTC)
    local_store_boundary = datetime(2027, 1, 8, 2)
    assert next_research_slot(schedule, local_store_boundary) == datetime(
        2027, 1, 11, 1, 0, tzinfo=UTC
    )


def test_timezone_gap_rolls_forward_and_fold_never_runs_twice():
    gap = ResearchSchedule(
        frequency="daily", weekday=None, local_time="02:30", timezone="America/New_York"
    )
    assert next_research_slot(gap, datetime(2026, 3, 8, tzinfo=UTC)) == datetime(
        2026, 3, 8, 7, 30, tzinfo=UTC
    )
    fold = ResearchSchedule(
        frequency="daily", weekday=None, local_time="01:30", timezone="America/New_York"
    )
    assert next_research_slot(fold, datetime(2026, 11, 1, tzinfo=UTC)) == datetime(
        2026, 11, 1, 5, 30, tzinfo=UTC
    )
    assert next_research_slot(fold, datetime(2026, 11, 1, 5, 31, tzinfo=UTC)) == datetime(
        2026, 11, 2, 6, 30, tzinfo=UTC
    )


def test_reservation_keeps_used_checks_and_reopens_at_utc_month_boundary():
    december = datetime(2026, 12, 31, 23, 59, tzinfo=UTC)
    january = datetime(2027, 1, 1, 0, 0, tzinfo=UTC)
    assert reserve_research_check("2026-12", 4, 5, december).allowed
    stop = reserve_research_check("2026-12", 5, 5, december)
    assert (stop.allowed, stop.used, stop.month) == (False, 5, "2026-12")
    lower_limit = reserve_research_check("2026-12", 5, 3, december)
    assert (lower_limit.allowed, lower_limit.used) == (False, 5)
    rollover = reserve_research_check("2026-12", 5, 5, january)
    assert (rollover.allowed, rollover.used, rollover.month) == (True, 1, "2027-01")
    assert not reserve_research_check(None, 0, 0, january).allowed
    at_midnight = ResearchSchedule(
        frequency="daily", weekday=None, local_time="00:00", timezone="UTC"
    )
    assert next_research_budget_window(at_midnight, december) == january


@pytest.mark.parametrize(
    "changes",
    [
        {"id": True},
        {"id": 2**63},
        {"published_at": "2026-02-30T01:00:00Z"},
        {"draft": True},
        {"prerelease": True},
        {"tag_name": "maintenance/../v1.3"},
        {"html_url": "https://github.com/different/library/releases/tag/maintenance%2Fv1.3"},
        {"html_url": "https://elsewhere.test/open-example/library/releases/tag/maintenance%2Fv1.3"},
        {"html_url": "https://github.com/open-example/library/releases/tag/not-same"},
    ],
)
def test_public_release_rejects_wrong_repository_edition_or_date(changes):
    with pytest.raises(ValueError):
        parse_public_release("open-example/library", version(**changes))


def test_first_read_is_a_baseline_new_release_is_delivered_once_and_failures_keep_baseline():
    initial = parse_public_release("open-example/library", version())
    newer = parse_public_release(
        "open-example/library",
        version(
            id=116, tag_name="v1.4",
            html_url="https://github.com/open-example/library/releases/tag/v1.4",
        ),
    )
    assert initial.url.endswith("/releases/tag/maintenance%2Fv1.3")
    first = compare_research_release(None, initial, seen_release=False)
    assert (first.finding, first.baseline, first.should_register, first.should_deliver) == (
        "baseline", initial, True, False
    )
    failure = compare_research_release(initial, UnreadRelease("rate_limited"), seen_release=False)
    assert (failure.finding, failure.baseline, failure.reason) == (
        "source_unread", initial, "rate_limited"
    )
    assert not failure.should_register
    assert compare_research_release(initial, initial, seen_release=True).finding == "unchanged"
    changed = compare_research_release(initial, newer, seen_release=False)
    assert changed.should_deliver and changed.should_register and changed.baseline == newer
    seen_before = compare_research_release(newer, initial, seen_release=True)
    assert seen_before.finding == "already_seen"
    assert seen_before.baseline == initial and not seen_before.should_deliver
    assert not compare_research_release(initial, newer, seen_release=True).should_deliver


def test_get_uses_fixed_public_api_only_without_headers_that_identify_an_account():
    seen = []

    def respond(request):
        seen.append(request)
        return httpx.Response(200, json=version())

    result = asyncio.run(fetch_latest_public_release(
        "Open-Example/Library", transport=httpx.MockTransport(respond)
    ))
    assert isinstance(result, ResearchRelease)
    assert result.release_id == 112
    assert len(seen) == 1
    assert seen[0].method == "GET"
    assert str(seen[0].url) == "https://api.github.com/repos/open-example/library/releases/latest"
    assert seen[0].headers.get("accept-encoding") == "identity"
    assert not any(header in seen[0].headers for header in ("authorization", "cookie", "referer"))


@pytest.mark.parametrize(
    ("status", "headers", "expected"),
    [
        (404, {}, "missing"),
        (403, {"X-RateLimit-Remaining": "0"}, "rate_limited"),
        (429, {}, "rate_limited"),
        (403, {}, "restricted"),
        (302, {"Location": "https://other.example/elsewhere"}, "redirect"),
        (500, {}, "unreachable"),
    ],
)
def test_failure_is_neither_a_duplicate_check_nor_a_no_change_result(status, headers, expected):
    requests = []

    def respond(request):
        requests.append(request.url)
        return httpx.Response(status, headers=headers, json={"message": "unused body"})

    observation = asyncio.run(fetch_latest_public_release(
        "a/b", transport=httpx.MockTransport(respond)
    ))
    assert observation == UnreadRelease(expected)
    assert len(requests) == 1
    assert requests[0].host == "api.github.com"


def test_oversize_and_timeout_are_distinct_and_do_not_retry():
    def oversize(_request):
        return httpx.Response(200, content=b" " * (MAX_RESPONSE_BYTES + 1))

    def timed_out(request):
        raise httpx.ReadTimeout("fixture", request=request)

    for response, expected in ((oversize, "oversize"), (timed_out, "timed_out")):
        observation = asyncio.run(fetch_latest_public_release(
            "a/b", transport=httpx.MockTransport(response)
        ))
        assert observation == UnreadRelease(expected)


def test_shared_reader_preserves_admin_transport_and_limits_decoded_bytes():
    async def request_json(body, limit, *, encoding=None):
        def respond(_request):
            headers = {"Content-Encoding": encoding} if encoding else {}
            return httpx.Response(200, content=body, headers=headers)

        async with httpx.AsyncClient(transport=httpx.MockTransport(respond)) as client:
            return await read_public_json(client, "https://public.example/data", max_bytes=limit)

    document = {"name": "toolbox"}
    encoded = json.dumps(document).encode()
    assert asyncio.run(request_json(encoded, len(encoded))) == document
    with pytest.raises(ValueError, match="invalid_document"):
        asyncio.run(request_json(b"[]", 256))
    compressed = gzip.compress(b" " * 1000 + encoded)
    assert len(compressed) < 80
    with pytest.raises(PublicJsonTooLarge, match="source_too_large"):
        asyncio.run(request_json(compressed, 80, encoding="gzip"))
