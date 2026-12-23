"""沿用 Chat 单服务镜像、健康检查和开户保护，只发布模型兼容与原生授权。"""


RESPONSES_ROOT = Path('/data/deployment/parallellines-chat-responses')
RESPONSES_READY_SECONDS = 210


def prepare_responses(revision, checksum, observed, model, previous, package):
    """基于当前不可变镜像验证转换器并构建，返回部署可引用的私有制品编号。"""
    import base64

    check(re.fullmatch(r'[a-f0-9]{64}', checksum), 'invalid_payload_digest')
    check(all(re.fullmatch(r'gpt-[a-z0-9.-]+', v) for v in (model, previous)) and model != previous,
          'invalid_model_pair')
    root = safe_path(RESPONSES_ROOT / (revision + '-' + str(time.time_ns())))
    root.mkdir(parents=True, mode=0o700)
    names = ('openwebui-profile-overlay/Dockerfile.responses', 'openwebui-profile-overlay/apply_responses.py',
             'deploy/configure-openrouter-free-storage.py')
    combined = hashlib.sha256()
    parts = json.loads(base64.b64decode(package, validate=True))
    check(set(parts) == set(names), 'unexpected_responses_payload_files')
    for name in names:
        content = base64.b64decode(parts[name], validate=True)
        check(0 < len(content) <= 65536, 'unexpected_responses_payload_size')
        combined.update(content)
        (root / Path(name).name).write_bytes(content)
    check(combined.hexdigest() == checksum, 'responses_payload_digest_mismatch')
    image = 'parallellines-chat:responses-' + root.name
    old_id = observed['image_id']
    base_tag = image + '-base'
    run(['docker', 'image', 'tag', old_id, base_tag])
    check(run(['docker', 'image', 'inspect', '-f', '{{.Id}}', base_tag]) == old_id, 'responses_base_drift')
    # Dockerfile 本身用已审定的转换器摘要保护补丁入口；不在运行容器内重复应用一次。
    build = subprocess.run(['docker', 'build', '--pull=false', '--network=none', '--build-arg', 'CHAT_BASE_IMAGE=' + base_tag,
                            '--label', 'org.opencontainers.image.revision=' + revision, '-t', image,
                            '-f', root / 'Dockerfile.responses', root], capture_output=True, timeout=220)
    failure = (build.stdout + build.stderr).decode(errors='replace').lower()
    check(build.returncode == 0, 'responses_build_' + next((code for pattern, code in (
        ('permission denied', 'permission_denied'), ('pull access denied', 'base_unavailable'),
        ('no space left', 'no_space'), ('converter differs', 'converter_drift'),
    ) if pattern in failure), 'failed'))
    candidate = run(['docker', 'image', 'inspect', '-f', '{{.Id}}', image])
    check(re.fullmatch(r'sha256:[a-f0-9]{64}', candidate) and candidate != old_id, 'invalid_responses_candidate')
    # 只有构建成功才生成可部署回执，既有模型参数和维护脚本必须与准备时一致。
    record = {'revision': revision, 'base_image': old_id, 'image': image, 'image_id': candidate,
              'model': model, 'previous': previous,
              'maintenance_sha256': hashlib.sha256((root / 'configure-openrouter-free-storage.py').read_bytes()).hexdigest()}
    with (root / 'prepared.json').open('x', encoding='utf-8') as stream:
        json.dump(record, stream, sort_keys=True)
    return {'prepared_id': root.name, 'candidate': candidate, 'service_changed': False}


def wait_responses_ready(expected_id):
    """在同一截止时间内核对容器身份、Docker 就绪状态和公网 /health，不读取诊断日志。"""
    deadline = time.monotonic() + RESPONSES_READY_SECONDS
    opener = urllib.request.build_opener(NoPublicRedirect())
    template = '[{{json .Image}},{{json .State.Running}},{{json .State.Health.Status}}]'
    while (remaining := deadline - time.monotonic()) >= 1:
        image, running, health = json.loads(run(['docker', 'inspect', '-f', template, CONTAINER.lstrip('/')],
                                                timeout=min(5, remaining)))
        check(image == expected_id, 'chat_ready_image_mismatch')
        check(running, 'chat_container_not_running')
        if health == 'healthy':
            try:
                public_chat_read(opener, '/health', 4096, deadline)
                return
            except (OSError, OperationError):
                pass  # 反向代理可能晚于容器就绪；只等到同一截止时间。
        time.sleep(max(0, min(3, deadline - time.monotonic())))
    raise OperationError('chat_readiness_timeout')


def deploy_responses(prepared_id, observed):
    """只切换准备好的镜像和本次模型授权；失败时用同一就绪条件确认旧服务恢复。"""
    check(re.fullmatch(r'[a-f0-9]{40}-[0-9]{15,22}', prepared_id), 'invalid_responses_prepared_id')
    root = safe_path(RESPONSES_ROOT / prepared_id)
    record = read_json(root / 'prepared.json')
    image = 'parallellines-chat:responses-' + prepared_id
    old_id = observed['image_id']
    new_id = record['image_id']
    model, previous = record['model'], record['previous']
    check(record['revision'] == prepared_id.split('-')[0] and record['image'] == image
          and record['base_image'] == old_id and new_id != old_id
          and re.fullmatch(r'sha256:[a-f0-9]{64}', new_id), 'responses_prepared_baseline_changed')
    check(all(re.fullmatch(r'gpt-[a-z0-9.-]+', v) for v in (model, previous)) and model != previous,
          'invalid_model_pair')
    check(run(['docker', 'image', 'inspect', '-f', '{{.Id}}', image]) == new_id
          and run(['docker', 'image', 'inspect', '-f', '{{.Id}}', observed['image']]) == old_id,
          'responses_candidate_or_rollback_image_changed')
    maintenance = safe_path(root / 'configure-openrouter-free-storage.py').read_bytes()
    check(hashlib.sha256(maintenance).hexdigest() == record['maintenance_sha256'], 'responses_maintenance_changed')
    # 网关必须先开放且使用标准定价，Chat 才能显示新模型。
    with urllib.request.urlopen('http://127.0.0.1:13000/api/pricing', timeout=8) as response:
        catalog = json.loads(response.read(4 * 1024 * 1024))['data']
    check(any(row['model_name'] == model and row.get('standard_pricing_state') == 'enabled' for row in catalog),
          'gateway_model_not_ready')
    guard = signup_guard_contents()
    check(guard.count(signup_guard_line(old_id)) == 1, 'signup_guard_not_current')
    files = observed['config_files']
    compose = frontend_compose_command(observed['working_dir'], observed['env_files'], files)

    def command(args, limit=35):
        return run(compose + args, timeout=limit, cwd=observed['working_dir'])

    # 最后一层可能是独立的网络或运行配置；只替换声明当前镜像的 JSON 层。
    for filename in reversed(files):
        path = safe_path(filename)
        before = path.read_bytes()
        try:
            merged = json.loads(before)
        except (UnicodeError, json.JSONDecodeError):
            continue
        service = merged.get('services', {}).get(SERVICE, {}) if isinstance(merged, dict) else {}
        if service.get('image') == observed['image']:
            break
    else:
        raise OperationError('chat_image_json_overlay_not_found')
    service['image'] = image
    after = json.dumps(merged, indent=2, ensure_ascii=False).encode() + b'\n'

    def replace(expected, content):
        check(path.read_bytes() == expected, 'chat_image_overlay_drift')
        st = path.stat()
        fd, tmp = tempfile.mkstemp(prefix='.responses-', dir=path.parent)
        try:
            with os.fdopen(fd, 'wb') as stream:
                os.fchmod(stream.fileno(), stat.S_IMODE(st.st_mode))
                os.fchown(stream.fileno(), st.st_uid, st.st_gid)
                stream.write(content)
                stream.flush()
                os.fsync(stream.fileno())
            check(path.read_bytes() == expected, 'chat_image_overlay_drift')
            os.replace(tmp, path)
        finally:
            if Path(tmp).exists():
                Path(tmp).unlink()

    code = r"""
import asyncio,json,sys
from open_webui.models.config import Config
from open_webui.models.models import Models, ModelForm

async def main():
    action, old_id = sys.argv[1:]
    old = await Models.get_model_by_id(old_id)
    if old is None or not old.is_active or old.base_model_id is not None:
        raise RuntimeError('legacy_model_missing')
    if action == 'inspect':
        for key in ('ui.default_models','ui.default_pinned_models','task.model','task.model.external'):
            value=await Config.get(key)
            if isinstance(value,str): value=value.split(',')
            if isinstance(value,list) and old_id in [v.strip() for v in value if isinstance(v,str)]:
                raise RuntimeError('legacy_model_is_configured_as_default')
        return {'owner':old.user_id}
    meta=old.meta.model_dump(exclude_unset=True)
    if meta.get('hidden') is not True:
        values=old.model_dump()
        values['meta']={**meta,'hidden':True}
        updated=await Models.update_model_by_id(old_id,ModelForm.model_validate(values),user_id=old.user_id)
        if not updated or not updated.is_active or getattr(updated.meta,'hidden',None) is not True:
            raise RuntimeError('legacy_visibility_not_confirmed')
    return {'hidden':True}

print(json.dumps(asyncio.run(asyncio.wait_for(main(),timeout=20))))
"""

    def native(program, args):
        proc = subprocess.run(['docker', 'exec', '-e', 'ENABLE_DB_MIGRATIONS=false', '-e', 'FROM_INIT_PY=false',
                               '-i', CONTAINER.lstrip('/'), 'python', '-B', '-', *args],
                              input=program, capture_output=True, timeout=40)
        check(proc.returncode == 0, 'native_model_' + args[0] + '_failed')
        return json.loads(proc.stdout.splitlines()[-1])

    new_guard = guard.replace(signup_guard_line(old_id), signup_guard_line(new_id), 1)
    compile(new_guard, str(SIGNUP_DISPATCH), 'exec')
    attempt = str(time.time_ns())
    backup = '/app/backend/data/responses-' + prepared_id + '-' + attempt
    journal = backup + '/before.json'
    import fcntl

    with safe_path(SIGNUP_LOCK).open('a+b') as lock:
        # 开户定时任务可能正在运行；等待它正常释放锁，超时不碰生产配置。
        deadline = time.monotonic() + 90
        while True:
            try:
                fcntl.flock(lock.fileno(), fcntl.LOCK_EX | fcntl.LOCK_NB)
                break
            except BlockingIOError:
                check(time.monotonic() < deadline, 'signup_runner_busy')
                time.sleep(2)
        check(target()['image_id'] == old_id and signup_guard_contents() == guard, 'chat_release_drift')
        check(run(['docker', 'image', 'inspect', '-f', '{{.Id}}', image]) == new_id
              and run(['docker', 'image', 'inspect', '-f', '{{.Id}}', observed['image']]) == old_id,
              'responses_candidate_or_rollback_image_changed')
        owner = native(code.encode(), ['inspect', previous])['owner']
        baseline = json.loads(command(['config', '--format', 'json']))
        # 切换前先确认发布机能使用同一个公网探针，避免启动后才发现探针本身不可用。
        public_chat_read(urllib.request.build_opener(NoPublicRedirect()), '/health', 4096, time.monotonic() + 8)
        for name, content in (('overlay.before', before), ('dispatch.before', guard)):
            with (root / (attempt + '-' + name)).open('xb') as stream:
                stream.write(content)
        replace(before, after)
        try:
            baseline['services'][SERVICE]['image'] = image
            check(json.loads(command(['config', '--format', 'json'])) == baseline, 'non_image_compose_change')
            command(['up', '-d', '--no-deps', '--no-build', '--pull', 'never', SERVICE], 130)
            wait_responses_ready(new_id)
            replace_signup_guard(guard, new_guard)
        except Exception:
            try:
                # 失败时才采集诊断；诊断通道异常不能阻止恢复旧版。
                print(json.dumps({'failed_candidate': frontend_health()}), flush=True)
            except (OperationError, OSError, ValueError, subprocess.SubprocessError):
                print('chat_candidate_diagnostics_unavailable', flush=True)
            replace(after, before)
            command(['up', '-d', '--no-deps', '--no-build', '--pull', 'never', SERVICE], 130)
            if signup_guard_contents() == new_guard:
                replace_signup_guard(new_guard, guard)
            print('chat_rollback_check_started', flush=True)
            wait_responses_ready(old_id)
            print('chat_rollback_ready', flush=True)
            raise
        run(['docker', 'exec', CONTAINER.lstrip('/'), 'mkdir', '-m', '700', backup])
        result = native(maintenance, ['apply', journal, '--model', model, '--owner-user-id', owner])
        check(result['ok'] and result['model'] == model, 'new_model_access_not_confirmed')
        check(native(code.encode(), ['hide', previous])['hidden'], 'old_visibility_not_confirmed')
    return {'deployed': True, 'image': image, 'model': model, 'previous_hidden': True, 'paid_requests': 0}


def responses_status(observed):
    """只读复核两档 Astra 的实际可见性和转换器，不调用模型、不读连接配置。"""
    program = r"""
import ast
import asyncio
import hashlib
import json
from pathlib import Path
from open_webui.models.config import Config
from open_webui.models.models import Models

IDS = ('gpt-6.2-astra', 'gpt-6.3-astra')

async def main():
    path = Path('/app/backend/open_webui/routers/openai.py')
    if path.stat().st_size > 2 * 1024 * 1024:
        raise ValueError('unexpected converter source size')
    text = path.read_text(encoding='utf-8')
    matches = [n for n in ast.parse(text).body
               if isinstance(n, ast.FunctionDef) and n.name == 'convert_to_responses_payload']
    if len(matches) != 1:
        raise ValueError('unexpected converter source')
    fn = ast.get_source_segment(text, matches[0])
    strings = {n.value for n in ast.walk(matches[0])
               if isinstance(n, ast.Constant) and isinstance(n.value, str)}
    model_states = {}
    for key in IDS:
        model = await Models.get_model_by_id(key)
        model_states[key] = {'exists': model is not None,
                             'active': bool(model and model.is_active),
                             'hidden': bool(model and getattr(model.meta, 'hidden', False))}
    legacy_default = False
    for key in ('ui.default_models','ui.default_pinned_models','task.model','task.model.external'):
        value = await Config.get(key)
        if isinstance(value, str):
            value = value.split(',')
        if isinstance(value, list) and any(isinstance(item, str) and item.strip() == IDS[0] for item in value):
            legacy_default = True
    return {'models': model_states, 'legacy_is_default': legacy_default,
            'converter_sha256': hashlib.sha256(fn.encode('utf-8')).hexdigest(),
            'converter_mentions_astra63': IDS[1] in strings}

print(json.dumps(asyncio.run(asyncio.wait_for(main(),timeout=20))))
"""
    proc = subprocess.run(
        ['docker', 'exec', '-e', 'ENABLE_DB_MIGRATIONS=false', '-e', 'FROM_INIT_PY=false',
         '-i', CONTAINER.lstrip('/'), 'python', '-B', '-'],
        input=program.encode(), capture_output=True, timeout=40,
    )
    check(proc.returncode == 0, 'native_responses_status_failed')
    check(target()['image_id'] == observed['image_id'], 'responses_status_image_changed')
    return {'complete': True, 'read_only': True, 'image': observed['image'],
            **json.loads(proc.stdout.splitlines()[-1])}


def responses_entry(args):
    """由既有 Chat workflow 传入已校验的固定操作，不执行包内的任意入口。"""
    os.umask(0o077)
    try:
        if args == ['responses-status']:
            result = responses_status(target())
        elif args[0] == 'prepare-responses' and len(args) == 6:
            _, revision, digest, model, previous, package = args
            check(re.fullmatch(r'[a-f0-9]{40}', revision), 'invalid_responses_revision')
            result = prepare_responses(revision, digest, target(), model, previous, package)
        else:
            check(args[0] == 'deploy-responses' and len(args) == 2, 'invalid_responses_operation')
            result = deploy_responses(args[1], target())
        print(json.dumps(result, sort_keys=True))
    except Exception as error:
        code = str(error) if isinstance(error, OperationError) and re.fullmatch(r'[a-z0-9_]+', str(error)) else type(error).__name__
        print(json.dumps({'complete': False, 'error': code}))
        raise SystemExit(1) from None
