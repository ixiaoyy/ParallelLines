"""仅在内存库和 MockTransport 验证管理中心巡检；禁止访问原站或真实上游。"""

import asyncio
import socket

import httpx
import pytest
from sqlalchemy import select

from app.db.base import as_utc_datetime
from app.models.automation import AutomationCandidate, AutomationWorkflow
from app.models.background_job import BackgroundJob
from app.models.catalog import CatalogCategory, CatalogProject
from app.services import automation_jobs as jobs
from app.services import automation_origins as origins
from app.services import automation_sources as sources
from tests.test_automation_workflows import definition, execute, submit

pytest_plugins = ["tests.test_automation_workflows"]


@pytest.fixture
async def external(setup_flows, monkeypatch):
    """所有 HTTP 请求均经过内存响应，域名解析也由测试提供。"""
    db, _, _ = setup_flows
    seen = []
    hosts = []
    replies = {}
    http_client = httpx.AsyncClient

    async def resolve(host, port, **kwargs):
        assert not db.in_transaction()
        assert port == 443
        hosts.append(host)
        addresses = ["93.184.216.34"]
        if host == "mixed.example.org":
            addresses.append("10.0.0.1")
        return [(socket.AF_INET, socket.SOCK_STREAM, 6, "", (ip, 443)) for ip in addresses]

    def request(req):
        assert not db.in_transaction()
        assert "cookie" not in req.headers and "authorization" not in req.headers
        seen.append(req)
        reply = replies[req.url.path]
        if isinstance(reply, Exception):
            raise reply
        return reply

    def create(**kwargs):
        assert kwargs["trust_env"] is False and kwargs["follow_redirects"] is False
        return http_client(transport=httpx.MockTransport(request), **kwargs)

    monkeypatch.setattr(asyncio.get_running_loop(), "getaddrinfo", resolve)
    monkeypatch.setattr(httpx, "AsyncClient", create)
    return seen, hosts, replies


async def test_shared_reader_preserves_toolbox_and_project_version_rows(external):
    """复用有界 JSON 读取后，原工具索引和版本结果仍按原有字段及顺序输出。"""
    seen, _, replies = external
    replies["/search-index.json"] = httpx.Response(200, json={
        "version": 1,
        "tools": [
            {"title": "图像处理", "url": "/image/compress"},
            {"title": "外部工具", "url": "https://example.org/tools/"},
        ],
    })
    releases = list(sources.UPSTREAM.items())
    for index, (_, repository) in enumerate(releases):
        # 管理端旧合同只要求 tag_name；不能引入用户订阅的额外发布字段要求。
        replies[f"/repos/{repository}/releases/latest"] = httpx.Response(
            200, json={"tag_name": f"v{index + 1}"}
        )
    assert await sources.external_rows("toolbox") == [
        {
            "key": sources.TOOL_ORIGIN + "/image/compress", "title": "图像处理",
            "url": sources.TOOL_ORIGIN + "/image/compress", "category": "builtin",
        },
        {
            "key": "https://example.org/tools/", "title": "外部工具",
            "url": "https://example.org/tools/", "category": "external",
        },
    ]
    assert await sources.external_rows("project_versions") == [
        {
            "key": repository, "title": name, "version": f"v{index + 1}",
            "url": "https://github.com/" + repository + "/releases/latest",
        }
        for index, (name, repository) in enumerate(releases)
    ]
    assert [request.url.host for request in seen] == [
        "tools.pingxingxian.space",
        *["api.github.com"] * len(releases),
    ]


def catalog(db):
    """同一条公开链接可以归属两个项目；另备隐藏、站内和不符合访问范围的样例。"""
    for model in (CatalogCategory, CatalogProject):
        model.__table__.create(db.get_bind())
    db.add(CatalogCategory(id="1", slug="visible", name="解谜"))
    db.add(CatalogCategory(id="2", slug="hidden", name="隐藏", is_visible=False))
    for ident, path in enumerate(
        (
            "ok#part",
            "ok",
            "moved",
            "gone",
            "busy",
            "unsupported",
            "slow",
            "mixed",
            "private",
            "internal",
            "hidden",
            "category-hidden",
        ),
        1,
    ):
        host = "mixed" if path == "mixed" else "play"
        suffix = "?token=never-show" if path == "private" else ""
        db.add(
            CatalogProject(
                id=str(ident),
                category_id="2" if ident == 12 else "1",
                slug=f"game-{ident}",
                name=f"示例 {ident}",
                is_visible=ident != 11,
                destination_kind="internal" if ident == 10 else "external",
                destination_url=f"https://{host}.example.org/{path}{suffix}",
            )
        )
    db.commit()


@pytest.mark.asyncio
async def test_public_origins_preview(setup_flows, client, external):
    """验证目录范围、去重、跳转、失败分类、无效地址和试运行只读。"""
    db, _, settings = setup_flows
    catalog(db)
    seen, hosts, replies = external
    spec = definition("手选巡检", "game_origins")
    spec["origin_ids"] = [str(i) for i in range(1, 13)]
    await submit(client, "POST", "/preview", 422, {"definition": spec})
    assert not seen and not hosts
    settings.admin_automation_network_enabled = True
    replies.update(
        {
            "/ok": httpx.Response(204),
            "/moved": httpx.Response(302, headers={"location": "https://unused.example.org/"}),
            "/gone": httpx.Response(410),
            "/busy": httpx.Response(429),
            "/unsupported": httpx.Response(405),
            "/slow": httpx.ReadTimeout("never-show"),
        }
    )
    trial = await submit(client, "POST", "/preview", 200, {"definition": spec})
    rows = [row["after_data"] for row in trial["sample"]]
    assert trial["source_count"] == trial["candidate_count"] == 12
    assert [row["state"] for row in rows] == [
        "responded",
        "responded",
        "redirect",
        "not_found",
        "restricted",
        "head_unsupported",
        "timed_out",
        "address_excluded",
        "address_excluded",
        "not_public",
        "not_public",
        "not_public",
    ]
    assert rows[3]["http_status"] == "410"
    assert "never-show" not in str(trial) and "mixed.example.org" not in str(trial)
    assert len(seen) == 6 and len(hosts) == 7
    for req in seen:
        assert req.method == "HEAD" and req.url.host == "93.184.216.34"
        assert req.headers["host"] == req.extensions["sni_hostname"] == "play.example.org"
        assert not req.url.fragment
    assert not db.scalar(select(AutomationCandidate.id))
    assert not db.scalar(select(BackgroundJob.id))


@pytest.mark.asyncio
async def test_scope_and_execution_recheck(setup_flows, client, external):
    """禁止传入自选网址或空范围；入队后下线的项目不再外连，不改变目录记录。"""
    db, adapter, settings = setup_flows
    catalog(db)
    settings.admin_automation_network_enabled = True
    seen, hosts, replies = external
    intro = definition("巡检一组", "game_origins")
    for ids in ([], ["1", "1"], ["https://example.org"], ["0"], [str(i) for i in range(1, 14)]):
        await submit(client, "POST", "/workflows", 422, {**intro, "origin_ids": ids})
    await submit(client, "POST", "/workflows", 422, {**definition(), "origin_ids": ["1"]})
    spec = {**intro, "origin_ids": ["1", "4"]}
    stored = await submit(client, "POST", "/workflows", 201, spec)
    assert stored["revision"]["definition"]["origin_ids"] == ["1", "4"]
    assert not seen and not hosts
    uri = "/workflows/" + stored["workflow"]["id"] + "/launch"
    await submit(client, "POST", uri, 202, {"expected_version": 1, "request_id": "a" * 32})
    db.get(CatalogProject, "1").is_visible = False
    db.commit()
    replies["/gone"] = httpx.Response(404)
    job = await execute(adapter)
    assert job.status == "succeeded", job.last_error
    assert len(seen) == 1 and seen[0].url.path == "/gone"
    items = (await submit(client, "GET", "/candidates?source=game_origins"))["items"]
    assert {row["after_data"]["state"] for row in items} == {"not_public", "not_found"}
    assert db.get(CatalogProject, "4").is_visible


@pytest.mark.asyncio
async def test_license_diff_and_rate_limit(setup_flows, client, external):
    """固定五个仓库，不访问下载链接；未识别、文件缺失与拒绝访问分开，正文不入库。"""
    db, adapter, settings = setup_flows
    seen, hosts, replies = external
    spec = definition("上游条款复核", "project_licenses", "09:00")
    await submit(client, "POST", "/preview", 422, {"definition": spec})
    assert not seen
    settings.admin_automation_network_enabled = True
    repos = list(sources.UPSTREAM.values())

    def license_doc(repo, spdx, revision):
        return httpx.Response(
            200,
            json={
                "license": {"spdx_id": spdx} if spdx else None,
                "path": "LICENSE",
                "sha": revision * 40,
                "content": "never-store",
                "download_url": "https://unused.example.org/",
                "html_url": f"https://github.com/{repo}/blob/main/LICENSE",
            },
        )

    paths = [f"/repos/{repo}/license" for repo in repos]
    for path, repo, spdx in zip(
        paths, repos, ["MIT", "NOASSERTION", None, "AGPL-3.0", "MIT"], strict=True
    ):
        replies[path] = license_doc(repo, spdx, "a")
    replies[paths[-1]] = httpx.Response(404)
    trial = await submit(client, "POST", "/preview", 200, {"definition": spec})
    rows = [item["after_data"] for item in trial["sample"]]
    assert [r["state"] for r in rows] == [
        "license_identified",
        "license_unrecognized",
        "license_unrecognized",
        "license_identified",
        "license_missing",
    ]
    assert rows[0]["spdx"] == "MIT" and "spdx" not in rows[1]
    assert "never-store" not in str(rows)
    assert [r.url.path for r in seen] == paths
    assert all(r.url.host == "api.github.com" and r.method == "GET" for r in seen)
    assert not hosts

    saved = await submit(client, "POST", "/workflows", 201, spec)
    ident = saved["workflow"]["id"]
    uri = f"/workflows/{ident}/launch"
    await submit(client, "POST", uri, 202, {"request_id": "b" * 32, "expected_version": 1})
    assert (await execute(adapter)).status == "succeeded"
    items = (await submit(client, "GET", "/candidates?source=project_licenses"))["items"]
    assert len(items) == 5
    first = next(row for row in items if row["item_key"] == repos[0])
    await submit(
        client,
        "PUT",
        "/candidates/" + first["id"],
        200,
        {"expected_version": 1, "status": "approved", "note": ""},
    )
    preview = {"definition": spec, "workflow_id": ident}
    assert (await submit(client, "POST", "/preview", 200, preview))["candidate_count"] == 0
    replies[paths[0]] = license_doc(repos[0], "MIT", "b")
    change = await submit(client, "POST", "/preview", 200, preview)
    assert change["candidate_count"] == 1
    assert change["sample"][0]["before_data"]["file_revision"] == "a" * 40
    assert change["sample"][0]["after_data"]["file_revision"] == "b" * 40
    replies[paths[1]] = httpx.Response(429)
    await submit(client, "POST", uri, 202, {"request_id": "c" * 32, "expected_version": 1})
    failed = await execute(adapter)
    assert failed.status == "dead" and failed.last_error == "automation:license_request_denied"
    assert len(list(db.scalars(select(AutomationCandidate)))) == 5
    detail = await submit(client, "GET", "/runs/" + failed.id)
    assert detail["run"]["reason"] == "license_request_denied"


@pytest.mark.asyncio
@pytest.mark.parametrize("source", ["game_origins", "project_licenses"])
async def test_daily_inspection_respects_switch_and_filters(setup_flows, client, external, source):
    """入口预览和计划共用规则。关闭联网后，即使已排队也不再调用外部来源。"""
    db, adapter, settings = setup_flows
    seen, hosts, replies = external
    spec = definition("每日巡检", source, "08:30")
    rule = next(node for node in spec["nodes"] if node["kind"] == "filter")
    if source == "game_origins":
        catalog(db)
        spec["origin_ids"] = ["1", "4"]
        rule.update(field="http_status", operation="equals", text="404")
        replies.update({"/ok": httpx.Response(200), "/gone": httpx.Response(404)})
    else:
        rule.update(field="spdx", operation="equals", text="MIT")
        for index, repo in enumerate(sources.UPSTREAM.values()):
            replies[f"/repos/{repo}/license"] = httpx.Response(
                200,
                json={
                    "path": "LICENSE",
                    "sha": "1" * 40,
                    "license": {"spdx_id": "MIT" if not index else "Apache-2.0"},
                },
            )
    record = await submit(client, "POST", "/workflows", 201, spec)
    ident = record["workflow"]["id"]
    uri = "/workflows/" + ident + "/schedule"
    activate = {"enabled": True, "expected_version": 1}
    await submit(client, "PUT", uri, 422, activate)
    assert not seen and not hosts
    settings.admin_automation_network_enabled = True
    await submit(client, "PUT", uri, 200, activate)
    flow = db.get(AutomationWorkflow, ident)
    assert await jobs.enqueue_due(adapter, settings, as_utc_datetime(flow.next_run_at)) == 1
    assert not seen and not hosts
    job = await execute(adapter)
    assert job.status == "succeeded" and job.result["candidate_count"] == 1
    assert job.result["source_count"] == (2 if source == "game_origins" else 5)
    assert len(seen) == job.result["source_count"]
    seen.clear()
    hosts.clear()
    assert await jobs.enqueue_due(adapter, settings, as_utc_datetime(flow.next_run_at)) == 1
    settings.admin_automation_network_enabled = False
    blocked = await execute(adapter)
    assert blocked.status == "dead" and blocked.last_error == "automation:automation_unavailable"
    assert not seen and not hosts
    assert len(list(db.scalars(select(AutomationCandidate)))) == 1


def test_reject_unsafe_origin_before_resolution():
    """可见不等于可访问，不允许额外协议、凭据、IP 字面量或异常端口。"""
    for link in (
        "http://play.example.org/",
        "https://127.0.0.1/",
        "https://play.example.org:8443/",
        "https://hidden@play.example.org/",
        "https://play.example.org/?sig=private",
        "https://play.example.org/?access_token=private",
        "https://localhost/",
    ):
        assert origins.https_target(link) is None
