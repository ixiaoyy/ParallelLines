"""原运维交接：导入观测、认领、核实后登记回执。仅显式 --enqueue-maintenance 可交原队列。"""

import argparse
import asyncio
import sys

from pydantic import ValidationError
from sqlalchemy.exc import SQLAlchemyError

from app.core.config import get_settings
from app.core.exceptions import AppError
from app.db.session import AsyncSessionLocal, engine
from app.schemas.operations import Receipt, Report
from app.services.operation_control import claim, finish, observe


def arguments():
    """显式指定批次与任务；没有领取下一条或批量执行入口。"""
    cli = argparse.ArgumentParser(description=__doc__)
    commands = cli.add_subparsers(dest="cmd", required=True)
    commands.add_parser("observe")
    for mode in ("claim", "finish"):
        cmd = commands.add_parser(mode)
        cmd.add_argument("--id", type=int, required=True)
        cmd.add_argument("--task", required=True)
        cmd.add_argument("--batch", required=True)
        if mode == "claim":
            cmd.add_argument("--action", required=True)
            cmd.add_argument("--enqueue-maintenance", action="store_true")
            cmd.add_argument("--confirm", action="store_true", required=True)
    args = cli.parse_args()
    if args.cmd != "observe" and not 0 < args.id < 2**63:
        cli.error("invalid id")
    return args


async def run(args):
    """仅输出脱敏结果。认领没有成功回执时必须停下并检查状态，不可重新执行。"""
    settings = get_settings()
    if args.cmd != "claim":
        body = sys.stdin.buffer.read(65537)
        if len(body) > 65536:
            raise ValueError("oversized receipt")
    async with AsyncSessionLocal() as db:
        if args.cmd == "observe":
            count = await observe(db, settings, Report.model_validate_json(body))
            print("observations:", count)
            return
        if args.cmd == "claim":
            result = await claim(
                db,
                settings,
                str(args.id),
                args.task,
                args.batch,
                args.action,
                enqueue_maintenance=args.enqueue_maintenance,
            )
        else:
            result = await finish(
                db, settings, str(args.id), args.task, args.batch, Receipt.model_validate_json(body)
            )
        print(result.model_dump_json())


async def main():
    """短事务内完成回执校验，禁止打印底层数据库异常和未校验输入。"""
    try:
        await asyncio.wait_for(run(arguments()), timeout=20)
    except AppError as exc:
        raise SystemExit(exc.code) from None
    except (ValidationError, ValueError, SQLAlchemyError, TimeoutError) as exc:
        raise SystemExit(type(exc).__name__) from None
    finally:
        await engine.dispose()


if __name__ == "__main__":
    asyncio.run(main())
