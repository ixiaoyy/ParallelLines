"""校验来源仓库的精确主干运行；后来的无关组件提交不使本次候选失效。"""

import json
import re
import subprocess
import sys
import tempfile

SOURCES = {
    "tavern": ("parallellines-entertainment", "element-overlay.yml"),
    "gateway": ("parallellines-new-api", "gateway.yml"),
    "chat": ("parallellines-chat", "build-release-bundle.yml"),
}


def metadata(path):
    """只读固定 GitHub 仓库的运行或主干身份；不执行下载来的源码。"""
    return json.loads(subprocess.check_output(["gh", "api", path], timeout=25))


def chat_overlay(path, frontend, backend):
    """按源仓已确认的混合层边界选取；未知运行文件仍让候选失效，不能误判为另一端专属。"""
    local = path.removeprefix("openwebui-profile-overlay/")
    directory, _, file = local.partition("/")
    name = local.rsplit("/", 1)[-1]
    if name.endswith((".md", ".test.mjs")) or name.startswith("test_") or name == "browser-smoke.mjs":
        return False
    if directory in ("unified-login", "personal-connections"):
        client = not path.endswith((".py", ".sh")) or name in ("apply.py", "frontend.py")
        server = path.endswith((".py", ".sh", "/manifest.json")) and name != "frontend.py"
        return (frontend and client) or (backend and server)
    if directory == "frontend-silent-recovery":
        return backend if file == "apply_backend.py" else frontend
    if (directory in ("umami", "traffic-analytics") or
            re.fullmatch(r"frontend-(performance|bootstrap|auth-recovery|i18n|chat-rooms|chat-error-guidance|"
                         r"model-capabilities|config-preload|home-startup|comfort-ui|browser-icons)", directory)):
        return frontend
    if local in {"apply.py", "apply_responses.py", "apply_model_auth.py", "apply_openrouter_free.py",
                 "main_model_auth.py", "main_model_silent_recovery.py", "main_profile_sync.py"}:
        return backend
    if directory == "gemini-live-preview" and path.endswith((".py", "/manifest.json")):
        return backend
    return True


def paths(project, frontend, backend, wechat):
    """与来源仓库组件清单对应，混合发布按所选输入并集校验。"""
    if project == "tavern":
        if frontend:
            yield from ("element-web-overlay/", "upstream.lock.json", ".github/scripts/element-overlay-release.py")
        if backend:
            yield from ("synapse-modules/tavern_invites.py", "synapse-modules/tavern_flux.py",
                        "synapse-modules/tavern_account_provision.py")
        if wechat:
            yield from ("wechat-bridge/*.mjs", "wechat-bridge/package*.json", ":(exclude)wechat-bridge/*.test.mjs")
    elif project == "gateway":
        yield "scripts/prepare-external-web.py"
        if frontend:
            yield "patches/gateway/web/"
        if backend:
            yield from ("patches/gateway/server/", "patches/externalweb/", "Dockerfile.runtime")
    else:
        # Chat 双端共用上游与混合层清单，身份桥不属于这套输入。
        yield from ("upstream.lock.json", "deploy/plan-main-release.py")
        if frontend:
            yield from ("deploy/frontend-release-recipe.json", "deploy/build-chat-frontend.mjs",
                        "deploy/frontend-build-artifacts.mjs", "deploy/package-chat-frontend-release.py")
        if backend:
            yield "deploy/Dockerfile.backend"


def select(project, run_id, sha, frontend, backend, wechat=""):
    """来源必须是主仓允许的源流水线。按完整 Git 树比较，避免提交接口的截断文件列表。"""
    if (not re.fullmatch("[a-f0-9]{40}", sha) or not re.fullmatch("[1-9][0-9]{0,19}", run_id)
            or not any((frontend, backend, wechat))):
        raise ValueError("invalid_component_dispatch")
    repo, workflow = SOURCES[project]
    full = "ixiaoyy/" + repo
    api = "repos/" + full
    run = metadata(api + "/actions/runs/" + run_id)
    if (str(run["id"]) != run_id or run["head_sha"] != sha or run["event"] != "push"
            or run["head_branch"] != "main" or run["path"] != ".github/workflows/" + workflow
            or run["repository"]["full_name"] != full or run["head_repository"]["full_name"] != full
            or not (run["status"] == "in_progress" or run["conclusion"] == "success")):
        raise ValueError("invalid_component_producer")
    if metadata(api + "/git/ref/heads/main")["object"]["sha"] == sha:
        return
    with tempfile.TemporaryDirectory() as repo_dir:
        def git(*args):
            """只读取受信公共远端的树与历史，不执行源仓代码。"""
            return subprocess.check_output(["git", *args], cwd=repo_dir, timeout=60, stdin=subprocess.DEVNULL)

        git("init", "--quiet", "--bare")
        git("fetch", "--quiet", "--no-tags", "--filter=blob:none", "https://github.com/" + full + ".git",
            "refs/heads/main")
        git("merge-base", "--is-ancestor", sha, "FETCH_HEAD")
        git("diff", "--quiet", "--no-renames", sha, "FETCH_HEAD", "--", ".github/workflows/" + workflow,
            *paths(project, frontend, backend, wechat))
        if project == "chat":
            delta = git("diff", "--name-only", "-z", "--no-renames", sha, "FETCH_HEAD", "--",
                        "openwebui-profile-overlay/")
            if any(chat_overlay(path.decode(), frontend, backend) for path in delta.split(b"\0") if path):
                raise ValueError("superseded_chat_component")


if __name__ == "__main__":
    select(*sys.argv[1:])
