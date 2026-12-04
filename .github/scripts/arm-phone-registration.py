"""Enable phone registration for the next normal deployment after consumers are ready."""
import json
import os
from pathlib import Path
import re
import stat
import subprocess as sp
import tempfile

STATUS = 'https://api.pingxingxian.space/api/status'
VERSION = 'v0.13.2-pkce.16-phone-candidate'
IMAGES = {
    'pl-official-candidate-20261030-newapi-1': '804dfe1ca00abf529026557d56a094e19fb0a31a0eeb9418e12db9efcf30dbbb',
    'pl-official-candidate-20261030-openwebui-1': '709279f17b8a3ab7db1e7119beecf42b1ab325fbad9efad956ce8db2e608c1f2',
}


def require(flag, error):
    if not flag:
        raise RuntimeError(error)


def cached(*args):
    return sp.run(args, stdout=sp.PIPE, stderr=sp.DEVNULL, check=True, timeout=35).stdout


def main():
    for name, image in IMAGES.items():
        runtime = cached('docker', 'inspect', '--format', '{{.Image}} {{.State.Running}}', name).decode().strip()
        require(runtime == 'sha256:' + image + ' true', 'consumer_not_ready:' + name)
    bridge = cached('docker', 'ps', '-q', '--filter', 'label=com.docker.compose.project=parallellines-chat',
                    '--filter', 'label=com.docker.compose.service=chat-oidc').decode().splitlines()
    require(len(bridge) == 1, 'bridge_not_unique')
    require(cached('docker', 'inspect', '--format', '{{.Image}}', bridge[0]).decode().strip()
            == 'sha256:abb929ee25cfe639abea7a6fbdddfd6b4d9841c9ca2fbccdcb4a677324611811', 'bridge_not_ready')
    observed = json.loads(cached('curl', '-fsS', '--max-time', '12', STATUS))
    require(observed['data']['version'] == VERSION, 'gateway_public_version_not_ready')
    path = Path('/opt/parallellines/apps/api/.env')
    require(not any(p.is_symlink() for p in (path, *path.parents)), 'unexpected_configuration_location')
    stat_before = path.stat()
    raw = path.read_bytes()
    updated = raw.decode('utf-8')
    keys = ('PNVS_ACCESS_KEY_ID', 'PNVS_ACCESS_KEY_SECRET', 'PNVS_SIGN_NAME', 'PNVS_TEMPLATE_CODE',
            'PNVS_RESET_TEMPLATE_CODE', 'PHONE_SIGNUP_DIGEST_KEY')
    for key in keys:
        vals = re.findall(r'(?m)^' + key + r'\s*=([^\r\n]*)', updated)
        require(len(vals) == 1 and bool(vals[0].strip().strip('"\'')), 'phone_configuration_incomplete:' + key)
    # The scheduler has already been verified; check the API-side feature gate
    # and the existing registration setting before exposing the new form.
    no_pii = '''import asyncio, json
from app.core.config import get_settings
from app.db.session import AsyncSessionLocal
from app.services.admin import SiteSettingService
async def check():
    settings = get_settings()
    async with AsyncSessionLocal() as session:
        print(json.dumps([settings.account_projection_enabled, await SiteSettingService(session, settings).registration_enabled()]))
asyncio.run(check())
'''
    ready = json.loads(cached('docker', 'exec', 'parallellines-api-1', 'python', '-B', '-c', no_pii).splitlines()[-1])
    require(ready == [True, True], 'existing_registration_or_projection_is_disabled')
    for key in ('PHONE_SIGNUP_ENABLED', 'PHONE_RESET_ENABLED'):
        pattern = r'(?m)^' + key + r'[ \t]*=[^\r\n]*'
        count = len(re.findall(pattern, updated))
        require(count <= 1, 'duplicate_phone_flag:' + key)
        if count == 1:
            updated = re.sub(pattern, key + '=true', updated, count=1)
        else:
            updated = updated.rstrip('\n') + '\n' + key + '=true\n'
    if updated.encode() != raw:
        with tempfile.NamedTemporaryFile(dir=path.parent, delete=False) as out:
            temporary = Path(out.name)
            out.write(updated.encode())
            out.flush()
            os.fsync(out.fileno())
        try:
            os.chown(temporary, stat_before.st_uid, stat_before.st_gid)
            os.chmod(temporary, stat.S_IMODE(stat_before.st_mode))
            require(path.stat().st_ino == stat_before.st_ino and path.read_bytes() == raw, 'configuration_changed')
            os.replace(temporary, path)
        finally:
            temporary.unlink(missing_ok=True)
    print('registration and SMS reset enabled in next normal deployment; no service restarted')


if __name__ == '__main__':
    main()
