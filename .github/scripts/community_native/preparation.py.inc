def source_prepare(runner):
    """只在独立目录取得固定公开提交，不切换或覆盖正在服务的主工作树。"""
    safe_path(ROOT).mkdir(mode=0o750, parents=True, exist_ok=True)
    if not SOURCE.exists():
        SOURCE.mkdir(mode=0o750)
        runner.run("source_init", ["git", "init", str(SOURCE)])
    head = git(runner, ["rev-parse", "--verify", "HEAD"], repository=SOURCE, accepted=(0, 128))
    if head.returncode == 128:
        if git(runner, ["status", "--porcelain=v1", "--untracked-files=all"], repository=SOURCE).stdout:
            raise OperationError("unfinished_source_contains_unowned_files")
        git(runner, ["fetch", "--no-tags", "--depth=1", REMOTE, APP], repository=SOURCE)
        git(runner, ["checkout", "--detach", "FETCH_HEAD"], repository=SOURCE)
    if git(runner, ["rev-parse", "HEAD"], repository=SOURCE).stdout.strip() != APP:
        raise OperationError("prepared_source_identity_mismatch")
    if git(runner, ["status", "--porcelain=v1", "--untracked-files=all"], repository=SOURCE).stdout:
        raise OperationError("prepared_source_dirty")
    if digest((SOURCE / "deploy/nginx/default.conf").read_bytes()) != NEW_CONFIG:
        raise OperationError("candidate_configuration_mismatch")


def image_id(runner, name):
    """仅返回 Docker 原生镜像 ID，不展开镜像环境或历史层。"""
    value = runner.run("image_identity", ["docker", "image", "inspect", "--format", "{{.Id}}", name]).stdout.strip()
    if not re.fullmatch(r"sha256:[0-9a-f]{64}", value):
        raise OperationError("image_identity_invalid")
    return value


def prepare(runner, expected):
    """盘点一致后离线构建独立候选镜像，保留旧镜像和原服务不变。"""
    before = inventory(runner)
    expect_snapshot(before, expected)
    baseline(before)
    if (before["resources"]["memory"].get("MemAvailable", 0) < 2500 * 1024 * 1024
            or before["resources"]["disk"]["free"] < 8 * 1024 * 1024 * 1024):
        raise OperationError("insufficient_headroom_for_bounded_serial_prepare")
    if PENDING.exists() or CURRENT.exists() or MARKER.exists():
        raise OperationError("existing_community_state_requires_review")
    source_prepare(runner)
    target_preimages(runner)
    forum_recipe = (SOURCE / "apps/web/Dockerfile.forum").read_bytes()
    old_build = b"RUN pnpm --dir apps/web build:forum"
    if forum_recipe.count(old_build) != 1:
        raise OperationError("forum_build_resource_limit_anchor_changed")
    atomic(ROOT / "forum.build.Dockerfile", forum_recipe.replace(old_build,
           b"RUN NODE_OPTIONS=--max-old-space-size=1536 pnpm --dir apps/web build:forum", 1))
    runner.run("build_forum", ["docker", "build", "--build-arg", "SOURCE_REVISION=" + APP,
               "--file", str(ROOT / "forum.build.Dockerfile"), "--tag", FORUM_IMAGE, str(SOURCE)], timeout=1200)
    # 已核旧镜像与公开基线完全一致，只覆本次四个 app 文件；不重装依赖、不公开旧镜像。
    runner.run("pin_unchanged_api_base", ["docker", "image", "tag", before["api"]["image_id"], API_BASE_IMAGE])
    recipe = "FROM " + API_BASE_IMAGE + "\nLABEL org.opencontainers.image.revision=" + APP + "\n"
    recipe += "".join("COPY " + name + " /app/" + name[len("apps/api/"):] + "\n" for name in API_CHANGED_FILES)
    atomic(ROOT / "api.build.Dockerfile", recipe.encode())
    runner.run("build_api", ["docker", "build", "--pull=false", "--network", "none", "--file", str(ROOT / "api.build.Dockerfile"), "--tag", API_IMAGE, str(SOURCE)], timeout=120)
    heads = runner.run("candidate_migration_heads", ["docker", "run", "--rm", "--network", "none", "--entrypoint", "alembic", API_IMAGE, "heads"], timeout=30).stdout
    values = re.findall(r"^([a-zA-Z0-9_]+)\s+\(head\)\s*$", heads, flags=re.MULTILINE)
    if values != [before["database_revision"]]:
        raise OperationError("candidate_has_pending_or_divergent_database_migration")
    after = inventory(runner)
    if after["state_sha256"] != before["state_sha256"]:
        raise OperationError("runtime_changed_during_prepare")
    value = {"source_revision": APP, "baseline": before, "forum_image_id": image_id(runner, FORUM_IMAGE),
             "api_image_id": image_id(runner, API_IMAGE), "candidate_database_revision": values[0]}
    save(ROOT / "prepared.json", value)
    return {"complete": True, "source_revision": APP, "images_prepared": True,
            "old_services_unchanged": True, "database_migration_required": False}


@contextlib.contextmanager
def tools_lock():
    """与已安装工具续期/发布共用锁；不改变其 hook、源文件或事务锚点。"""
    if TOOLS.is_symlink() or not (TOOLS / "tls.py").is_file():
        raise OperationError("installed_tls_recovery_unavailable")
    sys.path.insert(0, str(TOOLS))
    tls = importlib.import_module("tls")
    with tls.tls_lock():
        yield tls


@contextlib.contextmanager
def request_deadline(seconds):
    """在已知 Linux 上给 DNS、连接及完整读取加总时限，不给服务或容器发信号。"""
    def expired(_number, _frame):
        raise OperationError("public_request_total_timeout")
    previous = signal.signal(signal.SIGALRM, expired)
    signal.setitimer(signal.ITIMER_REAL, seconds)
    try:
        yield
    finally:
        signal.setitimer(signal.ITIMER_REAL, 0)
        signal.signal(signal.SIGALRM, previous)


class NoRedirect(urllib.request.HTTPRedirectHandler):
    """首期验证要求固定目标直接返回，拒绝跳到其它域名掩盖错误入口。"""

    def redirect_request(self, _request, _fp, _code, _message, _headers, _new_url):
        return None


def forum_document_valid(body):
    """只认可论坛页面自己的规范链接和标题，导航里出现圈子链接不算论坛首屏。"""
    return (len(body) <= BODY_LIMIT
            and re.search(rb'<link\s+[^>]*rel=["\']canonical["\'][^>]*href=["\']https://forum\.pingxingxian\.space/["\']', body) is not None
            and re.search(rb"<title[^>]*>[^<]*" + "圈子".encode() + rb"[^<]*</title>", body) is not None)


def verify_forum_probe(url, expected):
    """固定 HTTP01 路径最多接受三次同域 HTTP/HTTPS 跳转，总时限内直接核对一次性正文。"""
    initial = urllib.parse.urlsplit(url)
    if (initial.scheme != "http" or initial.hostname != DOMAIN or initial.query or initial.fragment
            or not re.fullmatch(r"/\.well-known/acme-challenge/tools-probe-[0-9a-f]{32}", initial.path)):
        raise ProbeError("forum_http01_initial_probe_contract", [])
    checks = []
    opener = urllib.request.build_opener(NoRedirect())
    with request_deadline(18):
        for step in range(4):
            current = urllib.parse.urlsplit(url)
            request = urllib.request.Request(url, headers={"User-Agent": "ParallelLinesCommunityHTTP01/1", "Cache-Control": "no-cache"})
            try:
                response = opener.open(request, timeout=6)
            except urllib.error.HTTPError as error:
                status, location = error.code, error.headers.get("Location")
                error.close()
                entry = {"step": step, "scheme": current.scheme, "status": status}
                checks.append(entry)
                if status not in (301, 302, 303, 307, 308):
                    raise ProbeError("forum_http01_status_" + str(status), checks) from None
                if not location or step == 3:
                    raise ProbeError("forum_http01_redirect_missing_or_limit", checks) from None
                destination = urllib.parse.urlsplit(urllib.parse.urljoin(url, location))
                entry.update(same_host=destination.hostname == DOMAIN, scheme_allowed=destination.scheme in ("http", "https"),
                             same_probe_path=destination.path == initial.path, has_query=bool(destination.query),
                             has_fragment=bool(destination.fragment), has_userinfo=destination.username is not None)
                try:
                    port_allowed = destination.port in (None, 443 if destination.scheme == "https" else 80)
                except ValueError:
                    raise ProbeError("forum_http01_redirect_invalid_port", checks) from None
                entry["port_allowed"] = port_allowed
                if (destination.hostname != DOMAIN or destination.scheme not in ("http", "https")
                        or destination.username is not None or destination.password is not None
                        or destination.query or destination.fragment or destination.path != initial.path
                        or not port_allowed):
                    raise ProbeError("forum_http01_redirect_outside_fixed_contract", checks) from None
                url = urllib.parse.urlunsplit(destination)
                continue
            except urllib.error.URLError as error:
                raise ProbeError("forum_http01_transport_" + type(error.reason).__name__, checks) from None
            except OSError as error:
                raise ProbeError("forum_http01_transport_" + type(error).__name__, checks) from None
            with response:
                checks.append({"step": step, "scheme": current.scheme, "status": response.status})
                if response.status != 200:
                    raise ProbeError("forum_http01_status_" + str(response.status), checks)
                if response.read(len(expected) + 1) != expected:
                    raise ProbeError("community_http01_probe_mismatch", checks)
            return checks
    raise ProbeError("forum_http01_redirect_limit", checks)


def owned_forum_probe(tls):
    """复用成熟探针文件的排他创建/精确清理，仅把公开请求落点限定为圈子域。"""
    with tls.owned_probe() as (url, body):
        probe = url.replace("http://tools.pingxingxian.space/", "http://" + DOMAIN + "/", 1)
        if probe == url:
            raise ProbeError("reviewed_probe_domain_contract_changed", [])
        return verify_forum_probe(probe, body)


def probe_only(runner, expected):
    """只创建并清理自己的唯一 HTTP01 探针，输出 HTTP 层诊断，不请求证书或改服务。"""
    actual = inventory(runner)
    expect_snapshot(actual, expected)
    baseline(actual)
    with tools_lock() as tls:
        if not tls.configuration_may_reload():
            raise OperationError("installed_configuration_ownership_guard_rejected")
        tls.context_preflight()
        checks = owned_forum_probe(tls)
    return {"complete": True, "probe_only": True, "certificate_requested": False,
            "services_changed": False, "probe_checks": checks}


def prepare_tls(runner, expected):
    """仅新圈子证书：先验证公网 HTTP01 探针，再用既有 Certbot/webroot 签发。"""
    actual = inventory(runner)
    expect_snapshot(actual, expected)
    baseline(actual)
    with tools_lock() as tls:
        if not tls.configuration_may_reload():
            raise OperationError("installed_configuration_ownership_guard_rejected")
        context = tls.context_preflight()
        checks = owned_forum_probe(tls)
        guard = "import subprocess,sys;p=subprocess.Popen(sys.argv[1:]);\ntry: code=p.wait(timeout=300)\nexcept subprocess.TimeoutExpired:\n p.terminate();\n try: p.wait(timeout=10)\n except subprocess.TimeoutExpired: p.kill();p.wait()\n code=124\nsys.exit(code)"
        runner.run("community_certificate", ["docker", "exec", context["certbot"], "python3", "-c", guard,
                   "certbot", "certonly", "--webroot", "-w", "/var/www/certbot", "--cert-name", DOMAIN,
                   "--keep-until-expiring", "--non-interactive", "--agree-tos", "--register-unsafely-without-email",
                   "--no-directory-hooks", "-d", DOMAIN], timeout=330)
    cert = MAIN / "var/letsencrypt/live" / DOMAIN / "fullchain.pem"
    output = runner.run("public_community_certificate", ["openssl", "x509", "-in", str(cert), "-noout", "-ext", "subjectAltName", "-checkend", "86400"]).stdout
    if DOMAIN not in re.findall(r"DNS:([A-Za-z0-9*_.-]+)", output):
        raise OperationError("community_certificate_domain_mismatch")
    return {"complete": True, "new_domain_certificate_ready": True, "gateway_reloaded": False,
            "old_certificates_and_hooks_unchanged": True, "probe_checks": checks}


def same_spec(before, after):
    """API 切换只允许镜像、实例身份及 Compose 接线改变，其他公开运行规格必须相同。"""
    skip = {"id", "name", "image_id", "image", "hash", "compose_files", "running"}
    return {key: value for key, value in before.items() if key not in skip} == {
        key: value for key, value in after.items() if key not in skip}


def configuration_write(runner, gateway, expected, replacement, identity):
    """在已核原 inode 写入唯一候选前像，保持现有 bind 和工具恢复锚点。"""
    with safe_path(MAIN_CONFIG).open("r+b") as stream:
        stat = os.fstat(stream.fileno())
        if {"device": stat.st_dev, "inode": stat.st_ino} != identity or stream.read() != expected:
            raise OperationError("configuration_preimage_or_inode_changed")
        # 写前保留完整过渡两端和阶段；进程若在 write/truncate 之间退出，可识别自己的半写。
        token = secrets.token_hex(8)
        atomic(ROOT / "config-writes" / (token + ".before"), expected)
        atomic(ROOT / "config-writes" / (token + ".after"), replacement)
        save(ROOT / "config-write.json", {"schema": 1, "phase": "writing", "token": token,
             "gateway_id": gateway["id"], "identity": identity,
             "before_sha256": digest(expected), "after_sha256": digest(replacement)})
        stream.seek(0)
        stream.write(replacement)
        stream.truncate()
        stream.flush()
        os.fsync(stream.fileno())
    observed = runner.run("bound_configuration_digest", ["docker", "exec", gateway["id"], "sha256sum", "/etc/nginx/conf.d/default.conf"]).stdout.split()[0]
    if observed != digest(replacement):
        raise OperationError("bound_configuration_digest_mismatch")
    (ROOT / "config-write.json").unlink()


def known_write_transition(current, before, after):
    """只接受顺序前缀写入及未截断尾部；任一不属于两端的字节均视为外部变化。"""
    if current in (before, after):
        return True
    if len(before) < len(current) <= len(after):
        return current == after[:len(current)]
    if len(current) != len(before):
        return False
    limit = min(len(before), len(after))
    # 前缀第一次偏离 after 之后必须完整等于原尾部，避免枚举无界位置或宽泛接受未知内容。
    first = next((i for i in range(limit) if current[i] != after[i]), limit)
    return current[first:] == before[first:]


def interrupted_configuration_owned(current, state):
    """读取固定写意图及备份，要求同网关/inode且当前字节为严格已知过渡，才允许恢复。"""
    intent = read(ROOT / "config-write.json")
    if not intent:
        return False
    if (intent.get("schema") != 1 or intent.get("phase") != "writing"
            or intent.get("gateway_id") != state["before"]["gateway"]["id"]
            or intent.get("identity") != state["before"]["config_identity"]
            or not re.fullmatch(r"[0-9a-f]{16}", str(intent.get("token", "")))):
        return False
    stat = MAIN_CONFIG.stat()
    if {"device": stat.st_dev, "inode": stat.st_ino} != intent["identity"]:
        return False
    prefix = ROOT / "config-writes" / intent["token"]
    before, after = safe_path(prefix.with_suffix(".before")).read_bytes(), safe_path(prefix.with_suffix(".after")).read_bytes()
    if (len(before) > BODY_LIMIT or len(after) > BODY_LIMIT
            or digest(before) != intent["before_sha256"] or digest(after) != intent["after_sha256"]):
        return False
    return known_write_transition(current, before, after)


def alignment_preflight(runner, state):
    """任何源码/配置突变前一次核全 HEAD、索引及全部目标；半恢复只认精确旧/新或写意图。"""
    head = git(runner, ["rev-parse", "HEAD"]).stdout.strip()
    branch = git(runner, ["symbolic-ref", "--quiet", "HEAD"]).stdout.strip()
    if head not in (BEFORE, APP) or branch != "refs/heads/main":
        raise OperationError("main_branch_changed_outside_attempt")
    if all(git(runner, ["diff", "--cached", "--quiet", revision], accepted=(0, 1)).returncode
           for revision in (BEFORE, APP)):
        raise OperationError("main_index_changed_outside_attempt")
    outside = git(runner, ["diff", "--name-only", "HEAD", "--"]).stdout.splitlines()
    if set(outside) - set(state["paths"]):
        raise OperationError("tracked_files_changed_outside_application_delta")
    observed = {}
    for name in state["paths"]:
        path = safe_path(MAIN / name)
        backup = ROOT / "before" / name
        before = safe_path(backup).read_bytes() if backup.exists() else None
        after = safe_path(SOURCE / name).read_bytes()
        actual = path.read_bytes() if path.exists() else None
        if actual not in (before, after):
            if name != "deploy/nginx/default.conf" or actual is None or not interrupted_configuration_owned(actual, state):
                raise OperationError("application_file_changed_outside_attempt:" + name)
        observed[name] = actual
    return head, observed


def changed_paths(runner):
    """本次只部署固定应用版本相对已核基线的 39 个普通文件，拒绝迁移和私有路径。"""
    # 只从已核本地副本取得公开 Git 对象，不改变 origin 或重取任何运行凭据。
    git(runner, ["fetch", "--no-tags", str(SOURCE), APP])
    paths = git(runner, ["diff", "--name-only", BEFORE, APP]).stdout.splitlines()
    if len(paths) != 39 or "deploy/nginx/default.conf" not in paths:
        raise OperationError("reviewed_application_delta_changed")
    for name in paths:
        if (not re.fullmatch(r"[A-Za-z0-9_./-]+", name) or ".." in name.split("/")
                or name.startswith((".deployment/", "apps/api/alembic/"))
                or Path(name).name == ".env"):
            raise OperationError("application_delta_path_not_approved")
    return paths


def target_preimages(runner):
    """逐项验证 39 个目标的原字节/新增碰撞，不读取或清理任何历史未跟踪数据。"""
    paths = changed_paths(runner)
    for name in paths:
        path = safe_path(MAIN / name)
        previous = git(runner, ["show", BEFORE + ":" + name], binary=True, accepted=(0, 128))
        if previous.returncode == 128:
            if path.exists():
                raise OperationError("new_application_path_collision:" + name)
        elif not path.is_file() or path.read_bytes() != previous.stdout:
            raise OperationError("tracked_application_preimage_changed:" + name)
        if not (SOURCE / name).is_file() or (SOURCE / name).is_symlink():
            raise OperationError("candidate_application_file_not_regular")
    return paths


def align_source(runner, state, *, restore=False):
    """逐文件校验并切换固定公开差异，最后 CAS 更新索引和分支，不用整树 reset。"""
    origin, target = (APP, BEFORE) if restore else (BEFORE, APP)
    _head, observed = alignment_preflight(runner, state)
    for name in state["paths"]:
        path = safe_path(MAIN / name)
        before = ROOT / "before" / name
        wanted = before.read_bytes() if restore and before.exists() else (
            None if restore else (SOURCE / name).read_bytes())
        old = before.read_bytes() if before.exists() else None
        new = (SOURCE / name).read_bytes()
        current = path.read_bytes() if path.exists() else None
        if current != observed[name]:
            raise OperationError("application_file_changed_outside_attempt:" + name)
        if current == wanted:
            continue
        if name == "deploy/nginx/default.conf":
            configuration_write(runner, state["before"]["gateway"], current, wanted,
                                state["before"]["config_identity"])
        elif wanted is None:
            path.unlink()
        else:
            atomic(path, wanted)
            path.chmod((SOURCE / name).stat().st_mode & 0o777)
    head = git(runner, ["rev-parse", "HEAD"]).stdout.strip()
    if head not in (origin, target):
        raise OperationError("main_branch_changed_outside_attempt")
    git(runner, ["read-tree", target])
    if head != target:
        git(runner, ["update-ref", "refs/heads/main", target, origin])
    if not git_state(runner)["clean"]:
        raise OperationError("application_alignment_not_clean")


def internal_forum(runner, api):
    """切网关前经同一 API 读取论坛首屏和公开 API；仅输出布尔结果，不记录内容。"""
    script = ("import json,re,urllib.request;"
              "u='http://127.0.0.1:8000';h={'Host':'forum.pingxingxian.space'};"
              "r=urllib.request.urlopen(urllib.request.Request(u+'/',headers=h),timeout=4);b=r.read(2097153);"
              "a=urllib.request.urlopen(urllib.request.Request(u+'/api/v1/boards',headers=h),timeout=4);"
              "v=json.loads(a.read(2097153));"
              "ok=r.status==200 and len(b)<=2097152 and re.search(b'<link[^>]+rel=\"canonical\"[^>]+href=\"https://forum[.]pingxingxian[.]space/\"',b) and re.search(b'<title[^>]*>[^<]*'+'圈子'.encode()+b'[^<]*</title>',b) and a.status==200 and 'data' in v;"
              "print(json.dumps({'forum_root_and_same_origin_api':bool(ok)}));raise SystemExit(0 if ok else 2)")
    result = runner.run("internal_forum_before_gateway", ["docker", "exec", api["id"], "python", "-c", script], timeout=15)
    return json.loads(result.stdout)


def wait_api(runner, expected):
    """只轮询本次 API，最多等待 75 秒，不触发其它服务的修复或重启。"""
    end = min(runner.end, time.monotonic() + 75)
    while time.monotonic() < end:
        item = service(containers(runner), "api")
        if item["running"] and item["image_id"] == expected:
            result = runner.run("api_health", ["docker", "exec", item["id"], "python", "-c",
                     "import urllib.request;urllib.request.urlopen('http://127.0.0.1:8000/healthz',timeout=2).read(1024)"], accepted=(0, 1), timeout=4)
            if result.returncode == 0:
                return item
        time.sleep(2)
    raise OperationError("api_health_deadline")


def layer_files(runner, gateway, *, remove=False):
    """只管理两份已审核容器层配置；未来重建必须由论坛 Compose 挂载同内容接续。"""
    pairs = (("deploy/nginx/forum.conf", "/etc/nginx/conf.d/forum.conf"),
             ("deploy/nginx/forum-main-redirects.conf", "/etc/nginx/forum-main/redirects.conf"))
    for path in ("/etc/nginx/forum-main", "/etc/nginx/conf.d/forum.conf", "/etc/nginx/forum-main/redirects.conf"):
        if runner.run("layer_symlink_guard", ["docker", "exec", gateway["id"], "test", "-L", path], accepted=(0, 1)).returncode == 0:
            raise OperationError("community_layer_path_symlink")
    entries = []
    for name, destination in pairs:
        exists = runner.run("layer_file_presence", ["docker", "exec", gateway["id"], "test", "-e", destination], accepted=(0, 1)).returncode == 0
        if exists:
            actual = runner.run("layer_file_digest", ["docker", "exec", gateway["id"], "sha256sum", destination]).stdout.split()[0]
            if actual != digest((SOURCE / name).read_bytes()):
                raise OperationError("community_layer_file_changed_outside_attempt")
        entries.append((name, destination, exists))
    # 全部前像先通过，再改第一份文件，不能先删一份才发现另一份属于他人。
    for name, destination, exists in entries:
        if remove:
            if exists:
                runner.run("remove_owned_layer_file", ["docker", "exec", gateway["id"], "rm", "--", destination])
        elif not exists:
            runner.run("community_layer_directory", ["docker", "exec", gateway["id"], "mkdir", "-p", "/etc/nginx/forum-main"])
            runner.run("install_owned_layer_file", ["docker", "cp", str(SOURCE / name), gateway["id"] + ":" + destination])


def guard_gateway(runner, state):
    """每次 reload/恢复前保持同一网关、同一网络与全部既有挂载，不接管新实例。"""
    live = service(containers(runner), "nginx")
    if live != state["before"]["gateway"]:
        raise OperationError("gateway_changed_outside_attempt")
