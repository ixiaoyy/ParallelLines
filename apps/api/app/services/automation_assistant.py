"""管理中心 AI 只读建议：不访问候选、账户数据、日志原文，不调用执行器。"""

import asyncio
import json
import re
import secrets
from typing import Literal, get_args

import httpx
from fastapi import Request
from pydantic import BaseModel, ConfigDict, Field
from redis.exceptions import RedisError
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.config import Settings
from app.core.exceptions import AppError
from app.schemas.automation_workflows import (
    DayTime,
    Source,
    WorkflowDefinition,
    WorkflowEdge,
    WorkflowInput,
    WorkflowNode,
)
from app.services import ai_gateway
from app.services.openai_chat import extract_json_object
from app.services.workspace_ai import WorkspaceAi, ai_content_policy

SOURCE_NAMES = {
    "games": "游戏目录",
    "game_origins": "已公开外部游戏原站响应（需管理员在画布手选项目）",
    "covers": "游戏封面和上传图片关联",
    "toolbox": "工具箱公开索引",
    "community": "圈子栏目回执",
    "selection": "什么动静本地选片",
    "hot_lists": "工作台热榜快照",
    "sites": "站点首页响应",
    "project_versions": "上游项目正式版本",
    "project_licenses": "上游仓库许可证文件与 SPDX 标识（仅供人工核对）",
}
PRIVATE = re.compile(
    r"https?://|[\w.+-]+@[\w.-]+|(?:token|password|authorization|api[_ -]?key|密钥|密码)\s*[:=：]"
    r"|\bBearer\s+|\bsk-[A-Za-z0-9_-]{12,}|(?<!\d)1[3-9]\d{9}(?!\d)",
    re.I,
)


class AutomationAssistantInput(WorkflowInput):
    mode: Literal["draft", "failure", "impact"]
    text: str = Field(min_length=1, max_length=1200)
    model: str = Field(pattern=r"^[a-zA-Z0-9][a-zA-Z0-9._/-]{0,79}$")
    confirmed: Literal[True]
    request_id: str = Field(pattern="^[a-f0-9]{32}$")


class AutomationAssistantOutput(BaseModel):
    explanation: str
    definition: WorkflowDefinition | None = None


class _Proposal(BaseModel):
    model_config = ConfigDict(extra="forbid", strict=True, str_strip_whitespace=True)
    name: str = Field(min_length=1, max_length=96)
    source: Source
    daily_at: DayTime | None = None
    rules: list[dict[str, object]] = Field(max_length=13)
    explanation: str = Field(min_length=1, max_length=1000)


def prompt(body: AutomationAssistantInput) -> str:
    """仅发送用户在确认框看到的文字与固定任务指引，不附加任何后台记录。"""
    if PRIVATE.search(body.text):
        raise AppError(
            "assistant_private_input", "请去掉网址、联系方式和凭据后再提交。", status_code=422
        )
    ai_content_policy().check_input(body.text)
    if body.mode == "draft":
        labels = ", ".join(f"{code}={SOURCE_NAMES[code]}" for code in get_args(Source))
        instruction = (
            "用一条只读的管理流程回应，不执行操作。只返回一个 JSON 对象，字段为 name、source、"
            "daily_at、rules 和 explanation。用提问语言写名称与说明。source 只可选择："
            + labels
            + "。"
            "未要求定时或本机选片时 daily_at 为 null，否则为北京时间 HH:mm。"
            "rules 是按顺序的数组，最多 13 项。每项只允许以下形式："
            '{"kind":"filter","field":"title","operation":"contains","text":"条件"}、'
            '{"kind":"distinct","field":"key"}、'
            '{"kind":"order","field":"title","operation":"ascending"}、'
            '{"kind":"limit","limit":20}。筛选 operation 还可用 excludes、equals，'
            "排序还可用 descending。"
            "field 可选 key/title/url/state/category/version，limit 为 1 至 500。"
            "game_origins 另支持 http_status，project_licenses 另支持 spdx。不得生成巡检项目编号。"
            "读取、差异比对和人工复核已由系统提供，不可加入 rules。"
            "不能添加脚本、网址、自动发布或部署。"
        )
    else:
        target = "解释错误及下一步检查顺序" if body.mode == "failure" else "说明变更影响和复核要点"
        instruction = (
            f"请用提问语言为运营人员{target}，限 600 字。"
            "只依据所给文本，区分已知和推测；只给建议，不生成命令、链接、脚本或声称已操作。"
        )
    text = instruction + "\n需求文本：" + json.dumps(body.text, ensure_ascii=False)
    if len(text.encode()) > 8192:
        raise AppError("assistant_input_limit", "请缩短描述后再提交。", status_code=413)
    return text


def parse(mode: str, reply: str) -> AutomationAssistantOutput:
    """重新审核解码文本并以服务端白名单构造连线。不能添加外部执行节点或修改存储。"""
    if mode != "draft":
        if not reply.strip() or len(reply) > 3000:
            raise AppError("assistant_reply_invalid", "未能取得可用的解释。", status_code=502)
        ai_content_policy().check_input(reply)
        return AutomationAssistantOutput(explanation=reply.strip())
    raw = extract_json_object(reply, error_prefix="assistant", service_label="流程助手")
    try:
        proposal = _Proposal.model_validate(raw)
        nodes = [WorkflowNode(id="source", kind="source")]
        for number, rule in enumerate(proposal.rules):
            if rule.get("kind") not in ("filter", "distinct", "order", "limit") or "id" in rule:
                raise ValueError("unsupported_node")
            nodes.append(WorkflowNode.model_validate({"id": f"step_{number}", **rule}))
        nodes += [
            WorkflowNode(id="changes", kind="changes"),
            WorkflowNode(id="review", kind="review"),
        ]
        edges = [WorkflowEdge(start=a.id, end=b.id) for a, b in zip(nodes, nodes[1:], strict=False)]
        definition = WorkflowDefinition(
            name=proposal.name,
            source=proposal.source,
            daily_at=proposal.daily_at,
            nodes=nodes,
            edges=edges,
        )
        visible = "\n".join([proposal.name, proposal.explanation, *(n.text or "" for n in nodes)])
        if PRIVATE.search(visible):
            raise ValueError("invalid_text")
    except ValueError:
        raise AppError(
            "assistant_graph_invalid", "模型未返回符合限制的流程，请调整描述。", status_code=502
        ) from None
    ai_content_policy().check_input(visible)
    return AutomationAssistantOutput(explanation=proposal.explanation, definition=definition)


async def default_model(settings: Settings) -> str:
    """显式启用后仅读取当前网关默认模型，不签发消费票据。"""
    if not settings.admin_automation_ai_enabled:
        raise AppError("admin_assistant_disabled", "管理中心 AI 尚未启用。", status_code=503)
    broker = WorkspaceAi(settings)
    async with broker.client() as client:
        policy = await broker.models(client)
    return str(policy["default_model"])


async def complete_advice(
    request: Request, settings: Settings, session: AsyncSession, token: str,
    *, model: str, text: str, request_id: str,
) -> str:
    """管理员确认后复用主站单次票据、本人额度和审核链。模型变化或重复请求均不扣第二次费用。"""
    if not settings.admin_automation_ai_enabled:
        raise AppError("admin_assistant_disabled", "管理中心 AI 尚未启用。", status_code=503)
    claims = await ai_gateway.session_claims(session, settings, token)
    await session.close()
    broker = WorkspaceAi(settings)
    selected = await default_model(settings)
    if model != selected:
        raise AppError("admin_model_changed", "默认模型已变化，请重新确认。", status_code=409)
    owner = secrets.token_urlsafe(18)
    await broker.acquire(claims["sub"], owner)
    try:
        if await request.is_disconnected():
            raise AppError("workspace_ai_interrupted", "请求已取消。", status_code=502)
        # 一次请求只保留用户及随机标识，不缓存问题和回答。异常时也不自动重试模型。
        key = f"workspace:ai:admin:{claims['sub']}:{request_id}"
        if not await broker.redis.set(key, "1", nx=True, ex=86400):
            raise AppError(
                "admin_request_repeated", "请求已提交过，未重复调用模型。", status_code=409
            )
        wire = ai_gateway.chat_payload(model, [{"role": "user", "content": text}])
        async with asyncio.timeout(18):
            return await ai_gateway.complete_reply(broker, claims, wire)
    except (httpx.HTTPError, TimeoutError, RedisError):
        raise AppError(
            "admin_assistant_interrupted", "回答中断，未自动重试。", status_code=502
        ) from None
    finally:
        await broker.release(claims["sub"], owner)
