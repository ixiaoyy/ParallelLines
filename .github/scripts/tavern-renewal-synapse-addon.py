
# Standalone renewal adapter for the current installed Tavern module. Keep all
# other role methods as installed; derive the proof from current native state.
_RENEW_GATEWAY = f"{INTENTS}/renew"
_renew_old_init = TavernFlux.__init__
_renew_old_model_options = TavernFlux.model_options


async def _renew_proof(self, inviter, room_id, role):
    target = self.roles[role]
    events = await self.room_events(room_id, inviter, target)
    source = events.get((EventTypes.Member, inviter))
    member = events.get((EventTypes.Member, target))
    if (not private_encrypted_chat(events) or source is None or member is None
            or source.content.get("membership") != Membership.JOIN
            or member.content.get("membership") != Membership.JOIN):
        return None
    event = await self.last_invite(member, room_id, target)
    intent = event.content.get(MARKER) if event is not None else None
    if (not isinstance(intent, str) or not INTENT.fullmatch(intent)
            or not self.matches_invite(event, inviter, room_id, intent, target)):
        return None
    return event.event_id


async def _renew_model_options(self, inviter, body):
    current = await _renew_old_model_options(self, inviter, body)
    if current.get("can_edit") is not False:
        return current
    room_id, role = body.get("room_id"), requested_role(body, self.roles)
    proof = await _renew_proof(self, inviter, room_id, role)
    if proof is None:
        return current
    response = await self.gateway.request("POST", MODEL_OPTIONS, {
        "room_id": room_id, "inviter_mxid": inviter, "subject": await self.subject(inviter),
        "invite_event_id": proof, **gateway_role(role),
    })
    expires = response.get("renewable_expires_at")
    if type(expires) is int and 0 < expires <= MAX_SAFE_INTEGER:
        return {**current, "renewable_expires_at": expires}
    return current


async def _renew_confirm(self, inviter, body):
    room, expected = body.get("room_id"), body.get("expected_expires_at")
    if (set(body) - {"role_id"} != {"room_id", "expected_expires_at"} or not room_id_valid(room)
            or type(expected) is not int or not 0 < expected <= MAX_SAFE_INTEGER):
        reject(400, "M_INVALID_PARAM")
    role = requested_role(body, self.roles)
    await self.model_room(room, inviter, self.roles[role], set_model=True)
    proof = await _renew_proof(self, inviter, room, role)
    if proof is None:
        state_changed()
    result = await self.gateway.request("POST", _RENEW_GATEWAY, {
        "room_id": room, "inviter_mxid": inviter, "subject": await self.subject(inviter),
        "invite_event_id": proof, "expected_expires_at": expected, **gateway_role(role),
    })
    expires = result.get("expires_at")
    if set(result) != {"expires_at"} or type(expires) is not int or not expected < expires <= MAX_SAFE_INTEGER:
        unavailable()
    return result


def _renew_init(self, config, api):
    _renew_old_init(self, config, api)
    if config is not False:
        path = f"{ROUTE}/renew"
        api.register_web_resource(path, InviteResource(self, path, "renew"))


TavernFlux.__init__ = _renew_init
TavernFlux.model_options = _renew_model_options
TavernFlux.renew = _renew_confirm
