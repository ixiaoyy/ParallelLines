RENEW_BODY = r'''
import hashlib,json,os,re,signal,socket,ssl,subprocess,sys,time
from pathlib import Path
class RenewalError(Exception): pass
def command(label,args):
    try:
        p=subprocess.run(args,capture_output=True,timeout=8,check=False)
    except (OSError,subprocess.TimeoutExpired): raise RenewalError(label+':execution_failed') from None
    if p.returncode or len(p.stdout)+len(p.stderr)>1048576: raise RenewalError(label+':failed')
    return p.stdout
def sha(data): return hashlib.sha256(data).hexdigest()
def owned(path):
    p=Path(path)
    for item in (p,*p.parents):
        if item==ROOT or ROOT in item.parents:
            if item.is_symlink(): raise RenewalError('renewal_owned_path_symlink')
    return p
def record():
    p=owned(ROOT/'current.json')
    if not p.is_file() or p.stat().st_size>2097152: raise RenewalError('community_current_missing')
    s=json.loads(p.read_text())
    if s.get('source_revision')!=APP or s.get('status')!='committed': raise RenewalError('community_not_committed')
    return s
def file_certificate():
    cert=MAIN/'var/letsencrypt/live'/DOMAIN/'fullchain.pem'
    meta=command('public_certificate',['openssl','x509','-in',str(cert),'-noout','-ext','subjectAltName','-checkend','86400'])
    if DOMAIN.encode() not in re.findall(rb'DNS:([A-Za-z0-9*_.-]+)',meta): raise RenewalError('public_certificate_domain')
    return sha(command('public_certificate_der',['openssl','x509','-in',str(cert),'-outform','DER']))
def loaded_certificate():
    with socket.create_connection(('127.0.0.1',443),timeout=5) as raw:
        with ssl.create_default_context().wrap_socket(raw,server_hostname=DOMAIN) as stream:
            return sha(stream.getpeercert(binary_form=True))
def guard(s,tls):
    before=s['before']; old=before['gateway']; cid=old['id']
    if not re.fullmatch(r'[0-9a-f]{64}',cid): raise RenewalError('gateway_identity_invalid')
    raw=command('gateway',['docker','inspect','--format','{"id":{{json .Id}},"image_id":{{json .Image}},"running":{{json .State.Running}},"mounts":{{json .Mounts}}}',cid])
    live=json.loads(raw)
    if live['id']!=cid or live['image_id']!=old['image_id'] or live['running'] is not True or live['mounts']!=old['mounts']: raise RenewalError('gateway_identity_or_mounts_changed')
    networks=command('gateway_networks',['docker','inspect','--format','{{range $n,$v:=.NetworkSettings.Networks}}{{$n}} {{end}}',cid]).decode().split()
    if sorted(networks)!=old['networks']: raise RenewalError('gateway_networks_changed')
    st=CONFIG.stat()
    if CONFIG.is_symlink() or {'device':st.st_dev,'inode':st.st_ino}!=before['config_identity']: raise RenewalError('configuration_inode_changed')
    inode=command('bound_inode',['docker','exec',cid,'stat','-c','%d:%i','/etc/nginx/conf.d/default.conf']).decode().strip()
    if inode!=str(st.st_dev)+':'+str(st.st_ino): raise RenewalError('configuration_bind_changed')
    if sha(CONFIG.read_bytes())!=CONFIG_SHA or not tls.configuration_may_reload(): raise RenewalError('configuration_ownership_changed')
    renewal=s['renewal']
    for path,key in ((ROOT/'renew-community.py','script_sha256'),(CRON,'cron_sha256')):
        if path.is_symlink() or sha(path.read_bytes())!=renewal[key]: raise RenewalError('renewal_consumer_changed')
    cron_stat=CRON.stat()
    if cron_stat.st_nlink!=1 or cron_stat.st_uid!=0 or cron_stat.st_mode&0o022: raise RenewalError('renewal_cron_permissions_or_links')
    if {'device':cron_stat.st_dev,'inode':cron_stat.st_ino}!=renewal['cron_identity']: raise RenewalError('renewal_cron_identity_changed')
    for path,key in (('/etc/nginx/conf.d/forum.conf','forum_sha256'),('/etc/nginx/forum-main/redirects.conf','redirects_sha256')):
        if command('owned_forum_configuration',['docker','exec',cid,'sha256sum',path]).decode().split()[0]!=renewal[key]: raise RenewalError('forum_configuration_changed')
    return cid
def save_report(value):
    path=owned(ROOT/'renewal-last.json'); temp=owned(ROOT/'renewal-last.json.new')
    if temp.exists(): raise RenewalError('renewal_report_temporary_exists')
    fd=os.open(temp,os.O_WRONLY|os.O_CREAT|os.O_EXCL,0o600)
    with os.fdopen(fd,'w') as stream:
        json.dump(value,stream,sort_keys=True);stream.flush();os.fsync(stream.fileno())
    os.replace(temp,path)
def main(args):
    report={'complete':False,'reloaded':False,'errors':[]}
    if args not in (['check'],['renew']): return 2
    def expired(_signum,_frame): raise RenewalError('renewal_total_timeout')
    signal.signal(signal.SIGALRM,expired);signal.setitimer(signal.ITIMER_REAL,75)
    try:
        state=record(); public=file_certificate(); loaded=loaded_certificate()
        sys.path.insert(0,'/opt/parallellines-tools/ops');import tls
        # check 永不 reload；首次安装也核全部所有权，不能仅以证书一致作为消费者就绪。
        with tls.tls_lock():
            cid=guard(state,tls)
            if public!=file_certificate(): raise RenewalError('public_certificate_changed_during_check')
            if public!=loaded_certificate():
                if args==['check']: raise RenewalError('new_certificate_not_loaded')
                command('nginx_test',['docker','exec',cid,'nginx','-t'])
                guard(state,tls)
                command('nginx_reload',['docker','exec',cid,'nginx','-s','reload'])
                # reload 只投递信号；允许旧 worker 正常退出，最多15秒确认，不重复 reload。
                until=time.monotonic()+15; matched=False
                for attempt in range(30):
                    if time.monotonic()>=until: break
                    if loaded_certificate()==public:
                        matched=True;break
                    time.sleep(0.5)
                if not matched: raise RenewalError('reloaded_certificate_mismatch')
                report['reloaded']=True
            report['complete']=True
    except Exception as error:
        report['errors'].append(str(error) if isinstance(error,RenewalError) else type(error).__name__)
    finally:
        signal.setitimer(signal.ITIMER_REAL,0)
    try: save_report(report)
    except Exception as error:
        report['complete']=False;report['errors'].append('report:'+type(error).__name__)
    print(json.dumps(report,sort_keys=True))
    return 0 if report['complete'] else 2
if __name__=='__main__': sys.exit(main(sys.argv[1:]))
'''


def renewal_program():
    """生成固定圈子域证书消费者；没有通用命令、域名、凭据或路径输入。"""
    prefix = ("APP=" + repr(APP) + "\nfrom pathlib import Path\nROOT=Path(" + repr(str(ROOT))
              + ")\nMAIN=Path(" + repr(str(MAIN)) + ")\nDOMAIN=" + repr(DOMAIN)
              + "\nCONFIG=Path(" + repr(str(MAIN_CONFIG)) + ")\nCONFIG_SHA=" + repr(NEW_CONFIG)
              + "\nCRON=Path(" + repr(str(RENEW_CRON)) + ")\n")
    return (prefix + RENEW_BODY).encode()


def renewal_preflight(state):
    """安装/恢复只接受本任务新脚本与 cron 的精确前像，不覆盖未知已有消费者。"""
    paths = ((ROOT / "renew-community.py", "script_sha256"),
             (RENEW_CRON, "cron_sha256"))
    if RENEW_CRON.parent.is_symlink() or not RENEW_CRON.parent.is_dir():
        raise OperationError("renewal_cron_directory_not_regular")
    if ROOT.stat().st_dev != RENEW_CRON.parent.stat().st_dev:
        raise OperationError("renewal_atomic_publication_requires_same_filesystem")
    snapshot = ROOT / "renew-community.cron"
    if snapshot.exists() and (not state.get("renewal") or digest(safe_path(snapshot).read_bytes()) != state["renewal"]["cron_sha256"]):
        raise OperationError("renewal_cron_snapshot_preimage_changed")
    for path, key in paths:
        if path.is_symlink():
            raise OperationError("renewal_consumer_symlink")
        if path.exists():
            if not state.get("renewal") or digest(path.read_bytes()) != state["renewal"][key]:
                raise OperationError("renewal_consumer_preimage_changed")
            if path == RENEW_CRON:
                stat = path.stat()
                if {"device": stat.st_dev, "inode": stat.st_ino} != state["renewal"].get("cron_identity"):
                    raise OperationError("renewal_cron_identity_changed")


def install_renewal(state, tls):
    """仅新增本任务消费者和六小时调度；保留父 Certbot loop、旧 hooks 与 tools cron。"""
    scheduler = tls.renewal_environment()
    if not scheduler["cron_active"] or not scheduler["cron_directory_available"]:
        raise OperationError("community_renewal_scheduler_not_available")
    renewal_preflight(state)
    program = renewal_program()
    cron = ("# parallellines-community-owned " + APP + "\n17 */6 * * * root /usr/bin/python3 -B "
            + str(ROOT / "renew-community.py") + " renew >/dev/null 2>&1\n").encode()
    state["renewal"] = {"script_sha256": digest(program), "cron_sha256": digest(cron),
                        "forum_sha256": digest((SOURCE / "deploy/nginx/forum.conf").read_bytes()),
                        "redirects_sha256": digest((SOURCE / "deploy/nginx/forum-main-redirects.conf").read_bytes())}
    save(PENDING, state)
    # 完整内容先在任务目录原子落盘，再排他发布并去掉临时链接；最终 cron 不会半写且单链接。
    atomic(ROOT / "renew-community.cron", cron)
    atomic(ROOT / "renew-community.py", program)
    snapshot = (ROOT / "renew-community.cron").stat()
    state["renewal"]["cron_identity"] = {"device": snapshot.st_dev, "inode": snapshot.st_ino}
    save(PENDING, state)
    os.link(ROOT / "renew-community.cron", RENEW_CRON)
    (ROOT / "renew-community.cron").unlink()


def remove_renewal(state):
    """只清理匹配前像的消费者及发布临时文件，证书和恢复报告保留。"""
    renewal_preflight(state)
    if state.get("renewal"):
        for path in (RENEW_CRON, ROOT / "renew-community.py", ROOT / "renew-community.cron"):
            if path.exists():
                path.unlink()


def check_renewal(runner):
    """仅复核已提交事务的固定证书消费者；不 reload/签发，只允许消费者更新自己的检查报告。"""
    if PENDING.exists() or PENDING.is_symlink():
        raise OperationError("community_pending_transaction_blocks_renewal_check")
    state = read(CURRENT)
    if (not isinstance(state, dict) or state.get("schema") != 1 or state.get("source_revision") != APP
            or state.get("status") != "committed" or not isinstance(state.get("renewal"), dict)):
        raise OperationError("committed_community_renewal_state_required")
    program = safe_path(ROOT / "renew-community.py")
    if not program.is_file() or not RENEW_CRON.is_file():
        raise OperationError("installed_community_renewal_files_missing")
    renewal_preflight(state)
    output = runner.run("check_installed_community_renewal", ["/usr/bin/python3", "-B", str(program), "check"], timeout=90)
    result = json.loads(output.stdout)
    if not isinstance(result, dict) or result.get("complete") is not True or result.get("reloaded") is not False:
        raise OperationError("installed_community_renewal_check_failed")
    return {"complete": True, "reloaded": False, "runtime_read_only": True, "writes_owned_report": True}


def deploy(runner, expected):
    """完整前像及恢复快照先落盘，仅替换 API、增加论坛并原位接入配置，不重建网关。"""
    before = inventory(runner)
    expect_snapshot(before, expected)
    baseline(before)
    prepared = read(ROOT / "prepared.json")
    if (not prepared or prepared["source_revision"] != APP or prepared["candidate_database_revision"] != before["database_revision"]
            or image_id(runner, FORUM_IMAGE) != prepared["forum_image_id"]
            or image_id(runner, API_IMAGE) != prepared["api_image_id"]):
        raise OperationError("prepared_candidates_or_migration_identity_changed")
    if not before["forum_certificate_present"] or PENDING.exists() or CURRENT.exists() or MARKER.exists():
        raise OperationError("community_activation_prerequisite_or_transaction_exists")
    source_prepare(runner)
    paths = target_preimages(runner)
    state = {"schema": 1, "source_revision": APP, "status": "snapshotted", "before": before,
             "paths": paths, "prepared": prepared, "after_api": None, "forum_id": None}
    for name in paths:
        path = safe_path(MAIN / name)
        if path.exists():
            atomic(ROOT / "before" / name, path.read_bytes())
    save(ROOT / "api.override.json", {"services": {"api": {"image": prepared["api_image_id"], "environment": {
         "PUBLIC_FORUM_URL": "https://" + DOMAIN, "FORUM_WEB_APP_SHELL_URL": "http://forum-web/index.html"}},
         "forum-web": {"image": prepared["forum_image_id"], "restart": "unless-stopped", "expose": ["80"],
                       "networks": ["default"], "healthcheck": {"test": ["CMD-SHELL", "wget -qO- http://127.0.0.1/ >/dev/null || exit 1"], "interval": "10s", "timeout": "3s", "retries": 20}}}})
    save(ROOT / "restore.override.json", {"services": {"api": {"image": before["api"]["image_id"]}}})
    state["after_api_hash"] = compose_hash(runner, "api", ROOT / "api.override.json")
    state["forum_hash"] = compose_hash(runner, "forum-web", ROOT / "api.override.json")
    state["restore_api_hash"] = compose_hash(runner, "api", ROOT / "restore.override.json")
    save(PENDING, state)
    with tools_lock() as tls:
        if not tls.configuration_may_reload():
            raise OperationError("installed_configuration_ownership_guard_rejected")
        guard_gateway(runner, state)
        if inventory(runner)["state_sha256"] != before["state_sha256"]:
            raise OperationError("activation_state_changed_before_switch")
        alignment_preflight(runner, state)
        renewal_preflight(state)
        scheduler = tls.renewal_environment()
        if not scheduler["cron_active"] or not scheduler["cron_directory_available"]:
            raise OperationError("community_renewal_scheduler_not_available")
        # 容器层文件在首次启用前必须不存在，避免把他人的文件当成本事务拥有。
        for destination in ("/etc/nginx/conf.d/forum.conf", "/etc/nginx/forum-main/redirects.conf"):
            if runner.run("layer_file_absent", ["docker", "exec", before["gateway"]["id"], "test", "-e", destination], accepted=(0, 1)).returncode == 0:
                raise OperationError("community_layer_file_already_exists")
        align_source(runner, state)
        state["status"] = "source_aligned"
        save(PENDING, state)
        compose(runner, ["up", "-d", "--no-deps", "--no-build", "forum-web"], ROOT / "api.override.json")
        state["forum_id"] = service(containers(runner), "forum-web")["id"]
        save(PENDING, state)
        if current_revision(runner, service(containers(runner), "api")) != prepared["candidate_database_revision"]:
            raise OperationError("database_revision_changed_before_api_switch")
        compose(runner, ["up", "-d", "--no-deps", "--no-build", "api"], ROOT / "api.override.json")
        after_api = wait_api(runner, prepared["api_image_id"])
        if not same_spec(before["api"], after_api):
            raise OperationError("replacement_api_public_spec_changed")
        state["after_api"] = after_api
        state["status"] = "api_ready"
        save(PENDING, state)
        internal_forum(runner, after_api)
        guard_gateway(runner, state)
        layer_files(runner, before["gateway"])
        runner.run("community_nginx_test", ["docker", "exec", before["gateway"]["id"], "nginx", "-t"])
        if not tls.configuration_may_reload():
            raise OperationError("installed_consumer_rejected_aligned_source")
        guard_gateway(runner, state)
        runner.run("community_nginx_reload", ["docker", "exec", before["gateway"]["id"], "nginx", "-s", "reload"])
        health_report = health(runner)
        if not health_report["complete"]:
            raise OperationError("community_independent_health_failed")
        records = containers(runner)
        unaffected = sorted(item["id"] for item in records if item["id"] not in (after_api["id"], state["forum_id"]))
        if unaffected != before["other_container_ids"]:
            raise OperationError("unrelated_container_identity_changed")
        install_renewal(state, tls)
        atomic(MARKER, (TAG + "\n").encode())
        state["status"] = "committed"
        save(CURRENT, state)
        PENDING.unlink()
    runner.run("installed_community_renewal_consumer", ["/usr/bin/python3", "-B", str(ROOT / "renew-community.py"), "check"], timeout=90)
    return {"complete": True, "source_revision": APP, "gateway_not_recreated": True,
            "main_web_not_replaced": True, "shared_data_services_unchanged": True,
            "forum_marker_installed": True, "installed_renewal_consumer_verified": True, "health": health_report}


def restore(runner):
    """只恢复本事务拥有的源文件/API/新服务/两份容器文件；漂移时保留记录并停止。"""
    state = read(PENDING) or read(CURRENT)
    if not state or state.get("source_revision") != APP or state.get("status") == "rolled_back":
        raise OperationError("no_owned_community_transaction_to_restore")
    with tools_lock():
        guard_gateway(runner, state)
        records = containers(runner)
        api = service(records, "api")
        if api["image_id"] not in (state["before"]["api"]["image_id"], state["prepared"]["api_image_id"]):
            raise OperationError("api_changed_outside_community_attempt")
        allowed_api_hashes = (state["before"]["api"]["hash"], state["after_api_hash"], state["restore_api_hash"])
        if api["hash"] not in allowed_api_hashes:
            raise OperationError("api_configuration_changed_outside_attempt")
        forum = service(records, "forum-web", optional=True)
        if forum and (forum["image_id"] != state["prepared"]["forum_image_id"] or forum["hash"] != state["forum_hash"]
                      or (state.get("forum_id") and forum["id"] != state["forum_id"])):
            raise OperationError("forum_changed_outside_community_attempt")
        if not same_spec(state["before"]["api"], api):
            raise OperationError("api_public_spec_changed_outside_attempt")
        alignment_preflight(runner, state)
        renewal_preflight(state)
        if MARKER.exists() and MARKER.read_text(encoding="ascii") != TAG + "\n":
            raise OperationError("forum_marker_changed_outside_attempt")
        remove_renewal(state)
        layer_files(runner, state["before"]["gateway"], remove=True)
        align_source(runner, state, restore=True)
        if api["image_id"] != state["before"]["api"]["image_id"] or not api["running"]:
            compose(runner, ["up", "-d", "--no-deps", "--no-build", "api"], ROOT / "restore.override.json")
        # 即使镜像已是旧版本也必须确认运行及健康，不能将已停或不健康的旧实例当恢复成功。
        restored = wait_api(runner, state["before"]["api"]["image_id"])
        if not same_spec(state["before"]["api"], restored):
            raise OperationError("restored_api_public_spec_mismatch")
        if forum:
            runner.run("remove_owned_forum_instance", ["docker", "rm", "--force", forum["id"]])
        if MARKER.exists():
            if MARKER.read_text(encoding="ascii") != TAG + "\n":
                raise OperationError("forum_marker_changed_outside_attempt")
            MARKER.unlink()
        guard_gateway(runner, state)
        runner.run("restored_nginx_test", ["docker", "exec", state["before"]["gateway"]["id"], "nginx", "-t"])
        runner.run("restored_nginx_reload", ["docker", "exec", state["before"]["gateway"]["id"], "nginx", "-s", "reload"])
        restored_health = health(runner, include_community=False)
        if not restored_health["complete"]:
            raise OperationError("restored_independent_baseline_health_failed")
        state["status"] = "rolled_back"
        save(ROOT / "rolled-back.json", state)
        for record in (PENDING, CURRENT):
            if record.exists():
                record.unlink()
    return {"complete": True, "restored_original_api_and_source": True, "gateway_not_recreated": True,
            "data_and_previous_images_preserved": True}


class OriginHTTPS(http.client.HTTPSConnection):
    """仅连接本机443，以固定圈子域名执行标准 CA/SNI 校验，不绕过 TLS 验证。"""

    def connect(self):
        raw = socket.create_connection(("127.0.0.1", 443), timeout=self.timeout)
        try:
            self.sock = self._context.wrap_socket(raw, server_hostname=DOMAIN)
        except Exception:
            raw.close()
            raise


def health(runner, *, include_community=True):
    """独立只读健康矩阵，不依赖部署进程；失败记录错误码，继续其余有限检查。"""
    checks = []
    endpoints = [("main", "https://pingxingxian.space/healthz"),
                 ("tools", "https://tools.pingxingxian.space/healthz"),
                 ("chat", "https://chat.pingxingxian.space/health"),
                 ("oidc", "https://pingxingxian.space/auth/oidc/.well-known/openid-configuration"),
                 ("model_gateway", "https://api.pingxingxian.space/api/status")]
    if include_community:
        endpoints.append(("community", "https://" + DOMAIN + "/"))
    for name, url in endpoints:
        try:
            with request_deadline(8), urllib.request.build_opener(NoRedirect()).open(urllib.request.Request(url, headers={"User-Agent": "ParallelLinesCommunityHealth/1"}), timeout=6) as response:
                body = response.read(BODY_LIMIT + 1)
                if response.status != 200 or len(body) > BODY_LIMIT:
                    raise OperationError("http_status_or_size")
                if name == "community" and not forum_document_valid(body):
                    raise OperationError("community_document_mismatch")
            checks.append({"name": name, "ok": True})
        except (OSError, ValueError, OperationError) as error:
            checks.append({"name": name, "ok": False, "error": str(error) if isinstance(error, OperationError) else type(error).__name__})
    if not include_community:
        return {"complete": all(item["ok"] for item in checks), "read_only": True, "checks": checks}
    try:
        with request_deadline(8):
            connection = OriginHTTPS(DOMAIN, timeout=6, context=ssl.create_default_context())
            try:
                connection.request("GET", "/", headers={"Host": DOMAIN})
                response = connection.getresponse()
                body = response.read(BODY_LIMIT + 1)
            finally:
                connection.close()
        if response.status != 200 or not forum_document_valid(body):
            raise OperationError("community_origin_document_mismatch")
        checks.append({"name": "community_origin_tls", "ok": True, "ca_verified": True})
    except (OSError, ValueError, http.client.HTTPException, OperationError) as error:
        checks.append({"name": "community_origin_tls", "ok": False, "error": str(error) if isinstance(error, OperationError) else type(error).__name__})
    return {"complete": all(item["ok"] for item in checks), "read_only": True, "checks": checks}


def main(arguments):
    """只按固定枚举及应用 SHA 派发；任何失败均非零，不把恢复失败伪装成成功。"""
    report = {"operation": arguments[0] if arguments else "rejected", "complete": False, "errors": []}
    operation = report["operation"]
    if len(arguments) != 3 or operation not in OPERATIONS or arguments[1] != APP:
        report["errors"].append("unsupported_operation_or_application_revision")
        print(json.dumps(report))
        return 2
    if operation not in READY_OPERATIONS:
        report["errors"].append("community_write_operations_pending_review")
        print(json.dumps(report))
        return 2
    runner = Runner(2600 if operation == "prepare" else 420 if operation in ("deploy", "rollback", "prepare-tls") else 150)
    try:
        # 历史首装可继续盘点和续期核验，但旧后台镜像及恢复事务不能取代独立版本。
        marker = MAIN / ".deployment/forum-assets-enabled"
        if operation in ("prepare", "deploy", "rollback") and (marker.exists() or marker.is_symlink()):
            raise OperationError("forum_assets_already_handed_off")
        if operation == "inventory":
            report["read_only"] = True
            report.update(complete=True, inventory=inventory(runner, read_report=report))
        elif operation == "prepare":
            report.update(prepare(runner, arguments[2]))
        elif operation == "prepare-tls":
            report.update(prepare_tls(runner, arguments[2]))
        elif operation == "probe":
            report.update(probe_only(runner, arguments[2]))
        elif operation == "deploy":
            report.update(deploy(runner, arguments[2]))
        elif operation == "rollback":
            report.update(restore(runner))
        elif operation == "check-renewal":
            report.update(check_renewal(runner))
        else:
            report.update(health(runner))
    except OperationError as error:
        report["errors"].append(str(error))
        if isinstance(error, ProbeError):
            report["probe_checks"] = error.checks
            report["certificate_requested"] = False
    except Exception as error:
        report["errors"].append("community_operation:" + type(error).__name__)
    # 切换失败后保留独立 rollback 入口与完整状态；不在错误处理里隐藏或反复重试写操作。
    if operation == "deploy" and not report["complete"]:
        report["rollback_available"] = PENDING.exists() or CURRENT.exists()
        report["rollback_operation"] = "rollback"
    print(json.dumps(report, ensure_ascii=True, indent=2))
    return 0 if report["complete"] else 2


if __name__ == "__main__":
    sys.exit(main(sys.argv[1:]))
