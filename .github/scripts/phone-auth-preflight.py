"""Read-only release preflight. Never emit configuration values or user records."""
import json
from pathlib import Path
import re
import subprocess


def read(*args, source=None):
    return subprocess.run(args, input=source, text=True, stdout=subprocess.PIPE,
                          stderr=subprocess.DEVNULL, check=True, timeout=30).stdout.strip()


def main():
    keys = {"PNVS_ACCESS_KEY_ID", "PNVS_ACCESS_KEY_SECRET", "PNVS_SIGN_NAME", "PNVS_TEMPLATE_CODE",
            "PNVS_RESET_TEMPLATE_CODE", "PHONE_SIGNUP_DIGEST_KEY"}
    values = {}
    path = Path("/opt/parallellines/apps/api/.env")
    for line in path.read_text().splitlines():
        key, sep, value = line.partition("=")
        if sep and key.strip() in keys:
            values[key.strip()] = value.strip().strip("\"'")
    ready = {key: bool(values.get(key)) for key in sorted(keys)}
    ready["PHONE_SIGNUP_DIGEST_KEY"] = len(values.get("PHONE_SIGNUP_DIGEST_KEY", "").encode()) >= 32
    print(json.dumps({"phone_config_present": ready}), flush=True)
    api = read("docker", "ps", "-q", "--filter", "name=^/parallellines-api-1$").splitlines()
    if len(api) != 1:
        raise RuntimeError("production_api_not_unique")
    source = '''import asyncio, json
from sqlalchemy import text
from app.db.session import AsyncSessionLocal
async def count():
    async with AsyncSessionLocal() as s:
        rows = await s.execute(text("SELECT status, COUNT(*) FROM background_jobs WHERE queue = :queue GROUP BY status"), {"queue":"account_projection"})
        queued = dict(rows.all())
        heads = await s.execute(text("SELECT version_num FROM alembic_version"))
        print(json.dumps({"queued":queued.get("queued",0),"running":queued.get("running",0),"dead":queued.get("dead",0),"migration":heads.scalars().all()}))
asyncio.run(count())
'''
    result = json.loads(read("docker", "exec", "-i", api[0], "python", "-B", "-", source=source).splitlines()[-1])
    base = Path('/data/deployment/parallellines-account-projection-v1')
    dispatch = base / 'dispatch'
    body = dispatch.read_text() if dispatch.is_file() and not dispatch.is_symlink() else ''
    timer_rows = read("systemctl", "list-timers", "--all", "--no-pager", "--no-legend", "*account-projection*")
    timers = sorted({word for word in timer_rows.split() if word.endswith('.timer')})
    services = sorted({word for word in timer_rows.split() if word.endswith('.service')})
    candidates = []
    for service in services:
        unit = read('systemctl', 'cat', service)
        for candidate in re.findall(r'/(?:opt|data)/[a-zA-Z0-9_./-]+', unit):
            if candidate.endswith(('.py', '.sh', '/dispatch')):
                candidates.append(candidate)
    print(json.dumps({"projection_jobs": result,
                      "projection_dispatch_present": dispatch.is_file(),
                      "projection_layout": sorted(p.name for p in base.iterdir() if re.fullmatch('[a-z0-9_.-]+', p.name)),
                      "projection_paths": sorted(set(re.findall(r'/data/deployment/parallellines-account-projection-v1/[a-z0-9_./-]+', body))),
                      "projection_unit_scripts": sorted(set(candidates)),
                      "projection_builtin_reconcile": 'reconcile_subsite_accounts' in body,
                      "projection_run_modes": {"docker_exec": 'docker exec' in body, "docker_run": 'docker run' in body,
                                               "known_gateway_version": 'v0.13.2-pkce.16-loginfix.6' in body},
                      "projection_timer_active": any(subprocess.run(["systemctl", "is-active", "--quiet", timer], check=False).returncode == 0 for timer in timers)}))


if __name__ == '__main__':
    main()
