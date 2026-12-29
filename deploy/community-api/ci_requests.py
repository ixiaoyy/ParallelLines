"""通过实际候选的私有套接字核对权限。只由 CI 驱动以标准输入传入，不打包进应用。"""

import os
import re
import sys
import time

import httpx

SOCKET = "/run/parallellines-community-api/api.sock"
BASE = "/api/v1/space"


def require(valid, phase, status=0):
    """只暴露固定检查点和 HTTP 状态，不转发响应内容。"""
    if not valid:
        raise SystemExit(f"probe:{phase}:{status:03d}")


def ready(client, revision):
    """容器启动后只等待套接字连接；任何真实失败响应直接终止。"""
    for _ in range(40):
        try:
            res = client.get("/readyz")
        except httpx.ConnectError:
            time.sleep(0.5)
            continue
        require(res.status_code == 200 and res.json() == {
            "status": "ready", "service": "parallellines-community-api", "revision": revision,
        }, "ready", res.status_code)
        return
    require(False, "socket")


def check(client, revision, fixture):
    """只用合成账号执行 14 个业务操作，覆盖朋友可见性、隐藏金额、附件和评论风控。"""
    def call(phase, verb, path, user=None, body=None, status=200, checked=False):
        """只携带主站可生成的上下文，每次请求只发送一次。"""
        headers = {"x-space-uid": user} if user else {}
        if checked:
            headers["x-space-reply"] = "checked"
        res = client.request(verb, BASE + path, headers=headers, json=body)
        require(res.status_code == status and res.headers.get("x-community-revision") == revision
                and res.headers.get("cache-control") == "private, no-store", phase, res.status_code)
        return res.json()["data"] if status < 300 else None

    # 必须先由此实例读回本轮随机身份，防止探针在已有数据的实例上执行写入。
    first = call("fixture", "GET", "/users/" + fixture)
    require(first["user_id"] == "1" and first["username"] == fixture and not first["journals"],
            "fixture_identity")
    call("anonymous", "GET", "/me", status=401)
    call("settings", "PUT", "/settings", "1", {"space_title": "CI"})
    ledger = call("ledger", "POST", "/ledger", "1",
                  {"entry_date": "2026-01-01", "amount_cents": 123}, 201)
    entry = call("journal", "POST", "/journals", "1", {
        "entry_date": "2026-01-01", "content": "fixture", "visibility": "private",
        "media_urls": ["/uploads/3/content"],
        "ledger_snapshot": {"hide_exact_amount": True, "amount_cents": 123},
    }, 201)
    path = "/journals/" + entry["id"]
    require(entry["media_urls"] == ["/uploads/3/content"] and
            "amount_cents" not in entry["ledger_snapshot"], "photo_privacy")
    mine = call("workspace", "GET", "/me?month=2026-01", "1")
    require(mine["settings"]["space_title"] == "CI" and mine["journals"][0]["id"] == entry["id"]
            and mine["ledger_entries"][0]["id"] == ledger["id"], "workspace_content")
    call("private", "GET", path + "/comments", "2", status=404)
    call("edit", "PATCH", path, "1", {"visibility": "friends", "media_urls": []})
    require(not call("anonymous_feed", "GET", "/feed"), "friends_only")
    feed = call("friend", "GET", "/feed?scope=following", "2")
    require(len(feed) == 1 and feed[0]["id"] == entry["id"] and not feed[0]["media_urls"],
            "friend_content")
    call("like", "POST", path + "/like", "2")
    reaction = call("react", "POST", path + "/react", "2", {"kind": "hug"})
    require(reaction["likes_count"] == 2 and reaction["reactions"]["hug"] == 1, "reaction")

    reply = {"content": "fixture"}
    call("unchecked", "POST", path + "/comments", "2", reply, 401)
    comment = call("reply", "POST", path + "/comments", "2", reply, 201, checked=True)
    comments = call("comments", "GET", path + "/comments", "1")
    require([row["id"] for row in comments["items"]] == [comment["id"]], "reply_content")
    call("delete_comment", "DELETE", path + "/comments/" + comment["id"], "1")
    call("delete_ledger", "DELETE", "/ledger/" + ledger["id"], "1")
    call("delete_journal", "DELETE", path, "1")
    result = call("final", "GET", "/me?month=2026-01", "1")
    require(not result["journals"] and not result["ledger_entries"], "after_delete")


def main():
    """只接受本轮预置的随机合成用户名和完整候选提交；不接受外部 URL 或指定行号。"""
    fixture = os.environ.get("COMMUNITY_FIXTURE", "")
    revision = os.environ.get("COMMUNITY_API_REVISION", "")
    require(sys.argv == ["-"] and re.fullmatch("ci[a-f0-9]{24}", fixture)
            and re.fullmatch("[a-f0-9]{40}", revision), "context")
    transport = httpx.HTTPTransport(uds=SOCKET, trust_env=False, retries=0)
    with httpx.Client(transport=transport, base_url="http://community-api",
                      trust_env=False, timeout=httpx.Timeout(5, connect=1)) as client:
        ready(client, revision)
        check(client, revision, fixture)
    print("community_ci_verified=14")


if __name__ == "__main__":
    try:
        main()
    except Exception:
        raise SystemExit("probe:response:000") from None
