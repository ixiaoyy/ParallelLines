"""仅验证空模板合同与角色边界，不访问数据库或真实服务。"""

from datetime import UTC, datetime
from types import SimpleNamespace
from uuid import uuid4

import pytest
from pydantic import ValidationError

from app.core.exceptions import ConflictError, NotFoundError, PermissionDeniedError
from app.schemas.workspace_mini_share import (
    ChangeMiniShare,
    CreateMiniShare,
    GalleryItem,
    ManagedShare,
    SharedTemplate,
)
from app.services.mini_share_policy import next_publication

SPLIT = {"version": 1, "kind": "split", "byDay": True, "chart": False, "budget": True}
WORDS = {
    "version": 1, "kind": "words", "shuffle": False, "reverse": True,
    "roundSize": 7, "seconds": 10,
}
REQUEST = str(uuid4())
CODE = uuid4().hex
OWNER = SimpleNamespace(id="1", role="user")
ADMIN = SimpleNamespace(id="2", role="admin")


@pytest.mark.parametrize("config", [SPLIT, WORDS, {**WORDS, "seconds": 0}])
def test_only_allowed_configuration_can_leave_the_owner(config):
    accepted = CreateMiniShare.model_validate({"template": config, "request_id": REQUEST})
    assert accepted.template.model_dump() == config
    record = {
        "code": CODE, "template": config, "author_id": "873", "state": "pending",
        "created_at": datetime.now(UTC), "revoked_at": None, "request_id": REQUEST,
        "reviewed_by": "11", "api_key": "not-for-users", "data": {"names": ["test"]},
    }
    assert SharedTemplate.model_validate(record).model_dump() == {"template": config}
    assert GalleryItem.model_validate(record).model_dump() == {"template": config, "code": CODE}
    assert set(ManagedShare.model_validate(record).model_dump()) == {
        "code", "template", "state", "created_at", "revoked_at",
    }


@pytest.mark.parametrize("field", ["title", "data", "names", "budgetCents", "expenses", "deck",
                                   "token", "script", "prompt", "author_id", "url"])
def test_refuse_injected_project_or_private_fields(field):
    for template in [SPLIT, WORDS]:
        for request in (
            {"request_id": REQUEST, "template": template, field: "private"},
            {"request_id": REQUEST, "template": {**template, field: "private"}},
        ):
            with pytest.raises(ValidationError):
                CreateMiniShare.model_validate(request)


@pytest.mark.parametrize("value", [
    {**SPLIT, "version": True}, {**SPLIT, "version": 2}, {**SPLIT, "byDay": 1},
    {**WORDS, "seconds": 1}, {**WORDS, "roundSize": 101}, {**WORDS, "seconds": 3601},
    {**WORDS, "roundSize": 0}, {**WORDS, "kind": "custom"}, {**WORDS, "roundSize": "12"},
])
def test_reject_unsupported_types_and_ranges(value):
    with pytest.raises(ValidationError):
        CreateMiniShare.model_validate({"request_id": REQUEST, "template": value})


def test_owner_admin_and_publication_boundaries():
    def change(actor, action, current="unlisted", revoked=False):
        return next_publication(
            actor, author_id="1", current=current, revoked=revoked, action=action
        )

    assert change(OWNER, "submit") == "pending"
    assert change(ADMIN, "approve", "pending") == "approved"
    assert change(ADMIN, "reject", "pending") == "rejected"
    for state in ["unlisted", "pending", "approved", "rejected"]:
        assert change(OWNER, "revoke", state) == "revoke"
        with pytest.raises(NotFoundError):
            change(OWNER, "submit", state, revoked=True)
        with pytest.raises(NotFoundError):
            change(ADMIN, "approve", state, revoked=True)
        with pytest.raises(NotFoundError):
            change(ADMIN, "revoke", state)
        with pytest.raises(PermissionDeniedError):
            change(SimpleNamespace(id="1", role="admin"), "approve", state)
    for state in ["unlisted", "approved", "rejected"]:
        with pytest.raises(ConflictError):
            change(ADMIN, "approve", state)
    for role in ["user", "moderator"]:
        with pytest.raises(PermissionDeniedError):
            change(SimpleNamespace(id="3", role=role), "reject", "pending")
    with pytest.raises(ValidationError):
        ChangeMiniShare.model_validate({"code": CODE, "action": "publish"})
