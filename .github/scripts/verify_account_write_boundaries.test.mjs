import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import {
	ACCOUNT_CORE_WRITERS,
	REGISTERED_LEGACY_WRITERS,
	scanAccountWritesInSource,
	verifyAccountWriteBoundaries
} from './verify_account_write_boundaries.mjs';

const API_APP_ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..', 'apps', 'api', 'app');

test('组合交付保留主站账号写入白名单和全部旧约束', () => {
	const summary = verifyAccountWriteBoundaries(API_APP_ROOT);
	assert.equal(summary.ok, true);
	assert.deepEqual(summary.core_writers, [...ACCOUNT_CORE_WRITERS].sort());
	assert.deepEqual(summary.legacy_writers, Object.keys(REGISTERED_LEGACY_WRITERS).sort());
});

test('ignores read comparisons while detecting actual assignments and ORM writes', () => {
	const readOnly = 'if user.status == "active" and user.role == "admin": pass\n';
	assert.deepEqual(scanAccountWritesInSource(readOnly), []);

	const mutation =
		'user.status = "suspended"\nbot.hashed_password = "x"\nacc.two_factor_secret = "y"\ndb.add(UserSession(user_id=user.id))\n';
	assert.deepEqual(scanAccountWritesInSource(mutation), [
		'UserSession(',
		'acc.two_factor_secret=',
		'bot.hashed_password=',
		'user.status='
	]);
});

test('blocks unauthorized business module from directly writing account tables', () => {
	const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'pl-account-guard-'));
	try {
		fs.mkdirSync(path.join(tmp, 'services'), { recursive: true });
		fs.writeFileSync(
			path.join(tmp, 'services', 'catalog.py'),
			'def hack(user):\n    user.role = "admin"\n'
		);
		assert.throws(
			() => verifyAccountWriteBoundaries(tmp),
			/unauthorized_account_write:services\/catalog\.py:user\.role=/
		);
	} finally {
		fs.rmSync(tmp, { recursive: true, force: true });
	}
});

test('blocks registered legacy writer from expanding to new account write types', () => {
	const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'pl-account-legacy-'));
	try {
		fs.mkdirSync(path.join(tmp, 'services'), { recursive: true });
		fs.writeFileSync(
			path.join(tmp, 'services', 'growth.py'),
			'def bad(user):\n    event = UserPointEvent(user_id=user.id)\n    user.role = "admin"\n'
		);
		assert.throws(
			() => verifyAccountWriteBoundaries(tmp),
			/legacy_writer_expanded:services\/growth\.py:user\.role=/
		);
	} finally {
		fs.rmSync(tmp, { recursive: true, force: true });
	}
});

test('目录的同名服务与模型目录不继承主站账号写权限', (t) => {
	const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'pl-catalog-accounts-'));
	t.after(() => fs.rmSync(tmp, { recursive: true, force: true }));
	const app = path.join(tmp, 'app');
	fs.mkdirSync(app);
	const desk = path.join(tmp, 'desk_api');
	fs.mkdirSync(desk);
	fs.writeFileSync(path.join(desk, 'shares.py'), 'current_user.role = "admin"\n');
	const catalog = path.join(tmp, 'catalog_api');
	fs.mkdirSync(path.join(catalog, 'services'), { recursive: true });
	fs.mkdirSync(path.join(catalog, 'models'));
	fs.writeFileSync(path.join(catalog, 'services', 'auth.py'), 'db.add(UserSession(user_id=uid))\n');
	fs.writeFileSync(path.join(catalog, 'models', 'user.py'), 'current_user.status = "off"\n');
	assert.throws(() => verifyAccountWriteBoundaries(app), (error) => {
		assert.match(error.message, /unauthorized_account_write:.*desk_api\/shares\.py:current_user\.role=/);
		assert.match(error.message, /unauthorized_account_write:.*catalog_api\/services\/auth\.py:UserSession\(/);
		assert.match(error.message, /unauthorized_account_write:.*catalog_api\/models\/user\.py:current_user\.status=/);
		return true;
	});
});
