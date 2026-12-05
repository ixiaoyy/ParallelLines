from __future__ import annotations

import asyncio
import hashlib
import hmac
import logging
from datetime import date
from secrets import token_hex

from sqlalchemy import select
from sqlalchemy.exc import IntegrityError
from sqlalchemy.ext.asyncio import AsyncSession
from starlette.datastructures import UploadFile

from app.core.config import Settings
from app.core.exceptions import (
    AppError,
    AuthenticationError,
    ConflictError,
    NotFoundError,
    PermissionDeniedError,
    ValidationError,
)
from app.db.base import as_shanghai_datetime, utcnow
from app.models.user import User
from app.models.wish_tree import WishTree, WishTreeItem, WishTreeLight
from app.schemas.wish_tree import (
    MAX_WISH_ITEMS,
    MAX_WISH_PHOTO_BYTES,
    MAX_WISH_PHOTOS,
    WishItemCreate,
    WishItemPublic,
    WishTreeMine,
    WishTreePublic,
)
from app.services.uploads import LocalUploadStorage
from app.services.wish_tree_photos import PHOTO_MEDIA_TYPE, encode_wish_photo

logger = logging.getLogger(__name__)


def wish_today() -> date:
    """返回服务端北京时间的自然日；客端时钟不参与解封。"""
    return as_shanghai_datetime(utcnow()).date()


def _digest(tree_id: str, visitor_id: str | None) -> str | None:
    if not visitor_id:
        return None
    # 浏览器 ID 有足够随机性，按树隔离后只保存摘要。
    return hashlib.sha256(f"{tree_id}:{visitor_id}".encode("ascii")).hexdigest()


def _guest_owner_digest(visitor_id: str) -> str:
    """创建浏览器的随机凭据只以独立命名空间的摘要入库，不放进邀请链接。"""
    return hashlib.sha256(f"wish-owner:{visitor_id}".encode("ascii")).hexdigest()


def _is_owner(tree: WishTree, user_id: str | None, visitor_id: str | None) -> bool:
    """账号树仍只认账号；匿名树只认创建凭据，没有凭据不能靠空值相等取得权限。"""
    if tree.owner_id is not None:
        return user_id == tree.owner_id
    return bool(
        visitor_id
        and tree.guest_owner_digest
        and hmac.compare_digest(tree.guest_owner_digest, _guest_owner_digest(visitor_id))
    )


def public_wish_item(
    item: WishTreeItem,
    *,
    today: date,
    can_remove: bool,
    received: bool,
    sent: bool,
) -> WishItemPublic:
    """公开投影用于列表和写结果；封着的信不读取正文，也不分树主或访客。"""
    sealed = item.opens_on is not None and item.opens_on > today
    return WishItemPublic(
        id=item.id,
        kind=item.kind,
        place=(item.x, item.y, item.z),
        created_on=as_shanghai_datetime(item.created_at).date(),
        opens_on=item.opens_on,
        ornament=item.ornament,
        text=None if sealed else item.text,
        sealed=sealed,
        has_photo=item.photo_key is not None,
        target_id=item.target_id,
        can_remove=can_remove,
        received_light=received,
        sent_light=sent,
    )


class WishTreeService:
    """访问链接是读写能力，删改权限仍分别由树主人和挂件访客凭据决定。"""

    def __init__(self, session: AsyncSession, settings: Settings) -> None:
        self.session = session
        # 现有本地上传卷由主站持久化；照片不进入公有 CDN、论坛附件或目录审核读取分支。
        self.storage = LocalUploadStorage(settings)

    async def mine(self, owner_id: str) -> WishTreeMine | None:
        """按已登录树主查找一棵树，返回可用于复制的随机分享标识。"""
        tree = await self.session.scalar(select(WishTree).where(WishTree.owner_id == owner_id))
        return WishTreeMine(title=tree.title, share_id=tree.share_id) if tree else None

    async def create(self, owner_id: str, title: str) -> WishTreeMine:
        """树主每账号一棵树；并发或断线重试返回原有树，不改已有树名。"""
        await self.session.scalar(select(User.id).where(User.id == owner_id).with_for_update())
        tree = await self.session.scalar(
            select(WishTree).where(WishTree.owner_id == owner_id).with_for_update()
        )
        if tree is None:
            tree = WishTree(owner_id=owner_id, share_id=token_hex(16), title=title)
            self.session.add(tree)
        await self.session.commit()
        return WishTreeMine(title=tree.title, share_id=tree.share_id)

    async def create_guest(self, visitor_id: str, title: str) -> WishTreeMine:
        """同一匿名创建凭据重复提交返回原链接；唯一约束仲裁并发的首次创建。"""
        digest = _guest_owner_digest(visitor_id)
        query = select(WishTree).where(WishTree.guest_owner_digest == digest)
        tree = await self.session.scalar(query)
        if tree is None:
            tree = WishTree(guest_owner_digest=digest, share_id=token_hex(16), title=title)
            self.session.add(tree)
            try:
                await self.session.commit()
            except IntegrityError:
                await self.session.rollback()
                tree = await self.session.scalar(query)
                if tree is None:
                    raise
        return WishTreeMine(title=tree.title, share_id=tree.share_id)

    async def snapshot(
        self,
        share_id: str,
        visitor_id: str | None,
        user_id: str | None,
    ) -> WishTreePublic:
        """只读这棵树的可见挂件；一次汇总送光状态，不按挂件循环查库。"""
        tree = await self._tree(share_id)
        digest = _digest(tree.id, visitor_id)
        owner = _is_owner(tree, user_id, visitor_id)
        items = list(
            await self.session.scalars(
                select(WishTreeItem)
                .where(WishTreeItem.tree_id == tree.id, WishTreeItem.removed_at.is_(None))
                .order_by(WishTreeItem.id)
                .limit(MAX_WISH_ITEMS)
            )
        )
        light_state = await self._lights([item.id for item in items], digest)
        today = wish_today()
        return WishTreePublic(
            title=tree.title,
            accepting=tree.accepting,
            can_manage=owner,
            items=[self._item_view(item, today, owner, digest, light_state) for item in items],
        )

    async def set_accepting(
        self,
        share_id: str,
        visitor_id: str | None,
        user_id: str | None,
        accepting: bool,
    ) -> WishTreePublic:
        """树主暂停或恢复新挂件和送光；已挂的内容保持可读。"""
        tree = await self._tree(share_id, lock=True)
        if tree.owner_id is not None and user_id is None:
            raise AuthenticationError()
        if not _is_owner(tree, user_id, visitor_id):
            raise PermissionDeniedError("wish_owner_only", "只有树主可以调整接收状态。")
        tree.accepting = accepting
        await self.session.commit()
        return await self.snapshot(share_id, visitor_id, user_id)

    async def add_item(
        self,
        share_id: str,
        visitor_id: str,
        user_id: str | None,
        draft: WishItemCreate,
        photo: UploadFile | None,
    ) -> WishItemPublic:
        """保存单个挂件；照片先无锁处理，再在树锁内检查幂等、容量、归属和日期。"""
        if (draft.kind == "photo") != (photo is not None):
            raise ValidationError("wish_photo_expected", "请选择要挂的照片。")
        photo_key: str | None = None
        keep_photo = False
        commit_attempted = False
        try:
            if photo is not None:
                tree = await self._tree(share_id)
                tree_id = tree.id
                digest = _digest(tree_id, visitor_id)
                existing = await self._request_item(tree_id, digest, str(draft.request_id))
                if existing is not None:
                    return await self._existing_view(
                        existing, _is_owner(tree, user_id, visitor_id), digest, wish_today()
                    )
                self._require_accepting(tree)
                await self.session.rollback()
                content = await photo.read(MAX_WISH_PHOTO_BYTES + 1)
                encoded = await asyncio.to_thread(encode_wish_photo, content)
                photo_key = f"wish-trees/{tree_id}/{token_hex(16)}.webp"
                await asyncio.to_thread(self.storage.write, photo_key, encoded, PHOTO_MEDIA_TYPE)

            tree = await self._tree(share_id, lock=True)
            digest = _digest(tree.id, visitor_id)
            existing = await self._request_item(tree.id, digest, str(draft.request_id), lock=True)
            today = wish_today()
            if existing is not None:
                result = await self._existing_view(
                    existing, _is_owner(tree, user_id, visitor_id), digest, today
                )
                await self.session.commit()
                return result
            self._require_accepting(tree)
            if draft.opens_on is not None and draft.opens_on <= today:
                raise ValidationError("wish_open_date_past", "请选择今天之后的拆信日。")
            await self._check_capacity(tree.id, photo is not None)
            if draft.target_id is not None:
                await self._item(tree.id, draft.target_id, lock=True)
            item = WishTreeItem(
                tree_id=tree.id,
                visitor_digest=digest,
                request_id=str(draft.request_id),
                kind=draft.kind,
                ornament=draft.ornament,
                x=draft.place[0],
                y=draft.place[1],
                z=draft.place[2],
                text=draft.text,
                opens_on=draft.opens_on,
                target_id=draft.target_id,
                photo_key=photo_key,
            )
            self.session.add(item)
            await self.session.flush()
            result = public_wish_item(
                item, today=today, can_remove=True, received=False, sent=False
            )
            commit_attempted = True
            await self.session.commit()
            keep_photo = True
            return result
        finally:
            if photo_key and not keep_photo:
                # 提交中断时不能断言没有入库，避免删掉可能已被引用的照片。
                if commit_attempted:
                    logger.warning("wish_photo_commit_uncertain", extra={"storage_key": photo_key})
                else:
                    await self._delete_photo(photo_key)

    async def remove_item(
        self,
        share_id: str,
        visitor_id: str,
        user_id: str | None,
        item_id: str,
    ) -> str:
        """摘下自己的或树上的挂件；先令读路径不可见，再清理相应私有文件。"""
        tree = await self._tree(share_id, lock=True)
        item = await self._item(tree.id, item_id, lock=True, include_removed=True)
        own_item = item.visitor_digest == _digest(tree.id, visitor_id)
        if not _is_owner(tree, user_id, visitor_id) and not own_item:
            raise PermissionDeniedError("wish_remove_denied", "只能摘下你挂的东西。")
        if item.removed_at is None:
            item.removed_at = utcnow()
            item.text = None
        photo_key = item.photo_key
        await self.session.commit()
        if photo_key:
            await self._delete_photo(photo_key)
        return item_id

    async def send_light(
        self,
        share_id: str,
        visitor_id: str,
        user_id: str | None,
        item_id: str,
    ) -> WishItemPublic:
        """给当前树的挂件送光，同一访客重复操作仍只有一束。"""
        tree = await self._tree(share_id, lock=True)
        self._require_accepting(tree)
        item = await self._item(tree.id, item_id, lock=True)
        digest = _digest(tree.id, visitor_id)
        existing = await self.session.scalar(
            select(WishTreeLight.item_id)
            .where(WishTreeLight.item_id == item.id, WishTreeLight.visitor_digest == digest)
            .with_for_update()
        )
        if existing is None:
            self.session.add(WishTreeLight(item_id=item.id, visitor_digest=digest))
        result = public_wish_item(
            item,
            today=wish_today(),
            can_remove=_is_owner(tree, user_id, visitor_id) or digest == item.visitor_digest,
            received=True,
            sent=True,
        )
        await self.session.commit()
        return result

    async def read_photo(self, share_id: str, item_id: str) -> bytes:
        """只用分享权限读取该树尚未摘下的照片，不返回存储键。"""
        tree = await self._tree(share_id)
        item = await self._item(tree.id, item_id)
        if item.photo_key is None:
            raise NotFoundError("wish_photo_missing", "这张照片找不到了。")
        key = item.photo_key
        await self.session.rollback()
        # 独立文件暂缺只影响该图片，保留树快照、其他照片和写入入口。
        try:
            return await asyncio.to_thread(self.storage.read, key)
        except NotFoundError as exc:
            raise NotFoundError("wish_photo_missing", "这张照片暂时无法读取。") from exc

    async def _request_item(
        self, tree_id: str, digest: str | None, request_id: str, *, lock: bool = False,
    ) -> WishTreeItem | None:
        """按树、访客、请求号取幂等记录；写流程使用当前锁定读。"""
        query = select(WishTreeItem).where(
            WishTreeItem.tree_id == tree_id,
            WishTreeItem.visitor_digest == digest,
            WishTreeItem.request_id == request_id,
        )
        return await self.session.scalar(query.with_for_update() if lock else query)

    async def _existing_view(
        self,
        item: WishTreeItem,
        owner: bool,
        digest: str | None,
        today: date,
    ) -> WishItemPublic:
        """返还用户已挂的记录；摘下的挂件不因客户端重试而重新挂出。"""
        if item.removed_at is not None:
            raise ConflictError("wish_item_removed", "这个挂件已经摘下。")
        return self._item_view(
            item, today, owner, digest, await self._lights([item.id], digest),
        )

    async def _tree(self, share_id: str, *, lock: bool = False) -> WishTree:
        """按分享标识定位一棵树；锁定时由事务串行化该树写入。"""
        query = select(WishTree).where(WishTree.share_id == share_id)
        tree = await self.session.scalar(query.with_for_update() if lock else query)
        if tree is None:
            raise NotFoundError("wish_tree_missing", "找不到这棵树，请检查分享链接。")
        return tree

    async def _item(
        self,
        tree_id: str,
        item_id: str,
        *,
        lock: bool = False,
        include_removed: bool = False,
    ) -> WishTreeItem:
        """按树和 ID 读取挂件，只有摘下重试可查已移除记录。"""
        if len(item_id) == 19 and item_id > "9223372036854775807":
            raise NotFoundError("wish_item_missing", "这个挂件找不到了。")
        query = select(WishTreeItem).where(
            WishTreeItem.tree_id == tree_id, WishTreeItem.id == item_id
        )
        if not include_removed:
            query = query.where(WishTreeItem.removed_at.is_(None))
        item = await self.session.scalar(query.with_for_update() if lock else query)
        if item is None:
            raise NotFoundError("wish_item_missing", "这个挂件找不到了。")
        return item

    @staticmethod
    def _require_accepting(tree: WishTree) -> None:
        if not tree.accepting:
            raise ConflictError("wish_tree_paused", "树主暂时不接收新的挂件或祝福。")

    async def _check_capacity(self, tree_id: str, photo: bool) -> None:
        # 树锁内做有界的当前读，避免 MySQL 复用登录查询已打开的旧读快照。
        rows = (
            await self.session.scalars(
                select(WishTreeItem.kind)
                .where(WishTreeItem.tree_id == tree_id, WishTreeItem.removed_at.is_(None))
                .order_by(WishTreeItem.id)
                .limit(MAX_WISH_ITEMS)
                .with_for_update()
            )
        ).all()
        if len(rows) >= MAX_WISH_ITEMS:
            raise ConflictError("wish_tree_full", "这棵树已经挂满了。")
        if photo and rows.count("photo") >= MAX_WISH_PHOTOS:
            raise ConflictError("wish_tree_photos_full", "这棵树最多挂 12 张照片。")

    async def _lights(self, ids: list[str], digest: str | None) -> dict[str, bool]:
        if not ids:
            return {}
        # 存在记录即表示收过光；组合键可识别当前访客，不公开总数或访客标识。
        current = select(WishTreeLight.item_id).where(WishTreeLight.item_id == WishTreeItem.id)
        received = current.exists()
        sent = current.where(WishTreeLight.visitor_digest == (digest or "")).exists()
        rows = await self.session.execute(
            select(WishTreeItem.id, sent).where(WishTreeItem.id.in_(ids), received)
        )
        return {item_id: bool(sent_light) for item_id, sent_light in rows}

    @staticmethod
    def _item_view(
        item: WishTreeItem,
        today: date,
        owner: bool,
        digest: str | None,
        light_state: dict[str, bool],
    ) -> WishItemPublic:
        return public_wish_item(
            item,
            today=today,
            can_remove=owner or item.visitor_digest == digest,
            received=item.id in light_state,
            sent=light_state.get(item.id, False),
        )

    async def _delete_photo(self, key: str) -> None:
        try:
            await asyncio.to_thread(self.storage.delete, key)
        except AppError as exc:
            logger.warning(
                "wish_photo_cleanup_failed", extra={"storage_key": key, "code": exc.code}
            )
