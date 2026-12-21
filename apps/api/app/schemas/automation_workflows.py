"""持久化的流程定义和操作合同。来源、节点、字段和连线均在服务端校验。"""

from datetime import datetime
from typing import Annotated, Literal, Self

from pydantic import BaseModel, ConfigDict, Field, model_validator

Source = Literal[
    "games",
    "game_origins",
    "covers",
    "toolbox",
    "hot_lists",
    "project_versions",
    "project_licenses",
    "sites",
    "community",
    "selection",
]
NodeKind = Literal["source", "filter", "distinct", "order", "limit", "changes", "review"]
FieldName = Literal["title", "url", "category", "state", "version", "key", "http_status", "spdx"]
NodeId = Annotated[str, Field(pattern="^[a-z][a-z0-9_]{0,31}$")]
ReviewState = Literal["pending", "needs_evidence", "approved", "rejected"]
DayTime = Annotated[str, Field(pattern="^([01][0-9]|2[0-3]):[0-5][0-9]$")]
MAX_ORIGINS = 12
CatalogId = Annotated[str, Field(pattern="^[1-9][0-9]{0,18}$")]


class WorkflowInput(BaseModel):
    model_config = ConfigDict(extra="forbid", str_strip_whitespace=True, strict=True)


class WorkflowNode(WorkflowInput):
    id: NodeId
    kind: NodeKind
    field: FieldName | None = None
    operation: Literal["contains", "excludes", "equals", "ascending", "descending"] | None = None
    text: Annotated[str, Field(min_length=1, max_length=100)] | None = None
    limit: Annotated[int, Field(ge=1, le=500)] | None = None

    @model_validator(mode="after")
    def check_options(self) -> Self:
        """按节点职责拒绝缺字段及无效参数，避免显示规则和实际执行不一致。"""
        data = {
            name
            for name in ("field", "operation", "text", "limit")
            if getattr(self, name) is not None
        }
        required = {
            "filter": {"field", "operation", "text"},
            "order": {"field", "operation"},
            "distinct": {"field"},
            "limit": {"limit"},
        }.get(self.kind, set())
        if data != required:
            raise ValueError("节点参数不完整或与节点类型不匹配")
        if self.kind == "filter" and self.operation not in ("contains", "excludes", "equals"):
            raise ValueError("筛选条件无效")
        if self.kind == "order" and self.operation not in ("ascending", "descending"):
            raise ValueError("排序方向无效")
        return self


class WorkflowEdge(WorkflowInput):
    start: NodeId
    end: NodeId


class WorkflowDefinition(WorkflowInput):
    name: str = Field(min_length=1, max_length=96)
    source: Source
    daily_at: DayTime | None = None
    nodes: list[WorkflowNode] = Field(min_length=3, max_length=16)
    edges: list[WorkflowEdge] = Field(min_length=2, max_length=15)
    # 仅记运营人员选择的目录编号，绝不将网址、凭据或响应写入版本定义。
    origin_ids: list[CatalogId] = Field(
        default_factory=list, max_length=MAX_ORIGINS, exclude_if=lambda ids: not ids
    )

    @model_validator(mode="after")
    def check_graph(self) -> Self:
        """首版只允许从单一来源顺序流向差异比对和人工复核；不允许循环、断点或旁路写入。"""
        if self.source == "selection" and self.daily_at is not None:
            raise ValueError("本机选片结果只能手动导入")
        if self.origin_ids:
            if self.source != "game_origins":
                raise ValueError("只有游戏原站巡检可以选择目录编号")
            if len(set(self.origin_ids)) != len(self.origin_ids) or any(
                int(item) >= 2**63 for item in self.origin_ids
            ):
                raise ValueError("目录编号重复或超出范围")
        # 来源特有字段不能套在其他数据上，避免把缺字段误判成筛选通过。
        for node in self.nodes:
            if node.field == "http_status" and self.source != "game_origins":
                raise ValueError("HTTP 状态码只用于游戏原站巡检")
            if node.field == "spdx" and self.source != "project_licenses":
                raise ValueError("SPDX 标识只用于上游许可证")
        if len(self.edges) != len(self.nodes) - 1 or len({node.id for node in self.nodes}) != len(
            self.nodes
        ):
            raise ValueError("节点编号或连线无效")
        kinds = [node.kind for node in self.nodes]
        if any(kinds.count(kind) != 1 for kind in ("source", "changes", "review")):
            raise ValueError("必须各有一个来源、差异比对和人工复核节点")
        order = self.ordered_nodes()
        if [node.kind for node in order[-2:]] != ["changes", "review"]:
            raise ValueError("流程必须以差异比对和人工复核结束")
        return self

    def ordered_nodes(self) -> list[WorkflowNode]:
        """沿显式连线返回执行顺序；每个节点必须且只能访问一次。"""
        nodes = {item.id: item for item in self.nodes}
        edges = {edge.start: edge.end for edge in self.edges}
        key = next(node.id for node in self.nodes if node.kind == "source")
        ordered = []
        while key:
            node = nodes.pop(key, None)
            if node is None:
                raise ValueError("存在循环或不存在的节点")
            ordered.append(node)
            key = edges.pop(key, None)
        if nodes or edges:
            raise ValueError("所有节点必须连接到同一条路径")
        return ordered


class WorkflowEdit(WorkflowInput):
    expected_version: int = Field(ge=1)
    definition: WorkflowDefinition


class WorkflowSwitch(WorkflowInput):
    expected_version: int = Field(ge=1)
    enabled: bool


class WorkflowRestore(WorkflowInput):
    expected_version: int = Field(ge=1)
    revision: int = Field(ge=1)


class SelectionEntry(WorkflowInput):
    """仅接收操作者确认提交的选题摘要；无图片、原始检索内容、用户资料及授权默认值。"""

    title: str = Field(min_length=1, max_length=160)
    url: str = Field(min_length=9, max_length=512)
    category: str = Field(max_length=60, default="")
    state: Literal["priority", "alternative", "hold", "reject", "unreviewed"] = "unreviewed"


class WorkflowTrial(WorkflowInput):
    definition: WorkflowDefinition
    workflow_id: str | None = Field(default=None, pattern="^[1-9][0-9]{0,18}$")
    selection: list[SelectionEntry] = Field(default_factory=list, max_length=200)


class WorkflowLaunch(WorkflowInput):
    expected_version: int = Field(ge=1)
    request_id: str = Field(pattern="^[a-f0-9]{32}$")
    selection: list[SelectionEntry] = Field(default_factory=list, max_length=200)


class WorkflowInfo(BaseModel):
    id: str
    name: str
    source: Source
    current_version: int
    lock_version: int
    enabled: bool
    daily_at: str | None
    next_run_at: datetime | None
    last_job_id: str | None
    updated_at: datetime


class WorkflowRevisionInfo(BaseModel):
    version: int
    definition: WorkflowDefinition
    created_by_id: str | None
    created_at: datetime


class WorkflowDetail(BaseModel):
    workflow: WorkflowInfo
    revision: WorkflowRevisionInfo


class WorkflowPage(BaseModel):
    items: list[WorkflowInfo]
    next_before: str | None


class WorkflowRevisionPage(BaseModel):
    items: list[WorkflowRevisionInfo]
    next_before: int | None


class WorkflowLaunchResult(BaseModel):
    job_id: str
    version: int
    reused: bool


class WorkflowSource(BaseModel):
    code: Source
    mode: Literal["database", "network", "cache", "local"]
    available: bool
    reason: str | None = None


class WorkflowCapabilities(BaseModel):
    enabled: bool
    assistant_enabled: bool
    sources: list[WorkflowSource]


class CandidateReview(WorkflowInput):
    expected_version: int = Field(ge=1)
    status: ReviewState
    note: str = Field(max_length=1000)

    @model_validator(mode="after")
    def reason_required(self) -> Self:
        """需要补证、拒绝或重新打开时必须给出原因。"""
        if self.status != "approved" and not self.note:
            raise ValueError("请说明复核原因")
        return self


class CandidateItem(BaseModel):
    id: str
    workflow_id: str
    workflow_version: int
    job_id: str
    source: Source
    item_key: str
    before_data: dict[str, str] | None
    after_data: dict[str, str]
    status: ReviewState
    version: int
    note: str
    reviewed_by_id: str | None
    reviewed_at: datetime | None
    created_at: datetime


class CandidatePage(BaseModel):
    items: list[CandidateItem]
    next_before: str | None


class WorkflowStep(BaseModel):
    node_id: NodeId
    kind: NodeKind
    count_in: int
    count_out: int


class CandidatePreview(BaseModel):
    item_key: str
    before_data: dict[str, str] | None
    after_data: dict[str, str]


class WorkflowPreview(BaseModel):
    steps: list[WorkflowStep]
    sample: list[CandidatePreview]
    candidate_count: int
    source_count: int
