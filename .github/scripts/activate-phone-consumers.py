"""Activate reviewed backward-compatible layers without enabling new signups."""
import copy
import hashlib
from ipaddress import IPv4Address
import json
import os
from pathlib import Path
import re
import stat
import subprocess as sp
import sys
import tempfile
import time

VERSION = 'v0.13.2-pkce.16-phone-candidate'
ROLES = {
    'bridge': ('parallellines-chat', 'chat-oidc', '21b30370f9ed1ded0e269ecd9c49b06455c1863b9ebbb81d635fab5d9b0a2a98', 'abb929ee25cfe639abea7a6fbdddfd6b4d9841c9ca2fbccdcb4a677324611811'),
    'chat': ('pl-official-candidate-20261030', 'openwebui', 'd84c26a37c9d53d3b36e446eae84c66ffe44e485019b55c21346b2757c68633d', '709279f17b8a3ab7db1e7119beecf42b1ab325fbad9efad956ce8db2e608c1f2'),
    'newapi': ('pl-official-candidate-20261030', 'newapi', '8a9bc7b010e81f0a2ffcbfdf1ef82b70c0b48801a68de6f3314fad1e0e65eb31', '804dfe1ca00abf529026557d56a094e19fb0a31a0eeb9418e12db9efcf30dbbb'),
}
DISPATCH = Path('/data/deployment/parallellines-account-projection-v1/dispatch')
PROVISION = DISPATCH.with_name('main-account-provision')
ROOT = Path('/data/deployment/parallellines-phone-auth-448d2a3')


def call(*args, data=None, env=None, timeout=90):
    p = sp.run([str(a) for a in args], env=env, input=data, stdout=sp.PIPE, stderr=sp.PIPE, timeout=timeout)
    if p.returncode:
        missing = sorted(set(re.findall(rb'(?i)required variable ([A-Z][A-Z0-9_]*) is missing', p.stderr)))
        raise RuntimeError('command_failed:' + ':'.join(args[:2]) + (':missing:' + ','.join(x.decode() for x in missing) if missing else ''))
    return p.stdout


def need(condition, code):
    if not condition:
        raise RuntimeError(code)


def current(project, service):
    ids = call('docker', 'ps', '-q', '--filter', 'label=com.docker.compose.project=' + project,
               '--filter', 'label=com.docker.compose.service=' + service).splitlines()
    need(len(ids) == 1, 'target_not_unique:' + service)
    return json.loads(call('docker', 'inspect', ids[0].decode()))[0]


def atomic(path, body, previous=None):
    with tempfile.NamedTemporaryFile(dir=path.parent, delete=False) as tmp:
        tmp.write(body)
        name = Path(tmp.name)
    try:
        if previous is not None:
            os.chown(name, previous.st_uid, previous.st_gid)
            os.chmod(name, stat.S_IMODE(previous.st_mode))
        need(not path.is_symlink(), 'unsafe_destination')
        os.replace(name, path)
    finally:
        name.unlink(missing_ok=True)


def prepare(role):
    project, service, previous, expected = ROLES[role]
    live = current(project, service)
    need(live['Image'] == 'sha256:' + previous, 'live_image_changed:' + role)
    tag = 'parallellines-phone-' + role + ':448d2a3-76b4c73-' + previous[:12]
    if role == 'newapi':
        canonical = 'parallellines-newapi:' + VERSION
        call('docker', 'image', 'tag', tag, canonical)
        tag = canonical
    need(call('docker', 'image', 'inspect', '--format', '{{.Id}}', tag).decode().strip() == 'sha256:' + expected,
         'staged_image_changed:' + role)
    labels = live['Config']['Labels']
    files = labels['com.docker.compose.project.config_files'].split(',')
    directory = labels['com.docker.compose.project.working_dir']
    need(directory in ('/opt/pl-official-candidate-20261030', '/data/deployment/parallellines-identity') and all(
        f.startswith(('/data/deployment/', '/opt/pl-official-candidate-20261030/')) and Path(f).is_file() for f in files),
        'unrecognized_compose_layout:' + role)
    command = ['docker', 'compose', '--project-name', project, '--project-directory', directory]
    for f in labels.get('com.docker.compose.project.environment_file', '').split(','):
        if f:
            need(f.startswith(('/data/deployment/', '/opt/pl-official-candidate-20261030/')) and Path(f).is_file(), 'unknown_env_file')
            command.extend(('--env-file', f))
    for f in files:
        command.extend(('-f', f))
    env = os.environ.copy()
    live_env = dict(pair.split('=', 1) for pair in live['Config']['Env'] if '=' in pair)
    scope_env = dict(live_env)
    if role != 'bridge':
        chat = live if role == 'chat' else current(project, 'openwebui')
        env['CHAT_TRAFFIC_IMAGE'] = chat['Config']['Image']
        gateway = live if role == 'newapi' else current(project, 'newapi')
        upstream = dict(pair.split('=', 1) for pair in gateway['Config']['Env'] if '=' in pair)
        for k, v in upstream.items():
            if k.startswith(('FLUX_', 'TAVERN_RELEASE_', 'WORKSPACE_AI_')) or k == 'UMAMI_WEBSITE_ID':
                scope_env[k] = v
        ip = IPv4Address(gateway['NetworkSettings']['Networks']['parallellines-workspace-ai']['IPAddress'])
        need(ip.is_private, 'unexpected_workspace_network')
        env['WORKSPACE_AI_NEW_API_IP'] = str(ip)
    for f in files:
        for key, var in re.findall(r'^\s+([A-Z][A-Z0-9_]*):\s*["\']?\$\{([A-Z][A-Z0-9_]*)(?=[}:?-])', Path(f).read_text(), re.MULTILINE):
            if key in scope_env:
                if var in env and var != key:
                    need(env[var] == scope_env[key], 'conflicting_interpolation:' + role)
                env[var] = scope_env[key]
    before = json.loads(call(*command, 'config', '--format', 'json', env=env))
    configured = before['services'][service]
    need(all(str(v) == live_env.get(k) for k, v in configured.get('environment', {}).items()),
         'existing_runtime_environment_drift:' + role)
    need(configured['image'] == live['Config']['Image'], 'compose_base_not_current:' + role)
    need(live['State']['Running'] is True, 'target_not_running:' + role)
    changes = {'image': tag}
    if role == 'newapi':
        changes['environment'] = {'VERSION': VERSION}
    override = ROOT / (role + '.json')
    payload = json.dumps({'services': {service: changes}}, indent=2).encode()
    need(not override.exists() or override.read_bytes() == payload, 'override_changed:' + role)
    atomic(override, payload)
    next_command = command + ['-f', str(override)]
    anticipated = copy.deepcopy(before)
    anticipated['services'][service]['image'] = tag
    if role == 'newapi':
        anticipated['services'][service].setdefault('environment', {})['VERSION'] = VERSION
    observed = json.loads(call(*next_command, 'config', '--format', 'json', env=env))
    need(anticipated == observed, 'release_would_change_unrelated_compose:' + role)
    return project, service, live, expected, command, next_command, env


def ready(role, project, service, image):
    live = current(project, service)
    if live['Image'] != 'sha256:' + image or live['State'].get('Health', {}).get('Status', 'healthy') != 'healthy':
        return False
    if role == 'newapi':
        status = json.loads(call('curl', '-fsS', '--max-time', '8',
            'https://api.pingxingxian.space/api/status', timeout=10))
        if status['data']['version'] != VERSION:
            return False
        response = call('curl', '-sS', '--max-time', '8', '-w', '\n%{http_code}', '-H',
            'Content-Type: application/json', '-H', 'Origin: https://tavern.pingxingxian.space',
            '--data', '{}', 'https://matrix.pingxingxian.space/_synapse/client/tavern-flux/v1/renew', timeout=10)
        body, _, code = response.rpartition(b'\n')
        return code == b'401' and json.loads(body)['errcode'] == 'M_MISSING_TOKEN'
    if role == 'chat':
        return chat_ready()
    # Use the issuer actually configured by Open WebUI, not the Chat SPA fallback.
    issuer = 'https://pingxingxian.space/auth/oidc'
    discovery = json.loads(call('curl', '-fsS', '--max-time', '8',
                                issuer + '/.well-known/openid-configuration', timeout=10))
    return discovery.get('issuer') == issuer and discovery.get('jwks_uri', '').startswith(issuer + '/')


def chat_ready():
    for url in ('http://127.0.0.1:18080/health', 'https://chat.pingxingxian.space/health'):
        result = json.loads(call('curl', '-fsS', '--max-time', '8', url, timeout=10))
        if result.get('status') is not True:
            return False
    return True


def await_ready(role, project, service, image, *, restoring=False):
    # Open WebUI needs time to initialise after recreating the real data volume.
    limit = time.monotonic() + (295 if role == 'chat' else 90)
    last = 'initializing'
    while time.monotonic() < limit:
        try:
            if restoring:
                live = current(project, service)
                target = live['Image'] == 'sha256:' + image
                healthy = live['State'].get('Health', {}).get('Status', 'healthy') == 'healthy'
                if target and healthy and (role != 'chat' or chat_ready()):
                    return
            elif ready(role, project, service, image):
                return
            last = current(project, service)['State'].get('Health', {}).get('Status', 'not-ready')
        except (RuntimeError, ValueError, KeyError, OSError, sp.TimeoutExpired) as error:
            last = type(error).__name__
        time.sleep(4)
    prefix = 'rollback_health_check_failed:' if restoring else 'live_health_check_failed:'
    raise RuntimeError(prefix + role + ':' + last)


def up(command, service, env):
    call(*command, 'up', '-d', '--no-deps', '--no-build', '--pull', 'never', '--force-recreate', service, env=env, timeout=120)


def depart(role, target):
    project, service, live, expected, old, new, env = target
    need(current(project, service)['Id'] == live['Id'], 'running_service_changed:' + role)
    up(new, service, env)
    await_ready(role, project, service, expected)
    print('phone compatible component live: ' + role, flush=True)


def projection_plan():
    need(all(p.is_file() and not p.is_symlink() for p in (DISPATCH, PROVISION)), 'projection_file_layout_changed')
    old = DISPATCH.read_bytes()
    text = old.decode()
    prior = 'v0.13.2-pkce.16-loginfix.6'
    hits = [line for line in text.splitlines() if prior in line and 'v0.13.2-pkce.16-loginfix.3' in line]
    need(len(hits) == 1 and VERSION not in text, 'projection_allowlist_changed')
    line = hits[0]
    match = re.search(r"(['\"])(parallellines-newapi:)?" + re.escape(prior) + r'\1', line)
    need(match is not None and line[match.end():].lstrip().startswith((',', ']', '}', ')')), 'projection_allowlist_format_changed')
    quote, prefix = match.groups()
    patched = text.replace(line, line[:match.end()] + ', ' + quote + (prefix or '') + VERSION + quote + line[match.end():], 1).encode()
    if b'python' in old.splitlines()[0]:
        compile(patched, 'projection-dispatch', 'exec')
    else:
        call('bash', '-n', data=patched)
    binary = call('docker', 'run', '--rm', '--network=none', '--entrypoint', 'cat',
                  'parallellines-newapi:' + VERSION, '/usr/local/bin/main-account-provision')
    need(hashlib.sha256(binary).hexdigest() == 'ed8f23feb31f26b45d4465c4c9774484ace85e00d6a05922d9f1d43b596bb8ef',
         'projection_candidate_mismatch')
    return [(PROVISION, PROVISION.stat(), PROVISION.read_bytes(), binary),
            (DISPATCH, DISPATCH.stat(), old, patched)]


def main():
    need(sys.argv[1:] in (['--check'], ['--activate']), 'activation_not_armed')
    need(not any(p.is_symlink() for p in (ROOT, *ROOT.parents)), 'unsafe_release_path')
    ROOT.mkdir(mode=0o700, exist_ok=True)
    prepared = {}
    for role in ROLES:
        prepared[role] = prepare(role)
        print('validated staged Compose change: ' + role, flush=True)
    files = projection_plan()
    if sys.argv[1:] == ['--check']:
        print('preflight only; nothing restarted')
        return
    changes = []
    touched = []
    try:
        for file, info, old, new in files:
            need(file.stat().st_ino == info.st_ino and file.read_bytes() == old, 'projection_concurrent_change')
            atomic(file, new, info)
            touched.append((file, info, old, new))
        for role in ('bridge', 'chat', 'newapi'):
            changes.append(role)
            depart(role, prepared[role])
    except BaseException:
        errors = []
        for role in reversed(changes):
            project, service, live, _, old, _, env = prepared[role]
            try:
                up(old, service, env)
                await_ready(role, project, service, live['Image'].split(':', 1)[1], restoring=True)
                print('restored healthy component: ' + role, flush=True)
            except Exception:
                errors.append(role)
        for file, info, previous, replaced in reversed(touched):
            if file.read_bytes() == replaced:
                atomic(file, previous, info)
            else:
                errors.append(file.name)
        need(not errors, 'rollback_requires_attention:' + ','.join(errors))
        raise
    print('phone-compatible services and account worker active; signup switches unchanged')


if __name__ == '__main__':
    main()
