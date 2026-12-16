"""固定 Chat 个人连接发布通道；无任意脚本、目标地址或凭据输入。"""
import copy
import hashlib
import importlib.util
import json
import os
from pathlib import Path, PurePosixPath
import re
import stat
import subprocess
import sys
import tarfile
import tempfile
import time
import urllib.request

ROOT = Path('/data/deployment/parallellines-chat-personal')
FRONTEND_ROOT = Path('/data/deployment/parallellines-chat-frontend')
SIGNUP_DISPATCH = Path('/data/deployment/parallellines-signup-9bf37916/dispatch')
SIGNUP_LOCK = Path('/run/parallellines-account-projection.lock')
# 2026-12-09 注册发布回执只绑定此旧 Chat 镜像；只允许证明其前端增量继承关系后对账。
SIGNUP_PREVIOUS_CHAT = 'sha256:f83de3bfd312077971702bf4eff5119d26eb26a770ff931a43e63fde1b9a7512'
TRAFFIC_OVERLAY = Path('/data/deployment/chat-traffic-45567458328.RxX2MBqv/traffic-analytics-chat.overlay.yaml')
TRAFFIC_IMAGE = 'parallellines-chat:traffic-45567458328-5d07658'
TRAFFIC_IMAGE_ID = 'sha256:23d4a5e0ba3523ed04d8920862b37e024e7f83301aed2a670160905a40133ca4'
PROJECT = 'pl-official-candidate-20261030'
SERVICE = 'openwebui'
CONTAINER = '/pl-official-candidate-20261030-openwebui-1'
MAX_ARCHIVE = 256 * 1024 * 1024
MAX_EXPANDED = 512 * 1024 * 1024
MAX_FILES = 12000
ALLOWED_DOWNLOAD_HOSTS = {'github.com', 'release-assets.githubusercontent.com', 'objects.githubusercontent.com'}

# 只导入原生配置模型，不导入 main/config 的启动迁移、默认值播种或修复入口。
ENABLE_PERSONAL_PROGRAM = r'''
import asyncio,json,os,sys
from pathlib import Path
mode=sys.argv[1]
if mode not in ('read','enable'): raise RuntimeError('unsupported_flag_operation')
for item in Path('/proc/1/environ').read_bytes().split(b'\0'):
 name,sep,value=item.partition(b'=')
 name=name.decode(errors='ignore')
 if sep and (name.startswith('DATABASE_') or name in {'WEBUI_SECRET_KEY','WEBUI_JWT_SECRET_KEY','DATA_DIR','ENABLE_PERSISTENT_CONFIG'}):
  os.environ[name]=value.decode()
os.environ['ENABLE_DB_MIGRATIONS']='false'
os.environ['FROM_INIT_PY']='false'
os.environ['DATABASE_SQLITE_PRAGMA_BUSY_TIMEOUT']='5000'
if os.environ.get('ENABLE_PERSISTENT_CONFIG','true').lower()!='true': raise RuntimeError('persistent_config_required')
data=Path(os.environ.get('DATA_DIR') or '/app/backend/data')
if (data/'ollama.db').exists(): raise RuntimeError('legacy_database_rename_path_present')
if not os.environ.get('DATABASE_URL','sqlite:///').startswith('sqlite:///'): raise RuntimeError('sqlite_config_required')
from open_webui.models.config import Config
from open_webui.internal.db import get_async_db,async_engine,engine
KEY='direct.enable'
async def action():
 try:
  if mode=='read':
   value=await Config.get(KEY)
   if type(value) is not bool: raise RuntimeError('native_direct_flag_not_boolean')
   return {'value':value}
  async with get_async_db() as db:
   row=await db.get(Config,KEY)
   if row is None or type(row.value) is not bool: raise RuntimeError('native_direct_flag_not_boolean')
   before=row.value
   if before is False:
    await Config.upsert({KEY:True},db=db)
    await db.commit()
  after=await Config.get(KEY)
  if after is not True: raise RuntimeError('native_direct_flag_readback_failed')
  return {'before':before,'after':after,'changed':before is False}
 finally:
  await async_engine.dispose()
  engine.dispose()
print(json.dumps(asyncio.run(asyncio.wait_for(action(),timeout=20))))
'''


class OperationError(RuntimeError):
    """稳定错误码，不在共享日志展开命令输出、配置或用户数据。"""


def check(value, code):
    if not value:
        raise OperationError(code)


def run(args, timeout=30, *, env=None, cwd=None):
    """固定 argv 有界执行；调用者只输出明确白名单字段。"""
    try:
        result = subprocess.run([str(value) for value in args], capture_output=True, text=True, timeout=timeout,
                                env=env, cwd=cwd)
    except (OSError, subprocess.TimeoutExpired):
        raise OperationError('command_unavailable_or_timeout') from None
    check(result.returncode == 0, 'command_failed')
    check(len(result.stdout) + len(result.stderr) <= 4 * 1024 * 1024, 'command_output_limit')
    return result.stdout.strip()


def safe_path(value):
    """明确绝对目录，拒绝软链和父级逃逸；不读取 env_file 指向的内容。"""
    path = Path(value)
    check(path.is_absolute() and '..' not in path.parts, 'unsafe_path')
    check(not any(item.is_symlink() for item in (path, *path.parents)), 'symlink_path_rejected')
    return path


def target():
    """锁定实际单 Chat Compose 服务；不检查其他产品的环境或凭据。"""
    ids = run(['docker', 'ps', '-aq', '--filter', 'label=com.docker.compose.project=' + PROJECT,
               '--filter', 'label=com.docker.compose.service=' + SERVICE]).split()
    check(len(ids) == 1 and re.fullmatch(r'[a-f0-9]{12,64}', ids[0]), 'unique_chat_container_required')
    template = '{"id":{{json .Id}},"name":{{json .Name}},"image_id":{{json .Image}},"image":{{json .Config.Image}},"running":{{json .State.Running}},"health":{{json .State.Health.Status}},"config_files":{{json (index .Config.Labels "com.docker.compose.project.config_files")}},"working_dir":{{json (index .Config.Labels "com.docker.compose.project.working_dir")}},"env_files":{{json (index .Config.Labels "com.docker.compose.project.environment_file")}}}'
    value = json.loads(run(['docker', 'inspect', '--format', template, ids[0]]))
    check(value['name'] == CONTAINER and value['running'] and value['health'] == 'healthy', 'chat_identity_or_health_changed')
    check(re.fullmatch(r'[a-f0-9]{64}', value.get('id', '')), 'chat_container_identity_invalid')
    check(re.fullmatch(r'sha256:[a-f0-9]{64}', value['image_id']), 'chat_image_identity_invalid')
    for name in ('config_files', 'working_dir'):
        check(isinstance(value.get(name), str) and value[name], 'chat_compose_metadata_missing')
    value['config_files'] = [str(safe_path(path)) for path in value['config_files'].split(',') if path]
    value['env_files'] = [str(safe_path(path)) for path in (value['env_files'] or '').split(',') if path]
    safe_path(value['working_dir'])
    check(0 < len(value['config_files']) <= 8 and len(value['env_files']) <= 8, 'chat_compose_metadata_limit')
    return value


def read_json(path, limit=2 * 1024 * 1024):
    path = safe_path(path)
    check(path.is_file() and path.stat().st_size <= limit, 'record_file_invalid')
    return json.loads(path.read_text(encoding='utf-8'))


def load_deployer(source, *, frontend=False):
    """只加载已校验发布包内的既有 Chat 发布能力。"""
    path = source / 'deploy' / ('deploy-frontend-performance.py' if frontend else 'deploy-personal-connections.py')
    check(path.is_file() and not path.is_symlink(), 'chat_deployer_missing')
    spec = importlib.util.spec_from_file_location('chat_personal_deployer', path)
    module = importlib.util.module_from_spec(spec)
    sys.modules[spec.name] = module
    spec.loader.exec_module(module)
    return module


def source_hashes(container, names):
    """只检查公开应用文件；所有比较在服务器内部，不输出被遮蔽的摘要。"""
    program = 'import hashlib,json;from pathlib import Path;r=Path("/app");names=' + repr(names) + ';print(json.dumps({p:hashlib.sha256((r/p).read_bytes()).hexdigest() for p in names}))'
    return json.loads(run(['docker', 'exec', container, 'python', '-B', '-c', program], timeout=45))


class RestrictedRedirect(urllib.request.HTTPRedirectHandler):
    def redirect_request(self, request, fp, code, message, headers, new_url):
        """只允许 GitHub 官方发布资产 HTTPS 重定向，不把下载变成任意地址请求。"""
        from urllib.parse import urlsplit
        parsed = urlsplit(new_url)
        check(parsed.scheme == 'https' and parsed.hostname in ALLOWED_DOWNLOAD_HOSTS and not parsed.username and not parsed.password, 'artifact_redirect_denied')
        return super().redirect_request(request, fp, code, message, headers, new_url)


def download(revision, expected, destination, *, frontend=False, gemini=False):
    """下载固定仓库/名称的公开资产，校验输入哈希和体积；失败不执行任何包内代码。"""
    flavor = 'chat-gemini' if gemini else ('chat-frontend' if frontend else 'personal-connections')
    tag = flavor + '-' + revision
    name = ('parallellines-' if frontend else 'parallellines-chat-') + flavor + '-' + revision + '.tar.gz'
    url = 'https://github.com/ixiaoyy/parallellines-chat/releases/download/' + tag + '/' + name
    check(not destination.exists(), 'artifact_destination_exists')
    opener = urllib.request.build_opener(RestrictedRedirect())
    deadline = time.monotonic() + 300
    digest = hashlib.sha256(); size = 0
    with opener.open(urllib.request.Request(url, headers={'User-Agent': 'ParallelLines-Chat-Release'}), timeout=30) as response:
        declared = response.headers.get('Content-Length')
        check(declared is None or int(declared) <= MAX_ARCHIVE, 'artifact_too_large')
        with destination.open('xb') as stream:
            os.chmod(destination, 0o600)
            while True:
                check(time.monotonic() < deadline, 'artifact_download_timeout')
                chunk = response.read(1024 * 1024)
                if not chunk:
                    break
                size += len(chunk); check(size <= MAX_ARCHIVE, 'artifact_too_large')
                digest.update(chunk); stream.write(chunk)
    check(size > 0 and digest.hexdigest() == expected, 'artifact_integrity_failed')


def extract(archive, destination):
    """先验证全部条目，再手动展开普通公开文件；禁止链接、设备及资源爆炸。"""
    with tarfile.open(archive, 'r:gz') as tar:
        members = tar.getmembers()
        check(0 < len(members) <= MAX_FILES, 'artifact_file_count_limit')
        total = 0; seen = set()
        for item in members:
            path = PurePosixPath(item.name)
            check(item.name and path.parts and '\\' not in item.name and not path.is_absolute() and '..' not in path.parts, 'artifact_path_denied')
            check(path.parts[0] in ('source', 'context', 'release-input-manifest.json'), 'artifact_root_denied')
            check(path.as_posix() not in seen, 'artifact_duplicate_path'); seen.add(path.as_posix())
            check(item.isdir() or item.isfile(), 'artifact_special_file_denied')
            check(not any(part in ('.git', 'node_modules', 'frontend-debug', '__pycache__') for part in path.parts), 'artifact_private_directory_denied')
            check(path.name not in ('.env', '.env.local') and not path.name.endswith(('.key', '.pem', '.map')), 'artifact_private_file_denied')
            check(0 <= item.size <= 128 * 1024 * 1024, 'artifact_member_limit')
            total += item.size; check(total <= MAX_EXPANDED, 'artifact_expansion_limit')
        for item in members:
            path = destination / item.name
            check(path.resolve().is_relative_to(destination.resolve()), 'artifact_path_escape')
            if item.isdir():
                path.mkdir(parents=True, exist_ok=True, mode=0o755)
            else:
                path.parent.mkdir(parents=True, exist_ok=True, mode=0o755)
                check(not path.exists(), 'artifact_file_collision')
                with tar.extractfile(item) as reader, path.open('xb') as stream:
                    while True:
                        chunk = reader.read(1024 * 1024)
                        if not chunk: break
                        stream.write(chunk)
                os.chmod(path, 0o644)


def make_scope(root, revision, observed):
    """使用当前服务内部前像生成私有 scope，镜像 ID 和配置内容从不经过共享日志。"""
    source = root / 'source'; context = root / 'context'
    record = read_json(root / 'release-input-manifest.json')
    check(record.get('schema') == 1 and record.get('chat_revision') == revision, 'release_input_identity_changed')
    feature_bytes = (source / 'openwebui-profile-overlay/personal-connections/manifest.json').read_bytes()
    public_bytes = (context / 'frontend-build-manifest.json').read_bytes()
    check(hashlib.sha256(feature_bytes).hexdigest() == record.get('backend_overlay_manifest_sha256'), 'release_backend_manifest_changed')
    check(hashlib.sha256(public_bytes).hexdigest() == record.get('frontend_manifest_sha256'), 'release_frontend_manifest_changed')
    feature = json.loads(feature_bytes)
    expected = {p: value['before_sha256'] for p, value in feature['files'].items() if p.startswith('backend/') and value['before_sha256'] is not None}
    protected = ['backend/open_webui/main.py', 'backend/open_webui/utils/auth.py', 'backend/open_webui/utils/oauth.py', 'backend/open_webui/utils/main_unified_login.py', 'build/index.html']
    names = list(dict.fromkeys([*expected, *protected]))
    actual = source_hashes(observed['name'].lstrip('/'), names)
    check(all(actual.get(p) == value for p, value in expected.items()), 'live_backend_before_changed')
    return chat_scope(root, revision, observed, load_deployer(source), actual, record['frontend_manifest_sha256'], 'personal')


def chat_scope(root, revision, observed, module, actual, manifest_sha256, flavor):
    """从当前 Compose 链锁定单服务前像，不输出环境值。"""
    selected = None
    for filename in observed['config_files']:
        service = module.base.utils.load_yaml(safe_path(filename).read_text(encoding='utf-8')).get('services', {}).get(SERVICE, {})
        if 'image' in service:
            selected = filename, service['image']
    check(selected is not None, 'chat_compose_image_definition_missing')
    return {'source': str(root / 'source'), 'receipts': str(root / 'receipts'), 'chat': {
        'container': observed['name'].lstrip('/'), 'project': PROJECT, 'service': SERVICE,
        'new_image': 'parallellines-chat:' + flavor + '-' + revision[:12], 'expected_image_id': observed['image_id'],
        'expected_compose_image': selected[1], 'target_compose': selected[0], 'working_dir': observed['working_dir'],
        'env_files': observed['env_files'], 'compose_files': observed['config_files'], 'source_root': '/app', 'interpreter': 'python',
        'expected_source': actual, 'frontend_context': str(root / 'context'), 'frontend_manifest_sha256': manifest_sha256}}


def enable_frontend_json_compose(utils):
    """仅本次纯前端可更新独占 Chat 的 JSON 覆盖层；继续走原服务 CAS/备份/回退。"""
    old_load, old_hash, old_patch = utils.load_yaml, utils.service_hash, utils.patch_service

    def unique(pairs):
        result = {}
        for key, value in pairs:
            check(key not in result, 'frontend_compose_duplicate_key')
            result[key] = value
        return result

    def json_document(text):
        if not text.lstrip().startswith('{'):
            return None
        try:
            document = json.loads(text, object_pairs_hook=unique)
        except json.JSONDecodeError:
            raise OperationError('frontend_compose_json_invalid') from None
        check(isinstance(document, dict), 'frontend_compose_json_invalid')
        return document

    def target_only(document, service):
        check(service == SERVICE and set(document) == {'services'} and
              isinstance(document['services'], dict) and set(document['services']) == {SERVICE},
              'frontend_override_not_chat_only')
        item = document['services'][SERVICE]
        check(isinstance(item, dict) and isinstance(item.get('image'), str), 'frontend_override_image_missing')
        return item

    def load(text):
        document = json_document(text)
        return old_load(text) if document is None else document

    def active_hash(text, service):
        document = json_document(text)
        if document is None:
            return old_hash(text, service)
        target_only(document, service)
        return utils.digest(text.encode('utf-8'))

    def patch(text, service, update):
        doc = json_document(text)
        if doc is None:
            return old_patch(text, service, update)
        item = target_only(doc, service)
        fields = {'image', 'build'}
        preserved = copy.deepcopy({name: value for name, value in item.items() if name not in fields})
        update(item)
        target_only(doc, service)
        check(preserved == {name: value for name, value in item.items() if name not in fields},
              'frontend_override_unrelated_fields_changed')
        rendered = json.dumps(doc, indent=2, ensure_ascii=False, allow_nan=False) + '\n'
        check(json.loads(rendered) == doc, 'frontend_override_roundtrip_changed')
        return rendered

    # 复用该次从公开包加载的 utils 模块；旧的个人连接操作从未启用此适配。
    utils.load_yaml, utils.service_hash, utils.patch_service = load, active_hash, patch
    return json_document


def frontend_traffic_input(observed):
    """复用此前发布记录中唯一的流量镜像插值；不读取或恢复任何秘密。"""
    import yaml
    check(observed['config_files'].count(str(TRAFFIC_OVERLAY)) == 1, 'frontend_traffic_overlay_missing')
    prior = yaml.safe_load(safe_path(TRAFFIC_OVERLAY).read_text(encoding='utf-8'))
    check(prior == {'services': {SERVICE: {
        'image': '${CHAT_TRAFFIC_IMAGE:?Set the reviewed current-base traffic-loader image}'}}},
          'frontend_traffic_overlay_changed')
    check(run(['docker', 'image', 'inspect', '--format', '{{.Id}}', TRAFFIC_IMAGE]) == TRAFFIC_IMAGE_ID,
          'frontend_traffic_image_changed')
    return TRAFFIC_IMAGE


def frontend_compose_command(working_dir, env_files, config_files):
    command = ['docker', 'compose', '--project-name', PROJECT, '--project-directory', safe_path(working_dir)]
    for env in env_files:
        command += ['--env-file', safe_path(env)]
    for path in config_files:
        command += ['-f', safe_path(path)]
    return command


def signup_guard_line(image):
    """既有注册 dispatcher 的 Chat 镜像匹配行；不修改其他子站。"""
    check(re.fullmatch(r'sha256:[a-f0-9]{64}', image or ''), 'signup_chat_image_invalid')
    return ("  assert docker('inspect','-f','{{.Image}}',name)=='" + image + "'\n").encode()


def signup_guard_contents():
    path = safe_path(SIGNUP_DISPATCH)
    info = path.stat()
    check(stat.S_ISREG(info.st_mode) and info.st_uid == 0 and not info.st_mode & 0o022
          and 0 < info.st_size <= 65536, 'signup_dispatcher_invalid')
    unit = run(['systemctl', 'show', '-p', 'ExecStart', '--value', 'parallellines-account-projection.service'])
    check(str(SIGNUP_DISPATCH) + ' chat' in unit and str(SIGNUP_LOCK) in unit, 'signup_chat_dispatcher_changed')
    return path.read_bytes()


def replace_signup_guard(before, after):
    """账户 runner 锁内原子写回原权限；遇不同前像不覆盖。"""
    path = safe_path(SIGNUP_DISPATCH)
    check(path.read_bytes() == before, 'signup_dispatcher_cas_changed')
    info = path.stat()
    fd, name = tempfile.mkstemp(prefix='.chat-frontend-', dir=path.parent)
    try:
        with os.fdopen(fd, 'wb') as stream:
            os.fchown(stream.fileno(), info.st_uid, info.st_gid)
            os.fchmod(stream.fileno(), stat.S_IMODE(info.st_mode))
            stream.write(after)
            stream.flush()
            os.fsync(stream.fileno())
        check(path.read_bytes() == before, 'signup_dispatcher_cas_changed')
        os.replace(name, path)
        check(path.read_bytes() == after, 'signup_dispatcher_write_failed')
    finally:
        if Path(name).exists():
            Path(name).unlink()


def proven_signup_guard(guard, current):
    """只对账已知旧约束，要求当前后端与账户运行合同精确相同。"""
    current_line = signup_guard_line(current)
    if guard.count(current_line) == 1:
        return guard
    earlier_line = signup_guard_line(SIGNUP_PREVIOUS_CHAT)
    check(guard.count(earlier_line) == 1, 'signup_guard_not_current')
    fields = '{"id":{{json .Id}},"layers":{{json .RootFS.Layers}},"config":{{json .Config}}}'
    older, newer = [json.loads(run(['docker', 'image', 'inspect', '--format', fields, image]))
                    for image in (SIGNUP_PREVIOUS_CHAT, current)]
    check(older['id'] == SIGNUP_PREVIOUS_CHAT and newer['id'] == current, 'signup_chat_image_identity_changed')
    startup = ('Entrypoint', 'Cmd', 'User', 'WorkingDir', 'Env', 'Healthcheck')
    config_changed = [key for key in startup if older['config'].get(key) != newer['config'].get(key)]
    size = len(older['layers'])
    shares_layers = size > 0 and newer['layers'][:size] == older['layers']
    print(json.dumps({'stage': 'signup-baseline', 'base_layers_inherited': shares_layers,
                      'changed_startup_fields': config_changed}), flush=True)
    check(not config_changed, 'signup_chat_startup_contract_changed')
    # 不执行应用、挂载或查询账号。比对整个后端、启动入口、Python/SQLite 和开户所用的哈希库；
    # 镜像因打包方式不同而层标识漂移时，也必须通过这组精确内容约束。
    program = '''import hashlib,importlib.util,json,sqlite3,sys
from pathlib import Path
root=Path("/app/backend")
def regular(p):
    return p.is_file() and "__pycache__" not in p.parts
backend=[p for p in root.rglob("*") if regular(p) and "data" not in p.relative_to(root).parts]
assert len(backend)>100
def digests(files):
    return {str(p):hashlib.sha256(p.read_bytes()).hexdigest() for p in files}
def fingerprint(value):
    return hashlib.sha256(json.dumps(value,sort_keys=True).encode()).hexdigest()
runtime=[Path(sys.executable).resolve()]
for name in ("bcrypt","argon2","_argon2_cffi_bindings","_sqlite3"):
    spec=importlib.util.find_spec(name)
    if not spec:
        continue
    if spec.submodule_search_locations:
        runtime.extend(p for location in spec.submodule_search_locations for p in Path(location).rglob("*") if regular(p))
    elif spec.origin:
        runtime.append(Path(spec.origin))
print(json.dumps({"backend":fingerprint(digests(backend)),
                  "pyodide":fingerprint(digests([Path("/app/build/pyodide/pyodide-lock.json")])),
                  "python":fingerprint({"version":sys.version,"sqlite":sqlite3.sqlite_version,"files":digests(runtime)})}))
'''
    checks = [json.loads(run(['docker', 'run', '--rm', '--network=none', '--read-only', '--cap-drop=ALL',
                             '--security-opt=no-new-privileges', '--entrypoint', 'python', image, '-B', '-I', '-c', program], timeout=60))
              for image in (SIGNUP_PREVIOUS_CHAT, current)]
    fields = ('backend', 'pyodide', 'python')
    check(all(set(result) == set(fields) and all(re.fullmatch(r'[a-f0-9]{64}', result[key])
              for key in fields) for result in checks), 'signup_chat_snapshot_invalid')
    different = [key for key in fields if checks[0][key] != checks[1][key]]
    print(json.dumps({'stage': 'signup-runtime', 'changed_fingerprints': different}), flush=True)
    check(not different, 'signup_chat_backend_lineage_changed')
    return guard.replace(earlier_line, current_line, 1)


def managed_frontend(module, scope, guard_before, guard_aligned=None):
    """仅在切换期间持有现有开户锁；保留旧镜像、服务和 dispatcher 联合恢复。"""
    aligned = guard_before if guard_aligned is None else guard_aligned

    class ManagedFrontend(module.FrontendOnlyRelease):
        guard_lock = None
        guard_after = None
        candidate_image_id = None

        def compose(self, *args):
            command = frontend_compose_command(self.s['working_dir'], self.s['env_files'], self.s['compose_files'])
            env = {**os.environ, 'CHAT_TRAFFIC_IMAGE': self.s['compose_traffic_image']}
            return run(command + list(args), timeout=240, cwd=safe_path(self.s['working_dir']), env=env)

        def build(self):
            context, self.candidate_image_id = super().build()
            return context, self.candidate_image_id

        def update(self, service, context):
            import fcntl
            self.guard_lock = safe_path(SIGNUP_LOCK).open('a+b')
            try:
                fcntl.flock(self.guard_lock.fileno(), fcntl.LOCK_EX | fcntl.LOCK_NB)
            except BlockingIOError:
                raise OperationError('signup_runner_busy_try_later') from None
            check(signup_guard_contents() == guard_before, 'signup_dispatcher_changed_before_activation')
            prior = signup_guard_line(self.s['expected_image_id'])
            check(aligned.count(prior) == 1 and self.image_id() == self.s['expected_image_id'], 'signup_guard_not_current')
            self.guard_after = aligned.replace(prior, signup_guard_line(self.candidate_image_id), 1)
            compile(self.guard_after, str(SIGNUP_DISPATCH), 'exec')
            (self.run_dir / 'signup-dispatch-before').write_bytes(guard_before)
            if aligned != guard_before:
                (self.run_dir / 'signup-dispatch-aligned').write_bytes(aligned)
                replace_signup_guard(guard_before, aligned)
            if self.s.get('image_only_override'):
                check('build' not in service and service['image'] == self.s['expected_compose_image'],
                      'frontend_image_only_override_changed')
                service['image'] = self.s['new_image']
            else:
                super().update(service, context)

        def healthy(self):
            state = super().healthy()
            if self.stage == 'health':
                check(self.image_id() == self.candidate_image_id and
                      self.source_hashes(list(self.s['desired_source']), '/app', 'python') == self.s['desired_source'],
                      'frontend_runtime_changed')
                replace_signup_guard(aligned, self.guard_after)
            elif self.stage == 'rollback' and self.guard_after and signup_guard_contents() == self.guard_after:
                check(self.image_id() == self.s['expected_image_id'], 'signup_rollback_image_changed')
                replace_signup_guard(self.guard_after, aligned)
            return state

        def deploy(self):
            try:
                super().deploy()
            finally:
                if self.guard_lock is not None:
                    self.guard_lock.close()

    return ManagedFrontend(scope, 'chat')


def deploy_frontend(revision, archive_sha, observed, guard_before, *, gemini=False):
    """复用 Chat 镜像、健康与回滚；Gemini 模式额外装配固定的三份后端文件。"""
    check(re.fullmatch(r'[a-f0-9]{64}', archive_sha or ''), 'artifact_digest_required')
    aligned = proven_signup_guard(guard_before, observed['image_id'])
    traffic_image = frontend_traffic_input(observed)
    parent = safe_path(FRONTEND_ROOT)
    parent.mkdir(parents=True, exist_ok=True, mode=0o700)
    check(not parent.stat().st_mode & 0o077, 'unsafe_release_parent')
    # 重试保留前次私有输入和回执，并为候选镜像分配独立名称。
    attempt = str(time.time_ns())
    root = parent / (revision + '-' + attempt)
    root.mkdir(mode=0o700)
    archive = root / 'payload.tar.gz'
    download(revision, archive_sha, archive, frontend=True, gemini=gemini)
    extract(archive, root)
    record = read_json(root / 'release-input-manifest.json')
    fields = {'schema', 'chat_revision', 'frontend_manifest_sha256'}
    if gemini:
        fields.add('gemini_overlay_manifest_sha256')
    check(set(record) == fields and record['schema'] == 1 and record['chat_revision'] == revision,
          'frontend_release_identity_changed')
    public = root / 'context/frontend-build-manifest.json'
    check(hashlib.sha256(public.read_bytes()).hexdigest() == record['frontend_manifest_sha256'],
          'release_frontend_manifest_changed')
    source = root / 'source'
    deployer = load_deployer(source, frontend=True)
    json_document = enable_frontend_json_compose(deployer.base.utils)
    adapter = SIGNUP_DISPATCH.with_name('provision-main-account.py')
    check(safe_path(adapter).read_bytes() == (source / 'deploy/provision-main-account.py').read_bytes(),
          'signup_chat_adapter_source_changed')
    protected = ['backend/open_webui/main.py', 'backend/open_webui/utils/auth.py',
                 'backend/open_webui/utils/oauth.py', 'backend/open_webui/routers/auths.py',
                 'backend/open_webui/utils/main_unified_login.py',
                 'backend/open_webui/utils/main_model_silent_recovery.py',
                 'backend/open_webui/utils/main_personal_connections.py',
                 'build/index.html', 'build/static/loader.js', 'build/pyodide/pyodide-lock.json']
    before = {}
    if gemini:
        manifest = source / 'openwebui-profile-overlay/gemini-live-preview/manifest.json'
        data = manifest.read_bytes()
        check(hashlib.sha256(data).hexdigest() == record['gemini_overlay_manifest_sha256'],
              'gemini_release_backend_manifest_changed')
        paths = {name: pair for name, pair in json.loads(data)['files'].items() if name.startswith('backend/')}
        check(set(paths) == {
            'backend/open_webui/routers/audio/__init__.py',
            'backend/open_webui/routers/audio/gemini_live.py',
            'backend/open_webui/utils/audit.py',
        }, 'gemini_backend_scope_changed')
        before = {name: pair['before_sha256'] for name, pair in paths.items() if pair['before_sha256'] is not None}
        protected += list(before)
    actual = source_hashes(observed['id'], protected)
    check(all(actual.get(p) == value for p, value in before.items()), 'gemini_backend_before_changed')
    scope = chat_scope(root, revision, observed, deployer, actual, record['frontend_manifest_sha256'], 'gemini' if gemini else 'home')
    if gemini:
        scope['chat']['gemini_live'] = True
    scope['chat']['new_image'] += '-' + attempt
    scope['chat']['compose_traffic_image'] = traffic_image
    target_text = safe_path(scope['chat']['target_compose']).read_text(encoding='utf-8')
    # 当前生产以专属 JSON 覆盖层替换 image。保留原 build 和其他覆盖层的定义。
    deployer.base.utils.service_hash(target_text, SERVICE)
    doc = json_document(target_text)
    scope['chat']['image_only_override'] = doc is not None and 'build' not in doc['services'][SERVICE]
    old_image = run(['docker', 'image', 'inspect', '--format', '{{.Id}}', scope['chat']['expected_compose_image']])
    check(old_image == observed['image_id'], 'frontend_rollback_image_required')
    # 私有作用域供独立运维定位旧镜像和恢复记录，不写入仓库或输出环境。
    with (root / 'frontend-scope.json').open('x', encoding='utf-8') as stream:
        json.dump(scope, stream)
    release = managed_frontend(deployer, scope, guard_before, aligned)
    release.deploy()
    return {'complete': True, 'deployed': True, 'frontend_only': not gemini, 'signup_guard_updated': True,
            'signup_guard_preexisting_drift_reconciled': aligned != guard_before,
            'image': scope['chat']['new_image'], 'model_requests': 0}


def frontend_compose_status(observed):
    """只报告 YAML 形状，不输出路径、标量或 Compose 插值结果。"""
    import yaml
    result = []
    for filename in observed['config_files']:
        text = safe_path(filename).read_text(encoding='utf-8')
        forms = set()
        for token in yaml.scan(text):
            if isinstance(token, yaml.tokens.AnchorToken):
                forms.add('anchor')
            if isinstance(token, yaml.tokens.AliasToken):
                forms.add('alias')
            if isinstance(token, yaml.tokens.TagToken) and list(token.value) not in (['!', 'reset'], ['!', 'override']):
                forms.add('unknown_tag')
        visited = set()
        def inspect_node(node):
            if id(node) in visited:
                return
            visited.add(id(node))
            if isinstance(node, yaml.MappingNode):
                seen = set()
                for key, value in node.value:
                    if not isinstance(key, yaml.ScalarNode) or key.tag != 'tag:yaml.org,2002:str':
                        forms.add('non_string_key')
                    elif key.value in seen:
                        forms.add('duplicate_key')
                    if isinstance(key, yaml.ScalarNode):
                        seen.add(key.value)
                    inspect_node(value)
            elif isinstance(node, yaml.SequenceNode):
                for value in node.value:
                    inspect_node(value)
        parsed = yaml.compose(text)
        inspect_node(parsed)
        if not isinstance(parsed, yaml.MappingNode) or parsed.flow_style:
            forms.add('non_block_root')
        try:
            data = json.loads(text)
        except json.JSONDecodeError:
            data = None
        if isinstance(data, dict):
            forms.add('json')
        if isinstance(parsed, yaml.MappingNode):
            services = next((v for k, v in parsed.value if k.value == 'services'), None)
            if isinstance(services, yaml.MappingNode):
                service = next((v for k, v in services.value if k.value == SERVICE), None)
                if isinstance(service, yaml.MappingNode):
                    forms.add('chat_service')
                    for k, v in service.value:
                        if k.value in ('image', 'build'):
                            forms.add('chat_' + k.value)
                            if k.value == 'image' and isinstance(v, yaml.ScalarNode) and v.value == observed['image']:
                                forms.add('live_chat_image')
                    if isinstance(data, dict) and set(data) == {'services'} and len(services.value) == 1:
                        forms.add('json_only_chat')
        result.append(sorted(forms))
    return result


def frontend_preflight_status(observed):
    """使用实际 Compose 命令做只读预检；只返回错误分类，不展开变量或密钥。"""
    mount = subprocess.run(['findmnt', '-n', '-o', 'TARGET', '/data'], capture_output=True, text=True, timeout=15)
    image = frontend_traffic_input(observed)
    command = frontend_compose_command(observed['working_dir'], observed['env_files'], observed['config_files'])
    config = subprocess.run(command + ['config', '--quiet'], cwd=safe_path(observed['working_dir']),
                            env={**os.environ, 'CHAT_TRAFFIC_IMAGE': image}, capture_output=True, text=True, timeout=30)
    errors = config.stderr.lower()
    # 只提取 Compose 报告的变量标识，不输出匹配行、变量值或最终 Compose。
    missing = sorted(set(re.findall(r'required variable ([A-Z][A-Z0-9_]{1,63}) (?:is missing|is not set)',
                                    config.stderr)))[:8]
    return {'data_mount': mount.returncode == 0 and mount.stdout.strip() == '/data',
            'compose_config_ok': config.returncode == 0,
            'env_file_count': len(observed['env_files']),
            'project_dotenv_present': (safe_path(observed['working_dir']) / '.env').is_file(),
            'required_variables_missing': missing,
            'compose_config_hint': ('env_file' if 'env file' in errors or 'env_file' in errors else
                                    'invalid_interpolation' if 'invalid interpolation' in errors else
                                    'interpolation' if 'variable' in errors else
                                    'missing_file' if 'no such file' in errors else
                                    'invalid_config' if config.returncode != 0 else None)}


def frontend_health():
    """独立观察正在切换的 Chat，只返回健康、镜像和已固定的启动信号。"""
    ids = run(['docker', 'ps', '-aq', '--filter', 'label=com.docker.compose.project=' + PROJECT,
               '--filter', 'label=com.docker.compose.service=' + SERVICE]).split()
    check(len(ids) <= 1 and all(re.fullmatch(r'[a-f0-9]{12,64}', value) for value in ids),
          'unique_chat_container_required')
    if not ids:
        return {'complete': True, 'read_only': True, 'chat_container_present': False}
    name = ids[0]
    template = ('{"name":{{json .Name}},"image":{{json .Config.Image}},"running":{{json .State.Running}},'
                '"health":{{json .State.Health.Status}},"exit_code":{{json .State.ExitCode}},'
                '"restart_count":{{json .RestartCount}},"oom":{{json .State.OOMKilled}}}')
    state = json.loads(run(['docker', 'inspect', '--format', template, name]))
    check(state['name'] == CONTAINER, 'chat_diagnostic_identity_changed')
    logs = subprocess.run(['docker', 'logs', '--since', '10m', '--tail', '100', name],
                          capture_output=True, text=True, timeout=10)
    sample = (logs.stdout + logs.stderr)[-131072:]
    signs = {'app_started': r'Application startup complete', 'alembic': r'alembic',
             'traceback': r'Traceback', 'permission_denied': r'Permission denied',
             'sqlite_locked': r'database is locked', 'network_failure': r'Connection timeout|ConnectTimeout|Network is unreachable',
             'host_resolution_failure': r'Temporary failure in name resolution|Name or service not known',
             'oidc_startup': r'openid-configuration|OAuth client|OIDC'}
    state['startup_signals'] = {key: bool(re.search(pattern, sample, re.I)) for key, pattern in signs.items()}
    if state['running']:
        endpoint = ("import http.client\n"
                    "c=http.client.HTTPConnection('127.0.0.1',8080,timeout=2)\n"
                    "try:\n c.request('GET','/health'); print(c.getresponse().status)\n"
                    "except Exception as error:\n print(type(error).__name__)\n"
                    "finally:\n c.close()")
        probe = subprocess.run(['docker', 'exec', name, 'python', '-B', '-c', endpoint],
                               capture_output=True, text=True, timeout=8)
        result = probe.stdout.strip()
        state['loopback_health'] = result if re.fullmatch('[A-Za-z0-9_]{1,48}', result) else 'probe_unavailable'
    return {'complete': True, 'read_only': True, **state}


def write_record(path, value):
    """事务记录仅位于本次私有发布目录，保留源和备份，不覆盖其他发布。"""
    check(path.is_relative_to(ROOT) and not path.exists(), 'private_record_collision')
    with path.open('x', encoding='utf-8') as stream:
        os.chmod(path, 0o600); json.dump(value, stream, indent=2)
        stream.flush(); os.fsync(stream.fileno())


def payload_files(root):
    """准备后固定公开包内每个文件，后续操作拒绝源码/上下文漂移；不遍历私有备份。"""
    files = [root / 'release-input-manifest.json']
    for name in ('source', 'context'):
        for path in (root / name).rglob('*'):
            check(not path.is_symlink(), 'prepared_payload_symlink')
            if path.is_file(): files.append(path)
    check(len(files) <= MAX_FILES, 'prepared_payload_limit')
    return {path.relative_to(root).as_posix(): hashlib.sha256(path.read_bytes()).hexdigest() for path in sorted(files)}


def native_personal_flag(container_id, mode):
    """固定模型 API 只读/启用 direct.enable；仅接收布尔元数据，不返回任何配置对象。"""
    check(re.fullmatch('[a-f0-9]{64}', container_id or '') and mode in ('read', 'enable'), 'native_flag_scope_invalid')
    output = run(['docker', 'exec', '-e', 'ENABLE_DB_MIGRATIONS=false', '-e', 'FROM_INIT_PY=false',
                  container_id, 'python', '-B', '-c', ENABLE_PERSONAL_PROGRAM, mode], timeout=45)
    result = json.loads(output.splitlines()[-1])
    expected = {'value'} if mode == 'read' else {'before', 'after', 'changed'}
    check(set(result) == expected and all(type(value) is bool for value in result.values()), 'native_flag_metadata_invalid')
    return result


def enable_personal(root, revision, observed, scope):
    """仅成功发布的当前候选可开启唯一原生开关；已为 true 时完全只读。"""
    records = sorted((root / 'receipts').glob('chat-*/receipt.json'))
    check(0 < len(records) <= 64, 'successful_chat_receipt_required')
    successful = [read_json(path) for path in records]
    successful = [record for record in successful if record.get('success') is True
                  and record.get('image') == scope['chat']['new_image'] and record.get('image_id') == observed['image_id']]
    check(successful and observed['image'] == scope['chat']['new_image'], 'deployed_chat_image_required')
    receipt = successful[-1]
    expected = receipt.get('source_sha256')
    check(isinstance(expected, dict) and 0 < len(expected) <= 64
          and all(isinstance(path, str) and not Path(path).is_absolute() and '..' not in Path(path).parts for path in expected), 'successful_chat_source_required')
    check(source_hashes(observed['id'], list(expected)) == expected, 'deployed_chat_source_changed')
    before = native_personal_flag(observed['id'], 'read')['value']
    if before is True:
        return {'complete': True, 'enabled': True, 'changed': False, 'previous': True}
    backup = root / 'enable-personal-before.json'
    value = {'schema': 1, 'chat_revision': revision, 'key': 'direct.enable', 'before': False}
    if backup.exists(): check(read_json(backup) == value, 'native_flag_backup_changed')
    else: write_record(backup, value)
    # 副本/备份完成后重核实际容器和源，exec 绑定不可变 ID，不能误写后来的替代服务。
    current = target()
    check(current['id'] == observed['id'] and current['image_id'] == observed['image_id'], 'chat_changed_before_flag_write')
    check(source_hashes(current['id'], list(expected)) == expected, 'chat_source_changed_before_flag_write')
    result = native_personal_flag(current['id'], 'enable')
    check(result['after'] is True, 'native_flag_enable_failed')
    return {'complete': True, 'enabled': True, 'changed': result['changed'], 'previous': result['before']}


def main(operation, revision='', artifact_sha256='', model='', previous='', package=''):
    """固定发布/单字段启用操作；写操作依赖已确认的 revision 和公开资产完整哈希。"""
    check(operation in ('inventory', 'preflight', 'prepare', 'deploy', 'enable-personal', 'frontend-status',
                        'frontend-health', 'deploy-frontend', 'deploy-gemini', 'deploy-responses'), 'unsupported_operation')
    if operation == 'frontend-health':
        return frontend_health()
    observed = target()
    summary = {'container': observed['name'], 'project': PROJECT, 'service': SERVICE, 'image': observed['image'], 'health': observed['health']}
    if operation == 'inventory':
        return {'complete': True, 'read_only': True, **summary}
    if operation == 'frontend-status':
        guard = signup_guard_contents()
        return {'complete': True, 'read_only': True,
                'compose_shapes': frontend_compose_status(observed),
                'preflight': frontend_preflight_status(observed),
                'signup_guard_current': guard.count(signup_guard_line(observed['image_id'])) == 1, **summary}
    check(re.fullmatch('[a-f0-9]{40}', revision or ''), 'chat_revision_required')
    if operation == 'deploy-responses':
        return deploy_responses(revision, artifact_sha256, observed, model, previous, package)
    if operation in ('deploy-frontend', 'deploy-gemini'):
        return deploy_frontend(revision, artifact_sha256, observed, signup_guard_contents(),
                               gemini=operation == 'deploy-gemini')
    root = safe_path(ROOT / revision)
    if operation == 'preflight' and not (root / 'scope.json').is_file():
        return {'complete': True, 'read_only': True, 'payload_prepared': False, **summary}
    if operation == 'prepare':
        check(re.fullmatch('[a-f0-9]{64}', artifact_sha256 or ''), 'artifact_digest_required')
        safe_path(ROOT).mkdir(parents=True, exist_ok=True, mode=0o700)
        check(ROOT.stat().st_mode & 0o077 == 0, 'unsafe_release_parent')
        check(not root.exists(), 'release_directory_exists')
        root.mkdir(mode=0o700)
        archive = root / 'payload.tar.gz'
        download(revision, artifact_sha256, archive)
        extract(archive, root)
        scope = make_scope(root, revision, observed)
        release = load_deployer(root / 'source').PersonalConnectionsRelease(scope, 'chat')
        release.preflight()
        write_record(root / 'scope.json', scope)
        write_record(root / 'prepared.json', {'schema': 1, 'chat_revision': revision, 'artifact_sha256': artifact_sha256,
                                              'scope_sha256': hashlib.sha256((root / 'scope.json').read_bytes()).hexdigest(), 'files': payload_files(root)})
        return {'complete': True, 'prepared': True, 'configuration_changed': False, 'data_changed': False, **summary}
    prepared = read_json(root / 'prepared.json')
    check(prepared.get('chat_revision') == revision, 'prepared_revision_changed')
    check(prepared.get('files') == payload_files(root), 'prepared_payload_changed')
    check(prepared.get('scope_sha256') == hashlib.sha256((root / 'scope.json').read_bytes()).hexdigest(), 'prepared_scope_changed')
    scope = read_json(root / 'scope.json')
    check(scope.get('source') == str(root / 'source') and scope['chat']['container'] == CONTAINER.lstrip('/'), 'prepared_target_changed')
    if operation == 'enable-personal':
        check(re.fullmatch('[a-f0-9]{64}', artifact_sha256 or '') and artifact_sha256 == prepared.get('artifact_sha256'), 'prepared_artifact_digest_changed')
        return enable_personal(root, revision, observed, scope)
    release = load_deployer(root / 'source').PersonalConnectionsRelease(scope, 'chat')
    if operation == 'preflight':
        release.preflight()
        return {'complete': True, 'read_only': True, 'payload_prepared': True, 'stable_key_confirmed': True, 'native_direct_connections': release.database_snapshot['direct_connections_persisted'], **summary}
    check(re.fullmatch('[a-f0-9]{64}', artifact_sha256 or '') and artifact_sha256 == prepared.get('artifact_sha256'), 'prepared_artifact_digest_changed')
    release.deploy()
    return {'complete': True, 'deployed': True, 'configuration_changed': False, 'data_changed_by_operator': False, 'model_requests': 0, **{**summary, 'image': scope['chat']['new_image']}}


"""沿用 Chat 单服务镜像、健康检查和开户保护，只发布模型兼容与原生授权。"""


def deploy_responses(revision, checksum, observed, model, previous, package):
    """从已审定的 Chat 提交取得补丁，不接受任意下载路径或命令。"""
    import fcntl
    import base64

    check(re.fullmatch(r'[a-f0-9]{64}', checksum), 'invalid_payload_digest')
    check(all(re.fullmatch(r'gpt-[a-z0-9.-]+', v) for v in (model, previous)) and model != previous,
          'invalid_model_pair')
    # 网关必须先开放且使用标准定价，Chat 才能显示新模型。
    with urllib.request.urlopen('http://127.0.0.1:13000/api/pricing', timeout=8) as response:
        catalog = json.loads(response.read(4 * 1024 * 1024))['data']
    check(any(row['model_name'] == model and row.get('standard_pricing_state') == 'enabled' for row in catalog),
          'gateway_model_not_ready')
    root = safe_path(Path('/data/deployment/parallellines-chat-responses') / (revision + '-' + str(time.time_ns())))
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
    guard = signup_guard_contents()
    check(guard.count(signup_guard_line(old_id)) == 1, 'signup_guard_not_current')
    traffic_image = frontend_traffic_input(observed)
    files = observed['config_files']
    compose = frontend_compose_command(observed['working_dir'], observed['env_files'], files)

    def command(args, limit=35):
        return run(compose + args, timeout=limit, cwd=observed['working_dir'],
                   env={**os.environ, 'CHAT_TRAFFIC_IMAGE': traffic_image})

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

    owner = native(code.encode(), ['inspect', previous])['owner']
    probe = (root / 'apply_responses.py').read_bytes() + b'''
source = Path('/app/backend/open_webui/routers/openai.py').read_text(encoding='utf-8')
try:
    compile(patch(source), 'openai.py', 'exec')
except ValueError:
    found = next(n for n in ast.parse(source).body if isinstance(n, ast.FunctionDef) and n.name == 'convert_to_responses_payload')
    print('converter_' + hashlib.sha256(ast.get_source_segment(source, found).encode()).hexdigest())
    for line in ast.get_source_segment(source, found).splitlines():
        if any(term in line for term in ('responses_payload', 'reasoning_effort', 'logprobs', 'return ')):
            print(line)
else:
    print('converter_compatible')
'''
    checked = subprocess.run(['docker', 'exec', '-i', observed['id'], 'python', '-B', '-c',
                              "import sys; exec(compile(sys.stdin.buffer.read(), 'probe', 'exec'), {'__name__':'probe'})"],
                             input=probe, capture_output=True, timeout=15)
    probe_lines = checked.stdout.decode().splitlines()
    outcome = probe_lines[0] if probe_lines else ''
    if re.fullmatch(r'converter_[0-9a-f]{64}', outcome):
        print(json.dumps({'converter_shape': probe_lines[1:32]}), flush=True)
    check(checked.returncode == 0 and outcome == 'converter_compatible',
          outcome if re.fullmatch(r'converter_[0-9a-f]{64}', outcome) else 'responses_probe_failed')
    base_tag = image + '-base'
    run(['docker', 'image', 'tag', old_id, base_tag])
    build = subprocess.run(['docker', 'build', '--pull=false', '--network=none', '--build-arg', 'CHAT_BASE_IMAGE=' + base_tag,
                            '--label', 'org.opencontainers.image.revision=' + revision, '-t', image,
                            '-f', root / 'Dockerfile.responses', root], capture_output=True, timeout=220)
    failure = build.stderr.decode(errors='replace').lower()
    check(build.returncode == 0, 'responses_build_' + next((code for pattern, code in (
        ('permission denied', 'permission_denied'), ('pull access denied', 'base_unavailable'),
        ('no space left', 'no_space'), ('converter differs', 'converter_drift'),
    ) if pattern in failure), 'failed'))
    new_id = run(['docker', 'image', 'inspect', '-f', '{{.Id}}', image])
    new_guard = guard.replace(signup_guard_line(old_id), signup_guard_line(new_id), 1)
    compile(new_guard, str(SIGNUP_DISPATCH), 'exec')
    backup = '/app/backend/data/astra-' + revision
    journal = backup + '/before.json'
    maintenance = (root / 'configure-openrouter-free-storage.py').read_bytes()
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
        baseline = json.loads(command(['config', '--format', 'json']))
        (root / 'overlay.before').write_bytes(before)
        (root / 'dispatch.before').write_bytes(guard)
        replace(before, after)
        try:
            baseline['services'][SERVICE]['image'] = image
            check(json.loads(command(['config', '--format', 'json'])) == baseline, 'non_image_compose_change')
            command(['up', '-d', '--no-deps', '--no-build', '--pull', 'never', SERVICE], 130)
            for _ in range(48):
                if run(['docker', 'inspect', '-f', '{{.State.Health.Status}}', CONTAINER.lstrip('/')]) == 'healthy':
                    break
                time.sleep(4)
            check(target()['image_id'] == new_id, 'chat_candidate_unhealthy')
            check(frontend_health().get('loopback_health') == '200', 'chat_loopback_health_failed')
            replace_signup_guard(guard, new_guard)
        except Exception:
            replace(after, before)
            command(['up', '-d', '--no-deps', '--no-build', '--pull', 'never', SERVICE], 130)
            if signup_guard_contents() == new_guard:
                replace_signup_guard(new_guard, guard)
            raise
        run(['docker', 'exec', CONTAINER.lstrip('/'), 'mkdir', '-m', '700', backup])
        result = native(maintenance, ['apply', journal, '--model', model, '--owner-user-id', owner])
        check(result['ok'] and result['model'] == model, 'new_model_access_not_confirmed')
        check(native(code.encode(), ['hide', previous])['hidden'], 'old_visibility_not_confirmed')
    return {'deployed': True, 'image': image, 'model': model, 'previous_hidden': True, 'paid_requests': 0}


if __name__ == '__main__':
    os.umask(0o077)
    try:
        check(2 <= len(sys.argv) <= 7, 'invalid_arguments')
        print(json.dumps(main(*sys.argv[1:]), sort_keys=True))
    except Exception as error:
        safe_frontend_errors = {'data_mount_missing', 'runtime_image_changed', 'runtime_source_changed',
                                'readiness_failed', 'compose_image_changed', 'subprocess_failed',
                                'frontend_release_chain_changed', 'frontend_release_manifests_changed',
                                'frontend_traffic_loader_changed', 'public_frontend_context_only',
                                'gemini_backend_before_changed', 'gemini_backend_scope_changed',
                                'gemini_runtime_inventory_changed', 'gemini_runtime_input_changed',
                                'frontend_artifact_changed'}
        code = str(error) if (isinstance(error, OperationError) and re.fullmatch(r'[a-z0-9_]{1,120}', str(error))
                              or str(error) in safe_frontend_errors) else type(error).__name__
        print(json.dumps({'complete': False, 'error': code}))
        raise SystemExit(1) from None
