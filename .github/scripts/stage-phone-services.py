"""Stage reviewed service image layers; never restart services or change settings."""
import gzip
import hashlib
import json
from pathlib import Path
import re
import shutil
import subprocess
import tempfile

REV = '76b4c73fd8154e1ef203dea59558819fea049d50'
CHAT = 'https://raw.githubusercontent.com/ixiaoyy/parallellines-chat/' + REV + '/'
NEW = 'https://github.com/ixiaoyy/parallellines-new-api/releases/download/phone-auth-448d2a3/'
FILES = {
    'new-api': ('new-api-phone-candidate-linux-amd64.gz', '92dd14c6e64bca313eb093041a590eb38ae6c807b4c9d369d48adbebac81f4f8', 'ae4683f863dce290c07fa1a14556ae8ab7a657d8b7baf2e0983af3f00cddce1d'),
    'main-account-provision': ('main-account-provision-phone-candidate-linux-amd64.gz', '91b529502fc27dbd9a0369da5a159086c4247ba7a6edbd1b80cfe9a1aa83ac6f', 'ed8f23feb31f26b45d4465c4c9774484ace85e00d6a05922d9f1d43b596bb8ef'),
}
TARGETS = {
    'bridge': ('parallellines-chat', 'chat-oidc'),
    'chat': ('pl-official-candidate-20261030', 'openwebui'),
    'newapi': ('pl-official-candidate-20261030', 'newapi'),
}


def read(*args, timeout=65):
    return subprocess.run(args, stdin=subprocess.DEVNULL, stdout=subprocess.PIPE,
                          stderr=subprocess.DEVNULL, check=True, text=True, timeout=timeout).stdout.strip()


def sha(path):
    with path.open('rb') as stream:
        return hashlib.file_digest(stream, 'sha256').hexdigest()


def fetch(url, path):
    read('curl', '--fail', '--silent', '--location', '--proto', '=https', '--proto-redir', '=https',
         '--max-time', '90', '--output', str(path), url, timeout=100)


def base(role):
    project, service = TARGETS[role]
    ids = read('docker', 'ps', '-q', '--filter', 'label=com.docker.compose.project=' + project,
               '--filter', 'label=com.docker.compose.service=' + service).splitlines()
    if len(ids) != 1:
        raise RuntimeError(role + '_container_not_unique')
    cid = ids[0]
    image = read('docker', 'inspect', '--format', '{{.Image}}', cid)
    if not re.fullmatch(r'sha256:[0-9a-f]{64}', image):
        raise RuntimeError(role + '_base_image_invalid')
    return cid, image


def main():
    all_bases = {role: base(role) for role in TARGETS}
    if read('docker', 'exec', all_bases['newapi'][0], 'sha256sum', '/new-api').split()[0] != '2c38a628069357d41abdf69890720ce1d35c2eae7d5cede3fd987e57b0391e3d':
        raise RuntimeError('newapi_base_not_verified_renewal_6')
    stages = {}
    with tempfile.TemporaryDirectory(prefix='pl-phone-stage-') as root:
        for role, (cid, image) in all_bases.items():
            context = Path(root) / role
            context.mkdir()
            if role == 'bridge':
                files = ('identity-provider.mjs', 'main-bridge.mjs', 'main-profile.mjs')
                for name in files:
                    fetch(CHAT + 'identity-bridge/' + name, context / name)
                layer = 'COPY --chown=node:node ' + ' '.join(files) + ' /app/\n'
                layer += 'RUN ' + ' && '.join('node --check /app/' + name for name in files) + '\n'
            elif role == 'chat':
                name = 'main_profile_sync.py'
                fetch(CHAT + 'openwebui-profile-overlay/' + name, context / name)
                layer = 'RUN test -f /app/backend/open_webui/utils/main_profile_sync.py\n'
                layer += 'COPY main_profile_sync.py /app/backend/open_webui/utils/main_profile_sync.py\n'
                layer += 'RUN python -m py_compile /app/backend/open_webui/utils/main_profile_sync.py\n'
            else:
                for output, (file, packed, plain) in FILES.items():
                    archive = context / file
                    fetch(NEW + file, archive)
                    if sha(archive) != packed:
                        raise RuntimeError('archive_digest_mismatch')
                    target = context / output
                    with gzip.open(archive, 'rb') as src, target.open('xb') as dst:
                        shutil.copyfileobj(src, dst)
                    if sha(target) != plain:
                        raise RuntimeError('binary_digest_mismatch')
                    archive.unlink()
                layer = 'COPY --chmod=0755 new-api /new-api\n'
                layer += 'COPY --chmod=0755 main-account-provision /usr/local/bin/main-account-provision\n'
            tag = 'parallellines-phone-' + role + ':448d2a3-76b4c73-' + image[7:19]
            alias = 'parallellines-phone-base-' + role + ':' + image[7:]
            read('docker', 'image', 'tag', image, alias)
            (context / 'Dockerfile').write_text('FROM ' + alias + '\n' + layer)
            read('docker', 'build', '--pull=false', '--network=none', '-t', tag, str(context), timeout=180)
            if role == 'newapi':
                version = read('docker', 'run', '--rm', '--network=none', '-e', 'VERSION=', '--entrypoint', '/new-api', tag, '--version')
                if 'v0.13.2-pkce.16-phone-candidate' not in version:
                    raise RuntimeError('newapi_candidate_version_mismatch')
            stages[role] = {'tag': tag, 'image_id': read('docker', 'image', 'inspect', '--format', '{{.Id}}', tag), 'base_id': image}
    print(json.dumps({'staged_images': stages, 'active_runtime_unchanged': True}))


if __name__ == '__main__':
    main()
