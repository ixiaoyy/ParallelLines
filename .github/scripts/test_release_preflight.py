"""只用合成数据验证发布门禁，不读取本机或服务器环境。"""

import json
from pathlib import Path
import unittest
from unittest.mock import patch

import release_preflight as guard

ROOT = Path(__file__).resolve().parents[2]


class PreflightTests(unittest.TestCase):
    def test_unset_is_not_empty_or_inherited(self):
        name, switch = guard.PRIVATE
        self.assertEqual(guard.runtime_env(["OTHER=a=b", name, switch]), {"OTHER": "a=b"})
        self.assertEqual(guard.runtime_env([name + "=fixture", name]), {})
        self.assertEqual(guard.runtime_env([name + "="]), {name: ""})
        live = {"api": {}, "worker": {name: ""}}
        planned = {role: {"environment": {}} for role in live}
        errors = guard.check_env(live, planned, {"api": {}, "worker": {}})
        self.assertIn("worker_has_api_settings", errors)

    def test_repair_push_can_supply_outstanding_web_artifact(self):
        ci = (ROOT / ".github/workflows/ci.yml").read_text(encoding="utf-8")
        self.assertIn(guard.SCRIPT, ci.split("            web:")[1].split("            nginx:")[0])

    def test_shared_environment_is_not_permission_to_pass_api_credentials(self):
        private = dict.fromkeys(guard.PRIVATE, "fixture")
        live = {"api": private, "worker": {}}
        defaults = {"api": {}, "worker": {}}
        plan = {key: {"environment": private} for key in live}
        errors = guard.check_env(live, plan, defaults)
        self.assertIn("worker_would_inherit_api_settings", errors)
        self.assertNotIn("fixture", repr(errors))
        plan["worker"] = {"environment": dict.fromkeys(guard.PRIVATE)}
        self.assertEqual(guard.check_env(live, plan, defaults), [])
        live["worker"] = private
        self.assertIn("worker_has_api_settings", guard.check_env(live, plan, defaults))

    def test_other_env_changes_and_removed_values_are_not_silent(self):
        live = {"api": {"A": "old"}, "worker": {"X": "1"}}
        planned = {"api": {"environment": {"A": "new"}}, "worker": {"environment": {}}}
        self.assertEqual(guard.check_env(live, planned, {"api": {}, "worker": {}}),
                         ["api_environment_change", "worker_environment_change"])

    def test_migrations_must_be_explicit_and_ordered(self):
        with patch.object(guard.os, "chdir"), patch.object(guard.runpy, "run_path", return_value={
            "running_release_containers": lambda: {"api": "sample"},
            "release_snapshot": lambda _: {"revisions": {}},
        }), patch.object(guard, "compose_args", return_value=[guard.OVERLAY]), \
                patch.object(guard, "check_backend", return_value=[]), \
                patch.object(guard, "migration_status", return_value="a"), \
                patch.object(guard, "run", return_value="running healthy"):
            target = {"chain": ["a", "b", "c"], "policy": "sample", "approved": ["c"]}
            with self.assertRaisesRegex(ValueError, "migrations_not_approved"):
                guard.inspect_live(target)
            target["approved"] = ["b", "c"]
            self.assertEqual(guard.inspect_live(target)["current"], "a")
            target["chain"] = ["c"]
            with self.assertRaisesRegex(ValueError, "not_on_target_chain"):
                guard.inspect_live(target)

    def test_incremental_probe_does_not_require_either_independent_site(self):
        ops = {
            "running_release_containers": lambda: {"api": "sample", "admin-web": "separate"},
            "platform_release_state": lambda _: {"revisions": {}},
            "release_snapshot": lambda _: self.fail("unexpected joint snapshot"),
        }
        with patch.object(guard.os, "chdir"), patch.object(guard.runpy, "run_path", return_value=ops), \
                patch.object(guard, "compose_args", return_value=[guard.OVERLAY]), \
                patch.object(guard, "check_backend", return_value=[]), \
                patch.object(guard, "migration_status", return_value="a"), \
                patch.object(guard, "run", return_value="running healthy") as probe:
            state = guard.inspect_live({"chain": ["a"], "policy": "sample", "approved": None})
            self.assertIsNone(state["desk"])
            self.assertEqual(probe.call_count, 1)
            self.assertEqual(probe.call_args.args[-1], "sample")

    def test_api_commands_do_not_publish_browser_images(self):
        import deploy_artifacts as ops

        def changed(files, current):
            """用提交读取替身核对纯后端、安装脚本及混合改动。"""
            before = b'{"scripts":{"lint:api":"old","build:web":"build"}}'
            with patch.object(ops.subprocess, "check_output", side_effect=[files, before, current]):
                return ops.release_inputs_changed("a" * 40, "b" * 40, ops.RELEASE_PATHS["frontend"])

        api = b'{"scripts":{"lint:api":"new","build:web":"build"}}'
        self.assertFalse(changed(b"package.json\0", api))
        self.assertTrue(changed(b"package.json\0", api.replace(b'"build"', b'"new build"')))
        self.assertTrue(changed(b"package.json\0", b'{"scripts":{"postinstall":"other"}}'))
        self.assertTrue(changed(b"package.json\0pnpm-lock.yaml\0", api))

    def test_main_candidate_survives_only_standalone_changes(self):
        import main_release_current as current

        ci = (ROOT / ".github/workflows/ci.yml").read_text(encoding="utf-8")
        for changed, keep in [
            (b"apps/desk/src/a.ts\0apps/web/management/index.ts\0apps/admin/index.html\0", True),
            (b"apps/web/vite.admin.config.ts\0apps/afei/app.ts\0", True),
            (b"apps/desk/a.ts\0apps/web/public/favicon.png\0", False),
            (b"apps/admin/src/a.ts\0apps/web/src/shared/api.ts\0", False),
            (b"apps/desk-next/index.html\0", False),
            (b"docker-compose.desk.yml\0", False),
        ]:
            with self.subTest(changed=changed), patch.object(current, "require_ancestor"), \
                    patch.object(current.subprocess, "check_output", side_effect=[ci, changed]):
                self.assertEqual(current.is_current("a" * 40, "b" * 40), keep)

    def test_wiring_guards_before_baseline_write_and_before_success(self):
        deployment = (ROOT / ".github/workflows/deploy.yml").read_text(encoding="utf-8")
        self.assertLess(deployment.index("release_preflight.py pack"), deployment.index("resolve-deploy"))
        self.assertLess(deployment.index("release_preflight.py guard"), deployment.index('record_release "$@"'))
        self.assertLess(deployment.index("release_preflight.py verify"), deployment.index("record_release --revision"))
        policy = (ROOT / guard.OVERLAY).read_text(encoding="utf-8")
        for name in guard.PRIVATE:
            self.assertIn(name + ": null", policy)
        self.assertIn(guard.OVERLAY, (ROOT / ".github/scripts/select_compose_files.sh").read_text(encoding="utf-8"))


class BackendRoleTests(unittest.TestCase):
    """只使用合成 Compose、镜像和进程清单，不访问 Docker、数据库或主机环境。"""

    target = "c" * 40
    image_id = "sha256:" + "a" * 64
    header = "PID PPID STAT COMMAND\n"
    api = "/app/.venv/bin/python /app/.venv/bin/uvicorn app.main:app --host 0.0.0.0 --port 8000"
    worker = "python -m app.workers.background_jobs"

    def setUp(self):
        # 夹具的 Compose 未登记独立工作台或提醒。不能访问运行器上的生产目录。
        self.enterContext(patch.object(guard, "desk_mode", return_value="embedded"))
        self.enterContext(patch.object(guard, "reminders_mode", return_value="embedded"))
        self.live = {"api": "api-id", "worker": "worker-id"}
        self.services = {
            "api": {"command": ["sh", "-c", "alembic upgrade head &&\n  uvicorn app.main:app "
                               "--host 0.0.0.0 --port 8000\n"], "environment": {}},
            "worker": {"command": self.worker.split(), "environment": dict.fromkeys(guard.PRIVATE)},
            "unrelated": {"scale": 20},
        }
        self.labels = {guard.REVISION_LABEL: self.target, "com.docker.compose.config-hash": "ok"}
        self.image = {"Id": self.image_id, "Config": {
            "Env": [], "Cmd": guard.API_COMMAND, "Entrypoint": None, "Labels": self.labels.copy(),
        }}
        self.rows = {}
        for role, item in self.live.items():
            command = self.services[role]["command"]
            self.rows[item] = {
                "Config": {"Env": [], "Cmd": command, "Labels": self.labels.copy()},
                "Image": self.image_id, "State": {"Pid": 27},
                "Path": command[0], "Args": command[1:],
            }
        self.probes = []

    def fixture(self, *args, **kwargs):
        """只返回本次入口约定的字段；未预期的命令立即失败。"""
        if args[:2] == ("compose", "config"):
            return json.dumps({"services": self.services}) if "--format" in args else "ok"
        if args[:3] == ("docker", "image", "inspect"):
            return json.dumps([self.image])
        if args[:2] == ("docker", "inspect"):
            return json.dumps([self.rows[args[2]]])
        if args[:2] == ("docker", "top"):
            command = self.api if args[2] == self.live["api"] else self.worker
            return self.header + "27 3 Sl " + command
        if args[:2] == ("docker", "exec"):
            role = args[-1]
            self.assertEqual(args[3], self.live[role])
            self.assertEqual(kwargs["data"], guard.ROLE_PROBE)
            self.probes.append(role)
            return json.dumps({
                "role": role, "pool_size": 5 if role == "api" else 1,
                "max_overflow": 10 if role == "api" else 0, "limit": 15 if role == "api" else 1,
                "pool_timeout": 30, "pre_ping": True,
            })
        self.fail("unexpected operation")

    def test_api_exec_or_shell_wait_and_unrelated_commands(self):
        # PID 为宿主 PID；不把探活、额外 exec 或僵尸误计成第二份 API。
        guard.verify_process("api", 27, self.header + "27 5 S " + self.api)
        guard.verify_process("api", 27, self.header + "27 5 S sh -c alembic upgrade head && uvicorn\n"
                             + "30 27 Sl " + self.api + "\n31 27 Z [uvicorn] <defunct>\n"
                             + "32 5 S python -c print('uvicorn')\n33 5 S " + self.worker)
        guard.verify_process("worker", 27, self.header + "27 5 Sl " + self.worker)
        for rows in ("", "27 2 Sl " + self.worker, "27 2 S " + self.api + " --workers 2",
                     "27 2 S " + self.api + "\n28 27 S " + self.api,
                     "27 2 S " + self.api + "\n28 27 S python -c from multiprocessing.spawn import spawn_main"):
            with self.subTest(rows=rows), self.assertRaises(ValueError):
                guard.verify_process("api", 27, self.header + rows)

    def test_first_install_and_invalid_recipe(self):
        with patch.object(guard, "run", side_effect=self.fixture):
            guard.guard_switch({}, self.services, self.target)
            for role, override in [
                ("api", {"environment": {"WEB_CONCURRENCY": "2"}}),
                ("api", {"environment": {"UVICORN_WORKERS": ""}}),
                ("api", {"environment": {"UVICORN_RELOAD": "true"}}),
                ("api", {"deploy": {"replicas": 2}}), ("worker", {"scale": 2}),
                ("worker", {"command": self.services["api"]["command"]}),
                ("api", {"entrypoint": ["unrecognized"]}),
                ("worker", {"environment": {guard.PRIVATE[0]: "fixture"}}),
            ]:
                with self.subTest(role=role, override=override), \
                        patch.dict(self.services[role], override), self.assertRaises(ValueError) as error:
                    guard.guard_switch(self.live, self.services, self.target)
                self.assertNotIn("fixture", str(error.exception))
            self.image["Config"]["Env"] = ["UVICORN_WORKERS=3"]
            with self.assertRaisesRegex(ValueError, "api_concurrency_invalid"):
                guard.guard_switch({}, self.services, self.target)
        self.assertEqual(self.probes, [])

    def test_legacy_snapshot_and_new_image_role_verification(self):
        with patch.object(guard, "run", side_effect=self.fixture):
            guard.guard_switch(self.live, self.services, self.target)
            self.assertEqual(guard.check_backend(self.live, ["compose"]), [])
            self.assertEqual(self.probes, [])
            self.assertEqual(guard.check_backend(self.live, ["compose"], target=self.target), [])
            self.assertEqual(self.probes, ["api", "worker"])
            self.rows["api-id"]["Config"]["Labels"][guard.REVISION_LABEL] = "b" * 40
            with self.assertRaisesRegex(ValueError, "api_active_image_mismatch"):
                guard.check_backend(self.live, ["compose"], target=self.target)

    def test_wrong_role_or_budget_and_missing_launch_configuration_stop(self):
        for key in ("api", "worker"):
            with patch.object(guard, "run", return_value='{"role":"other","limit":15}'), \
                    self.assertRaisesRegex(ValueError, key + "_pool_contract_invalid"):
                guard.verify_pool(key, self.live[key])
            with patch.object(guard, "run", side_effect=self.fixture), \
                    patch.dict(self.rows[self.live[key]], {"Args": []}), self.assertRaises(ValueError):
                guard.guard_switch(self.live, self.services, self.target)

    def test_readiness_timeout_and_configuration_drift_are_not_success(self):
        with patch.object(guard, "run", return_value="starting"), patch.object(guard.time, "sleep"), \
                self.assertRaisesRegex(ValueError, "api_readiness_timeout"):
            guard.wait_for_api("fixture")
        self.rows["worker-id"]["Config"]["Labels"]["com.docker.compose.config-hash"] = "different"
        with patch.object(guard, "run", side_effect=self.fixture):
            self.assertEqual(guard.check_backend(self.live, ["compose"]), ["worker_compose_drift"])


class PoolRecoveryTests(unittest.TestCase):
    """恢复只允许同一对镜像及无迁移的交接；测试不会运行服务或写入真实回执。"""

    def test_missing_recovery_image_and_changed_schema_block_switch(self):
        import backend_pool_release as pool

        old, target = "a" * 40, "b" * 40
        with (
            patch.object(pool, "read_release_state", return_value={
                "backend": {"revision": old, "containers": {"api": "a", "worker": "w"}}
            }),
            patch.object(pool, "run", return_value="apps/api/app/db/capacity.py") as run,
            patch.object(pool, "running_release_containers", return_value={"api": "a", "worker": "w"}),
            patch.object(pool, "image_id", return_value="old"),
            patch.object(pool, "service_image", return_value="other") as actual,
            patch.object(pool, "migration_status", return_value="v1"),
            patch.object(pool, "migration_chain", return_value=["v1", "v2"]),
        ):
            with self.assertRaisesRegex(ValueError, "original_image_drift"):
                pool.prepare(target)
            actual.return_value = "old"
            with self.assertRaisesRegex(ValueError, "unchanged_schema"):
                pool.prepare(target)
            run.side_effect = [run.return_value + "\napps/api/alembic/versions/changed.py", ""]
            with self.assertRaisesRegex(ValueError, "mixed_release"):
                pool.prepare(target)

    def test_restore_partial_api_update_without_restarting_old_worker(self):
        import backend_pool_release as pool
        from unittest.mock import Mock

        old, target = "a" * 40, "b" * 40
        record = dict(previous=old, target=target, old_image=old, new_image=target, head="v1")
        file = Mock()
        file.is_symlink.return_value = False
        file.stat.return_value.st_size = 400
        file.read_bytes.return_value = json.dumps(record).encode()
        live = {"api": target, "worker": old}
        switches = []

        def run(*args, **_):
            if args[0] == "git":
                return target
            if args[:2] == ("compose", "ps"):
                return live[args[-1]]
            if args[:3] == ("docker", "image", "inspect"):
                return target
            if args[:2] == ("compose", "up"):
                switches.append(args[-1])
                live[args[-1]] = old
                return ""
            if args[:2] in (("docker", "tag"), ("compose", "exec")):
                return ""
            self.fail("unexpected operation")

        with (
            patch.object(pool, "catalog_mode", return_value="embedded"),
            patch.object(pool, "before_file", return_value=file),
            patch.object(pool, "run", side_effect=run),
            patch.object(pool, "read_release_state", return_value={"backend": None}) as baseline,
            patch.object(pool, "image_id", side_effect=lambda _, label: label),
            patch.object(pool, "running_release_containers", return_value=live),
            patch.object(pool, "service_image", side_effect=lambda cid: cid),
            patch.object(pool, "compose_args", return_value=["compose"]),
            patch.object(pool, "independent_readiness"),
            patch.object(pool, "migration_status", return_value="v1"),
            patch.object(pool, "check_backend", return_value=[]),
            patch.object(pool, "record_release") as save,
        ):
            live["worker"] = "c" * 40
            with self.assertRaisesRegex(ValueError, "container_drift"):
                pool.recover(target)
            self.assertFalse(switches)
            save.assert_not_called()
            live["worker"] = old
            pool.recover(target)
            self.assertEqual(switches, ["api"])
            save.assert_called_once_with(pool.ROOT, ["backend"], old)
            baseline.return_value = {"backend": {"revision": "d" * 40}}
            with self.assertRaisesRegex(ValueError, "newer_release"):
                pool.recover(target)
