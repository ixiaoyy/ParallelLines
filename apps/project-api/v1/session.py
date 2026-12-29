"""独立项目的单连接会话。只在项目镜像内替换组合版 app.db.session。"""

import os
from collections.abc import AsyncIterator

from sqlalchemy.ext.asyncio import AsyncSession, async_sessionmaker, create_async_engine

from app.core.config import get_settings

settings = get_settings()
role = os.environ["PROJECT_NAME"] + "-api"
engine = create_async_engine(
    settings.database_url, pool_size=1, max_overflow=0, pool_timeout=30, pool_pre_ping=True,
    execution_options={"parallellines_db_role": role},
)
AsyncSessionLocal = async_sessionmaker(engine, expire_on_commit=False)


async def get_session() -> AsyncIterator[AsyncSession]:
    """沿用原依赖的请求和函数作用域，不改变业务方法的提交、回滚与锁定顺序。"""
    async with AsyncSessionLocal() as session:
        yield session
