"""固定 Chat 发布通道测试；不连网络、Docker 或生产服务器。"""
import importlib.util
import contextlib
import copy
import io
import json
import os
from pathlib import Path
import sys
import tarfile
import tempfile
from types import ModuleType, SimpleNamespace
import unittest
from unittest import mock

spec = importlib.util.spec_from_file_location('chat_ops', Path(__file__).with_name('chat_ops.py'))
ops = importlib.util.module_from_spec(spec)
spec.loader.exec_module(ops)


def archive(path, entries):
    with tarfile.open(path, 'w:gz') as tar:
        for name, data, kind in entries:
            info = tarfile.TarInfo(name)
            if kind == 'symlink':
                info.type = tarfile.SYMTYPE; info.linkname = '/etc/passwd'; tar.addfile(info)
            elif kind == 'directory':
                info.type = tarfile.DIRTYPE; tar.addfile(info)
            else:
                info.size = len(data); tar.addfile(info, io.BytesIO(data))


class ChatOpsTests(unittest.TestCase):
    def test_safe_archive_and_payload_identity(self):
        with tempfile.TemporaryDirectory() as directory:
            root = Path(directory); target = root / 'out'; target.mkdir()
            bundle = root / 'bundle.tar.gz'
            archive(bundle, [('source/deploy/entry.py', b'public source', 'file'), ('context/frontend-build/index.html', b'public web', 'file'), ('release-input-manifest.json', b'{}', 'file')])
            ops.extract(bundle, target)
            before = ops.payload_files(target)
            self.assertEqual(len(before), 3)
            (target / 'source/deploy/entry.py').write_bytes(b'changed')
            self.assertNotEqual(before, ops.payload_files(target))

    def test_archive_rejects_traversal_links_private_and_duplicate_before_extract(self):
        cases = [('../escape', 'file'), ('context/../../escape', 'file'), ('context/link', 'symlink'),
                 ('context/frontend-debug/a.map', 'file'), ('source/.env', 'file'), ('context/secret.pem', 'file'), ('/tmp/escape', 'file')]
        for name, kind in cases:
            with self.subTest(name=name), tempfile.TemporaryDirectory() as directory:
                root = Path(directory); out = root / 'out'; out.mkdir()
                bundle = root / 'bundle.tar.gz'
                archive(bundle, [('context/normal', b'ok', 'file'), (name, b'bad', kind)])
                with self.assertRaises(ops.OperationError): ops.extract(bundle, out)
                self.assertEqual(list(out.iterdir()), [])
        with tempfile.TemporaryDirectory() as directory:
            root = Path(directory); out = root / 'out'; out.mkdir()
            archive(root / 'a.tar.gz', [('source/x', b'x', 'file'), ('source/x', b'y', 'file')])
            with self.assertRaisesRegex(ops.OperationError, 'duplicate'): ops.extract(root / 'a.tar.gz', out)

    def test_archive_resource_limit_is_checked_before_writes(self):
        with tempfile.TemporaryDirectory() as directory:
            root = Path(directory); out = root / 'out'; out.mkdir()
            archive(root / 'a.tar.gz', [('context/a', b'123', 'file')])
            with mock.patch.object(ops, 'MAX_EXPANDED', 2):
                with self.assertRaisesRegex(ops.OperationError, 'expansion'): ops.extract(root / 'a.tar.gz', out)
            self.assertEqual(list(out.iterdir()), [])

    def test_fixed_download_url_and_integrity(self):
        with tempfile.TemporaryDirectory() as directory:
            body = b'reviewed public archive'; response = io.BytesIO(body); response.headers = {'Content-Length': str(len(body))}
            opener = mock.Mock(); opener.open.return_value = response
            with mock.patch.object(ops.urllib.request, 'build_opener', return_value=opener):
                ops.download('a' * 40, ops.hashlib.sha256(body).hexdigest(), Path(directory) / 'payload')
            url = opener.open.call_args.args[0].full_url
            self.assertEqual(url, 'https://github.com/ixiaoyy/parallellines-chat/releases/download/personal-connections-' + 'a' * 40 + '/parallellines-chat-personal-connections-' + 'a' * 40 + '.tar.gz')

    def test_redirect_cannot_escape_official_github_hosts(self):
        handler = ops.RestrictedRedirect()
        request = ops.urllib.request.Request('https://github.com/ixiaoyy/parallellines-chat')
        for url in ('http://github.com/file', 'https://127.0.0.1/file', 'https://example.invalid/file', 'https://user:pass@github.com/file'):
            with self.subTest(url=url), self.assertRaises(ops.OperationError):
                handler.redirect_request(request, None, 302, '', {}, url)

    def test_inventory_does_not_write_or_expose_image_identity(self):
        observed = {'name': ops.CONTAINER, 'image': 'chat:live', 'image_id': 'secretly-masked-id', 'health': 'healthy'}
        with mock.patch.object(ops, 'target', return_value=observed), mock.patch.object(ops, 'write_record') as write:
            result = ops.main('inventory')
        self.assertTrue(result['read_only']); write.assert_not_called()
        self.assertNotIn('image_id', result)

    def test_invalid_operation_and_revision_cannot_reach_package_code(self):
        with mock.patch.object(ops, 'target', return_value={'name': ops.CONTAINER, 'image': 'chat:live', 'health': 'healthy'}):
            for operation, revision in [('shell', ''), ('prepare', '../bad'), ('deploy', 'main')]:
                with self.subTest(operation=operation), self.assertRaises(ops.OperationError): ops.main(operation, revision)

    def test_workflow_is_chat_only_and_keeps_independent_read_channel(self):
        source = (Path(__file__).parents[1] / 'workflows/chat-ops.yml').read_text(encoding='utf-8')
        self.assertIn('options: [inventory, preflight, prepare, deploy, enable-personal, frontend-status, frontend-health, deploy-frontend, prepare-responses, deploy-responses, deploy-components]', source)
        self.assertIn("format('chat-read-{0}', inputs.operation)", source)
        self.assertIn("'deploy-production'", source)
        self.assertIn('fingerprint: SHA256:3XgT+rjG+BpWEyVWUwI2p2SVojjzHpSxrbUFhLj15Ws', source)
        self.assertIn("github.ref == 'refs/heads/main'", source)
        self.assertNotIn('refs/heads/ops/', source)
        self.assertNotIn('push:', source)
        self.assertNotIn('script_b64', source)

    def test_responses_deploy_rejects_stale_base_before_docker_or_network(self):
        namespace = dict(vars(ops))
        path = Path(__file__).with_name('chat-responses-op.py')
        exec(compile(path.read_bytes(), str(path), 'exec'), namespace)
        revision = 'a' * 40
        prepared_id = revision + '-1797400000000000000'
        namespace['RESPONSES_ROOT'] = Path.cwd()
        namespace['read_json'] = mock.Mock(return_value={
            'revision': revision, 'image': 'parallellines-chat:responses-' + prepared_id,
            'base_image': 'sha256:' + 'b' * 64, 'image_id': 'sha256:' + 'c' * 64,
            'model': 'gpt-6.3-astra', 'previous': 'gpt-6.2-astra',
        })
        namespace['run'] = mock.Mock()
        with self.assertRaisesRegex(ops.OperationError, 'responses_prepared_baseline_changed'):
            namespace['deploy_responses'](prepared_id, {'image_id': 'sha256:' + 'd' * 64})
        namespace['run'].assert_not_called()

    def test_responses_readiness_uses_one_deadline_and_no_diagnostics(self):
        namespace = dict(vars(ops))
        path = Path(__file__).with_name('chat-responses-op.py')
        exec(compile(path.read_bytes(), str(path), 'exec'), namespace)
        image = 'sha256:' + 'a' * 64
        namespace['time'] = SimpleNamespace(monotonic=lambda: 5, sleep=mock.Mock())
        namespace['run'] = mock.Mock(side_effect=[json.dumps([image, True, state])
                                                 for state in ('starting', 'healthy', 'healthy')])
        namespace['public_chat_read'] = mock.Mock(side_effect=[OSError('connection refused'), b'OK'])
        namespace['frontend_health'] = mock.Mock()
        namespace['wait_responses_ready'](image)
        self.assertEqual(namespace['run'].call_count, 3)
        self.assertEqual([c.args[1:] for c in namespace['public_chat_read'].call_args_list],
                         [('/health', 4096, 215), ('/health', 4096, 215)])
        namespace['frontend_health'].assert_not_called()
        namespace['time'].monotonic = mock.Mock(side_effect=[5, 215])
        namespace['run'].reset_mock()
        with self.assertRaisesRegex(ops.OperationError, 'chat_readiness_timeout'):
            namespace['wait_responses_ready'](image)
        namespace['run'].assert_not_called()

    def test_responses_switch_failure_restores_overlay_and_confirms_old_service(self):
        namespace = dict(vars(ops))
        path = Path(__file__).with_name('chat-responses-op.py')
        exec(compile(path.read_bytes(), str(path), 'exec'), namespace)
        old, new = ('sha256:' + value * 64 for value in 'ab')
        revision = 'c' * 40
        prepared_id = revision + '-1797400000000000000'
        guard = b'if True:\n' + ops.signup_guard_line(old)
        image = 'parallellines-chat:responses-' + prepared_id
        with tempfile.TemporaryDirectory() as directory:
            host = Path(directory)
            root = host / prepared_id
            root.mkdir()
            overlay = host / 'chat.json'
            before = b'{"services":{"openwebui":{"image":"chat:old","environment":{"KEEP":"yes"}}}}\n'
            overlay.write_bytes(before)
            (root / 'configure-openrouter-free-storage.py').write_bytes(b'maintenance')
            (root / 'prepared.json').write_text(json.dumps({
                'revision': revision, 'base_image': old, 'image': image, 'image_id': new,
                'model': 'gpt-6.3-astra', 'previous': 'gpt-6.2-astra',
                'maintenance_sha256': ops.hashlib.sha256(b'maintenance').hexdigest(),
            }))
            observed = {'image': 'chat:old', 'image_id': old, 'working_dir': str(host),
                        'env_files': [], 'config_files': [str(overlay)]}
            applied = []

            def command(args, **_):
                if args[:3] == ['docker', 'image', 'inspect']:
                    return new if args[-1] == image else old
                if args[:2] == ['compose', 'config']:
                    return overlay.read_text()
                if args[:2] == ['compose', 'up']:
                    applied.append(json.loads(overlay.read_text())['services']['openwebui']['image'])
                    return ''
                self.fail(f'unexpected deployment command: {args}')

            namespace.update(RESPONSES_ROOT=host, SIGNUP_LOCK=host / 'lock', target=lambda: observed, run=command,
                             os=SimpleNamespace(**{**vars(os), 'fchown': mock.Mock(), 'fchmod': mock.Mock()}),
                             frontend_compose_command=lambda *_: ['compose'], frontend_traffic_input=lambda *_: '',
                             signup_guard_contents=lambda: guard, replace_signup_guard=mock.Mock(),
                             frontend_health=mock.Mock(return_value={'health': 'starting'}),
                             public_chat_read=mock.Mock(return_value=b'OK'),
                             wait_responses_ready=mock.Mock(side_effect=[ops.OperationError('chat_readiness_timeout'), None]))
            price = io.BytesIO(b'{"data":[{"model_name":"gpt-6.3-astra","standard_pricing_state":"enabled"}]}')
            with (
                mock.patch.dict(sys.modules, {'fcntl': SimpleNamespace(LOCK_EX=2, LOCK_NB=4, flock=mock.Mock())}),
                mock.patch.object(ops.urllib.request, 'urlopen', return_value=price),
                mock.patch.object(ops.subprocess, 'run', return_value=SimpleNamespace(
                    returncode=0, stdout=b'{"owner":"existing-operator"}\n'
                )) as native,
                contextlib.redirect_stdout(io.StringIO()),
            ):
                with self.assertRaisesRegex(ops.OperationError, 'chat_readiness_timeout'):
                    namespace['deploy_responses'](prepared_id, observed)
            self.assertEqual(applied, [image, 'chat:old'])
            self.assertEqual(overlay.read_bytes(), before)
            self.assertEqual(namespace['wait_responses_ready'].call_args_list, [mock.call(new), mock.call(old)])
            namespace['frontend_health'].assert_called_once()
            namespace['replace_signup_guard'].assert_not_called()
            native.assert_called_once()

    def test_frontend_status_is_read_only_and_reports_existing_guard_drift(self):
        observed = {'name': ops.CONTAINER, 'image': 'chat:live', 'image_id': 'sha256:' + 'a' * 64,
                    'health': 'healthy', 'config_files': []}
        for same in (True, False):
            digest = observed['image_id'] if same else 'sha256:' + 'b' * 64
            with mock.patch.object(ops, 'target', return_value=observed), mock.patch.object(
                ops, 'signup_guard_contents', return_value=ops.signup_guard_line(digest)
            ), mock.patch.object(ops, 'frontend_preflight_status', return_value={}), mock.patch.object(
                ops, 'replace_signup_guard'
            ) as write:
                result = ops.main('frontend-status')
            self.assertTrue(result['read_only'])
            self.assertIs(result['signup_guard_current'], same)
            write.assert_not_called()

    def test_frontend_health_reports_signals_without_forwarding_log_text(self):
        state = {'name': ops.CONTAINER, 'image': 'chat:candidate', 'running': True}
        logs = SimpleNamespace(stdout='Traceback\nprivate application text', stderr='')
        probe = SimpleNamespace(stdout='ConnectionRefusedError\n')
        with mock.patch.object(ops, 'run', side_effect=['a' * 64, json.dumps(state)]), mock.patch.object(
            ops.subprocess, 'run', side_effect=[logs, probe]
        ):
            result = ops.main('frontend-health')
        self.assertTrue(result['read_only'])
        self.assertTrue(result['startup_signals']['traceback'])
        self.assertEqual(result['loopback_health'], 'ConnectionRefusedError')
        self.assertNotIn('private application text', json.dumps(result))

    def test_frontend_declines_unknown_signup_before_download(self):
        old = 'sha256:' + 'a' * 64
        with mock.patch.object(ops, 'download') as download, self.assertRaisesRegex(ops.OperationError, 'signup_guard_not_current'):
            ops.deploy_frontend('b' * 40, 'c' * 64, {'image_id': old}, b'unrecognized guard')
        download.assert_not_called()

    def test_frontend_json_override_keeps_original_cas_and_only_accepts_chat_fields(self):
        fallback = mock.Mock(return_value={'legacy': True})
        util = SimpleNamespace(load_yaml=fallback, service_hash=mock.Mock(), patch_service=mock.Mock(),
                               digest=lambda data: ops.hashlib.sha256(data).hexdigest())
        ops.enable_frontend_json_compose(util)
        prior = '{"services":{"openwebui":{"image":"chat:old","env_file":["existing.env"],"environment":{"KEEP":"false"}}}}\n'
        restored = util.patch_service(prior, 'openwebui', lambda service: service.update(image='chat:new'))
        self.assertEqual(json.loads(restored), {'services': {'openwebui': {
            'image': 'chat:new', 'env_file': ['existing.env'], 'environment': {'KEEP': 'false'}}}})
        with self.assertRaisesRegex(ops.OperationError, 'frontend_override_unrelated_fields_changed'):
            util.patch_service(prior, 'openwebui', lambda service: service['environment'].update(KEEP='true'))
        self.assertEqual(util.service_hash(prior, 'openwebui'), util.digest(prior.encode()))
        self.assertIs(util.load_yaml('services:\n  openwebui: {}'), fallback.return_value)
        for bad in (
            '{"services":{"openwebui":{"image":"chat:old"},"newapi":{"image":"api:old"}}}',
            '{"services":{"openwebui":{"image":"chat:old","image":"chat:other"}}}',
        ):
            with self.assertRaises(ops.OperationError):
                util.patch_service(bad, 'openwebui', lambda service: service.update(image='chat:new'))

    def test_frontend_traffic_interpolation_is_pinned_to_existing_overlay(self):
        with tempfile.TemporaryDirectory() as directory:
            overlay = Path(directory) / 'traffic-analytics-chat.overlay.yaml'
            overlay.write_text('services:\n  openwebui:\n    image: ${CHAT_TRAFFIC_IMAGE:?Set the reviewed current-base traffic-loader image}\n')
            with mock.patch.object(ops, 'TRAFFIC_OVERLAY', overlay), mock.patch.object(
                ops, 'run', return_value=ops.TRAFFIC_IMAGE_ID
            ) as run:
                self.assertEqual(ops.frontend_traffic_input({'config_files': [str(overlay)]}), ops.TRAFFIC_IMAGE)
                run.assert_called_once_with(['docker', 'image', 'inspect', '--format', '{{.Id}}', ops.TRAFFIC_IMAGE])
                overlay.write_text('services:\n  openwebui:\n    image: ${OTHER_IMAGE}\n')
                with self.assertRaisesRegex(ops.OperationError, 'frontend_traffic_overlay_changed'):
                    ops.frontend_traffic_input({'config_files': [str(overlay)]})

    def test_frontend_updates_signup_guard_only_after_readback_and_restores_on_rollback(self):
        old, new = ('sha256:' + value * 64 for value in 'ab')
        before = b"if True:\n" + ops.signup_guard_line(old)
        intermediate = b"if True:\n" + ops.signup_guard_line(new)
        class Release:
            def __init__(self, scope, phase):
                self.s = scope
                self.stage = 'preflight'
                self.image = old
            def build(self):
                return Path('context'), new
            def healthy(self):
                return {'healthy': True}
            def image_id(self):
                return self.image
            def source_hashes(self, *_):
                return self.s['desired_source']
            def update(self, service, context):
                service['image'] = 'candidate'
        with tempfile.TemporaryDirectory() as directory:
            root = Path(directory)
            current = [before]
            def replace(prior, next_value):
                self.assertEqual(current[0], prior)
                current[0] = next_value
            module = SimpleNamespace(FrontendOnlyRelease=Release)
            entry_files = {'index.html': 'public index'}
            release = ops.managed_frontend(
                module, {'expected_image_id': old, 'desired_source': {'build/index.html': 'ok'}}, before, entry_files
            )
            release.run_dir = root
            with mock.patch.object(ops, 'SIGNUP_LOCK', root / 'lock'), mock.patch.object(
                ops, 'signup_guard_contents', side_effect=lambda: current[0]
            ), mock.patch.object(ops, 'replace_signup_guard', side_effect=replace) as change, mock.patch.dict(
                sys.modules, {'fcntl': SimpleNamespace(LOCK_EX=2, LOCK_NB=4, flock=mock.Mock())}
            ), mock.patch.object(ops, 'verify_frontend_public') as verify_public:
                try:
                    service = {'image': 'old'}
                    context, image = release.build()
                    release.update(service, context)
                    release.image = image
                    change.assert_not_called()
                    self.assertEqual((root / 'signup-dispatch-before').read_bytes(), before)
                    release.stage = 'health'
                    verify_public.side_effect = ops.OperationError('frontend_public_readiness_failed')
                    with self.assertRaisesRegex(ops.OperationError, 'frontend_public_readiness_failed'):
                        release.healthy()
                    self.assertEqual(current[0], before)
                    change.assert_not_called()
                    verify_public.side_effect = None
                    release.healthy()
                    self.assertEqual(current[0], intermediate)
                    release.stage, release.image = 'rollback', old
                    release.healthy()
                    self.assertEqual(current[0], before)
                    self.assertEqual(verify_public.call_args_list, [mock.call(entry_files), mock.call(entry_files), mock.call()])
                finally:
                    release.guard_lock.close()

    def test_public_release_checks_entry_references_and_bytes_not_edge_html_hash(self):
        entries = ('_app/immutable/entry/start.test1.js', '_app/immutable/entry/app.test2.js')
        files = {name: ops.hashlib.sha256(name.encode()).hexdigest() for name in (*entries, 'static/loader.js')}
        allowed = {'/health': b'ok', '/': ('<script src="./' + entries[0] + '"></script>'
                                          '<script type="module">import("/' + entries[1] + '");</script>'
                                          '<!-- CDN adds this -->').encode(),
                   **{'/' + name: name.encode() for name in files}}
        with mock.patch.object(ops, 'public_chat_read', side_effect=lambda _, path, limit, deadline: allowed[path]) as read:
            ops.verify_frontend_public(files)
        self.assertEqual({call.args[1] for call in read.call_args_list}, set(allowed))
        allowed['/' + entries[0]] = b'wrong bytes'
        with (
            mock.patch.object(ops, 'public_chat_read', side_effect=lambda _, path, limit, deadline: allowed[path]) as read,
            mock.patch.object(ops.time, 'sleep') as sleep,
        ):
            with self.assertRaisesRegex(ops.OperationError, 'frontend_public_asset_changed'):
                ops.verify_frontend_public(files)
        sleep.assert_not_called()
        self.assertEqual(len([call for call in read.call_args_list if call.args[1] == '/health']), 1)
        allowed['/'] = b'<script src="/_app/immutable/entry/start.old.js"></script>'
        with (
            mock.patch.object(ops, 'public_chat_read', side_effect=lambda _, path, limit, deadline: allowed[path]) as read,
            mock.patch.object(ops.time, 'sleep'),
        ):
            with self.assertRaisesRegex(ops.OperationError, 'frontend_public_readiness_failed'):
                ops.verify_frontend_public(files)
        self.assertEqual(len(read.call_args_list), 6)

    def enable_fixture(self, root):
        receipts = root / 'receipts/chat-fixed'; receipts.mkdir(parents=True)
        expected = {'backend/open_webui/main.py': 'public-source-digest'}
        observed = {'id': 'c' * 64, 'name': ops.CONTAINER, 'image': 'chat:personal', 'image_id': 'sha256:' + 'a' * 64, 'health': 'healthy'}
        scope = {'chat': {'new_image': observed['image']}}
        (receipts / 'receipt.json').write_text(json.dumps({'success': True, 'image': observed['image'], 'image_id': observed['image_id'], 'source_sha256': expected}))
        return observed, scope, expected

    def test_enable_requires_success_image_source_and_only_backs_up_false_bool(self):
        with tempfile.TemporaryDirectory() as directory:
            root = Path(directory); observed, scope, expected = self.enable_fixture(root)
            with mock.patch.object(ops, 'ROOT', root), mock.patch.object(ops, 'target', return_value=observed), mock.patch.object(ops, 'source_hashes', return_value=expected), mock.patch.object(ops, 'native_personal_flag', side_effect=[{'value': False}, {'before': False, 'after': True, 'changed': True}]) as native:
                result = ops.enable_personal(root, 'a' * 40, observed, scope)
            self.assertTrue(result['changed']); self.assertTrue(result['enabled'])
            self.assertEqual(native.call_args_list, [mock.call(observed['id'], 'read'), mock.call(observed['id'], 'enable')])
            backup = json.loads((root / 'enable-personal-before.json').read_text())
            self.assertEqual(backup, {'schema': 1, 'chat_revision': 'a' * 40, 'key': 'direct.enable', 'before': False})

    def test_enable_already_true_is_read_only_and_drift_never_writes(self):
        with tempfile.TemporaryDirectory() as directory:
            root = Path(directory); observed, scope, expected = self.enable_fixture(root)
            with mock.patch.object(ops, 'source_hashes', return_value=expected), mock.patch.object(ops, 'native_personal_flag', return_value={'value': True}) as native, mock.patch.object(ops, 'write_record') as write:
                result = ops.enable_personal(root, 'a' * 40, observed, scope)
            self.assertFalse(result['changed']); write.assert_not_called()
            native.assert_called_once_with(observed['id'], 'read')
            drift = {**observed, 'image_id': 'sha256:' + 'b' * 64}
            with mock.patch.object(ops, 'native_personal_flag') as native, self.assertRaisesRegex(ops.OperationError, 'deployed_chat_image'):
                ops.enable_personal(root, 'a' * 40, drift, scope)
            native.assert_not_called()

    def test_enable_rechecks_source_after_backup_before_native_write(self):
        with tempfile.TemporaryDirectory() as directory:
            root = Path(directory); observed, scope, expected = self.enable_fixture(root)
            with mock.patch.object(ops, 'ROOT', root), mock.patch.object(ops, 'target', return_value=observed), mock.patch.object(ops, 'source_hashes', side_effect=[expected, {}]), mock.patch.object(ops, 'native_personal_flag', return_value={'value': False}) as native:
                with self.assertRaisesRegex(ops.OperationError, 'source_changed_before_flag_write'):
                    ops.enable_personal(root, 'a' * 40, observed, scope)
            native.assert_called_once_with(observed['id'], 'read')

    def native_program(self, mode, before=False, legacy_database=False):
        state = {'direct.enable': before, 'unrelated': {'secret': 'synthetic-not-a-real-key'}}
        original = copy.deepcopy(state); calls = []
        class Session:
            async def get(self, cls, key):
                calls.append(('session_get', key)); return SimpleNamespace(value=state[key])
            async def commit(self): calls.append(('commit',))
        @contextlib.asynccontextmanager
        async def session(): yield Session()
        class Config:
            @staticmethod
            async def get(key):
                calls.append(('get', key, os.environ.get('ENABLE_DB_MIGRATIONS'), os.environ.get('FROM_INIT_PY')))
                return state[key]
            @staticmethod
            async def upsert(updates, *, db):
                calls.append(('upsert', copy.deepcopy(updates)))
                self.assertIsInstance(db, Session)
                self.assertEqual(updates, {'direct.enable': True})
                state.update(updates)
        class AsyncEngine:
            async def dispose(self): pass
        native = ModuleType('open_webui.models.config'); native.Config = Config
        internal = ModuleType('open_webui.internal.db')
        internal.get_async_db = session; internal.async_engine = AsyncEngine(); internal.engine = SimpleNamespace(dispose=lambda: None)
        modules = {'open_webui.models.config': native, 'open_webui.internal.db': internal}
        output = io.StringIO()
        env = b'DATA_DIR=/synthetic-data\0DATABASE_URL=sqlite:////synthetic-data/webui.db\0'
        with mock.patch.dict(sys.modules, modules), mock.patch.object(sys, 'argv', ['fixed-code', mode]), mock.patch('pathlib.Path.read_bytes', return_value=env), mock.patch('pathlib.Path.exists', return_value=legacy_database), mock.patch.dict(os.environ, {}, clear=True), contextlib.redirect_stdout(output):
            exec(compile(ops.ENABLE_PERSONAL_PROGRAM, '<fixed native flag code>', 'exec'), {})
        self.assertEqual(state['unrelated'], original['unrelated'])
        self.assertNotIn('synthetic-not-a-real-key', output.getvalue())
        return json.loads(output.getvalue()), calls

    def test_fixed_native_program_uses_only_single_key_upsert_and_true_is_noop(self):
        result, calls = self.native_program('enable')
        self.assertEqual(result, {'before': False, 'after': True, 'changed': True})
        self.assertEqual([value for value in calls if value[0] == 'upsert'], [('upsert', {'direct.enable': True})])
        self.assertIn(('commit',), calls)
        self.assertTrue(all(value[2:] == ('false', 'false') for value in calls if value[0] == 'get'))
        result, calls = self.native_program('enable', before=True)
        self.assertFalse(result['changed'])
        self.assertFalse(any(value[0] in ('upsert', 'commit') for value in calls))
        result, calls = self.native_program('read')
        self.assertEqual(result, {'value': False})
        self.assertFalse(any(value[0] in ('upsert', 'commit') for value in calls))

    def test_fixed_native_program_rejects_legacy_import_migration_path(self):
        with self.assertRaisesRegex(RuntimeError, 'legacy_database_rename_path_present'):
            self.native_program('enable', legacy_database=True)

    def test_deploy_summary_reports_verified_new_image_not_preflight_image(self):
        with tempfile.TemporaryDirectory() as directory:
            root = Path(directory); revision = 'a' * 40; release = root / revision
            release.mkdir(); (release / 'source').mkdir(); (release / 'context').mkdir()
            (release / 'release-input-manifest.json').write_text('{}')
            scope = {'source': str(release / 'source'), 'chat': {'container': ops.CONTAINER.lstrip('/'), 'new_image': 'chat:verified-new'}}
            (release / 'scope.json').write_text(json.dumps(scope))
            prepared = {'chat_revision': revision, 'artifact_sha256': 'b' * 64, 'files': ops.payload_files(release), 'scope_sha256': ops.hashlib.sha256((release / 'scope.json').read_bytes()).hexdigest()}
            (release / 'prepared.json').write_text(json.dumps(prepared))
            deployed = mock.Mock()
            module = SimpleNamespace(PersonalConnectionsRelease=lambda *_: SimpleNamespace(deploy=deployed))
            observed = {'name': ops.CONTAINER, 'image': 'chat:old', 'health': 'healthy'}
            with mock.patch.object(ops, 'ROOT', root), mock.patch.object(ops, 'target', return_value=observed), mock.patch.object(ops, 'load_deployer', return_value=module):
                result = ops.main('deploy', revision, 'b' * 64)
            self.assertEqual(result['image'], 'chat:verified-new'); deployed.assert_called_once_with()


if __name__ == '__main__': unittest.main()
