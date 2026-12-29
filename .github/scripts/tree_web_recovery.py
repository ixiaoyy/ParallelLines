"""两棵树首次交接的 Web 前像。仅在主站 TLS 排他锁内调用，不负责静态版本切换。"""

import json
import os
from pathlib import Path
import re
import stat
import subprocess
import sys
import tempfile

from deploy_artifacts import (
    content_digest, forum_registered, read_release_state, record_release, revision,
)
from release_preflight import ROOT, run
from static_slots import current

STATE = ROOT / ".deployment"
PENDING = STATE / "tree-web-pending.json"
ENABLED = STATE / "tree-web-enabled"
HISTORY = STATE / "tree-web-recovery"
FORUM_OVERLAY = "apps/web/docker-compose.forum-assets.yml"
TREES = ("christmas-tree", "legacy-tree")
GAMES = "standalone-games"
BASE = {GAMES, "catalog-site", "local-tools", "wish-star", "afei", "forum"}
MOUNTS = {
    "web": BASE | {"dongjing", "parallel-life"},
    "games-web": BASE,
    "forum-web": {"forum"},
}
IMAGE = '{{.Id}} {{index .Config.Labels "org.opencontainers.image.revision"}}'
SHELL = (
    '{{.Image}} {{.Config.Image}} {{index .Config.Labels "com.docker.compose.config-hash"}} '
    '{{.HostConfig.RestartPolicy.Name}} {{if .HostConfig.PortBindings}}1{{else}}0{{end}} '
    '{{range $name, $_ := .NetworkSettings.Networks}}{{$name}},{{end}} {{json .Mounts}}'
)


def require(ok, code):
    """只将稳定的错误分类交给工作流，不输出 Docker、Compose 或主机配置。"""
    if not ok:
        raise ValueError(code)


def atomic(path, data, *, public=False):
    """在受控目录内持久化前像、进度和登记；不打开已有路径写入。"""
    with tempfile.NamedTemporaryFile(dir=path.parent, delete=False) as f:
        temp = Path(f.name)
        try:
            f.write(data)
            if public:
                os.fchmod(f.fileno(), 0o644)
            f.flush()
            os.fsync(f.fileno())
            f.close()
            temp.replace(path)
        finally:
            temp.unlink(missing_ok=True)


def trusted(path, *, public=False):
    """拒绝链接、多重硬链接、过大的文件和其他用户可写的恢复材料。"""
    with os.fdopen(os.open(path, os.O_RDONLY | os.O_NOFOLLOW | os.O_NONBLOCK), "rb") as f:
        meta = os.fstat(f.fileno())
        require(stat.S_ISREG(meta.st_mode) and meta.st_uid == 0 and meta.st_nlink == 1
                and not meta.st_mode & (0o022 if public else 0o077)
                and 0 < meta.st_size <= 65536, "unsafe_recovery_file")
        return f.read(65536)


def save(state):
    """每次破坏性操作前登记目标，便于进程中断后按同一版本继续恢复。"""
    atomic(PENDING, json.dumps(state, sort_keys=True).encode())


def registrations():
    """只读取已启用子站的公开镜像标签，不接触任何环境文件。"""
    tags = {"web": "latest"}
    require(forum_registered(ROOT), "forum_handoff_required")
    for site in ("forum", "games"):
        marker = STATE / (site + "-enabled")
        if os.path.lexists(marker):
            info = marker.lstat()
            require(stat.S_ISREG(info.st_mode) and info.st_size <= 129, "unsafe_site_marker")
            tag = marker.read_text(encoding="ascii").removesuffix("\n")
            require(re.fullmatch(r"[A-Za-z0-9_][A-Za-z0-9_.-]{0,127}", tag), "invalid_tag")
            tags[site + "-web"] = tag
    return tags


def member(name):
    """只在主项目内找一个固定服务，恢复也要识别停机和意外副本。"""
    ids = run("docker", "ps", "-a", "--no-trunc", "-q",
              "--filter", "label=com.docker.compose.project=parallellines",
              "--filter", "label=com.docker.compose.oneoff=False",
              "--filter", "label=com.docker.compose.service=" + name)
    require(not ids or re.fullmatch("[a-f0-9]{64}", ids), "ambiguous_service")
    return ids


def healthy(cid):
    """固定容器必须已运行且通过原 Compose 健康检查。"""
    require(run("docker", "inspect", "-f", "{{.State.Status}} {{.State.Health.Status}}", cid)
            == "running healthy", "service_unhealthy")


def image(ref):
    """使用守护进程的本机 ID 和 OCI 提交标签，不以 Runner ID 代替。"""
    ident, label = run("docker", "image", "inspect", "-f", IMAGE, ref).split()
    return content_digest(ident), revision(label)


def aliases(name, tag):
    """归档会移动 latest；子站还会移动已登记的标签和 sudo 默认使用的 local。"""
    values = {"latest"} if name == "web" else {"latest", "local", tag}
    return sorted("parallellines-" + name + ":" + value for value in values)


def shell(cid, name, *, candidate, running=True):
    """只查运行身份、网络和只读挂载，不读取容器环境。"""
    raw = run("docker", "inspect", "-f", SHELL, cid)
    ident, ref, config_hash, restart, ports, networks, mounts = raw.split(" ", 6)
    require(re.fullmatch("[a-f0-9]{64}", config_hash) and restart == "unless-stopped"
            and ports == "0", "shell_config_drift")
    if running:
        healthy(cid)
        require(networks == "parallellines_default,", "shell_network_drift")
    paths = MOUNTS[name]
    if name == "forum-web" and candidate:
        paths = paths | {GAMES + "/christmas-tree"}
    expected = {(str(ROOT / "var" / path), "/srv/" + path) for path in paths}
    bindings = json.loads(mounts)
    require(len(bindings) == len(expected) and all(
        item["Type"] == "bind" and item["RW"] is False
        and (item["Source"], item["Destination"]) in expected for item in bindings
    ), "shell_mount_drift")
    return {"image": content_digest(ident), "reference": ref, "config": config_hash}


def compose(state, service, *, prior):
    """按原选择器及运行容器的真实镜像引用执行。回退圈子时仅替换其挂载清单。"""
    tags = []
    for name, var in (("forum-web", "FORUM_IMAGE_TAG"), ("games-web", "GAMES_IMAGE_TAG")):
        if name in state["before"]:
            tags.append(var + "=" + state["before"][name]["reference"].split(":")[1])
    files = list(state["files"])
    if prior and service == "forum-web":
        files[files.index(FORUM_OVERLAY)] = str(HISTORY / (state["target"] + ".forum.yml"))
    return ["env", *tags, "docker", "compose", "--project-name", "parallellines", *files]


def check_files(files, target):
    """核实选择器文件链仅包含受控配方和已知环境路径；只核路径，不读取环境内容。"""
    require(files[:2] == ["-f", "docker-compose.yml"] and len(files) % 2 == 0, "invalid_files")
    recipes = []
    for key, path in zip(files[::2], files[1::2]):
        if key == "--env-file":
            require(path in {".env", ".deployment/admin-enabled",
                             ".deployment/workspace-ai-compose.env"}, "unexpected_env_file")
        else:
            require(key == "-f" and re.fullmatch(r"[A-Za-z0-9_./-]+\.ya?ml", path)
                    and not path.startswith(("/", "-")) and ".." not in path.split("/")
                    and (ROOT / path).resolve(strict=True) == ROOT / path, "unexpected_recipe")
            recipes.append(path)
    run("git", "diff", "--quiet", target, "--", *recipes)


def verify_recipes(state):
    """只向 Compose 取服务配置摘要；其他服务、凭据和环境不导出到脚本或回执。"""
    check_files(state["files"], state["target"])
    for name, old in state["before"].items():
        previous = run(*compose(state, name, prior=True), "config", "--hash", name).split()[-1]
        require(previous == old["config"], "cannot_reproduce_previous_shell")
        if name == "forum-web":
            updated = run(*compose(state, name, prior=False), "config", "--hash", name).split()[-1]
            require(updated != previous and re.fullmatch("[a-f0-9]{64}", updated),
                    "missing_tree_mount")
            require(updated == old.setdefault("candidate_config", updated), "candidate_config_drift")


def control(target):
    """检查本次发布的工作树、交接根及两条静态指针，绝不切换独立应用版本。"""
    require(os.geteuid() == 0 and Path.cwd() == ROOT and STATE.resolve(strict=True) == STATE,
            "unexpected_release_root")
    require(run("git", "rev-parse", "HEAD") == target, "newer_checkout")
    for name in TREES:
        base = ROOT / "var" / GAMES / name
        require(base.resolve(strict=True) == base and current(base) == target, "tree_version_drift")
    HISTORY.mkdir(mode=0o700, exist_ok=True)
    info = HISTORY.lstat()
    require(stat.S_ISDIR(info.st_mode) and info.st_uid == 0 and not info.st_mode & 0o077,
            "unsafe_history")


def prepare(target):
    """仅首次交接可武装。置空回执或 docker load 前确认旧版可重建，并保留镜像引用。"""
    require(not os.path.lexists(PENDING) and not os.path.lexists(ENABLED), "already_registered")
    releases = read_release_state(ROOT)
    frontend = releases["frontend"]
    require(frontend and frontend["revision"] != target and releases["nginx"], "missing_baseline")
    gateway = member("nginx")
    require(gateway and releases["nginx"]["containers"] == {"nginx": gateway}, "gateway_drift")
    healthy(gateway)
    run("docker", "exec", gateway, "nginx", "-t")
    tags = registrations()
    # 与切换命令复用同一选择器；只保存参数中的公开文件路径，不展开私有 env_file。
    files = run("sh", "-ec",
                'DEPLOY_JOB=deploy-frontend; COMPOSE="docker compose"; '
                '. .github/scripts/select_compose_files.sh >&2; printf "%s" "$COMPOSE_FILES"',
                seconds=75).split()
    state = dict(target=target, releases=releases, gateway=gateway, files=files,
                 tags=tags, before={}, started=[], after={}, restoring=[])
    previous = revision(frontend["revision"])
    for name in MOUNTS:
        cid = member(name)
        require(bool(cid) == (name in tags), "unexpected_shell")
        if not cid:
            continue
        # 平台回执不含 games-web，必须单独核对；圈子外壳可能在上次主站更新时未重建。
        if name != "games-web":
            require(frontend["containers"].get(name) == cid, "frontend_drift")
        old = shell(cid, name, candidate=False)
        ident, label = image(old["reference"])
        refs = aliases(name, tags[name])
        require(old["reference"] in refs and ident == old["image"] and label != target
                and (name == "forum-web" or label == previous), "original_image_drift")
        require(all(image(ref) == (ident, label) for ref in refs), "original_alias_drift")
        old.update(cid=cid, revision=label)
        state["before"][name] = old
    if "forum-web" in tags:
        # 旧文件只包含论坛的只读挂载。保留该版本的路径供恢复后的 Compose 标签长期引用。
        prior = run("git", "show", previous + ":" + FORUM_OVERLAY)
        require("christmas-tree" not in prior and len(prior) < 8192, "unexpected_forum_recipe")
        atomic(HISTORY / (target + ".forum.yml"), (prior + "\n").encode())
    verify_recipes(state)
    for name, old in state["before"].items():
        ref = "parallellines-" + name + ":tree-before-" + target
        existing = run("docker", "image", "ls", "--no-trunc", "-q", ref)
        require(not existing or existing == old["image"], "backup_tag_conflict")
        if not existing:
            run("docker", "tag", old["image"], ref)
        require(image(ref) == (old["image"], old["revision"]), "backup_tag_drift")
    save(state)


def check(state, target):
    """每次推进前重新确认没有其他发布越过当前的工作树、回执和网关。"""
    require(state["target"] == target and state["tags"] == registrations(), "registration_drift")
    live = read_release_state(ROOT)
    require(all(value == live[key] for key, value in state["releases"].items()
                if key != "frontend"), "another_release")
    require(member("nginx") == state["gateway"], "gateway_drift")
    for name in MOUNTS.keys() - state["before"].keys():
        require(not member(name), "new_shell")
    for name, old in state["before"].items():
        ref = "parallellines-" + name + ":tree-before-" + target
        require(image(ref) == (old["image"], old["revision"]), "backup_tag_drift")
    verify_recipes(state)
    return live["frontend"]


def matches(state, name, cid, *, candidate, running=True):
    """核实镜像、引用、运行配方及原有挂载；未确认归属的实例绝不重建。"""
    old = state["before"][name]
    actual = shell(cid, name, candidate=candidate, running=running)
    require(actual["reference"] == old["reference"]
            and actual["image"] == (old["new"] if candidate else old["image"])
            and actual["config"] == (old.get("candidate_config", old["config"])
                                      if candidate else old["config"]), "shell_drift")


def up(state, name, *, prior):
    """固定单服务、禁止删除孤儿、拉取镜像、构建或带起依赖，等到原健康检查就绪。"""
    run(*compose(state, name, prior=prior), "up", "-d", "--no-deps", "--no-build",
        "--pull", "never", "--force-recreate", "--wait", "--wait-timeout", "100",
        name, seconds=135)
    cid = member(name)
    matches(state, name, cid, candidate=not prior)
    return cid


def reload_gateway(state):
    """仍使用原网关；只复核语法、重新解析上游并验证它能读到每个 Web。"""
    cid = state["gateway"]
    require(member("nginx") == cid, "gateway_drift")
    run("docker", "exec", cid, "nginx", "-t")
    run("docker", "exec", cid, "nginx", "-s", "reload")
    for name in state["before"]:
        run("docker", "exec", cid, "wget", "-q", "-T", "5", "-O", "/dev/null",
            "http://" + name + "/index.html", seconds=12)
    healthy(cid)


def switch(state, live, args):
    """先核三组新旧身份，再逐个登记和重建；首次装载失败亦可单独撤销标签。"""
    require(not state["started"] and live is None and args == ["--", *state["files"]],
            "unexpected_switch")
    for name, old in state["before"].items():
        require(member(name) == old["cid"], "original_container_changed")
        matches(state, name, old["cid"], candidate=False)
        new = image("parallellines-" + name + ":" + state["target"])
        require(new[1] == state["target"] and new[0] != old["image"]
                and all(image(ref) == new for ref in aliases(name, state["tags"][name])),
                "candidate_tag_drift")
        old["new"] = new[0]
    for name in state["before"]:
        state["started"].append(name)
        save(state)
        state["after"][name] = up(state, name, prior=False)
        save(state)
    reload_gateway(state)


def check_after(state, live, *, running):
    """登记或事后回退只能针对本次实际更换的实例，包括主回执未覆盖的游戏域。"""
    require(live and live["revision"] == state["target"]
            and set(state["after"]) == set(state["before"])
            and live["containers"] == {k: v for k, v in state["after"].items()
                                      if k != "games-web"}, "new_release_drift")
    for name, cid in state["after"].items():
        require(member(name) == cid, "candidate_replaced")
        matches(state, name, cid, candidate=True, running=running)
        require(all(image(ref) == (state["before"][name]["new"], state["target"])
                    for ref in aliases(name, state["tags"][name])), "candidate_tag_changed")


def finish(state, live):
    """仅在主站外层完成入口验收、提交联合回执后正式交接；保留可核查的完整前像。"""
    check_after(state, live, running=True)
    healthy(state["gateway"])
    done = HISTORY / (state["target"] + ".done.json")
    atomic(done, trusted(PENDING))
    atomic(ENABLED, b"v1\n", public=True)
    PENDING.unlink()


def rollback(state, live):
    """对已完成且未被替换的本次交接重新设置未决标志，禁止静态产品在恢复时换版。"""
    check_after(state, live, running=False)
    require(trusted(ENABLED, public=True) == b"v1\n", "registration_changed")
    if os.path.lexists(PENDING):
        # finish 在写入登记后、移走 pending 之前退出；只接受相同的已完成回执。
        require(json.loads(trusted(PENDING)) == state, "another_handoff")
    else:
        save(state)
    ENABLED.unlink()


def recover(state, live):
    """先校验所有涉及对象再恢复；只回退确实被替换的服务，不触碰其它产品的选版。"""
    target = state["target"]
    previous = state["releases"]["frontend"]
    require(not os.path.lexists(ENABLED), "already_registered")
    if live and live != previous:
        expected = state.get("restored", {})
        require(live["revision"] == target and live["containers"] == {
            key: value for key, value in state["after"].items() if key != "games-web"
        } or (live["revision"] == previous["revision"] and live["containers"] == expected),
                "later_release")
    retag = {}
    recreate = []
    for name, old in state["before"].items():
        for ref in aliases(name, state["tags"][name]):
            value = image(ref)
            if value == (old["image"], old["revision"]):
                continue
            # LOAD 后、switch 前可能只有一部分标签移动。只允许撤回本轮精确镜像。
            require(value[1] == target and value == image("parallellines-" + name + ":" + target)
                    and value[0] == old.get("new", value[0]), "unrelated_tag")
            retag[ref] = old["image"]
        cid = member(name)
        if cid == old["cid"] or (cid and name in state["restoring"] and
                                 run("docker", "inspect", "-f", "{{.Image}}", cid) == old["image"]):
            matches(state, name, cid, candidate=False, running=False)
            if run("docker", "inspect", "-f", "{{.State.Status}}", cid) == "running":
                healthy(cid)
                continue
        elif cid:
            require(name in state["started"] and state["after"].get(name, cid) == cid,
                    "unrelated_container")
            matches(state, name, cid, candidate=True, running=False)
        require(name in state["started"], "original_missing")
        recreate.append(name)
    for ref, ident in retag.items():
        run("docker", "tag", ident, ref)
        require(image(ref)[0] == ident, "alias_restore_failed")
    for name in recreate:
        if name not in state["restoring"]:
            state["restoring"].append(name)
            save(state)
        up(state, name, prior=True)
    restored = {}
    for name in state["before"]:
        cid = member(name)
        matches(state, name, cid, candidate=False)
        if name != "games-web":
            restored[name] = cid
    if state["restoring"]:
        reload_gateway(state)
    # 旧镜像和版本号保持不变；重建后必须写回新容器 ID，不能直接拷回过时的成功回执。
    state["restored"] = restored
    save(state)
    record_release(ROOT, ["frontend"], previous["revision"])
    entries = read_release_state(ROOT)
    require(entries == {**state["releases"], "frontend": {**previous, "containers": restored}},
            "release_restore_incomplete")
    PENDING.replace(HISTORY / (target + ".restored.json"))


def main(operation, sha, *args):
    """必须由已持有 TLS 排他锁的发布或恢复工作流调用；不接受其他项目或路径参数。"""
    target = revision(sha)
    require(operation in {"prepare", "switch", "finish", "recover", "rollback"}
            and (operation == "switch" or not args), "invalid_operation")
    control(target)
    if operation == "prepare":
        prepare(target)
    else:
        source = PENDING
        if operation == "rollback":
            source = HISTORY / (target + ".done.json")
        else:
            require(not os.path.lexists(ENABLED), "already_registered")
        state = json.loads(trusted(source))
        live = check(state, target)
        if operation == "switch":
            switch(state, live, list(args))
        elif operation == "finish":
            finish(state, live)
        else:
            if operation == "rollback":
                rollback(state, live)
            recover(state, live)
    print("tree_web_" + operation + "_complete")


if __name__ == "__main__":
    try:
        # 只在两棵树的挂载、撤回期间独占目录。未决标记保护各阶段之间的间隔。
        import fcntl

        root = ROOT / "var" / GAMES
        require(root.resolve(strict=True) == root, "unsafe_tree_directory")
        fd = os.open(root, os.O_DIRECTORY | os.O_RDONLY | os.O_NOFOLLOW)
        try:
            fcntl.flock(fd, fcntl.LOCK_EX | fcntl.LOCK_NB)
            require(os.path.samestat(os.fstat(fd), root.lstat()), "tree_directory_changed")
            main(*sys.argv[1:])
        finally:
            os.close(fd)
    except (OSError, subprocess.SubprocessError, ValueError, KeyError, IndexError, TypeError) as exc:
        # 异常正文可能含主机参数或运行时输出；只报告脚本自身的受控阶段码。
        reason = str(exc) if type(exc) is ValueError else type(exc).__name__
        print("tree_web_failed:" + (reason if re.fullmatch("[a-zA-Z_]+", reason) else "invalid"),
              file=sys.stderr)
        raise SystemExit(1) from None
