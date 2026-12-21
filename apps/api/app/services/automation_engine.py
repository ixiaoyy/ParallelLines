"""同一套受控节点用于只读试运行和已授权的队列执行，不执行用户代码。"""

from dataclasses import dataclass

from sqlalchemy.ext.asyncio import AsyncSession

from app.core.config import Settings
from app.core.exceptions import ValidationError
from app.repositories.automation_workflows import last_candidates
from app.schemas.automation_workflows import (
    CandidatePreview,
    WorkflowDefinition,
    WorkflowNode,
    WorkflowPreview,
    WorkflowStep,
    WorkflowTrial,
)
from app.services.automation_origins import selected_origins
from app.services.automation_sources import NETWORK, Row, check_source, collect
from app.services.automation_workflows import workflow


@dataclass
class Batch:
    rows: list[CandidatePreview]
    steps: list[WorkflowStep]
    source_count: int


def transform(node: WorkflowNode, rows: list[Row]) -> list[Row]:
    """不改写来源记录；空字段不参与去重，同值排序沿用输入次序。"""
    field = node.field or ""
    if node.kind == "limit" and node.limit is not None:
        return rows[: node.limit]
    if node.kind == "order":
        return sorted(
            rows,
            key=lambda row: row.get(field, "").casefold(),
            reverse=node.operation == "descending",
        )
    if node.kind == "distinct":
        keys: set[str] = set()
        result = []
        for row in rows:
            key = row.get(field, "").strip()
            if key and key in keys:
                continue
            if key:
                keys.add(key)
            result.append(row)
        return result
    if node.kind == "filter" and node.text is not None:
        text = node.text.casefold()
        result = []
        for row in rows:
            value = row.get(field, "").casefold()
            if (
                (node.operation == "contains" and text in value)
                or (node.operation == "excludes" and text not in value)
                or (node.operation == "equals" and value == text)
            ):
                result.append(row)
        return result
    raise ValidationError("automation_node_invalid", "不支持的流程节点")


async def changes(
    db: AsyncSession,
    workflow_id: str | None,
    spec: WorkflowDefinition,
    rows: list[Row],
) -> list[CandidatePreview]:
    """先按来源稳定键归并，再批量查最近记录及已通过基线；拒绝一个键指向冲突内容。"""
    unique: dict[str, Row] = {}
    for row in rows:
        key = row["key"]
        if key in unique and unique[key] != row:
            raise ValidationError(
                "automation_conflict", "同一来源编号有多种内容，请先去重或核对来源"
            )
        unique[key] = row
    latest, approved = {}, {}
    if workflow_id:
        # 每批至多 500 个键，全部批次沿用同一会话与源顺序。
        keys = list(unique)
        for i in range(0, len(keys), 500):
            group = keys[i : i + 500]
            latest.update(
                await last_candidates(db, workflow_id, spec.source, group, approved=False)
            )
            approved.update(
                await last_candidates(db, workflow_id, spec.source, group, approved=True)
            )
    result = []
    for key, current in unique.items():
        previous = latest.get(key)
        if previous and previous.after_data == current:
            continue
        baseline = approved.get(key)
        result.append(
            CandidatePreview(
                item_key=key,
                before_data=baseline.after_data if baseline else None,
                after_data=current,
            )
        )
    return result


async def evaluate(
    db: AsyncSession,
    workflow_id: str | None,
    spec: WorkflowDefinition,
    records: list[Row],
) -> Batch:
    """严格按已验证连线逐节点处理，保留真实进出条数；不向业务表应用任何变更。"""
    steps = []
    candidates: list[CandidatePreview] = []
    rows = records
    for node in spec.ordered_nodes():
        before = len(rows)
        if node.kind == "source":
            before = 0
        elif node.kind == "changes":
            candidates = await changes(db, workflow_id, spec, rows)
            rows = [item.after_data for item in candidates]
        elif node.kind != "review":
            rows = transform(node, rows)
        steps.append(
            WorkflowStep(node_id=node.id, kind=node.kind, count_in=before, count_out=len(rows))
        )
    return Batch(rows=candidates, steps=steps, source_count=len(records))


async def preview(db: AsyncSession, settings: Settings, request: WorkflowTrial) -> WorkflowPreview:
    """试运行最多返回 12 个差异样本，不入队、不留存输入、不更改计划。"""
    if request.workflow_id:
        if int(request.workflow_id) >= 2**63:
            raise ValidationError("invalid_workflow", "流程编号无效")
        await workflow(db, request.workflow_id)
    spec = request.definition
    origins = None
    if spec.source == "game_origins":
        check_source(settings, spec.source)
        origins = await selected_origins(db, spec.origin_ids)
    if spec.source in NETWORK or spec.source == "hot_lists":
        # 预览只读。访问外部站点前释放身份查询占用的连接，随后按需重新读取基线。
        await db.close()
    rows = await collect(db, settings, spec.source, request.selection, origins=origins)
    batch = await evaluate(db, request.workflow_id, spec, rows)
    return WorkflowPreview(
        steps=batch.steps,
        sample=batch.rows[:12],
        candidate_count=len(batch.rows),
        source_count=batch.source_count,
    )
