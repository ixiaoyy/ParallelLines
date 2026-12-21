"""只用合成数据验证发布门禁，不读取本机或服务器环境。"""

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

    def test_wiring_guards_before_baseline_write_and_before_success(self):
        deployment = (ROOT / ".github/workflows/deploy.yml").read_text(encoding="utf-8")
        self.assertLess(deployment.index("release_preflight.py pack"), deployment.index("resolve-deploy"))
        self.assertLess(deployment.index("release_preflight.py guard"), deployment.index('record_release "$@"'))
        self.assertLess(deployment.index("release_preflight.py verify"), deployment.index("record_release --revision"))
        policy = (ROOT / guard.OVERLAY).read_text(encoding="utf-8")
        for name in guard.PRIVATE:
            self.assertIn(name + ": null", policy)
        self.assertIn(guard.OVERLAY, (ROOT / ".github/scripts/select_compose_files.sh").read_text(encoding="utf-8"))
