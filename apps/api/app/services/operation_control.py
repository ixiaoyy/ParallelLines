"""只登记操作，不产生第二个调度者。原执行者在受控环境内一次性认领。"""

import asyncio
import re
from datetime import timedelta

from sqlalchemy import select, update
from sqlalchemy.exc import IntegrityError
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.config import Settings
from app.core.exceptions import AppError, ConflictError, NotFoundError, ValidationError
from app.core.permissions import is_admin
from app.db.base import as_utc_datetime, utcnow
from app.models.background_job import BackgroundJob
from app.models.operation import TaskOperation as Op
from app.models.operation import TaskPolicy
from app.models.user import User
from app.repositories.operation_center import linked_jobs
from app.schemas.backups import BackupCreateRequest
from app.schemas.operations import Receipt, Report, Request, SlotChange, Ticket
from app.services.automation_workflows import audit
from app.services.background_jobs import BackgroundJobService
from app.services.backups import BackupService
from app.services.community_control import OWNER
from app.services.community_schedule import CONTENT_TIMES, due_content_slots
from app.services.operation_board import live, ticket_view
from app.services.operation_catalog import DONGJING_DAILY, DONGJING_TIME, catalog
from app.services.workspace_hot_lists import FRESH_TTL_SECONDS, get_hot_list_snapshot

OPEN = ("requested", "approved", "claimed")
MAINTENANCE = {"create_site_backup", "rebuild_search_index"}


def enabled(settings: Settings):
    """开关关闭时不访问策略表；原队列和旧调度不依赖申请入口。"""
    if not (settings.admin_operations_enabled and settings.admin_automation_enabled):
        raise AppError("operations_disabled", "原任务管理尚未启用", status_code=503)


def entry(settings: Settings, key: str):
    """所有写路径均按服务端登记表限制任务。"""
    enabled(settings)
    item = catalog(settings).get(key)
    if not item:
        raise NotFoundError("task_missing", "未登记的任务")
    return item


async def save(db: AsyncSession):
    """首次并发插入由唯一键裁决；不尝试重放未知结果的请求。"""
    try:
        await db.commit()
    except IntegrityError as exc:
        await db.rollback()
        raise ConflictError("operation_conflict", "登记冲突，请刷新核对原批次") from exc


async def change_slots(
    db: AsyncSession, settings: Settings, key: str, actor: str, body: SlotChange
):
    """在同一个原执行器锁下核对版本、快照依赖和在途时段，空数组表示暂停。"""
    item = entry(settings, key)
    # 自动选片不依赖圈子心跳，唯一执行时间与本机调度一致。空数组立即暂停。
    if key == DONGJING_DAILY:
        if body.slots not in ([], [DONGJING_TIME]):
            raise ValidationError("invalid_slot", "仅支持每天 10:00 或暂停")
        row = await db.scalar(
            select(TaskPolicy).where(TaskPolicy.task_key == key).with_for_update()
        )
        if (row.version if row else 0) != body.version:
            raise ConflictError("policy_changed", "时段已被修改，请刷新核对")
        if not row:
            row = TaskPolicy(task_key=key)
            db.add(row)
        previous = row.slots or []
        row.slots = body.slots
        row.version = body.version + 1
        audit(
            db, actor, "slots", "native_task", key,
            version=row.version, previous=previous, slots=row.slots,
        )
        await save(db)
        return row.version
    if item.mode != "channel":
        raise ValidationError("schedule_owner", "只允许配置已登记的圈子栏目")
    keys = [OWNER, key, "circle_hot_search", "circle_weibo_snapshot"]
    policies = {
        p.task_key: p
        for p in await db.scalars(
            select(TaskPolicy)
            .where(TaskPolicy.task_key.in_(keys))
            .order_by(TaskPolicy.task_key)
            .with_for_update()
        )
    }
    now = utcnow()
    if not live(policies.get(OWNER), now):
        raise ConflictError("owner_offline", "原执行器未接入或心跳已过期")
    row = policies.get(key)
    if (row.version if row else 0) != body.version:
        raise ConflictError("policy_changed", "时段已被修改，请刷新核对")
    # 当前时段保护窗口内不允许撤销或补发；调整别的时段不受影响。
    old = row.slots if row and row.slots is not None else CONTENT_TIMES
    slots = sorted(body.slots)
    for slot in due_content_slots(now, now - timedelta(hours=1)):
        if slot.strftime("%H:%M") in set(old) ^ set(slots):
            raise ConflictError("slot_active", "当前时段开始后 30 分钟内不能改变该时段")
    plan = {name: p.slots for name, p in policies.items() if p.slots is not None}
    plan[key] = slots
    if set(plan.get("circle_hot_search", CONTENT_TIMES)) - set(
        plan.get("circle_weibo_snapshot", CONTENT_TIMES)
    ):
        raise ConflictError("snapshot_required", "热搜话题依赖同一时段的微博快照，请先调整关联栏目")
    if not row:
        row = TaskPolicy(task_key=key)
        db.add(row)
    row.version = body.version + 1
    row.slots = slots
    audit(
        db, actor, "slots", "native_task", key, version=row.version, previous=list(old), slots=slots
    )
    await save(db)
    return row.version


async def submit(
    db: AsyncSession, settings: Settings, key: str, actor: str, body: Request
) -> Ticket:
    """串行化同一任务的申请。同批永久复用，跨批不能覆盖仍待确认或执行中的操作。"""
    item = entry(settings, key)
    if body.action not in item.actions:
        raise ValidationError("operation_not_allowed", "该任务没有这个操作入口")
    now = utcnow()
    refresh = body.action == "refresh"
    if refresh and (not settings.admin_automation_network_enabled or not settings.redis_url):
        raise ValidationError("operation_network_off", "请核对联网开关和共享缓存")
    if body.action in ("publish", "rollback") and item.mode == "project":
        pattern = "[a-f0-9]{80}" if body.action == "rollback" else "[a-f0-9]{40}"
        if not re.fullmatch(pattern, body.batch):
            raise ValidationError("release_target", "必须提供完整的目标提交号")
    if refresh and body.batch != str(int(now.timestamp()) // FRESH_TTL_SECONDS):
        raise ConflictError("stale_refresh", "刷新时段已变化，请重新确认")
    policy = await db.scalar(select(TaskPolicy).where(TaskPolicy.task_key == key).with_for_update())
    last = await db.scalar(
        select(Op).where(Op.task_key == key).order_by(Op.id.desc()).limit(1).with_for_update()
    )
    # 同一目标的发布与回退不是同一业务批次。回退须绑定刚刚观测到的来源版本；
    # 两个完整提交号正好 80 位，同一版本转换只允许一次，不用随机数规避防重。
    batch = body.batch
    if body.action == "rollback":
        origin = policy.observation.get("revision") if policy and policy.observation else None
        if (
            not origin
            or origin != body.batch[:40]
            or not policy.heartbeat_at
            or now - as_utc_datetime(policy.heartbeat_at) > timedelta(minutes=15)
        ):
            raise ConflictError("missing_origin", "回退前请先更新运行版本观测")
    prior = await db.scalar(
        select(Op).where(Op.task_key == key, Op.batch == batch).with_for_update()
    )
    if prior:
        if prior.action != body.action:
            raise ConflictError("batch_conflict", "本批次已用于其他操作")
        return ticket_view(prior, await linked_jobs(db, [prior]))
    if (
        policy
        and policy.observation
        and body.action in ("publish", "rollback")
        and policy.observation.get("revision") == batch[-40:]
    ):
        raise ConflictError("already_installed", "最近观测已是目标版本，请先核实运行版本")
    if last and ticket_view(last, await linked_jobs(db, [last])).status in OPEN:
        raise ConflictError("task_busy", "原批次尚未结束，先核对回执")
    if (
        refresh
        and last
        and now - as_utc_datetime(last.created_at) < timedelta(seconds=FRESH_TTL_SECONDS)
    ):
        return ticket_view(last)
    if not policy:
        db.add(TaskPolicy(task_key=key))
    row = Op(
        task_key=key,
        batch=batch,
        action=body.action,
        requested_by=actor,
        status="claimed" if refresh else "requested",
        approved_by=actor if refresh else None,
        claimed_at=now if refresh else None,
    )
    db.add(row)
    audit(db, actor, "request", "native_task", key, batch=batch, operation=body.action)
    # 先提交唯一批次，释放所有锁。只有成功插入的请求能刷新上游。
    await save(db)
    if refresh:
        try:
            async with asyncio.timeout(12):
                snapshot = await get_hot_list_snapshot(
                    settings, key.removeprefix("hot_"), force_refresh=True
                )
            result = Receipt(
                result="failed" if snapshot.stale else "succeeded", count=len(snapshot.items)
            )
        except (TimeoutError, AppError):
            result = Receipt(result="failed")
        return await finish(db, settings, row.id, key, body.batch, result)
    return ticket_view(row)


async def locked(db: AsyncSession, ident: str) -> Op:
    """按单一操作编号加短锁，所有状态变更均重查数据库。"""
    row = await db.scalar(
        select(Op).where(Op.id == ident).with_for_update().execution_options(populate_existing=True)
    )
    if not row:
        raise NotFoundError("operation_missing", "未找到操作")
    return row


async def decide(
    db: AsyncSession, settings: Settings, ident: str, actor: str, approve: bool
) -> Ticket:
    """网页批准仅允许原执行者认领。撤回不能中断已经领走的操作。"""
    enabled(settings)
    row = await locked(db, ident)
    if row.status not in (("requested",) if approve else ("requested", "approved")):
        raise ConflictError("decision_changed", "该申请状态已变化，请重新核对")
    if approve:
        if row.action not in entry(settings, row.task_key).actions:
            raise ConflictError("entry_changed", "任务归属已变化")
        row.approved_by = actor
        row.status = "approved"
    else:
        row.finished_at = utcnow()
        row.status = "cancelled"
    audit(db, actor, row.status, "native_operation", ident)
    await save(db)
    return ticket_view(row)


async def claim(
    db: AsyncSession,
    settings: Settings,
    ident: str,
    key: str,
    batch: str,
    action: str,
    *,
    enqueue_maintenance: bool = False,
) -> Ticket:
    """只能由原运维端明确认领指定任务、批次和动作；中断后不自动释放执行权。"""
    item = entry(settings, key)
    row = await locked(db, ident)
    if (
        (row.task_key, row.batch, row.action, row.status) != (key, batch, action, "approved")
        or action not in item.actions
        or action == "refresh"
        or (key in MAINTENANCE) != enqueue_maintenance
    ):
        raise ConflictError("claim_denied", "未批准、已领取或目标不一致")
    # 原入口操作前再次比对最近观测：审批期间其他发布可能已完成。
    if action in ("publish", "rollback") and item.mode == "project":
        policy = await db.scalar(select(TaskPolicy).where(TaskPolicy.task_key == key))
        state = policy.observation if policy else None
        if action == "rollback" and (
            not state
            or state.get("revision") != batch[:40]
            or not policy.heartbeat_at
            or utcnow() - as_utc_datetime(policy.heartbeat_at) > timedelta(minutes=15)
        ):
            raise ConflictError("origin_changed", "回退的来源版本已变更或观测过期")
        if state and state.get("revision") == batch[-40:]:
            raise ConflictError("already_installed", "最近观测已是目标版本，请先核实运行版本")
    ids = {row.requested_by, row.approved_by}
    users = list(await db.scalars(select(User).where(User.id.in_(ids))))
    if len(users) != len(ids) or any(
        not is_admin(user) or user.status != "active" for user in users
    ):
        raise ConflictError("operator_changed", "申请或批准身份已失效")
    # 行锁之外再核对原状态；只有成功改变这一行的调用方可收到执行许可。
    changed = await db.execute(
        update(Op)
        .where(Op.id == ident, Op.status == "approved")
        .values(claimed_at=utcnow(), status="claimed")
        .execution_options(synchronize_session=False)
    )
    if changed.rowcount != 1:
        raise ConflictError("already_claimed", "已经由原入口认领")
    await db.refresh(row)
    if enqueue_maintenance:
        # 仅原运维明确要求时入原有维护队列。与认领同一事务，不让网页创建备份或重建索引。
        if await db.scalar(
            select(BackgroundJob.id)
            .where(BackgroundJob.task_name == key, BackgroundJob.status.in_(("running", "queued")))
            .limit(1)
            .with_for_update()
        ):
            raise ConflictError("native_busy", "原队列已有同类在途任务")
        if key == "create_site_backup":
            operator = next(u for u in users if u.id == row.approved_by)
            _, job_id = await BackupService(db, settings).queue_site_backup(
                operator, BackupCreateRequest()
            )
        else:
            job = await BackgroundJobService(db).enqueue(
                "rebuild_search_index",
                queue="maintenance",
                idempotency_key="operation:index:" + ident,
                max_attempts=1,
                commit=False,
            )
            job_id = job.id
        row.status = "linked"
        row.receipt = {"run": job_id}
    audit(db, None, "claim", "native_operation", ident)
    await save(db)
    return ticket_view(row)


async def finish(
    db: AsyncSession, settings: Settings, ident: str, key: str, batch: str, receipt: Receipt
) -> Ticket:
    """原入口核实后提交终态。重复提交相同回执可以安全返回，禁止篡改。"""
    item = entry(settings, key)
    row = await locked(db, ident)
    if (row.task_key, row.batch) != (key, batch):
        raise ConflictError("receipt_target", "操作与批次不匹配")
    data = receipt.model_dump(mode="json")
    if row.receipt == data and row.status == receipt.result:
        return ticket_view(row)
    if row.status != "claimed":
        raise ConflictError("receipt_denied", "未领取或已经结案")
    if (
        item.mode == "project"
        and row.action in ("publish", "rollback")
        and receipt.result == "succeeded"
        and receipt.revision != batch[-40:]
    ):
        raise ConflictError("release_mismatch", "实际版本与申请版本不一致")
    row.receipt = data
    row.status = receipt.result
    row.finished_at = utcnow()
    audit(db, None, "receipt", "native_operation", ident, result=row.status)
    await save(db)
    return ticket_view(row)


async def observe(db: AsyncSession, settings: Settings, report: Report) -> int:
    """仅本机受控命令导入原执行者状态，拒绝越界来源、时间倒退和同刻矛盾证据。"""
    enabled(settings)
    tasks = catalog(settings)
    stamp = as_utc_datetime(report.observed_at).replace(microsecond=0)
    if stamp > utcnow() + timedelta(seconds=30):
        raise ValidationError("future_report", "观测时间在未来")
    if any(k not in tasks or tasks[k].origin != report.origin for k in report.items):
        raise ValidationError("invalid_origin", "未登记的观测来源")
    rows = {
        p.task_key: p
        for p in await db.scalars(
            select(TaskPolicy)
            .where(TaskPolicy.task_key.in_(report.items.keys()))
            .order_by(TaskPolicy.task_key)
            .with_for_update()
        )
    }
    count = 0
    for key, obs in report.items.items():
        row = rows.get(key)
        data = obs.model_dump(mode="json")
        if row and row.heartbeat_at:
            old = as_utc_datetime(row.heartbeat_at)
            if old == stamp and row.observation == data:
                continue
            if old >= stamp:
                raise ConflictError("stale_observation", "已有相同时间或更新的回执")
        if not row:
            row = TaskPolicy(task_key=key)
            db.add(row)
        row.observation = data
        row.heartbeat_at = stamp
        count += 1
    await save(db)
    return count


async def history(
    db: AsyncSession, settings: Settings, key: str, before: int | None
) -> list[Ticket]:
    """单任务按大整数编号倒序翻页，预取一项判断是否还有下一页。"""
    entry(settings, key)
    stmt = select(Op).where(Op.task_key == key)
    if before is not None:
        stmt = stmt.where(Op.id < str(before))
    rows = list(await db.scalars(stmt.order_by(Op.id.desc()).limit(21)))
    linked = await linked_jobs(db, rows)
    return [ticket_view(row, linked) for row in rows]
