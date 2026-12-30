"""单项目任务镜像静态取源。业务基线和运行代次分别固定，不导入任何候选代码。"""

import argparse
import json
from pathlib import Path
import re
import sys

HERE = Path(__file__).resolve().parent
ROOT = HERE.parents[1]
sys.path[:0] = [str(HERE), str(ROOT / "deploy/project-api")]
from context import git, imports, pinned
from permissions import TASKS, rights

RUNTIME = {
    "runner.py": "apps/project-jobs/v1/runner.py",
    "Dockerfile": "apps/project-jobs/v1/Dockerfile",
    "app/db/capacity.py": "apps/api/app/db/capacity.py",
    "app/workers/job_control.py": "apps/api/app/workers/job_control.py",
}


def snapshot(ref):
    """从运行代次首次进入主线的版本读取完整配方，不随后续平台修改漂移。"""
    if not re.fullmatch("[a-f0-9]{40}", ref):
        raise ValueError("invalid_jobs_revision")
    # 同名版本一旦删后重建就拒绝取源，不能让旧角色悄然采用新的实现。
    version = git("log", "--first-parent", "--diff-filter=A", "-2", "--format=%H", ref,
                  "--", RUNTIME["runner.py"]).decode().strip()
    if not re.fullmatch("[a-f0-9]{40}", version):
        raise ValueError("unknown_jobs_runtime")
    return {name: git("show", f"{version}:{path}") for name, path in RUNTIME.items()}


def isolate(project, files):
    """仅改任务镜像内的队列模型和受限读写入口；原代码形态改变时停止组装。"""
    def replace(path, old, new, count=1):
        source = files[path].decode().replace("\r\n", "\n")
        if source.count(old) != count:
            raise ValueError("job_contract_changed:" + path)
        files[path] = source.replace(old, new).encode()

    view = f"pl_{project}_jobs_queue"
    model = "app/models/background_job.py"
    replace(model, '__tablename__ = "background_jobs"', f'__tablename__ = "{view}"')
    # 元数据的外键目标也要指向同一映射；任务镜像不运行迁移或建表。
    for path, count in ((model, 1), ("app/models/automation.py", 2)):
        replace(path, '"background_jobs.id"', f'"{view}.id"', count)
    # 业务执行器无共享日志表权限。使用原会话和时间精度调用本项目固定日志过程。
    path = "app/services/background_jobs.py"
    replace(path, "from sqlalchemy import desc, func, select, update",
            "import json\nfrom sqlalchemy import desc, func, select, text, update")
    replace(path, "self._add_log(", "await self._add_log(", 6)
    replace(path, "    def _add_log(", "    async def _add_log(")
    replace(path, '''        self.session.add(
            BackgroundJobLog(
                job_id=job_id,
                event=event,
                message=message,
                data=data,
                created_at=_queue_timestamp(utcnow()),
            )
        )''', '''        await self.session.execute(
            text("CALL pl_''' + project + '''_jobs_log(:job,:event,:message,:payload,:stamp)"),
            dict(job=job_id, event=event, message=message,
                 payload=json.dumps(data, ensure_ascii=False), stamp=_queue_timestamp(utcnow())),
        )''')
    if project != "afei":
        # 复用队列事务不意味着同时引入阿废模拟和定时器。
        path = "app/services/background_jobs.py"
        replace(path, "from app.services.afei_life import STEP as AFEI_STEP\n", "")
        replace(path, '            ("afei_life_tick", int(AFEI_STEP.total_seconds())),\n', "")
    if project == "admin":
        path = "app/services/automation_jobs.py"
        lookup = 'options=(load_only(User.id, User.status, User.role), lazyload("*")), populate_existing=True'
        replace(path, "BackgroundJobService(db)._add_log(", "await BackgroundJobService(db)._add_log(")
        replace(path, "from sqlalchemy import select", "from sqlalchemy import select\nfrom sqlalchemy.orm import load_only, lazyload")
        replace(path, 'db.get(User, str(payload["actor_id"]), populate_existing=True)',
                f'db.get(User, str(payload["actor_id"]), {lookup})', 2)
        # 社区观察只读内容执行回执视图，不能通过自动化任务视图扩大队列访问范围。
        replace("app/repositories/automation_runs.py", "from app.models.background_job import BackgroundJob as Job",
                'from sqlalchemy import MetaData\nfrom sqlalchemy.orm import aliased\n'
                'from app.models.background_job import BackgroundJob\n'
                'Job = aliased(BackgroundJob, BackgroundJob.__table__.to_metadata('
                'MetaData(), name="pl_admin_content_runs"), adapt_on_names=True)')
    if project == "desk":
        path = "app/services/research_jobs.py"
        # 独立检查器不封装收件人查询、SMTP、邮件领取与投递实现。
        delivery = "app/services/research_delivery.py"
        replace(delivery, "from app.services.workspace_email import MailOutcome, send_workspace_message, verified_mail\n", "")
        replace(path, "    run_research_mail,\n", "")
        for source, entry in ((path, "handle_mail"), (delivery, "run_research_mail")):
            head, found, tail = files[source].partition(b"\nasync def " + entry.encode() + b"(")
            if not found or b"\nasync def " in tail or b"\ndef " in tail:
                raise ValueError("unexpected_mail_boundary")
            files[source] = head
        # 同一加锁语句返回最新状态，避免指针查询已经建立的一致性快照掩盖账号停用。
        replace(path, "from sqlalchemy import select, update", "from sqlalchemy import select, update, text")
        replace(path, "        user = await self.session.get(\n"
                "            User, pointers.user_id, with_for_update=True, populate_existing=True\n        )",
                '        user = (await self.session.execute(text("CALL pl_research_lock(:uid)"),\n'
                '                                          {"uid": pointers.user_id})).one_or_none()')
        # 先写同一事务中的发布回执，受限过程再登记唯一邮件，不让检查器读取 mail 队列。
        replace(path, '''            event.email = "queued"
            await BackgroundJobService(self.session).enqueue(
                MAIL_TASK, queue="mail", payload={"event_id": event.id},
                idempotency_key=f"research:mail:{event.id}", max_attempts=1, commit=False,
            )''', '''            await self.session.flush()
            await self.session.execute(text("CALL pl_research_mail(:event, :now)"),
                                       {"event": event.id, "now": now.replace(microsecond=0)})''')


def collect(project, runtime):
    """仅输出所选项目私有模块和可达依赖，不携带其他处理器、凭据或主站入口。"""
    if project not in TASKS:
        raise ValueError("unknown_job_project")
    root = ROOT / "apps/project-jobs" / project
    lock = json.loads((root / "source-lock.json").read_bytes())
    if lock["runtime"] != "v1":
        raise ValueError("unsupported_jobs_runtime")
    files = pinned(lock["base"])
    for path in root.rglob("*.py"):
        if path.is_symlink() or not path.resolve().is_relative_to(root):
            raise ValueError("invalid_job_path")
        files[path.relative_to(root).as_posix()] = path.read_bytes()
    isolate(project, files)
    files.update(runtime)
    result = {key: files[key] for key in ("pyproject.toml", "uv.lock", "Dockerfile")}
    result["source/job-rights.json"] = json.dumps(rights(project), sort_keys=True).encode()
    queue = {"runner.py", "handler.py"}
    while queue:
        path = queue.pop()
        if "source/" + path in result:
            continue
        if path in ("app/db/session.py", "app/main.py", "app/workers/background_jobs.py"):
            raise ValueError("unrelated_job_source:" + path)
        result["source/" + path] = files[path]
        for name in imports(files[path], path):
            parts = name.split(".")
            if parts[0] != "app":
                continue
            for level in range(1, len(parts) + 1):
                key = "/".join(parts[:level])
                for dependency in (key + "/__init__.py", key + ".py"):
                    if dependency in files:
                        queue.add(dependency)
    return result


if __name__ == "__main__":
    parser = argparse.ArgumentParser()
    parser.add_argument("project", choices=TASKS)
    parser.add_argument("--revision", required=True)
    parser.add_argument("--output", type=Path, required=True)
    args = parser.parse_args()
    paths = collect(args.project, snapshot(args.revision))
    args.output.mkdir()
    for file, data in paths.items():
        output = args.output / file
        output.parent.mkdir(parents=True, exist_ok=True)
        with output.open("xb") as stream:
            stream.write(data)
