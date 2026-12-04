"""Collect safe Chat health metadata without reading credentials or user content."""
import json
import re
import subprocess as sp

def command(*args):
    return sp.run(args, stdout=sp.PIPE, stderr=sp.DEVNULL, timeout=15, check=False)

def inspect(name):
    result = command('docker', 'inspect', name)
    return json.loads(result.stdout)[0] if result.returncode == 0 else {}

def report(name):
    doc = inspect(name)
    state = doc.get('State', {})
    nets = doc.get('NetworkSettings', {}).get('Networks', {})
    ports = doc.get('NetworkSettings', {}).get('Ports', {})
    print(json.dumps({'name': name, 'image': doc.get('Image'), 'state': state.get('Status'),
        'health': state.get('Health', {}).get('Status'), 'restart_count': doc.get('RestartCount'),
        'networks': {k: v.get('Aliases') for k, v in nets.items()}, 'ports': ports}))
    return doc

def main():
    chat = 'pl-official-candidate-20261030-openwebui-1'
    nginx = 'parallellines-nginx-1'
    report(chat)
    report(nginx)
    for url in ('http://127.0.0.1:18080/health', 'https://chat.pingxingxian.space/health'):
        result = command('curl', '-sS', '-o', '/dev/null', '-w', '%{http_code}', '--max-time', '8', url)
        print(url, result.stdout.decode().strip(), result.returncode)
    result = command('docker', 'exec', nginx, 'wget', '-q', '-T', '5', '-O', '/dev/null',
                     'http://parallellines-chat:8080/health')
    print('nginx_alias_health_result', result.returncode)
    log = sp.run(('docker', 'logs', '--since', '10m', '--tail', '150', chat), capture_output=True, check=False)
    recent = log.stdout + log.stderr
    for label in (b'ImportError', b'ModuleNotFoundError', b'PermissionError', b'OperationalError',
                  b'Address already in use', b'Application startup complete', b'Error loading ASGI app'):
        print(label.decode(), bool(re.search(re.escape(label), recent, re.IGNORECASE)))

if __name__ == '__main__':
    main()
