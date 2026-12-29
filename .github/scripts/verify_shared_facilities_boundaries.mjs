// 主站内部共享设施边界守卫（媒体上传、后台队列、邮件投递、队列/调度隔离）。
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ALLOWED_UPLOAD_CONSTRUCTORS = new Set(['services/upload_objects.py']);
const ALLOWED_JOB_CONSTRUCTORS = new Set(['services/background_jobs.py']);
const ALLOWED_RAW_SEND_EMAIL = new Set([
	'services/email.py',
	'services/background_jobs.py',
	'workers/background_jobs.py'
]);

function walkPythonFiles(dir) {
	let files = [];
	for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
		if (entry.name === '__pycache__') continue;
		const fullPath = path.join(dir, entry.name);
		if (entry.isDirectory()) files = files.concat(walkPythonFiles(fullPath));
		else if (entry.isFile() && entry.name.endsWith('.py')) files.push(fullPath);
	}
	return files.sort();
}

/** 同时扫描主站、圈子、目录与工作台 API；单独传入的测试源码目录仍可独立检查。 */
export function apiSources(appRoot) {
	const files = walkPythonFiles(appRoot);
	if (path.basename(appRoot) !== 'app') return files;

	// 路由组合时不能漏扫迁出的业务，独立测试夹具则扫描实际存在的同级包。
	const router = path.join(appRoot, 'api/v1/router.py');
	for (const name of ['community_api', 'catalog_api', 'desk_api']) {
		const dir = path.resolve(appRoot, '..', name);
		const stat = fs.lstatSync(dir, { throwIfNoEntry: false });
		if (!stat && !fs.existsSync(router)) continue;
		if (!stat?.isDirectory()) throw new Error(`${name}_root_missing:${dir}`);
		files.push(...walkPythonFiles(dir));
	}
	return files;
}

// 常规导入、别名和同一条 import 的多模块写法都不能令业务包成为主站其他模块的依赖。
const CATALOG_IMPORT = /(?:^|;)[ \t]*(?:from\s+catalog_api\b|import\s+(?:[^\n#;]*,\s*)?catalog_api\b)/m;
const DESK_IMPORT = /(?:^|;)[ \t]*(?:from\s+desk_api\b|import\s+(?:[^\n#;]*,\s*)?desk_api\b)/m;

// 仅设备测试沿用原事务入队；不可让同包分享或其他任务借用该例外。
function deviceTestJob(rel, text) {
	if (rel !== '../desk_api/devices.py') return false;
	const calls = text.match(/\bBackgroundJob\s*\(/g);
	const body = text.match(/^async def enqueue_device_test\(.*\r?\n((?:[ \t].*\r?\n|\r?\n)*)/m)?.[1];
	return calls?.length === 1 && Boolean(body) &&
		/^    job = BackgroundJob\(\s*queue="notifications",\s*task_name="workspace_todo_send",/m.test(body);
}

const COMMUNITY_IMPORT = /(?:^|;)[ \t]*(?:from\s+community_api\b|import\s+(?:[^\n#;]*,\s*)?community_api\b)/m;

export function verifySharedFacilitiesBoundaries(repoRoot) {
	const root = path.resolve(repoRoot);
	const apiAppRoot = path.join(root, 'apps', 'api', 'app');
	const files = apiSources(apiAppRoot);
	const violations = [];

	for (const filePath of files) {
		const rel = path.relative(apiAppRoot, filePath).replace(/\\/g, '/');
		const text = fs.readFileSync(filePath, 'utf8');
		if (!rel.startsWith('../community_api/') && rel !== 'api/v1/router.py' && COMMUNITY_IMPORT.test(text)) {
			violations.push('unauthorized_community_import:' + rel);
		}
		// 主站仅由 v1 路由表组装业务包；各包内部可互引，但不继承主站的写入权限。
		if (!rel.startsWith('../catalog_api/') && rel !== 'api/v1/router.py' && CATALOG_IMPORT.test(text)) {
			violations.push('unauthorized_catalog_import:' + rel);
		}
		if (!rel.startsWith('../desk_api/') && rel !== 'api/v1/router.py' && DESK_IMPORT.test(text)) {
			violations.push('unauthorized_desk_import:' + rel);
		}
		if (rel.startsWith('models/')) continue;

		if (/\bUpload\s*\(/.test(text) && !ALLOWED_UPLOAD_CONSTRUCTORS.has(rel)) {
			violations.push(`unauthorized_upload_write:${rel}`);
		}
		if (/\bBackgroundJob\s*\(/.test(text) && !ALLOWED_JOB_CONSTRUCTORS.has(rel) && !deviceTestJob(rel, text)) {
			violations.push(`unauthorized_background_job_write:${rel}`);
		}
		if (/\bsend_email\s*\(/.test(text) && !ALLOWED_RAW_SEND_EMAIL.has(rel)) {
			violations.push(`unauthorized_raw_send_email:${rel}`);
		}
	}

	// 核对独立邮件 worker 试点叠加文件：原 worker 排除 mail，email-worker 仅消费 mail 且关闭定时入队。
	const emailPilot = path.join(root, 'docker-compose.email-worker-pilot.yml');
	if (!fs.existsSync(emailPilot)) {
		violations.push('missing_email_worker_pilot_compose');
	} else {
		const compose = fs.readFileSync(emailPilot, 'utf8');
		if (!/^\s*worker:\s*$/m.test(compose)) {
			violations.push('email_worker_pilot_missing_worker_queue_override');
		}
		const workerQueueMatch = compose.match(/worker:[\s\S]*?BACKGROUND_WORKER_QUEUES:\s*["']?([^"'\r\n]+)["']?/);
		if (!workerQueueMatch || workerQueueMatch[1].split(',').map((s) => s.trim()).includes('mail')) {
			violations.push('email_worker_pilot_must_exclude_mail_from_default_worker');
		}
		if (!/email-worker:[\s\S]*?BACKGROUND_WORKER_QUEUES:\s*["']?mail["']?/.test(compose)) {
			violations.push('email_worker_pilot_missing_mail_queue');
		}
		if (!/email-worker:[\s\S]*?BACKGROUND_WORKER_ENQUEUE_SCHEDULED:\s*["']?false["']?/.test(compose)) {
			violations.push('email_worker_pilot_must_disable_scheduler');
		}
	}

	if (violations.length > 0) {
		throw new Error(`shared_facilities_boundary_violation:\n${violations.join('\n')}`);
	}

	return {
		ok: true,
		scanned_files: files.length,
		email_worker_isolated: true
	};
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
	const defaultRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
	console.log(JSON.stringify(verifySharedFacilitiesBoundaries(process.argv[2] || defaultRoot)));
}
