"""CI/Deploy 产物交接、组件发布回执及本机镜像核验。"""

import argparse
from collections.abc import Callable
import hashlib
import json
import os
from pathlib import Path
import re
import shutil
import stat
import subprocess
import tempfile
import time


# CI 和累计补发使用同一份后台输入清单；不把论坛帖子、前台游戏及文档当成后台资源。
ADMIN_PATHS = (
    "apps/admin/src", "apps/admin/index.html", "apps/admin/nginx.conf", "apps/admin/package.json",
    "apps/admin/tsconfig.json", ".github/actions/build-admin",
    "apps/web/management", "apps/web/vite.admin.config.ts",
    "apps/web/package.json", "apps/web/tsconfig.json", "apps/web/Dockerfile.prebuilt",
    "apps/web/public/logo-lines-mark.png", "apps/web/public/favicon.svg",
    "package.json", "pnpm-lock.yaml", "pnpm-workspace.yaml", ".dockerignore",
    "apps/web/src/shared", "apps/web/src/entities/user",
    "apps/web/src/pages/auth/UnifiedCallbackPage.vue",
    "apps/web/src/pages/auth/ChatEntryLoading.vue",
    *("apps/web/src/features/" + name for name in (
        "admin", "analytics", "auth", "badges", "catalog/adminApi.ts", "catalog/adminModel.ts",
        "catalog/submissionsApi.ts", "catalog/submissionsModel.ts", "catalog/covers.ts",
        "catalog/model.ts", "catalog/coverManifest.ts", "catalog/coverAspectManifest.ts", "dongjing/api.ts",
        "dongjing/dongjing.scss", "feedback", "moderation", "notifications", "uploads",
        "users/components/OperatorIdentityBadge.vue", "users/model.ts", "users/operatorIdentity.ts",
    )),
    ":(exclude,glob)apps/web/**/*.test.*", ":(exclude,glob)apps/admin/**/*.test.*",
    ":(exclude,glob)apps/web/**/*.md", ":(exclude,glob)apps/admin/**/*.md",
)
# 保持旧版四组件私有回执的结构；可选后台由独立的版本文件控制，不能从目录存在推断已上线。
# 身份来源、挂载与路由不是镜像发布可以修改的内容；需先完成单独核准的配置交接。
ADMIN_RECIPES = ("docker-compose.admin.yml", "deploy/nginx/admin.conf", "deploy/nginx/admin-frame.map")
ADMIN_REDIRECT_RECIPES = ("docker-compose.admin-redirects.yml", "deploy/nginx/admin-redirects.conf")
ADMIN_ARCHIVE_LIMIT = 128 * 1024 * 1024
ADMIN_STATE = Path(".deployment/admin-enabled")
ADMIN_REDIRECTS = Path(".deployment/admin-redirects-enabled")
# 圈子业务由独立包编译。保留文件位置的手账与主题详情也不能触发主站补发。
FORUM_PAGES = (
    "apps/web/src/features/posts", "apps/web/src/features/drafts", "apps/web/src/features/interactions",
    "apps/web/src/pages/space/SpacePage.vue", "apps/web/src/pages/space/SpacePage.scss",
    "apps/web/src/pages/topic/TopicDetailPage.vue", "apps/web/src/pages/topic/TopicDetailPage.scss",
)
FORUM_ASSETS = Path(".deployment/forum-assets-enabled")
DESK_PRIVATE = ("access runtime runtime_config config weather todos devices identity shares share_policy research").split()
RELEASE_PATHS = {
    # 目录候选由 Catalog API 单独构建，不能因预置或回退触发主站重建。首次交接必须显式改主站配方。
    "backend": ("apps/api", ":(exclude)apps/api/tests/", ":(exclude)apps/api/catalog_api/",
                ":(exclude)apps/api/desk_reminders/", ":(exclude)apps/api/Dockerfile.reminders",
                ":(exclude)apps/api/Dockerfile.catalog", ":(exclude)apps/api/Dockerfile.desk",
                *(f":(exclude)apps/api/desk_api/{f}.py" for f in DESK_PRIVATE),
                ":(exclude)apps/api/app/weather_data/", "deploy/docker-compose.worker-isolation.yml"),
    "frontend": ("apps/web", ":(exclude)apps/web/management", ":(exclude)apps/web/vite.admin.config.ts",
                 ":(exclude,glob)apps/web/scripts/*.test.mjs",
                 *(":(exclude)" + page for page in FORUM_PAGES),
                 "package.json", "pnpm-lock.yaml", "pnpm-workspace.yaml", ".dockerignore"),
    "nginx": ("deploy/nginx", ":(exclude)deploy/nginx/admin.conf",
              ":(exclude)deploy/nginx/admin-frame.map", ":(exclude)deploy/nginx/admin-redirects.conf"),
    "compose": ("docker-compose.yml", "deploy/docker-compose.migration.yml"),
}
# forum-web 此后只交付 HTTP 外壳、授权及公共资料。网关已将 /games、/play、/tools 交还主域。
FORUM_SHELL_PATHS = RELEASE_PATHS["frontend"] + (
    ":(exclude)apps/web/public/games", ":(exclude)apps/web/public/tools",
    ":(exclude)apps/web/src/features/play", ":(exclude)apps/web/src/pages/play",
    ":(exclude)apps/web/src/pages/tools", ":(exclude)apps/web/tests",
)
RELEASE_SERVICES = {
    "backend": ("api", "worker"),
    "frontend": ("web",),
    "nginx": ("nginx",),
    "compose": ("db", "redis", "certbot"),
}
RELEASE_HEALTHCHECKS = {"api", "web", "forum-web", "admin-web", "nginx", "db", "redis"}
RELEASE_STATE = Path(".deployment/ci-release-state.json")
RELEASE_STATE_LIMIT = 16 * 1024
HOST_RUNNER_SOURCE = ".github/scripts/reconcile_subsite_accounts.py"
HOST_RUNNER_TARGET = Path("/usr/local/libexec/parallellines/reconcile_subsite_accounts.py")
HOST_RUNNER_LIMIT = 64 * 1024
RELEASE_READY_SECONDS = 300


def revision(value: str) -> str:
    """校验完整提交 ID，禁止将任意输入拼入后续文件名或命令。"""
    if not re.fullmatch(r"[0-9a-f]{40}", value):
        raise ValueError("expected_full_commit_sha")
    return value


def flag(value: str) -> bool:
    """将动作输出的 true/false 转成布尔；其他值视为交接错误。"""
    if value not in {"true", "false"}:
        raise ValueError("expected_boolean_flag")
    return value == "true"


def write_json(path: Path, value: dict) -> None:
    """写入指定交接清单并创建其父目录，不修改其他文件。"""
    path.parent.mkdir(parents=True, exist_ok=True)
    path.write_text(json.dumps(value, indent=2) + "\n", encoding="utf-8")


def outputs(path: Path, values: dict) -> None:
    """向当前 step 输出已校验的标量，不将清单内容当脚本执行。"""
    with path.open("a", encoding="utf-8") as stream:
        for key, value in values.items():
            text = str(value).lower() if isinstance(value, bool) else str(value)
            if "\n" in text or "\r" in text:
                raise ValueError("invalid_step_output")
            stream.write(f"{key}={text}\n")


def make_plan(env: dict, *, platform_only: bool = False) -> dict:
    """按交付责任生成计划；独立后台模式下手动全量也只覆盖主站四组件。"""
    event = env["GITHUB_EVENT_NAME"]
    full = event == "workflow_dispatch" or flag(env.get("FULL_SCOPE", "false"))
    before = env.get("BEFORE_SHA", "")
    if before:
        revision(before)
    components = tuple(RELEASE_PATHS) if platform_only else (*RELEASE_PATHS, "admin")
    scopes = {name: full or flag(env.get(f"{name.upper()}_CHANGED", "false"))
              for name in components}
    checks = {name: full or flag(env.get(f"CHECK_{name.upper()}", "false"))
              for name in ("backend", "frontend", "workflow")}
    return {
        "schema": 3 if platform_only else 2, "revision": revision(env["GITHUB_SHA"]),
        "admin_redirects": flag(env.get("VITE_ADMIN_SITE_ENABLED", "false")),
        "repository": env["GITHUB_REPOSITORY"], "run_id": str(env["GITHUB_RUN_ID"]),
        "event": event, "ref": env["GITHUB_REF"], "before": before,
        "full_scope": full, "scopes": scopes, "checks": checks,
    }


def validate_plan(plan: dict, sha: str, repository: str, run_id: str, event: str) -> dict:
    """自动链只接受对应本仓 main push；手动入口不依赖历史 CI 产物。"""
    schema = plan.get("schema")
    if (type(schema) is not int or schema not in (1, 2, 3) or plan.get("revision") != revision(sha)
            or plan.get("repository") != repository or plan.get("run_id") != str(run_id)):
        raise ValueError("deploy_plan_identity_mismatch")
    wanted = "push" if event == "workflow_run" else "workflow_dispatch"
    if plan.get("event") != wanted or (wanted == "push" and plan.get("ref") != "refs/heads/main"):
        raise ValueError("deploy_plan_not_trusted_main_push")
    scopes = plan.get("scopes", {})
    # 旧版 1 只用于未开站的历史版本。新版 3 保留网关构建开关，不接受后台交付范围。
    if schema in (2, 3) and type(plan.get("admin_redirects")) is not bool:
        raise ValueError("deploy_plan_admin_redirect_invalid")
    required = {*RELEASE_PATHS, "admin"} if schema == 2 else set(RELEASE_PATHS)
    if not isinstance(scopes, dict) or set(scopes) != required:
        raise ValueError("deploy_plan_scope_missing")
    if any(type(value) is not bool for value in scopes.values()):
        raise ValueError("deploy_plan_scope_not_boolean")
    if wanted == "workflow_dispatch" and not all(scopes.values()):
        raise ValueError("manual_full_stack_scope_required")
    return {"admin": False, **scopes}


def reconcile_scopes(plan: dict, state: dict, changed: Callable[[str, str, str], bool]) -> dict:
    """将已校验目标与各组件实际发布版本比较；未完成组件不能因净差为空而被确认。"""
    revisions = state.get("revisions")
    if (state.get("schema") != 1 or type(state.get("forum_enabled")) is not bool
            or not isinstance(revisions, dict) or set(revisions) != set(RELEASE_PATHS)):
        raise ValueError("deploy_baseline_invalid")
    if all(value is None for value in revisions.values()):
        raise ValueError("deploy_baseline_missing")
    target = revision(plan["revision"])
    scopes = {
        component: before is None or changed(component, revision(before), target)
        for component, before in revisions.items()
    }
    # 新主站计划只核对后台登记和配方，不比较后台业务版本。旧联合计划仍须检查缺失制品。
    base = state.get("admin_revision")
    scopes["admin"] = (
        plan.get("schema") != 3 and base is not None and changed("admin", revision(base), target)
    )
    if scopes["admin"] and not plan["scopes"].get("admin", False):
        raise ValueError("deploy_pending_admin_artifact")
    checks = plan.get("checks", {})
    if scopes["backend"] and checks.get("backend") is not True and checks.get("workflow") is not True:
        raise ValueError("deploy_pending_backend_checks")
    return scopes


def changed_since_release(component: str, before: str, target: str) -> bool:
    """按原发布范围比对两个 Git 树；深度为一即可，不用 checkout 或猜部署版本。"""
    if before == target:
        return False
    if subprocess.run(["git", "cat-file", "-e", f"{before}^{{commit}}"],
                      capture_output=True, timeout=10).returncode != 0:
        fetched = subprocess.run(["git", "fetch", "--no-tags", "--depth=1", "origin", before],
                                 capture_output=True, timeout=30)
        if fetched.returncode != 0:
            raise ValueError(f"deploy_baseline_commit_unavailable:{component}")
    paths = {**RELEASE_PATHS, "admin": ADMIN_PATHS, "forum_shell": FORUM_SHELL_PATHS}
    return release_inputs_changed(before, target, paths[component])


def release_inputs_changed(before: str, target: str, paths: tuple) -> bool:
    """只比较两棵受信目录树；根清单中纯后端检查命令不构成浏览器的构建输入。"""
    changed = subprocess.check_output(
        ["git", "diff", "--name-only", "-z", "--no-ext-diff", "--no-textconv", "--no-renames",
         revision(before), revision(target), "--", *paths], timeout=30,
    )
    if changed != b"package.json\0":
        return bool(changed)

    # 只字面读取历史 JSON；构建、安装、生命周期脚本和依赖字段必须全部保留。
    def browser_manifest(sha: str) -> dict:
        doc = json.loads(subprocess.check_output(["git", "show", sha + ":package.json"], timeout=15))
        scripts = doc.get("scripts", {})
        for name in ("lint:api", "test:api", "openapi:api", "openapi:api:check"):
            scripts.pop(name, None)
        return doc

    return browser_manifest(before) != browser_manifest(target)


def admin_recipes(repo: Path, redirects: bool) -> dict:
    """对比候选与已启用站点的公开配方；镜像流程不代替主域、证书和跳转配置的发布。"""
    files = ADMIN_RECIPES + (ADMIN_REDIRECT_RECIPES if redirects else ())
    return {name: checksum(repo / name) for name in files}


def admin_version(tag: str, image: str, config: str, run: str) -> dict:
    """只接收完整版本、本机镜像身份、不可变配置摘要及数字来源运行号。"""
    if not re.fullmatch(r"[1-9][0-9]{0,19}", run):
        raise ValueError("admin_run_id_invalid")
    return {"IMAGE_TAG": revision(tag), "IMAGE_ID": content_digest(image),
            "CONFIG_DIGEST": content_digest(config), "SOURCE_RUN_ID": run}


def read_admin_state(repo: Path) -> tuple[dict | None, dict | None]:
    """后台启用文件也是 Compose 的受限 env-file；正文仅允许当前版本与上一健康版本。"""
    path = repo / ADMIN_STATE
    redirect = repo / ADMIN_REDIRECTS
    if path.parent.is_symlink() or path.is_symlink() or redirect.is_symlink():
        raise ValueError("admin_marker_path_invalid")
    if redirect.exists() and (not redirect.is_file() or not path.is_file()):
        raise ValueError("admin_redirect_requires_enabled_site")
    if not path.exists():
        return None, None
    if (not path.is_file() or path.stat().st_size > 2048
            or (os.name == "posix" and path.stat().st_mode & 0o022)):
        raise ValueError("admin_marker_invalid")
    fields = {}
    for line in path.read_text(encoding="ascii").splitlines():
        key, sep, value = line.partition("=")
        if not sep or key in fields:
            raise ValueError("admin_marker_invalid")
        fields[key] = value

    def parse(prefix: str) -> dict:
        return admin_version(*(fields.pop(prefix + key, "") for key in
                               ("IMAGE_TAG", "IMAGE_ID", "CONFIG_DIGEST", "SOURCE_RUN_ID")))

    current = parse("ADMIN_")
    previous = parse("ADMIN_PREVIOUS_") if fields else None
    if fields or (previous and previous["IMAGE_TAG"] == current["IMAGE_TAG"]):
        raise ValueError("admin_marker_invalid")
    return current, previous


def verify_admin_runtime(container: str, version: dict, *, allow_unhealthy: bool = False) -> None:
    """校验实际容器的镜像、固定版本标签、revision 和健康，不依赖可变别名。"""
    fmt = ('{{.Image}} {{.Config.Image}} {{index .Config.Labels "org.opencontainers.image.revision"}} '
           '{{.State.Status}} {{with .State.Health}}{{.Status}}{{end}}')
    actual = subprocess.check_output(["docker", "inspect", "--format", fmt, container],
                                     encoding="utf-8", timeout=10).strip()
    tag = version["IMAGE_TAG"]
    # 人工回退可救援不健康的容器，但不能覆盖一台身份未知的实例。
    expected = f"{version['IMAGE_ID']} parallellines-admin-web:{tag} {tag} "
    if not actual.startswith(expected) or (not allow_unhealthy and actual != expected + "running healthy"):
        raise ValueError("deploy_baseline_drift:admin")


def admin_snapshot(repo: Path, live: dict | None = None) -> dict:
    """不启用时不访问后台 Docker；缺回执的运行容器不能伪装成未启用。"""
    current, _ = read_admin_state(repo)
    if current and live is None:
        live = running_release_containers()
    container = (live or {}).get("admin-web")
    if bool(container) != bool(current):
        raise ValueError("deploy_baseline_drift:admin")
    if current:
        verify_admin_runtime(container, current)
    return {"admin_revision": current["IMAGE_TAG"] if current else None,
            "admin_redirects": (repo / ADMIN_REDIRECTS).is_file()}


def read_release_state(repo: Path) -> dict:
    """读取发布门禁的私有回执；缺失不等同部署成功，拒绝不受控的记录文件。"""
    path = repo / RELEASE_STATE
    try:
        parent = path.parent.lstat()
        if not stat.S_ISDIR(parent.st_mode):
            raise ValueError("deploy_release_state_path")
        metadata = path.lstat()
    except FileNotFoundError:
        return dict.fromkeys(RELEASE_PATHS)
    if stat.S_ISLNK(metadata.st_mode):
        raise ValueError("deploy_release_state_path")
    if not stat.S_ISREG(metadata.st_mode) or metadata.st_size > RELEASE_STATE_LIMIT:
        raise ValueError("deploy_release_state_invalid")
    value = json.loads(path.read_text(encoding="utf-8"))
    entries = value.get("components") if isinstance(value, dict) else None
    if (not isinstance(entries, dict) or set(entries) != set(RELEASE_PATHS)
            or type(value.get("schema")) is not int or value["schema"] != 1):
        raise ValueError("deploy_release_state_invalid")
    for entry in entries.values():
        if entry is not None:
            if (not isinstance(entry, dict) or not isinstance(entry.get("revision"), str)
                    or not isinstance(entry.get("containers"), dict) or not all(
                        isinstance(item, str) and re.fullmatch(r"[0-9a-f]{64}", item)
                        for item in entry["containers"].values()
                    )):
                raise ValueError("deploy_release_state_invalid")
            revision(entry["revision"])
    backend = entries["backend"]
    if backend is not None and "runtime_v1" in backend:
        runtime = backend["runtime_v1"]
        if (not isinstance(runtime, dict) or set(runtime) != set(RELEASE_SERVICES["backend"])
                or any(not isinstance(item, str) or re.fullmatch(r"[0-9a-f]{64}", item) is None
                       for item in runtime.values())):
            raise ValueError("deploy_release_state_invalid")
    return entries


def running_release_containers() -> dict:
    """只取主站 Compose 的在运行常驻容器身份和健康状态，排除 one-off 临时容器，不读取其环境或日志。"""
    rows = subprocess.check_output(
        ["docker", "ps", "--no-trunc",
         "--filter", "label=com.docker.compose.project=parallellines",
         "--filter", "label=com.docker.compose.oneoff=False",
         "--format", '{{.Label "com.docker.compose.service"}} {{.ID}} {{.Names}}'],
        encoding="utf-8", timeout=10,
    ).splitlines()
    containers = {}
    names = {}
    for row in rows:
        parts = row.split()
        if len(parts) < 2:
            raise ValueError(f"deploy_release_container_identity:malformed:{len(parts)}")
        service, container = parts[0], parts[1]
        name = parts[2] if len(parts) > 2 else ""
        if service not in RELEASE_HEALTHCHECKS and service not in {"worker", "certbot"}:
            continue
        if not re.fullmatch(r"[0-9a-f]{64}", container):
            raise ValueError(f"deploy_release_container_identity:bad_id:{service}:{len(container)}")
        if service in containers:
            raise ValueError(f"deploy_release_container_identity:duplicate:{service}:{names[service]},{name}")
        containers[service] = container
        names[service] = name
    return containers


def backend_runtime(containers: dict) -> dict:
    # Never print inspect output: effective configuration includes private env values.
    ordered = RELEASE_SERVICES["backend"]
    if not all(containers.get(service) for service in ordered):
        raise ValueError("deploy_baseline_drift:backend")
    try:
        raw = subprocess.check_output(
            ["docker", "inspect", "--type", "container", *(containers[service] for service in ordered)],
            encoding="utf-8", stderr=subprocess.DEVNULL, timeout=10,
        )
        rows = json.loads(raw)
        if not isinstance(rows, list) or len(rows) != len(ordered):
            raise ValueError
        result = {}
        for service, row in zip(ordered, rows):
            if row["Id"] != containers[service]:
                raise ValueError
            state = row["State"]
            health = (state.get("Health") or {}).get("Status", "none")
            if state["Status"] != "running" or health not in (
                {"healthy"} if service == "api" else {"healthy", "none"}
            ):
                raise ValueError
            config = row["Config"].copy()
            if config.get("Hostname") == row["Id"][:12]:
                config.pop("Hostname")  # Docker's default hostname follows the instance ID.
            networks = {
                name: {key: endpoint.get(key) for key in ("NetworkID", "IPAMConfig", "Links", "DriverOpts")}
                | {"Aliases": sorted(endpoint.get("Aliases") or [])}
                for name, endpoint in row["NetworkSettings"]["Networks"].items()
            }
            # Only data mounts can be compared by attachment identity. Other mounts
            # can shadow immutable image code and must keep the exact-instance check.
            mounts = row["Mounts"]
            if not isinstance(mounts, list) or any(
                mount.get("Destination") not in {
                    "/var/lib/parallellines/uploads", "/var/lib/parallellines/backups",
                } for mount in mounts
            ):
                return {}
            payload = {
                "image": content_digest(row["Image"]), "path": row["Path"], "argv": row["Args"],
                "name": row["Name"], "config": config, "host": row["HostConfig"],
                "mounts": sorted(mounts, key=lambda mount: mount["Destination"]), "networks": networks,
            }
            encoded = json.dumps(payload, sort_keys=True, separators=(",", ":")).encode("utf-8")
            result[service] = hashlib.sha256(encoded).hexdigest()
        return result
    except (KeyError, TypeError, AttributeError, ValueError, OSError, subprocess.SubprocessError):
        raise ValueError("deploy_baseline_drift:backend") from None


def services_for(component: str, forum_enabled: bool) -> tuple:
    """只在圈子已启用时纳入它；禁止把不存在的圈子容器记录为已发布。"""
    services = RELEASE_SERVICES[component]
    return services + ("forum-web",) if component == "frontend" and forum_enabled else services


def forum_registered(repo: Path) -> bool:
    """只有经三域实测的交接记录才算接管；已有静态预置指针不代表旧入口已退出。"""
    marker = repo / FORUM_ASSETS
    if marker.is_symlink() or (marker.exists() and (
        not marker.is_file() or marker.stat().st_size > 3 or marker.read_bytes() not in (b"v1", b"v1\n")
    )):
        raise ValueError("forum_assets_registration_invalid")
    return marker.is_file()


def release_snapshot(repo: Path, *, platform_only: bool = False) -> dict:
    """核实主站四组件在用版本；旧联合入口还要比对管理端实例和健康。"""
    entries = read_release_state(repo)
    forum = (repo / ".deployment/forum-enabled").exists()
    live = running_release_containers() if any(entries.values()) else {}
    revisions = {}
    for component, entry in entries.items():
        if entry is None:
            revisions[component] = None
            continue
        expected = {service: live.get(service) for service in services_for(component, forum)}
        if entry["containers"] != expected:
            if (component != "backend" or "runtime_v1" not in entry
                    or backend_runtime(expected) != entry["runtime_v1"]):
                raise ValueError(f"deploy_baseline_drift:{component}")
        revisions[component] = entry["revision"]
    # 独立交接仅替换相应角色。按确切在用组合判定本次源码已处理，保留共同基线供恢复。
    for unit, role in (("desk", "api"), ("reminders", "worker")):
        result = repo / (".deployment/" + unit + "-handoff.json")
        done = os.path.lexists(result)
        result = result if done else result.with_name(unit + "-handoff-restored.json")
        if not os.path.lexists(result):
            continue
        info = result.lstat()
        if not stat.S_ISREG(info.st_mode) or info.st_uid or info.st_nlink != 1 or stat.S_IMODE(info.st_mode) != 0o600:
            raise ValueError("unsafe_" + unit + "_release")
        selected = json.loads(result.read_bytes())
        actual = {k: selected["restored" if not done and k == role else k] for k in ("api", "worker")}
        if all(live.get(k) == cid for k, cid in actual.items()) and entries["backend"]:
            if entries["backend"]["revision"] == selected["worker_before"]["revision"]:
                revisions["backend"] = revision(selected["platform"])
    if platform_only:
        # 增量交接允许后台独立换版；全栈重建前在锁内另用 --admin-only 校验实际身份。
        current, _ = read_admin_state(repo)
        if not current and live.get("admin-web"):
            raise ValueError("deploy_baseline_drift:admin")
        admin = {"admin_revision": current["IMAGE_TAG"] if current else None,
                 "admin_redirects": (repo / ADMIN_REDIRECTS).is_file()}
    else:
        admin = admin_snapshot(repo, live)
    return {"schema": 1, "desk_socket": os.path.lexists(repo / ".deployment/desk-handoff.json"),
            "revisions": revisions, "forum_enabled": forum, **admin,
            "forum_assets": forum_registered(repo),
            "host_runner": installed_host_runner(HOST_RUNNER_TARGET)}


def platform_release_state(repo: Path) -> dict:
    """供主站预检按已安装脚本的能力读取四组件回执，不要求旧主机预先更新。"""
    return release_snapshot(repo, platform_only=True)


def record_release(repo: Path, components: list[str], target: str | None) -> None:
    """在重建前标记待完成；仅在已选组件就绪后，原子更新这些组件的成功记录。"""
    entries = read_release_state(repo)
    forum = (repo / ".deployment/forum-enabled").exists()
    if target is None:
        entries.update(dict.fromkeys(components))
    else:
        revision(target)
        required = {service for component in components for service in services_for(component, forum)}
        ordered = sorted(required)
        deadline = time.monotonic() + RELEASE_READY_SECONDS
        while True:
            live = running_release_containers()
            if required <= live.keys():
                statuses = subprocess.check_output(
                    ["docker", "inspect", "--format",
                     '{{.State.Status}} {{with index .State "Health"}}{{.Status}}{{else}}none{{end}}',
                     *(live[service] for service in ordered)],
                    encoding="utf-8", timeout=10,
                ).splitlines()
                if len(statuses) == len(required) and all(
                    status == "running healthy" or (
                        service not in RELEASE_HEALTHCHECKS and status == "running none"
                    ) for service, status in zip(ordered, statuses)
                ):
                    break
            if time.monotonic() >= deadline:
                raise ValueError("deploy_release_readiness_timeout")
            time.sleep(5)
        for component in components:
            entries[component] = {
                "revision": target,
                "containers": {service: live[service] for service in services_for(component, forum)},
            }
        if "backend" in components:
            runtime = backend_runtime(entries["backend"]["containers"])
            if runtime:
                entries["backend"]["runtime_v1"] = runtime

    # 只持久化版本和容器身份；中断时读者看见完整的旧记录或新记录。
    path = repo / RELEASE_STATE
    path.parent.mkdir(parents=True, exist_ok=True)
    with tempfile.NamedTemporaryFile(mode="w", encoding="utf-8", dir=path.parent, delete=False) as stream:
        temporary = Path(stream.name)
        try:
            json.dump({"schema": 1, "components": entries}, stream)
            stream.flush()
            os.fsync(stream.fileno())
            stream.close()
            temporary.replace(path)
        finally:
            temporary.unlink(missing_ok=True)


def prepare_context(dist: Path, nginx: Path, destination: Path) -> None:
    """只封装同次已检查的 dist 与 Nginx 配置，不重新安装或编译前端。"""
    if not (dist / "index.html").is_file() or not nginx.is_file():
        raise ValueError("checked_frontend_or_nginx_missing")
    destination.mkdir(parents=True, exist_ok=False)
    shutil.copytree(dist, destination / "dist")
    shutil.copy2(nginx, destination / "nginx.conf")


def installed_host_runner(target: Path) -> str | None:
    # Existing root-owned file is the explicit opt-in. Never discover or edit timers.
    try:
        item = target.lstat()
    except FileNotFoundError:
        return None
    for parent in target.parents:
        directory = parent.lstat()
        if not stat.S_ISDIR(directory.st_mode) or directory.st_uid != 0 or directory.st_mode & 0o022:
            raise ValueError("host_runner_path_untrusted")
    if (not stat.S_ISREG(item.st_mode) or item.st_uid != 0 or item.st_mode & 0o022
            or not 0 < item.st_size <= HOST_RUNNER_LIMIT):
        raise ValueError("host_runner_path_untrusted")
    return checksum(target)


def sync_host_runner(target: Path, payload: bytes) -> str:
    current = installed_host_runner(target)
    if current is None:
        return "not_managed"
    if not 0 < len(payload) <= HOST_RUNNER_LIMIT or b"\0" in payload:
        raise ValueError("host_runner_source_invalid")
    try:
        compile(payload, HOST_RUNNER_SOURCE, "exec")
    except (ValueError, SyntaxError):
        raise ValueError("host_runner_source_invalid") from None
    wanted = hashlib.sha256(payload).hexdigest()
    if current == wanted:
        return "unchanged"
    existing_mode = stat.S_IMODE(target.stat().st_mode) & 0o755
    with tempfile.NamedTemporaryFile(dir=target.parent, delete=False) as stream:
        temporary = Path(stream.name)
        try:
            stream.write(payload)
            stream.flush()
            temporary.chmod(existing_mode)
            os.fsync(stream.fileno())
            stream.close()
            temporary.replace(target)
        finally:
            temporary.unlink(missing_ok=True)
    if installed_host_runner(target) != wanted:
        raise ValueError("host_runner_verification_failed")
    return "updated"


def host_runner_pending(observed: str | None, source: Path) -> bool:
    if observed is None:
        return False
    if not isinstance(observed, str) or re.fullmatch(r"[0-9a-f]{64}", observed) is None:
        raise ValueError("host_runner_baseline_invalid")
    return checksum(source) != observed


def checksum(path: Path) -> str:
    """流式核对交接文件完整性，避免大型镜像归档全部驻留内存。"""
    value = hashlib.sha256()
    with path.open("rb") as stream:
        for chunk in iter(lambda: stream.read(1024 * 1024), b""):
            value.update(chunk)
    return value.hexdigest()


def content_digest(value: str) -> str:
    """校验 SHA-256 内容地址；不把标签或 native ID 暗中当作 config 摘要。"""
    if not isinstance(value, str) or not re.fullmatch(r"sha256:[0-9a-f]{64}", value):
        raise ValueError("invalid_content_digest")
    return value


def main() -> None:
    """执行计划、封装或核验子命令；失败直接退出，不自动构建或部署。"""
    parser = argparse.ArgumentParser(description=__doc__)
    commands = parser.add_subparsers(dest="command", required=True)
    plan = commands.add_parser("plan")
    plan.add_argument("--detect-inputs", action="store_true", help="Resolve release scopes from the checked out push.")
    plan.add_argument("--output", type=Path, required=True)
    plan.add_argument("--github-output", type=Path, required=True)
    resolve = commands.add_parser("resolve-deploy")
    resolve.add_argument("--source", type=Path, required=True)
    resolve.add_argument("--release-state", type=Path)
    resolve.add_argument("--github-output", type=Path, required=True)
    snapshot = commands.add_parser("release-state")
    snapshot.add_argument("--repo", type=Path, required=True)
    mode = snapshot.add_mutually_exclusive_group()
    mode.add_argument("--admin-only", action="store_true")
    mode.add_argument("--platform-only", action="store_true")
    for entry in (plan, resolve):
        entry.add_argument("--platform-only", action="store_true")
    snapshot.add_argument("--expect-redirects", choices=["true", "false"])
    commands.add_parser("admin-tag")
    snapshot.add_argument("--validate-only", action="store_true", help="Validate the receipt without querying Docker.")
    record = commands.add_parser("record-release")
    record.add_argument("--repo", type=Path, default=Path.cwd())
    record.add_argument("--revision")
    record.add_argument("components", nargs="+", choices=RELEASE_PATHS)
    commands.add_parser("sync-host-runner")
    context = commands.add_parser("context")
    context.add_argument("--dist", type=Path, required=True)
    context.add_argument("--nginx", type=Path, required=True)
    context.add_argument("--output", type=Path, required=True)
    archive = commands.add_parser("archive-identity")
    archive.add_argument("--archive", type=Path, required=True)
    archive.add_argument("--sha", required=True)
    loaded = commands.add_parser("verify-loaded")
    loaded.add_argument("--sha", required=True)
    loaded.add_argument("--receipt", type=Path)
    loaded.add_argument("--run-id")
    loaded.add_argument("--expected-config-digest")
    for name in ("export-web", "verify-web", "export-admin", "verify-admin"):
        command = commands.add_parser(name)
        command.add_argument("--directory", type=Path, required=True)
        command.add_argument("--sha", required=True)
        command.add_argument("--run-id", required=True)
        if name == "export-web":
            command.add_argument("--skip-forum-shell", action="store_true")
    args = parser.parse_args()
    # release-state / sync-host-runner 仍可单文件通过标准输入执行，不依赖服务器检出的新模块。
    if args.command in {"archive-identity", "verify-loaded", "export-web", "verify-web",
                        "export-admin", "verify-admin"}:
        import frontend_images as images
    if args.command == "plan":
        value = make_plan(os.environ, platform_only=args.platform_only)
        forum_shell = True
        # 主分支只按有效 Git 差异构建。PR 不需要生产基线，按 CI 的路径筛选运行检查。
        if args.detect_inputs and value["event"] == "push" and not value["full_scope"]:
            scopes = value["scopes"]
            if not args.platform_only:
                scopes["admin"] = changed_since_release("admin", value["before"], value["revision"])
            # CI 仍对全部 API 路径标记检查；只收窄本次实际需要交付的镜像。
            if scopes["backend"]:
                scopes["backend"] = changed_since_release("backend", value["before"], value["revision"])
            if scopes["nginx"]:
                scopes["nginx"] = changed_since_release("nginx", value["before"], value["revision"])
            # 后台适配器位于 Web 内。修复工具允许准备补发制品，但切换仍须按在用版本核对净差。
            if scopes["frontend"] and not flag(os.environ.get("REPAIR_ARTIFACTS", "false")):
                scopes["frontend"] = changed_since_release("frontend", value["before"], value["revision"])
                if args.platform_only and scopes["frontend"] and not scopes["compose"]:
                    forum_shell = changed_since_release("forum_shell", value["before"], value["revision"])
        if value["admin_redirects"] and not flag(os.environ.get("VITE_UNIFIED_AUTH_ENABLED", "false")):
            raise ValueError("admin_redirect_requires_unified_login")
        write_json(args.output, value)
        outputs(args.github_output, {**value["scopes"], "forum_shell": forum_shell, **{
            f"check_{key}": enabled for key, enabled in value["checks"].items()
        }})
    elif args.command == "resolve-deploy":
        value = json.loads(args.source.read_text(encoding="utf-8"))
        event = os.environ["GITHUB_EVENT_NAME"]
        scopes = validate_plan(value, os.environ["DEPLOY_SHA"], os.environ["GITHUB_REPOSITORY"],
                               os.environ["SOURCE_RUN_ID"], event)
        if args.platform_only and value["schema"] != 3:
            raise ValueError("independent_admin_requires_platform_plan")
        forum_enabled = False
        state = {}
        host_runner = event == "workflow_dispatch"
        if event == "workflow_run":
            if args.release_state is None:
                parser.error("automatic deploy requires --release-state")
            state = json.loads(args.release_state.read_text(encoding="utf-8"))
            scopes = reconcile_scopes(value, state, changed_since_release)
            forum_enabled = state["forum_enabled"]
            host_runner = host_runner_pending(state.get("host_runner"), Path(HOST_RUNNER_SOURCE))
        else:
            # 手动全栈仍允许无四组件基线的原始恢复；后台从未启用时不构建、不发布它。
            if args.release_state:
                state = json.loads(args.release_state.read_text(encoding="utf-8"))
            base = state.get("admin_revision")
            scopes["admin"] = value["schema"] != 3 and base is not None and revision(base) != value["revision"]
        if value["schema"] == 1 and (state.get("admin_revision") or value.get("admin_redirects")):
            raise ValueError("admin_requires_current_deploy_plan")
        # 发现已启用站点的挂载或路由变化，要求先由相应运维入口确认，不能顺带重建 API 或网关。
        if state.get("admin_revision") and state.get("admin_recipes") != admin_recipes(
                Path.cwd(), state.get("admin_redirects", False)):
            raise ValueError("admin_recipe_update_requires_approval")
        if state.get("admin_redirects") and not state.get("admin_revision"):
            raise ValueError("admin_redirect_requires_enabled_site")
        if (scopes["frontend"] or scopes["compose"]) and (
                value.get("admin_redirects", False) is not state.get("admin_redirects", False)):
            raise ValueError("deploy_admin_redirect_build_state_mismatch")
        # 主站仍核实旧联合回执中的容器身份。静态应用日常切换不重建容器、不接管联合回执。
        needs_web = scopes["frontend"] or scopes["compose"]
        first_mount = needs_web and event == "workflow_run" and not state.get("forum_assets", False)
        previous = state.get("revisions", {}).get("frontend")
        shell = event == "workflow_dispatch" or (needs_web and forum_enabled and (
            first_mount or not previous or scopes["compose"] or
            changed_since_release("forum_shell", previous, value["revision"])
        ))
        outputs(args.github_output, {**scopes, "admin_redirects": state.get("admin_redirects", False),
                                     "admin_before": state.get("admin_revision") or "",
                                     "sha": value["revision"], "source_run_id": value["run_id"],
                                     "web_required": needs_web, "forum_shell": shell,
                                     "forum_handoff": first_mount, "desk_socket": state.get("desk_socket", False),
                                     "forum_enabled": forum_enabled, "host_runner": host_runner})
    elif args.command == "admin-tag":
        current, _ = read_admin_state(Path.cwd())
        if not current:
            parser.error("admin_site_not_enabled")
        print(current["IMAGE_TAG"], current["IMAGE_ID"])
    elif args.command == "release-state":
        if args.validate_only:
            try:
                read_release_state(args.repo)
                read_admin_state(args.repo)
                if (args.expect_redirects is not None
                        and (args.repo / ADMIN_REDIRECTS).is_file() != flag(args.expect_redirects)):
                    parser.exit(1, "admin_redirects_changed_during_deploy\n")
            except (OSError, ValueError):
                parser.exit(1, "deploy_release_state_invalid_or_unreadable: preserve the receipt and see "
                               "docs/PERFORMANCE.md#累计发布与补发 before retrying.\n")
        else:
            state = admin_snapshot(args.repo) if args.admin_only else release_snapshot(
                args.repo, platform_only=args.platform_only
            )
            if state["admin_revision"]:
                state["admin_recipes"] = admin_recipes(args.repo, state["admin_redirects"])
            print(json.dumps(state))
    elif args.command == "record-release":
        record_release(args.repo, args.components, args.revision)
    elif args.command == "sync-host-runner":
        import sys
        print("host_runner=" + sync_host_runner(HOST_RUNNER_TARGET, sys.stdin.buffer.read(HOST_RUNNER_LIMIT + 1)))
    elif args.command == "context":
        prepare_context(args.dist, args.nginx, args.output)
    elif args.command in ("export-web", "export-admin"):
        images.export_web_images(args.directory, args.sha, args.run_id, admin=args.command == "export-admin",
                                 include_forum=args.command == "export-web" and not args.skip_forum_shell)
    elif args.command == "verify-admin":
        if (args.directory / images.archive_name(args.sha, images.ADMIN)).stat().st_size > ADMIN_ARCHIVE_LIMIT:
            parser.error("admin_archive_too_large")
        receipt = images.verify_web(args.directory, args.sha, args.run_id, images.ADMIN)
        print(receipt["archive_sha256"], receipt["image_config_digest"])
    elif args.command == "verify-web":
        images.verify_web(args.directory, args.sha, args.run_id)
    elif args.command == "archive-identity":
        print(json.dumps(images.archive_identity(args.archive, args.sha), sort_keys=True))
    elif args.command == "verify-loaded":
        identity = None
        if args.receipt:
            if not args.run_id:
                parser.error("verify-loaded --receipt requires --run-id")
            identity = images.receipt_identity(json.loads(args.receipt.read_text(encoding="utf-8")),
                                        args.sha, args.run_id)
            digest = identity["image_config_digest"]
            if args.expected_config_digest and args.expected_config_digest != digest:
                raise ValueError("loaded_config_sidecar_mismatch")
            mode = "schema_2_receipt"
        else:
            # 旧 schema 1 只供操作员先核原归档/收据后显式恢复；自动链没有降级。
            if not args.expected_config_digest or args.run_id:
                parser.error("operator mode requires --expected-config-digest and no --run-id")
            digest = args.expected_config_digest
            mode = "explicit_operator_config_digest"
        print(json.dumps({"mode": mode, **images.verify_loaded(args.sha, digest, identity)}, sort_keys=True))


if __name__ == "__main__":
    main()
