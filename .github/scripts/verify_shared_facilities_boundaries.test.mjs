import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { apiSources, verifySharedFacilitiesBoundaries } from './verify_shared_facilities_boundaries.mjs';

const REPO_ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');

test('current ParallelLines satisfies all shared facilities write and queue boundaries', () => {
	const summary = verifySharedFacilitiesBoundaries(REPO_ROOT);
	assert.equal(summary.ok, true);
	assert.equal(summary.email_worker_isolated, true);
	assert.ok(summary.scanned_files >= 100);
});

test('background_jobs worker supports BACKGROUND_WORKER_QUEUES and BACKGROUND_WORKER_ENQUEUE_SCHEDULED', () => {
	const worker = fs.readFileSync(
		path.join(REPO_ROOT, 'apps', 'api', 'app', 'workers', 'background_jobs.py'),
		'utf8'
	);
	assert.match(worker, /BACKGROUND_WORKER_QUEUES/);
	assert.match(worker, /BACKGROUND_WORKER_ENQUEUE_SCHEDULED/);
});

test('BackgroundJobService.acquire_next uses atomic conditional UPDATE CAS claim', () => {
	const service = fs.readFileSync(
		path.join(REPO_ROOT, 'apps', 'api', 'app', 'services', 'background_jobs.py'),
		'utf8'
	);
	assert.match(service, /update\(BackgroundJob\)/);
	assert.match(service, /BackgroundJob\.status == "queued"/);
	assert.match(service, /claim\.rowcount/);
});

test('真实目录包的路由、查询、缓存和审核都在组合交付边界内', () => {
	const app = path.join(REPO_ROOT, 'apps', 'api', 'app');
	const files = new Set(apiSources(app));
	for (const name of ['routes', 'service', 'cache', 'submissions', 'review']) {
		assert.ok(files.has(path.join(app, '..', 'catalog_api', name + '.py')), name);
	}
	for (const name of ['share_endpoints', 'shares', 'share_policy']) {
		assert.ok(files.has(path.join(app, '..', 'desk_api', name + '.py')), name);
	}
	assert.ok(files.has(path.join(app, 'services', 'catalog.py')));
	assert.match(fs.readFileSync(path.join(app, 'api', 'v1', 'router.py'), 'utf8'),
		/^(?:import catalog_api\b|from catalog_api(?:\.routes)? import )/m);
});

test('只允许主站路由表组装目录，目录自身不能绕过共享设施写入', (t) => {
	const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'pl-catalog-facilities-'));
	t.after(() => fs.rmSync(tmp, { recursive: true, force: true }));
	const app = path.join(tmp, 'apps', 'api', 'app');
	const catalog = path.join(tmp, 'apps', 'api', 'catalog_api');
	fs.mkdirSync(path.join(app, 'api', 'v1'), { recursive: true });
	fs.copyFileSync(path.join(REPO_ROOT, 'docker-compose.email-worker-pilot.yml'),
		path.join(tmp, 'docker-compose.email-worker-pilot.yml'));
	fs.writeFileSync(path.join(app, 'api', 'v1', 'router.py'), 'from catalog_api import routes as catalog\n');
	assert.throws(() => verifySharedFacilitiesBoundaries(tmp), /community_api_root_missing/);
	const community = path.join(tmp, 'apps', 'api', 'community_api', 'space');
	fs.mkdirSync(community, { recursive: true });
	assert.throws(() => verifySharedFacilitiesBoundaries(tmp), /catalog_api_root_missing/);

	fs.mkdirSync(path.join(catalog, 'services'), { recursive: true });
	fs.writeFileSync(path.join(catalog, 'routes.py'), 'from catalog_api.service import CatalogService\n');
	assert.throws(() => verifySharedFacilitiesBoundaries(tmp), /desk_api_root_missing/);
	const desk = path.join(tmp, 'apps', 'api', 'desk_api');
	fs.mkdirSync(desk);
	fs.writeFileSync(path.join(desk, 'shares.py'), 'from desk_api.share_policy import next_publication\n');
	assert.equal(verifySharedFacilitiesBoundaries(tmp).scanned_files, 3);

	fs.writeFileSync(path.join(desk, 'shares.py'), 'BackgroundJob()\n');
	fs.writeFileSync(path.join(desk, 'devices.py'), 'BackgroundJob(queue="mail")\n');
	fs.writeFileSync(path.join(app, 'client.py'), 'from desk_api.shares import MiniShareService\n');

	fs.writeFileSync(path.join(app, 'account_main.py'), 'import os, catalog_api as business\n');
	fs.writeFileSync(path.join(app, 'main.py'), 'from catalog_api.routes import router\n');
	fs.writeFileSync(path.join(community, 'service.py'), 'Upload()\nfrom catalog_api import routes\n');
	fs.writeFileSync(path.join(catalog, 'service.py'), 'from community_api.space import service\n');
	fs.writeFileSync(path.join(catalog, 'services', 'uploads.py'), 'Upload()\n');
	fs.writeFileSync(path.join(catalog, 'services', 'background_jobs.py'), 'BackgroundJob()\nsend_email()\n');
	assert.throws(() => verifySharedFacilitiesBoundaries(tmp), (error) => {
		assert.match(error.message, /unauthorized_desk_import:client\.py/);
		assert.match(error.message, /unauthorized_background_job_write:.*desk_api\/shares\.py/);
		assert.match(error.message, /unauthorized_background_job_write:.*desk_api\/devices\.py/);
		assert.match(error.message, /unauthorized_catalog_import:account_main\.py/);
		assert.match(error.message, /unauthorized_catalog_import:main\.py/);
		assert.match(error.message, /unauthorized_community_import:.*catalog_api\/service\.py/);
		assert.match(error.message, /unauthorized_catalog_import:.*community_api\/space\/service\.py/);
		assert.match(error.message, /unauthorized_upload_write:.*community_api\/space\/service\.py/);
		assert.match(error.message, /unauthorized_upload_write:.*catalog_api\/services\/uploads\.py/);
		assert.match(error.message, /unauthorized_background_job_write:.*catalog_api\/services\/background_jobs\.py/);
		assert.match(error.message, /unauthorized_raw_send_email:.*catalog_api\/services\/background_jobs\.py/);
		return true;
	});
});
