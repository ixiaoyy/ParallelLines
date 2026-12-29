"""独立清单服务：服务端只相信当前会话的用户，不接收客户端指定的账号或投递地址。"""

from sqlalchemy import select
from sqlalchemy.exc import IntegrityError
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy.orm import load_only, raiseload

from app.core.config import Settings
from app.core.exceptions import AppError, ConflictError
from app.db.base import utcnow
from app.models.push import PushSubscription
from app.models.workspace_todo import WorkspaceTodos
from app.schemas.workspace_todos import (
    TodoChange,
    TodoDevice,
    TodoDeviceChange,
    TodoSnapshot,
)
from app.services.todo_schedule import replace_plans
from desk_api.devices import active_device_ids, enqueue_device_test, validate_keys
from desk_api.identity import DeskLogin


class TodoService:
    """调用方在写请求中锁定主站账号，串行化多设备首创和版本比较。"""

    def __init__(self, session: AsyncSession, settings: Settings, login) -> None:
        """只接收已复核的主站会话或独立入口身份，不信任请求中的账号或渠道参数。"""
        self.session = session
        self.settings = settings
        self.login = login
        self.uid = login.user.id
        self.sid = login.session.id

    def _push_key(self) -> str | None:
        """独立入口只读主站核定的公钥，原主站仍在使用时从本机配置派生。"""
        if isinstance(self.login, DeskLogin):
            return self.login.push_key
        from app.services.todo_channels import public_key

        return public_key(self.settings)

    async def _email_available(self) -> bool:
        """独立入口只接收资格位；主站在首次开通邮件和返回快照时按原规则复核。"""
        if isinstance(self.login, DeskLogin):
            return self.login.email_available
        from app.services.workspace_email import verified_mail

        return bool(await verified_mail(self.session, self.settings, self.uid))

    async def snapshot(self) -> TodoSnapshot:
        """读取本账号私有清单，设备只返回可展示字段，不返回端点密钥、会话号。"""
        row = await self.session.get(WorkspaceTodos, self.uid)
        devices = row.devices if row else {}
        live = await active_device_ids(self.session, self.settings, self.uid, devices)
        return TodoSnapshot(
            revision=str(row.revision) if row else "0",
            items=row.items if row else [],
            preferences=row.preferences if row else None,
            devices=[
                TodoDevice(
                    device=key, label=d["label"], current=d["sid"] == self.sid,
                    enabled=key in live,
                )
                for key, d in devices.items()
            ],
            push_key=self._push_key(),
            email_available=await self._email_available(),
        )

    async def save(self, change: TodoChange) -> TodoSnapshot:
        """同一事务保存账号快照并更新日程；过期版本拒绝写入，不能覆盖其他设备。"""
        row = await self.session.get(WorkspaceTodos, self.uid, with_for_update=True)
        if str(row.revision if row else 0) != change.expected_revision:
            raise ConflictError("todo_conflict", "其他设备已修改清单，请先加载最新版本。")
        if change.preferences.email and not (row and row.preferences.get("email")):
            if not await self._email_available():
                raise AppError("todo_mail_disabled", "需要已验证邮箱和可用的邮件通知服务。")
        if not row:
            row = WorkspaceTodos(user_id=self.uid, revision=0, items=[], preferences={}, devices={})
            self.session.add(row)
            await self.session.flush()
        await replace_plans(self.session, row, change, utcnow())
        row.revision += 1
        row.items = [item.model_dump(mode="json") for item in change.items]
        row.preferences = change.preferences.model_dump()
        await self.session.commit()
        return await self.snapshot()

    async def device(self, payload: TodoDeviceChange) -> TodoSnapshot:
        """只绑定当前会话；按账号内的设备标识撤销，不调用旧版全账号退订。"""
        row = await self.session.get(WorkspaceTodos, self.uid, with_for_update=True)
        if not row:
            raise ConflictError("todo_missing", "请先启用云清单。")
        key = payload.device
        bindings = dict(row.devices)
        binding = bindings.get(key)
        if payload.action == "disable":
            # 撤销待办授权即可；同一端点的其他业务订阅状态不变。
            bindings.pop(key, None)
        elif payload.action == "subscribe":
            if not self._push_key():
                raise AppError("todo_push_off", "待办推送尚未配置。", status_code=503)
            sub = await self._subscribe(payload)
            # 同一浏览器重登时替换旧会话，不把一条订阅重复绑定到多台设备。
            bindings = {k: v for k, v in bindings.items() if v["sub"] != sub.id}
            if key in bindings:
                raise ConflictError("todo_device_changed", "请先移除该设备的原订阅。")
            if len(bindings) >= 10:
                raise AppError("todo_device_limit", "最多绑定 10 台设备，请先移除旧设备。")
            bindings[key] = {
                "sub": sub.id, "sid": self.sid, "label": sub.user_agent or "浏览器",
            }
        else:
            # 测试只能发到本人当前已订阅设备，按设备每分钟至多一条。
            if not binding or binding["sid"] != self.sid or not self._push_key():
                raise AppError("todo_test_denied", "请先在当前设备开启推送。")
            live = await active_device_ids(self.session, self.settings, self.uid, {key: binding})
            if key not in live:
                raise AppError("todo_device_expired", "订阅已失效，请重新授权。")
            await enqueue_device_test(self.session, self.uid, key)
        row.devices = bindings
        await self.session.commit()
        return await self.snapshot()

    async def _subscribe(self, payload: TodoDeviceChange) -> PushSubscription:
        """只允许登记合法浏览器端点；遇到其他账号或并发注册时不接管订阅。"""
        request = payload.subscription
        assert request
        validate_keys(request.model_dump())
        sub = await self.session.scalar(
            # 仅锁定并核对原端点的归属；不加载旧推送密钥或隐式查询整行账号。
            select(PushSubscription)
            .options(
                load_only(
                    PushSubscription.id, PushSubscription.user_id,
                    PushSubscription.endpoint, raiseload=True,
                ),
                raiseload(PushSubscription.user),
            )
            .where(PushSubscription.endpoint == request.endpoint)
            .with_for_update()
        )
        if sub is None:
            sub = PushSubscription(user_id=self.uid, endpoint=request.endpoint)
            self.session.add(sub)
        elif sub.user_id != self.uid or sub.endpoint != request.endpoint:
            raise ConflictError("todo_push_owner", "该浏览器已有其他订阅，请重新创建订阅。")
        sub.enabled = True
        sub.disabled_at = None
        sub.p256dh = request.keys.p256dh
        sub.auth_secret = request.keys.auth
        sub.user_agent = (request.user_agent or "浏览器")[:80]
        try:
            await self.session.flush()
        except IntegrityError as exc:
            if getattr(exc.orig, "args", ())[:1] != (1062,):
                raise
            await self.session.rollback()
            raise ConflictError("todo_push_race", "订阅已变化，请刷新后重试。") from None
        return sub
