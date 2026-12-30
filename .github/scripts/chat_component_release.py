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

    def command(*args):
        """沿用运行实例的完整文件链，不向日志输出配置。"""
        return run(compose + list(args), timeout=150, cwd=observed['working_dir'])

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
        # 发布中断可能早于 active.json；预先绑定本次目标、旧镜像和唯一可更改的覆盖文件。
        (receipt / 'plan.json').write_text(json.dumps({
            'revision': revision, 'overlay': str(path), 'before': old, 'candidate': candidate, 'image': image,
            'container': observed['id'], 'files': observed['config_files'],
            'config_hash': command('config', '--hash', service).split()[-1],
        }))
        print(json.dumps({'chat_backend_slot': receipt.name}), flush=True)
        up = ['up', '-d', '--no-deps', '--no-build', '--pull', 'never', service]
        replace_overlay(ops, path, before, after)
        started = False
        try:
            check(json.loads(command('config', '--format', 'json')) == expected, 'non_image_compose_change')
            started = True
            command(*up)
            ops['wait_responses_ready'](candidate)
            running = ops['target']()
            ops['mounted'](ops, running)
            ops['verify_frontend_public'](active_files)
            ops['replace_signup_guard'](guard, new_guard)
            (receipt / 'active.json').write_text(json.dumps({
                'revision': revision, 'image': image, 'before': old, 'container': running['id'],
            }))
        except Exception as error:
            if isinstance(error, ops['OperationError']) and str(error) == 'chat_switch_unconfirmed':
                raise
            replace_overlay(ops, path, after, before)
            if started:
                command(*up)
                if ops['signup_guard_contents']() == new_guard:
                    ops['replace_signup_guard'](new_guard, guard)
                ops['wait_responses_ready'](old)
                ops['verify_frontend_public'](active_files)
            (receipt / 'restored').touch(exist_ok=False)
            raise
    return {'image': image, 'restarted': True, 'receipt': receipt.name}


def restore_backend(ops, slot):
    """只恢复当前 Chat 镜像和相应投影约束，保留新写入的会话、资料、授权及网站版本。"""
    import fcntl

    check, run = ops['check'], ops['run']
    match = re.fullmatch(r'backend-([a-f0-9]{40})-[0-9]{15,22}', slot)
    check(match, 'invalid_chat_slot')
    receipt = ops['safe_path'](ops['FRONTEND_ROOT'] / slot)
    check(receipt.stat().st_uid == 0 and not receipt.stat().st_mode & 0o077, 'invalid_chat_receipt')
    with ops['safe_path'](ops['SIGNUP_LOCK']).open('a+b') as lock:
        fcntl.flock(lock, fcntl.LOCK_EX | fcntl.LOCK_NB)
        metadata = receipt / 'plan.json'
        plan = ops['read_json'](metadata if metadata.exists() else receipt / 'active.json')
        check(plan['revision'] == match[1] and not (receipt / 'restored').exists(), 'chat_wrong_release')
        check(re.fullmatch(r'ghcr.io/ixiaoyy/parallellines-chat@sha256:[a-f0-9]{64}', plan['image']),
              'chat_unknown_image')
        observed = ops['target'](require_ready=False)
        service = ops['SERVICE']
        fmt = ['docker', 'image', 'inspect', '-f', '{{.Id}}']
        candidate = run([*fmt, plan['image']])
        label = run(['docker', 'image', 'inspect', '-f',
                     '{{index .Config.Labels "org.opencontainers.image.revision"}}', plan['image']])
        check(label == match[1], 'chat_restore_revision_changed')
        before = ops['safe_path'](receipt / 'overlay.before').read_bytes()
        document = json.loads(before)
        old_ref = document['services'][service]['image']
        old = run([*fmt, old_ref])
        check(old == plan['before'] and old != candidate and candidate == plan.get('candidate', candidate),
              'chat_recovery_image_changed')
        document['services'][service]['image'] = plan['image']
        after = (json.dumps(document, indent=2, ensure_ascii=False) + '\n').encode()
        matches = [ops['safe_path'](f) for f in observed['config_files']
                   if ops['safe_path'](f).read_bytes() in (before, after)]
        check(len(matches) == 1, 'chat_recovery_config_changed')
        path = matches[0]
        if metadata.exists():
            check(str(path) == plan['overlay'] and observed['config_files'] == plan['files'],
                  'chat_compose_chain_changed')
        # 历史回执只能恢复仍在用的精确版本；中断时也允许确认尚未换下的同一旧实例。
        active_path = receipt / 'active.json'
        installed = ops['read_json'](active_path) if active_path.exists() else None
        if installed:
            check(installed['revision'] == plan['revision'] and installed['image'] == plan['image']
                  and installed['before'] == old, 'chat_active_receipt_changed')
        reverting = receipt / 'reverting'
        same_candidate = (observed['image_id'] == candidate and observed['image'] == plan['image']
                          and (not installed or installed.get('container', observed['id']) == observed['id']))
        same_before = observed['id'] == plan.get('container') and not installed
        check(same_candidate or (observed['image_id'] == old and observed['image'] == old_ref
                                  and (same_before or reverting.exists())), 'chat_newer_release_active')
        guard = ops['signup_guard_contents']()
        prior, active = ops['signup_guard_line'](old), ops['signup_guard_line'](candidate)
        check(guard.count(active) + guard.count(prior) == 1, 'chat_recovery_guard_changed')
        restored = guard.replace(active, prior)
        compile(restored, str(ops['SIGNUP_DISPATCH']), 'exec')
        compose = ops['frontend_compose_command'](observed['working_dir'], observed['env_files'], observed['config_files'])
        args = [*compose, 'up', '-d', '--no-deps', '--no-build', '--pull', 'never', service]
        cwd = observed['working_dir']
        starting = path.read_bytes()
        check(starting in (before, after), 'chat_overlay_drift')
        reverting.touch(exist_ok=True)
        if starting == after:
            replace_overlay(ops, path, after, before)
        try:
            config = json.loads(run([*compose, 'config', '--format', 'json'], cwd=cwd))
            check(config['services'][service]['image'] == old_ref, 'chat_recovery_config_changed')
            if metadata.exists():
                check(run([*compose, 'config', '--hash', service], cwd=cwd).split()[-1] == plan['config_hash'],
                      'chat_previous_recipe_changed')
            run(args, timeout=150, cwd=cwd)
            ops['wait_responses_ready'](old)
            ops['mounted'](ops, ops['target']())
            ops['verify_frontend_public'](ops['read_json'](ops['UI'] / 'live-files.json'))
            if guard != restored:
                ops['replace_signup_guard'](guard, restored)
        except Exception as error:
            if isinstance(error, ops['OperationError']) and str(error) == 'chat_switch_unconfirmed':
                raise
            if starting == after and same_candidate:
                replace_overlay(ops, path, before, after)
                run(args, timeout=150, cwd=cwd)
                # 重新激活候选后绑定新实例，仅还原本次改动的投影行，不覆盖其他账号变更。
                if restored != guard and ops['signup_guard_contents']() == restored:
                    ops['replace_signup_guard'](restored, guard)
                ops['wait_responses_ready'](candidate)
                if installed:
                    installed['container'] = ops['target']()['id']
                    active_path.write_text(json.dumps(installed))
            raise
        (receipt / 'restored').touch(exist_ok=False)
    return {'restored': slot, 'image': old}


def component_entry(ops, revision, backend, frontend):
    """同一提交按实际产物分别发布，后端失败不切前端，前端失败保留成功后端回执。"""
    os.umask(0o077)
    ops['check'](backend != '-' or frontend != '-', 'no_chat_components')
    if backend != '-':
        print(json.dumps({'backend': deploy_backend(ops, revision, backend)}), flush=True)
    if frontend != '-':
        print(json.dumps({'frontend': ops['deploy_static'](ops, revision, frontend)}), flush=True)
