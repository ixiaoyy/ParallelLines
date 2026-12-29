"""隔离角色选版测试：只提供源文本，不执行应用或改写 Git 仓库。"""

import unittest
from unittest.mock import patch

import backend_role_scope as scope

OLD = "a" * 40
NEW = "b" * 40
MAIN = "apps/api/app/main.py"
WORKER = "apps/api/app/workers/background_jobs.py"
STATE = "apps/api/app/workers/worker_state.py"
RENDERER = "apps/api/app/services/seo_renderer.py"
JOB = "apps/api/app/services/research_jobs.py"
SHARED = "apps/api/app/services/background_jobs.py"


class BackendRoleScopeTests(unittest.TestCase):
    def setUp(self):
        old = {
            MAIN: b"from app.api import seo as public",
            "apps/api/app/api/seo.py": b"from ..services.seo_renderer import render",
            RENDERER: b"def render(): pass",
            WORKER: b"from . import worker_state\nfrom app.services import research_jobs as jobs",
            STATE: b"def ready(): pass",
            JOB: b"def handle():\n    import app.services.background_jobs as queue",
            SHARED: b"def enqueue(): pass",
        }
        self.after = old.copy()
        sources = patch.object(scope, "_sources", side_effect={OLD: old, NEW: self.after}.__getitem__)
        self.addCleanup(sources.stop)
        sources.start()

    def role(self, *names):
        return scope.select_role(OLD, NEW, set(names))

    def test_nested_alias_and_relative_imports(self):
        self.assertEqual(self.role(RENDERER), "api")
        self.assertEqual(self.role(STATE, WORKER, JOB), "worker")
        self.assertIsNone(self.role(RENDERER, STATE))
        self.assertIsNone(self.role(RENDERER, "apps/api/app/services/orphan.py"))

    def test_shared_across_roles_or_separately_deployed_app(self):
        self.after["apps/api/app/api/__init__.py"] = b"from app.services import background_jobs"
        self.assertIsNone(self.role(SHARED))
        self.after["apps/api/desk_api/runtime.py"] = b"from app.services import seo_renderer"
        self.assertIsNone(self.role(RENDERER))

    def test_community_consumer_rules_out_platform_only(self):
        """独立圈子经子包访问共享服务时，不能因为主站也引用就判成主 API 独占。"""
        self.after["apps/api/community_api/runtime.py"] = b"from community_api.space import endpoints"
        self.after["apps/api/community_api/space/endpoints.py"] = b"from app.services import seo_renderer"
        self.assertIsNone(self.role(RENDERER))
        self.assertEqual(self.role(STATE), "worker")

    def test_handoff_and_path_changes_are_not_single_role_updates(self):
        self.after[MAIN] = b"from app.services import research_jobs"
        self.assertIsNone(self.role(JOB))
        self.assertIsNone(self.role(RENDERER))
        self.after[WORKER] = b"from app.api import seo"
        self.assertIsNone(self.role(RENDERER))
        self.assertIsNone(self.role(JOB))
        del self.after[STATE]
        self.assertIsNone(self.role(STATE))
        self.assertIsNone(self.role(STATE, "apps/api/app/old/worker_state.py"))

    def test_shared_inputs_unknown_or_empty(self):
        self.assertIsNone(self.role())
        for path in ("app/db/capacity.py", "app/db/session.py", "alembic/versions/001.py",
                     "app/api/__init__.py", "app/legacy/routes.py", "Dockerfile", "uv.lock"):
            with self.subTest(path=path):
                self.assertIsNone(self.role(RENDERER, "apps/api/" + path))

    def test_unproven_consumer_falls_back_without_execution(self):
        for source in (
            b"from importlib import import_module as load; load(name)",
            b"def run(): __import__(name)",
            b"from app.services import *",
            b"from app.services import missing_module",
            b"from app.no_longer_present import run",
            b"def broken(",
        ):
            with self.subTest(source=source):
                self.after[WORKER] = source
                self.assertIsNone(self.role(RENDERER))
        self.after[WORKER] = b"raise AssertionError('must not execute')"
        self.assertEqual(self.role(RENDERER), "api")


if __name__ == "__main__":
    unittest.main()
