"""Chat 的无重启发布。只消费既有 Chat 归档，不执行归档中的 Python 或 Dockerfile。"""
import ctypes
import hashlib
import json
import os
from pathlib import Path
import re
import tempfile


UI = Path('/data/services/parallellines-chat/ui')
PYODIDE = '/app/build/pyodide'
UPSTREAM = 'f7ac7ee10962ddec0017f5c29b6740d9b9c5faca'
# 只认可已在当前镜像核实的 Gemini 层，不能从待发布包自选要检查的后端文件。
GEMINI_MANIFEST = '9334af95e995cf8426fc081f877e10a9b6f65e5d3c1d675571e3b5508746b28b'


def exchange(left, right):
    """同一 Linux 文件系统原子交换两个完整版本，不出现入口短暂缺失。"""
    libc = ctypes.CDLL(None, use_errno=True)
    if libc.renameat2(-100, os.fsencode(left), -100, os.fsencode(right), 2) != 0:
        raise OSError(ctypes.get_errno(), 'chat_ui_exchange_failed')


def verify_tree(ops, unpacked, revision):
    """验证公开网页及已安装的 Gemini 前置条件，不接受或执行后端发布包。"""
    check, read = ops['check'], ops['read_json']
    record = read(unpacked / 'release-input-manifest.json')
    check(set(record) == {'schema', 'chat_revision', 'frontend_manifest_sha256'} and
          record['schema'] == 1 and record['chat_revision'] == revision, 'chat_ui_revision_mismatch')
    context = unpacked / 'context'
    manifest_path = context / 'frontend-build-manifest.json'
    manifest = read(manifest_path)
    check(hashlib.sha256(manifest_path.read_bytes()).hexdigest() == record['frontend_manifest_sha256'],
          'chat_ui_manifest_mismatch')
    source = unpacked / 'source'
    recipe = read(source / 'deploy/frontend-release-recipe.json')
    features = recipe['feature_order'] + ['gemini-live-preview']
    check(recipe['upstream_commit'] == manifest['upstream_commit'] == UPSTREAM and
          recipe['backend_contract_sha256'] == ops['CHAT_FRONTEND_BACKEND_CONTRACT'] and
          recipe['preserved_runtime'] == manifest['preserved_runtime'] == ['pyodide/'] and
          features == manifest['feature_order'] and 0 < len(features) <= 64 and
          len(set(features)) == len(features),
          'chat_ui_backend_contract_mismatch')
    backend = []
    for i, feature in enumerate(features):
        check(re.fullmatch('[a-z0-9-]+', feature), 'chat_ui_layer_invalid')
        path = source / 'openwebui-profile-overlay' / feature / 'manifest.json'
        layer = read(path)
        check(hashlib.sha256(path.read_bytes()).hexdigest() == manifest['feature_manifests'][feature] and
              layer['upstream_commit'] == UPSTREAM and layer.get('feature_order', features[:i+1]) == features[:i+1],
              'chat_ui_layer_changed')
        files = {k: v for k, v in layer.get('files', {}).items() if k.startswith('backend/')}
        files.update({'backend/open_webui/' + k: v for k, v in layer.get('backend', {}).items()})
        if feature == 'gemini-live-preview':
            # Gemini 已由独立流程装入后端；在注册锁内核对路由、实现及审计脱敏后像。
            check(manifest['feature_manifests'][feature] == GEMINI_MANIFEST,
                  'chat_gemini_manifest_changed')
            required = {k: v['after_sha256'] for k, v in files.items()}
            check(ops['source_hashes'](ops['target']()['id'], sorted(required)) == required,
                  'chat_gemini_runtime_mismatch')
            continue
        backend.extend([feature, k, v['before_sha256'], v['after_sha256']] for k, v in sorted(files.items()))
    check(hashlib.sha256(json.dumps(backend, separators=(',', ':'), ensure_ascii=False).encode()).hexdigest()
          == ops['CHAT_FRONTEND_BACKEND_CONTRACT'], 'chat_ui_backend_changed')
    tree = context / 'frontend-build'
    expected = manifest['files']
    # 打包与统计开关无关。禁用时只能是原生空文件；启用时必须匹配已签收的源码。
    loader = hashlib.sha256(b'').hexdigest()
    if manifest.get('umami_enabled') is True:
        loader = hashlib.sha256((source / 'openwebui-profile-overlay/umami/loader.js').read_bytes()).hexdigest()
        check(manifest.get('umami_loader_sha256') == loader, 'chat_ui_umami_changed')
    check('index.html' in expected and expected.get('static/loader.js') == loader, 'chat_ui_entry_missing')
    actual = {}
    for path in tree.rglob('*'):
        check(not path.is_symlink(), 'chat_ui_symlink')
        if path.is_dir():
            continue
        name = path.relative_to(tree).as_posix()
        check(not name.startswith('pyodide/') and not any(p.startswith('.') for p in Path(name).parts)
              and not name.lower().endswith(('.py', '.map', '.db', '.sqlite', '.env', '.pem', '.key')),
              'chat_ui_private_asset')
        actual[name] = hashlib.sha256(path.read_bytes()).hexdigest()
    check(actual == expected, 'chat_ui_inventory_changed')
    # 仅检查本次清单里的应用入口，避免旧分块残留掩盖路由丢失。
    check(any(re.fullmatch(r'_app/immutable/entry/app\.[\w-]+\.js', name)
              and b'/gemini-live' in (tree / name).read_bytes() for name in expected),
          'chat_gemini_route_missing')
    return tree, expected


def prepare(ops, directory, revision, digest):
    """用已验证发布包建立独立目录，清单保留在公开目录外。"""
    check = ops['check']
    check(re.fullmatch('[a-f0-9]{40}', revision) and re.fullmatch('[a-f0-9]{64}', digest),
          'chat_ui_identity_invalid')
    directory.mkdir(mode=0o700)
    with tempfile.TemporaryDirectory(dir=directory) as tmp:
        base = Path(tmp)
        archive = base / 'payload.tar.gz'
        ops['download'](revision, digest, archive, frontend=True)
        ops['extract'](archive, base)
        tree, files = verify_tree(ops, base, revision)
        tree.rename(directory / 'site')
    site = directory / 'site'
    for path in site.rglob('*'):
        path.chmod(0o755 if path.is_dir() else 0o644)
    site.chmod(0o755)
    # 配方不复制 Pyodide；仍由原镜像内的运行时响应，不把它做成发布包的一部分。
    (site / 'pyodide').symlink_to(PYODIDE, target_is_directory=True)
    (directory / 'files.json').write_text(json.dumps(files, sort_keys=True))
    return files


def mounted(ops, observed):
    """只接管已一次性安装只读目录的 Chat 实例；不更换镜像或修改注册保护。"""
    mounts = json.loads(ops['run'](['docker', 'inspect', '--format', '{{json .Mounts}}', observed['id']]))
    ops['check'](any(m['Destination'] == '/srv/chat-ui' and m['Source'] == str(UI) and not m['RW']
                     for m in mounts), 'chat_ui_mount_required')
    ops['check'](ops['target']()['id'] == observed['id'], 'chat_ui_runtime_changed')
    ops['run'](['docker', 'exec', observed['id'], 'python', '-B', '-c',
                'import os,sys; from pathlib import Path; '
                'sys.exit(0 if os.environ.get("FRONTEND_BUILD_DIR")=="/srv/chat-ui/live" and '
                'Path("/srv/chat-ui/live/pyodide/pyodide-lock.json").is_file() else 1)'])


def link_chunks(ops, source, dest, files):
    """只铺公开的指纹分块，不能覆盖资源；目录必须可由非 root 用户遍历。"""
    for name, digest in files.items():
        if not name.startswith('_app/immutable/'):
            continue
        path = ops['safe_path'](dest / name)
        if path.exists():
            ops['check'](hashlib.sha256(path.read_bytes()).hexdigest() == digest, 'chat_ui_asset_collision')
        else:
            path.parent.mkdir(parents=True, exist_ok=True, mode=0o755)
            for parent in path.relative_to(dest).parents:
                (dest / parent).chmod(0o755)
            os.link(source / name, path)


def verify_entries(ops, directory, files):
    """入口切换前通过现有公开通道读取新 JS 和首屏样式，失败时不换目录。"""
    import urllib.request
    entries = {name for name in files if ops['CHAT_ENTRY'].fullmatch(name.encode())}
    ops['check'](len(entries) == 2, 'chat_ui_entry_inventory_invalid')
    html = (directory / 'index.html').read_bytes()
    ops['check']({match.decode() for match in ops['CHAT_ENTRY'].findall(html)} == entries,
                 'chat_ui_html_entry_mismatch')
    styles = re.findall(rb'(_app/immutable/assets/[A-Za-z0-9._-]+[.]css)', html)
    entries.update(name.decode() for name in styles)
    ops['check'](entries <= files.keys(), 'chat_ui_missing_stylesheet')
    opener = urllib.request.build_opener(ops['NoPublicRedirect']())
    deadline = ops['time'].monotonic() + 35
    for name in sorted(entries):
        raw = ops['public_chat_read'](opener, '/' + name, 2 * 1024 * 1024, deadline)
        ops['check'](hashlib.sha256(raw).hexdigest() == files[name], 'chat_ui_entry_not_served')


def activate(ops, slot, new_files, observed):
    """交换前保留上一版指纹分块；公网入口不匹配时原子换回并复核。"""
    check = ops['check']
    live, candidate = UI / 'live', slot / 'site'
    old = ops['read_json'](UI / 'live-files.json')
    mounted(ops, observed)
    check(ops['safe_path'](live).is_dir() and ops['safe_path'](candidate).is_dir(), 'chat_ui_site_missing')
    # Open WebUI 的 /static 独立挂载，启动时复制；不允许静态热更留下失配的加载器。
    for name in set(old) | set(new_files):
        if name.startswith('static/'):
            check(old.get(name) == new_files.get(name), 'chat_static_startup_copy_requires_backend')
    ops['verify_frontend_public'](old)
    for name, digest in old.items():
        path = ops['safe_path'](live / name)
        check(path.is_relative_to(live) and hashlib.sha256(path.read_bytes()).hexdigest() == digest,
              'chat_ui_previous_changed')
    link_chunks(ops, live, candidate, old)
    link_chunks(ops, candidate, live, new_files)
    verify_entries(ops, candidate, new_files)
    check(ops['target']()['id'] == observed['id'], 'chat_ui_runtime_changed')
    exchange(live, candidate)
    try:
        ops['verify_frontend_public'](new_files)
        mounted(ops, observed)
        exchange(UI / 'live-files.json', slot / 'files.json')
    except Exception:
        exchange(live, candidate)
        ops['verify_frontend_public'](old)
        raise


def deploy_static(ops, revision, digest, rollback=False):
    """复用 Chat 现有锁、健康检查与下载边界；保留本轮独立回退目录。"""
    import fcntl
    check = ops['check']
    check(ops['safe_path'](UI).is_dir() and UI.stat().st_uid == 0 and not UI.stat().st_mode & 0o022,
          'chat_ui_root_not_ready')
    observed = ops['target']()
    with ops['safe_path'](ops['SIGNUP_LOCK']).open('a+b') as lock:
        fcntl.flock(lock, fcntl.LOCK_EX | fcntl.LOCK_NB)
        mounted(ops, observed)
        check(ops['signup_guard_contents']().count(ops['signup_guard_line'](observed['image_id'])) == 1,
              'signup_guard_not_current')
        if rollback:
            # 回退仅允许当前前像对应的目录，不接受外部文件路径或跨版本覆盖。
            check(re.fullmatch(r'release-[a-f0-9]{40}-[0-9]{15,22}', revision), 'chat_ui_invalid_slot')
            slot = ops['safe_path'](UI / revision)
            check(ops['read_json'](slot / 'installed.json') == ops['read_json'](UI / 'live-files.json'),
                  'chat_ui_newer_release_active')
            files = ops['read_json'](slot / 'files.json')
            for name, checksum in files.items():
                path = ops['safe_path'](slot / 'site' / name)
                check(path.is_relative_to(slot / 'site') and hashlib.sha256(path.read_bytes()).hexdigest() == checksum,
                      'chat_ui_recovery_changed')
            activate(ops, slot, files, observed)
            return {'complete': True, 'restored': True, 'restarted': False}
        slot = UI / ('release-' + revision + '-' + str(ops['time'].time_ns()))
        files = prepare(ops, slot, revision, digest)
        (slot / 'installed.json').write_text(json.dumps(files, sort_keys=True))
        activate(ops, slot, files, observed)
    return {'complete': True, 'revision': revision, 'restarted': False, 'rollback': slot.name}


def bootstrap(ops, revision, digest):
    """首次挂载前只准备已发布的同版网页，不碰当前服务。"""
    ops['check'](ops['safe_path'](UI).is_dir() and UI.stat().st_uid == 0 and not UI.stat().st_mode & 0o022
                 and not os.path.lexists(UI / 'live') and not os.path.lexists(UI / 'live-files.json'),
                 'chat_ui_bootstrap_requires_empty_root')
    slot = UI / 'initial'
    files = prepare(ops, slot, revision, digest)
    ops['verify_frontend_public'](files)
    (slot / 'site').rename(UI / 'live')
    (slot / 'files.json').rename(UI / 'live-files.json')


if __name__ == '__main__':
    import runpy
    import sys
    os.umask(0o077)
    ops = runpy.run_path(str(Path(__file__).with_name('chat_ops.py')))
    if len(sys.argv) == 4 and sys.argv[1] == 'bootstrap':
        bootstrap(ops, sys.argv[2], sys.argv[3])
    elif len(sys.argv) == 3 and sys.argv[1] == 'rollback':
        print(json.dumps(deploy_static(ops, sys.argv[2], None, rollback=True)))
    else:
        raise SystemExit('bootstrap <revision> <digest> | rollback <slot>')
