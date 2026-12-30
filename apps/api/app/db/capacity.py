"""单进程 MySQL 连接预算。角色由各自入口固定，不从命令行或共享环境推断。"""

from sqlalchemy.engine import make_url
from sqlalchemy.ext.asyncio import AsyncEngine, create_async_engine
from sqlalchemy.pool import AsyncAdaptedQueuePool

# 30 = 主 API 9 + 通用任务 1 + 内容任务 2 + 目录 2 + 工作台 3 + 项目 API 6 + 业务任务 3 + 维护 4。
# 圈子空间和其他圈子业务共用同一个角色，不能再额外启动独立空间实例。
PROJECTS = ("community", "admin", "afei", "wish-star", "dongjing", "parallel-life")
POOLS = {
    "api": (5, 4),
    "worker": (1, 0),
    "community-content": (2, 0),
    "catalog-api": (2, 0),
    "desk-api": (2, 0),
    "desk-reminders": (1, 0),
    **{f"{name}-api": (1, 0) for name in PROJECTS},
    **{f"{name}-jobs": (1, 0) for name in ("afei", "admin", "desk")},
}
MAINTENANCE_RESERVE = 4
POOL_TIMEOUT = 30


def validate_budget(maximum: int) -> None:
    """以配方或实测连接上限统一校验全部单实例角色，维护额度不可挪给常驻进程。"""
    if type(maximum) is not int or MAINTENANCE_RESERVE < 4:
        raise ValueError("invalid_database_capacity")
    if any(
        type(size) is not int or size < 1 or type(overflow) is not int or overflow < 0
        for size, overflow in POOLS.values()
    ):
        raise ValueError("invalid_database_pool_size")
    if sum(size + overflow for size, overflow in POOLS.values()) + MAINTENANCE_RESERVE > maximum:
        raise ValueError("database_connection_budget_exceeded")


def create_role_engine(url: str, role: str) -> AsyncEngine:
    """为指定角色创建惰性引擎，不建立连接；SQLite 测试保留驱动默认的连接池。"""
    if role not in POOLS:
        raise ValueError("unknown_database_role")
    if make_url(url).get_backend_name() == "sqlite":
        return create_async_engine(url, pool_pre_ping=True)
    validate_budget(30)
    size, overflow = POOLS[role]
    return create_async_engine(
        url,
        pool_pre_ping=True,
        pool_size=size,
        max_overflow=overflow,
        pool_timeout=POOL_TIMEOUT,
        # 角色随引擎保存在本进程，避免同额度的内容执行器和目录通过对方的核验。
        execution_options={"parallellines_db_role": role},
    )


def verify_role_engine(engine: AsyncEngine, role: str) -> dict[str, str | int | bool]:
    """只读已构造的池，核对真实角色与配置；不取连接，不返回 URL 或驱动参数。"""
    pool = engine.pool
    if (
        role not in POOLS
        or engine.get_execution_options().get("parallellines_db_role") != role
        or engine.dialect.name != "mysql"
        or not isinstance(pool, AsyncAdaptedQueuePool)
    ):
        raise RuntimeError("database_role_mismatch")
    # SQLAlchemy 2.0.49 的 overflow() 只是当前占用；上限和预检开关没有公开 getter。
    size = pool.size()
    overflow = getattr(pool, "_max_overflow", None)
    timeout = pool.timeout()
    ping = getattr(pool, "_pre_ping", None)
    if (size, overflow) != POOLS[role] or timeout != POOL_TIMEOUT or ping is not True:
        raise RuntimeError("database_pool_mismatch")
    return {
        "role": role,
        "pool_size": size,
        "max_overflow": overflow,
        "pool_timeout": int(timeout),
        "pre_ping": ping,
        "limit": size + overflow,
    }
