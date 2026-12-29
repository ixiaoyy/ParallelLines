"""主任务与独立提醒执行器在同一个 MySQL 会话内完成交接和投递。"""

import asyncio
from collections.abc import AsyncIterator
from contextlib import asynccontextmanager

from sqlalchemy import event, text
from sqlalchemy.ext.asyncio import AsyncConnection, AsyncEngine

from app.services.reminder_contract import REMINDER_LOCK


def _deny_reconnect(*_args: object) -> None:
    """持锁的单连接池一旦断线，禁止 ORM 回滚后换新连接把未知结果标为可重试。"""
    raise RuntimeError("reminder_connection_lost")


async def require_lock(connection: AsyncConnection) -> None:
    """核验当前物理连接仍是锁的持有者；不得提交调用方已有的事务。"""
    if connection.invalidated or connection.closed:
        raise RuntimeError("reminder_connection_lost")
    in_transaction = connection.in_transaction()
    async with asyncio.timeout(10):
        owned = await connection.scalar(
            text("SELECT IS_USED_LOCK(:name) = CONNECTION_ID()"), {"name": REMINDER_LOCK}
        )
        if owned != 1:
            raise RuntimeError("reminder_lock_lost")
        if not in_transaction:
            # 后续 AsyncSession 必须能独立 commit，而不是加入探测产生的外部事务。
            await connection.commit()


@asynccontextmanager
async def reminder_connection(engine: AsyncEngine) -> AsyncIterator[AsyncConnection | None]:
    """单进程、单连接池专用；锁忙返回 None，锁异常或失联直接失败，不自动抢回。"""
    async with engine.connect() as connection:
        # 池上限为一，锁期间唯一合法连接就是已借出的这一条。禁止驱动另建连接。
        event.listen(engine.sync_engine, "do_connect", _deny_reconnect)
        try:
            params = {"name": REMINDER_LOCK}
            async with asyncio.timeout(10):
                acquired = await connection.scalar(text("SELECT GET_LOCK(:name, 0)"), params)
                await connection.commit()
            if acquired == 1:
                # 命名锁属于连接而非事务。所有业务 Session 只能绑定此连接，不能绑定 engine。
                yield connection
                async with asyncio.timeout(10):
                    await connection.rollback()
                    released = await connection.scalar(text("SELECT RELEASE_LOCK(:name)"), params)
                    if released != 1:
                        raise RuntimeError("reminder_lock_release_failed")
                    await connection.commit()
                return
            if acquired != 0:
                raise RuntimeError("reminder_lock_unavailable")
        except BaseException:
            # 获取或释放的结果也可能未知，绝不能把可能仍带锁的连接还给主队列。
            await connection.invalidate()
            raise
        finally:
            event.remove(engine.sync_engine, "do_connect", _deny_reconnect)
    yield None
