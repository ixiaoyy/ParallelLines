"""Fill missing provider metadata and create the stable identity key once."""
import os
from pathlib import Path
import re
import secrets
import stat
import tempfile


def main():
    path = Path('/opt/parallellines/apps/api/.env')
    if any(part.is_symlink() for part in (path, *path.parents)):
        raise RuntimeError('unexpected_configuration_path')
    info = path.stat()
    previous = path.read_bytes()
    document = previous.decode('utf-8')
    expected = {
        'PNVS_SIGN_NAME': '恒创联众',
        'PNVS_TEMPLATE_CODE': '100001',
        'PNVS_RESET_TEMPLATE_CODE': '100003',
    }
    required = (*expected, 'PHONE_SIGNUP_DIGEST_KEY', 'PNVS_ACCESS_KEY_ID', 'PNVS_ACCESS_KEY_SECRET')
    seen = {}
    for key in required:
        rows = list(re.finditer(r'(?m)^[ \t]*(?:export[ \t]+)?' + key + r'[ \t]*=[ \t]*([^\r\n]*)', document))
        if len(rows) > 1:
            raise RuntimeError('duplicate_configuration_key')
        if rows:
            seen[key] = rows[0].group(1).strip().strip('"\'')
    if not seen.get('PNVS_ACCESS_KEY_ID') or not seen.get('PNVS_ACCESS_KEY_SECRET'):
        raise RuntimeError('provider_credentials_missing')
    if seen.get('PHONE_SIGNUP_DIGEST_KEY') and len(seen['PHONE_SIGNUP_DIGEST_KEY'].encode()) < 32:
        raise RuntimeError('existing_digest_key_needs_review')
    if 'PHONE_SIGNUP_DIGEST_KEY' not in seen:
        expected['PHONE_SIGNUP_DIGEST_KEY'] = secrets.token_urlsafe(48)
    if any(key in seen and not seen[key] for key in (*expected, 'PHONE_SIGNUP_DIGEST_KEY')):
        raise RuntimeError('empty_existing_configuration_requires_review')
    missing = [f'{key}={value}' for key, value in expected.items() if key not in seen]
    if missing:
        with tempfile.NamedTemporaryFile(dir=path.parent, delete=False) as stream:
            temporary = Path(stream.name)
            stream.write(previous.rstrip(b'\n') + b'\n\n' + ('\n'.join(missing) + '\n').encode('utf-8'))
            stream.flush()
            os.fsync(stream.fileno())
        try:
            os.chown(temporary, info.st_uid, info.st_gid)
            os.chmod(temporary, stat.S_IMODE(info.st_mode))
            if path.is_symlink() or path.stat().st_ino != info.st_ino or path.read_bytes() != previous:
                raise RuntimeError('configuration_changed_during_prepare')
            os.replace(temporary, path)
        finally:
            temporary.unlink(missing_ok=True)
    print('phone provider settings present; no credentials printed, no switches changed, no process restarted')


if __name__ == '__main__':
    main()
