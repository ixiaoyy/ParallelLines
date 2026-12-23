"""使用现有网关发布锁、签收记录与镜像切换器，发布参数来自构建回执。"""
import importlib.util
import json
import os
from pathlib import Path
import re
import time
import urllib.request


def activate_image_only(incoming, receipt, model):
    """只切换 New API 镜像及既有开户保护中的镜像约束，不改渠道、路由或数据库。"""
    global DEST
    os.umask(0o077)
    os.chdir(ROOT)
    require(re.fullmatch(r'[a-z0-9][a-z0-9.-]{0,79}', receipt['version']), 'invalid_release_version')
    require(re.fullmatch(r'[a-z0-9][a-z0-9.-]{0,79}', model), 'invalid_model_id')
    for key in ('image', 'manifest'):
        require(re.fullmatch('sha256:[0-9a-f]{64}', receipt[key]), 'invalid_image_identity')
    for key in ('archive_sha256', 'binary_sha256', 'source_sha256'):
        require(re.fullmatch('[0-9a-f]{64}', receipt[key]), 'invalid_build_digest')
    require(re.fullmatch('[0-9a-f]{40}', receipt['revision']), 'invalid_source_revision')
    require(incoming.parent == Path('/tmp') and re.fullmatch(r'pl-life-[0-9]+-[0-9]+[.]tar', incoming.name)
            and incoming.is_file() and not incoming.is_symlink() and digest(incoming) == receipt['archive_sha256'],
            'invalid_transport')
    ref = 'ghcr.io/ixiaoyy/parallellines-new-api@' + receipt['manifest']
    with locks():
        files = docker('inspect', '--format', '{{index .Config.Labels "com.docker.compose.project.config_files"}}', NAME).split(',')
        overlay = Path(files[-1])
        previous = overlay.parent
        require(overlay.name == 'image.yaml' and previous.parent == Path('/data/deployment')
                and previous.resolve() == previous, 'unknown_active_release')
        record = json.loads((previous / 'active.json').read_bytes())
        old_plan = json.loads((previous / 'plan.json').read_bytes())
        old = old_plan['target']
        require(old_plan['scope'] == SCOPE and record['files'] == files and record['target'] == old['image']
                and DOCKER_IMAGE() == old['image'] and digest(DISPATCH) == record['dispatch']
                and digest(LISTENER) == record['listener'], 'active_receipt_drift')
        require(docker('image', 'inspect', '-f', '{{.Id}}', old['image']) == old['image']
                and status_probe(False) == 200, 'rollback_or_health_unavailable')
        require(OPS.resolve() == OPS and OPS.stat().st_uid == 0 and not OPS.stat().st_mode & 0o022, 'operator_unknown')
        ops = runpy.run_path(str(OPS), run_name='life_image_context')
        spec = importlib.util.spec_from_file_location('life_image_release', PRIOR / 'release-image.py')
        require(digest(PRIOR / 'plan-release.py') == '0df0ec9c660b65ad0d1aa73820284a0e39ebd3deefee03b760f28474a96345f2'
                and digest(PRIOR / 'release-image.py') == '3a938b0e97e15412d9acf7074bd970b6c6136aac27eef2f2c3168ec917278abd',
                'operator_changed')
        tool = importlib.util.module_from_spec(spec)
        spec.loader.exec_module(tool)
        DEST = Path('/data/deployment') / ('newapi-image-' + receipt['version'] + '-' + incoming.stem.removeprefix('pl-life-'))
        DEST.mkdir(mode=0o700)
        candidate = DEST / 'image.yaml'
        put(candidate, tool.overlay(ref))
        composed = files + [str(candidate)]

        class ExistingHost(tool.Host):
            def compose(self, chain, *args):
                require(chain in (':'.join(files), ':'.join(composed)), 'unexpected_compose_chain')
                return ops['context'](chain.split(':'), False, *args, t=130 if args[0] == 'up' else 35).decode().strip()

        host = ExistingHost()
        run('docker', 'load', '-i', str(incoming), timeout=165)
        image = host.inspect(ref)
        # Docker 的容器镜像存储可返回 OCI 清单 ID 或配置 ID；二者均已记录在制品回执。
        require(image in (receipt['image'], receipt['manifest']), 'loaded_image_mismatch')
        require(run('docker', 'run', '--rm', '--network', 'none', '--entrypoint', '/new-api', '-e', 'VERSION=',
                    ref, '--version', timeout=35) == receipt['version'], 'compiled_version_mismatch')
        target = dict(image=image, binary_sha256=receipt['binary_sha256'], revision=receipt['revision'],
                      version=receipt['version'], runtime_version=old['runtime_version'],
                      compose_hash=tool.config_hash(host.compose(':'.join(composed), 'config', '--hash', 'newapi')))
        plan = dict(schema=1, scope=SCOPE, before=old, target=target)
        before = DISPATCH.read_bytes()
        anchor = ('expected=' + repr(old['image'])).encode()
        require(before.count(anchor) == 1, 'projection_guard_drift')
        after = before.replace(anchor, ('expected=' + repr(image)).encode(), 1)
        compile(after, str(DISPATCH), 'exec')
        result = tool.guarded_release(plan, ':'.join(files), candidate, ref, False, host)
        require(result['decision'] == 'ready_image_only', 'image_not_ready')
        snapshot()
        put(DEST / 'plan.json', json.dumps(plan, sort_keys=True).encode())
        put(DEST / 'dispatch.before', before)
        put(DEST / 'dispatch.after', after)
        put(DEST / 'build.json', json.dumps(receipt, sort_keys=True).encode())
        with tool.release_lock():
            try:
                tool.guarded_release(plan, ':'.join(files), candidate, ref, True, host)
                replace_guard(before, after)
                for _ in range(8):
                    with urllib.request.urlopen('http://127.0.0.1:13000/api/pricing', timeout=5) as response:
                        rows = json.loads(response.read(4 * 1024 * 1024))['data']
                    if any(x['model_name'] == model and x.get('standard_pricing_state') == 'enabled' for x in rows):
                        break
                    time.sleep(2)
                else:
                    raise RuntimeError('target_model_pricing_unavailable')
                require(status_probe(False) == 200 and digest(LISTENER) == record['listener'], 'private_route_changed')
            except Exception:
                require(DOCKER_IMAGE() in (image, old['image']), 'rollback_image_drift')
                if DOCKER_IMAGE() == image:
                    host.compose(':'.join(files), 'up', '-d', '--no-deps', '--no-build', '--pull', 'never', 'newapi')
                if DISPATCH.read_bytes() == after:
                    replace_guard(after, before)
                host.wait_healthy(dict(schema=1, scope=SCOPE, before=target, target=old))
                raise
        put(DEST / 'active.json', json.dumps(dict(target=image, files=composed, dispatch=digest(DISPATCH),
                                                 listener=digest(LISTENER)), sort_keys=True).encode())
        print(json.dumps(dict(active=True, version=receipt['version'], model=model, paid_requests=0)), flush=True)
