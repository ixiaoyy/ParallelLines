"""只模拟容器和回执 I/O。通过真实单角色切换、回退、健康和对端保护逻辑。"""

from copy import deepcopy
from pathlib import Path
from tempfile import TemporaryDirectory
import unittest
from unittest.mock import patch

import backend_pool_release as pool

OLD, FIRST, NEXT = ("a" * 40, "b" * 40, "c" * 40)


class BackendRoleTests(unittest.TestCase):
    def setUp(self):
        root = Path(self.enterContext(TemporaryDirectory()))
        (root / ".deployment").mkdir()
        self.target = FIRST
        self.live = {"api": "api-old", "worker": "worker-old"}
        self.images = dict.fromkeys(self.live.values(), OLD)
        self.alias = dict.fromkeys(self.live, OLD)
        self.entry = {"revision": OLD, "containers": self.live.copy()}
        self.switched = []
        self.tags = []
        self.checks = []
        self.fault = None
        self.enterContext(patch.multiple(
            pool, ROOT=root, run=self.run_cmd, image_id=self.image_id,
            service_image=self.images.__getitem__, catalog_mode=lambda: "embedded",
            read_release_state=lambda _: {"backend": deepcopy(self.entry)},
            platform_release_state=self.snapshot, record_release=self.record,
            running_release_containers=self.live.copy, compose_args=lambda: ["compose"],
            migration_status=lambda _: "schema", migration_chain=lambda _: ["schema"],
            check_backend=lambda *_: [], independent_readiness=lambda: self.checks.append("http"),
            verify_pool=self.probe,
        ))

    def snapshot(self, _):
        return {"revisions": {"backend": self.entry.get("covered", self.entry["revision"])}}

    def record(self, root, roles, common, **meta):
        self.assertEqual(roles, ["backend"])
        self.entry = None if common is None else {
            "revision": common, "containers": self.live.copy(), **meta,
        }

    def role(self, tag):
        self.assertIn(tag, {"parallellines-worker:latest", "parallellines-api:latest"})
        return tag.split("-")[1].split(":")[0]

    def image_id(self, tag, expected):
        if tag.endswith(":latest"):
            return self.alias[self.role(tag)]
        self.assertEqual(tag, "parallellines-backend:" + expected)
        return expected

    def run_cmd(self, *args, **kw):
        if args[:2] == ("git", "rev-parse"):
            return self.target
        if args[:2] == ("git", "merge-base"):
            return ""
        if args[:2] == ("compose", "config"):
            return args[-1] + "-recipe"
        if args[:2] == ("compose", "ps"):
            return self.live[args[-1]]
        if args[:3] == ("docker", "image", "inspect"):
            return self.alias[self.role(args[-1])]
        if args[:2] == ("docker", "tag"):
            role = self.role(args[-1])
            self.tags.append(role)
            self.alias[role] = args[2]
            return ""
        if args[:2] == ("compose", "up"):
            role = args[-1]
            self.assertIn("--no-deps", args)
            self.assertIn("--no-build", args)
            self.switched.append(role)
            cid = role + "-" + str(len(self.switched))
            self.images[cid] = self.alias[role]
            self.live[role] = cid
            return ""
        if args[:3] == ("python3", "-B", "deploy/admin/idle.py"):
            self.checks.append("idle")
            return "idle"
        self.fail(args)

    def probe(self, name, cid):
        if self.fault == name and self.images[cid] == self.target:
            raise ValueError("fixture_failure")

    def test_api_then_worker_then_worker_only_rollback(self):
        pool.release_one(FIRST, OLD, "api")
        api = self.live["api"]
        self.assertEqual(self.live["worker"], "worker-old")
        self.assertEqual(self.entry["role_versions"], {"api": FIRST, "worker": OLD})
        self.assertNotIn("idle", self.checks)
        self.checks.clear()
        self.target = NEXT
        pool.release_one(NEXT, FIRST, "worker")
        self.assertEqual(self.entry["covered"], NEXT)
        self.assertEqual(self.entry["role_versions"], {"api": FIRST, "worker": NEXT})
        pool.recover(NEXT)
        self.assertEqual(self.live["api"], api)
        self.assertEqual(self.entry["covered"], FIRST)
        self.assertEqual(self.entry["role_versions"], {"api": FIRST, "worker": OLD})
        self.assertNotIn("http", self.checks)
        self.assertEqual(self.switched, ["api", "worker", "worker"])
        self.assertEqual(self.tags, self.switched)

    def test_bad_api_recovers_without_mutating_worker(self):
        self.fault = "api"
        with self.assertRaisesRegex(ValueError, "single_role_restored"):
            pool.release_one(FIRST, OLD, "api")
        self.assertEqual(self.entry["revision"], OLD)
        self.assertEqual(self.entry["containers"]["worker"], "worker-old")
        self.assertEqual(self.tags, ["api", "api"])
        self.assertEqual(self.switched, self.tags)
        self.assertFalse((pool.ROOT / ".deployment/backend-role-pending.json").exists())

    def test_interrupted_switch_can_only_restore_its_own_role(self):
        marker = pool.ROOT / ".deployment/backend-role-pending.json"
        with patch.object(pool, "_confirm", side_effect=KeyboardInterrupt):
            with self.assertRaises(KeyboardInterrupt):
                pool.release_one(FIRST, OLD, "api")
        self.assertTrue(marker.exists())
        self.assertIsNone(self.entry)
        pool.recover(FIRST)
        self.assertFalse(marker.exists())
        self.assertEqual(self.entry["revision"], OLD)
        self.assertEqual(self.switched, ["api", "api"])
        self.assertEqual(self.live["worker"], "worker-old")

    def test_baseline_and_peer_drift_stop_before_tagging(self):
        with self.assertRaisesRegex(ValueError, "changed_baseline"):
            pool.release_one(FIRST, NEXT, "worker")
        self.assertFalse(self.switched)
        pool.release_one(FIRST, OLD, "api")
        self.live["worker"] = "other-worker"
        with self.assertRaisesRegex(ValueError, "untouched_role_changed"):
            pool.recover(FIRST)
        self.assertEqual(self.tags, ["api"])
        self.assertEqual(self.switched, ["api"])


if __name__ == "__main__":
    unittest.main()
