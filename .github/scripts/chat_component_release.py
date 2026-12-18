"""Compose image-only switch for Chat. Assembled by chat-ops with the fixed Chat helpers."""
import json
import os
import re
import stat
import tempfile
from pathlib import Path


def replace_overlay(ops, path, before, after):
    """仅原子替换本轮读取的镜像层；权限、所有者和其他 Compose 层不变。"""
    info = path.stat()
    ops['check'](stat.S_ISREG(info.st_mode) and not info.st_mode & 0o022, 'unsafe_chat_overlay')
    fd, name = tempfile.mkstemp(dir=path.parent, prefix='.chat-ci-')
    try:
        with os.fdopen(fd, 'wb') as stream:
            os.fchown(stream.fileno(), info.st_uid, info.st_gid)
            os.fchmod(stream.fileno(), stat.S_IMODE(info.st_mode))
            stream.write(after)
            stream.flush()
            os.fsync(stream.fileno())
        ops['check'](path.read_bytes() == before, 'chat_overlay_drift')
        os.replace(name, path)
    finally:
        Path(name).unlink(missing_ok=True)


def deploy_backend(ops, revision, digest):
    """只接收固定 Chat 仓库构建的镜像，不随代码发布执行模型授权或数据维护。"""
    import fcntl
    check, run = ops['check'], ops['run']
    check(re.fullmatch('[a-f0-9]{40}', revision) and re.fullmatch('sha256:[a-f0-9]{64}', digest),
          'invalid_chat_image_identity')
    image = 'ghcr.io/ixiaoyy/parallellines-chat@' + digest
    observed = ops['target']()
    ops['mounted'](ops, observed)
    run(['docker', 'pull', '--platform', 'linux/amd64', image], timeout=480)
    fmt = '[{{json .Id}},{{json (index .Config.Labels "org.opencontainers.image.revision")}}]'
    candidate, label = json.loads(run(['docker', 'image', 'inspect', '-f', fmt, image]))
    check(label == revision and re.fullmatch('sha256:[0-9a-f]{64}', candidate), 'chat_image_revision_changed')
    old = observed['image_id']
    service = ops['SERVICE']
    compose = ops['frontend_compose_command'](observed['working_dir'], observed['env_files'], observed['config_files'])

    traffic_image = ops['frontend_traffic_input'](observed)

    def command(*args):
        """沿用运行实例的完整文件链，不向日志输出配置。"""
        return run(compose + list(args), timeout=150, cwd=observed['working_dir'],
                   env={**os.environ, 'CHAT_TRAFFIC_IMAGE': traffic_image})

    with ops['safe_path'](ops['SIGNUP_LOCK']).open('a+b') as lock:
        fcntl.flock(lock, fcntl.LOCK_EX | fcntl.LOCK_NB)
        guard = ops['signup_guard_contents']()
        prior = ops['signup_guard_line'](old)
        check(guard.count(prior) == 1 and ops['target']() == observed, 'chat_before_changed')
        check(run(['docker', 'image', 'inspect', '-f', '{{.Id}}', observed['image']]) == old,
              'chat_recovery_image_missing')
        active_files = ops['read_json'](ops['UI'] / 'live-files.json')
        ops['verify_frontend_public'](active_files)
        if candidate == old:
            return {'unchanged': True, 'restarted': False}
        # 只改已经控制当前镜像的 JSON 覆盖文件，保留挂载和环境变量。
        for filename in reversed(observed['config_files']):
            path = ops['safe_path'](filename)
            before = path.read_bytes()
            if not before.lstrip().startswith(b'{'):
                continue
            document = json.loads(before)
            if document.get('services', {}).get(service, {}).get('image') == observed['image']:
                break
        else:
            raise ops['OperationError']('chat_image_overlay_missing')
        document['services'][service]['image'] = image
        after = (json.dumps(document, indent=2, ensure_ascii=False) + '\n').encode()
        new_guard = guard.replace(prior, ops['signup_guard_line'](candidate))
        compile(new_guard, str(ops['SIGNUP_DISPATCH']), 'exec')
        expected = json.loads(command('config', '--format', 'json'))
        check(expected['services'][service]['image'] == observed['image'], 'chat_compose_preimage_changed')
        expected['services'][service]['image'] = image
        receipt = ops['FRONTEND_ROOT'] / ('backend-' + revision + '-' + str(ops['time'].time_ns()))
        ops['safe_path'](receipt).mkdir(mode=0o700)
        (receipt / 'overlay.before').write_bytes(before)
        (receipt / 'dispatch.before').write_bytes(guard)
        up = ['up', '-d', '--no-deps', '--no-build', '--pull', 'never', service]
        replace_overlay(ops, path, before, after)
        started = False
        try:
            check(json.loads(command('config', '--format', 'json')) == expected, 'non_image_compose_change')
            started = True
            command(*up)
            ops['wait_responses_ready'](candidate)
            ops['mounted'](ops, ops['target']())
            ops['verify_frontend_public'](active_files)
            ops['replace_signup_guard'](guard, new_guard)
            (receipt / 'active.json').write_text(json.dumps({'revision': revision, 'image': image, 'before': old}))
        except Exception:
            replace_overlay(ops, path, after, before)
            if started:
                command(*up)
                if ops['signup_guard_contents']() == new_guard:
                    ops['replace_signup_guard'](new_guard, guard)
                ops['wait_responses_ready'](old)
                ops['verify_frontend_public'](active_files)
            raise
    return {'image': image, 'restarted': True, 'receipt': receipt.name}


def component_entry(ops, revision, backend, frontend):
    """同一提交按实际产物分别发布，后端失败不切前端，前端失败保留成功后端回执。"""
    os.umask(0o077)
    ops['check'](backend != '-' or frontend != '-', 'no_chat_components')
    if backend != '-':
        print(json.dumps({'backend': deploy_backend(ops, revision, backend)}), flush=True)
    if frontend != '-':
        print(json.dumps({'frontend': ops['deploy_static'](ops, revision, frontend)}), flush=True)
