"""Exercise release scope using disposable real Git history, never production."""

import os
from pathlib import Path
import subprocess
import tempfile
import unittest

import main_release_current
import plan_desk_release as plan


class DeskReleasePlanTests(unittest.TestCase):
    def setUp(self):
        self.tmp = tempfile.TemporaryDirectory()
        self.addCleanup(self.tmp.cleanup)
        self.cwd = Path(self.tmp.name)
        self.previous = Path.cwd()
        os.chdir(self.cwd)
        self.addCleanup(os.chdir, self.previous)
        self.git("init", "-b", "main")
        self.git("config", "user.email", "release-fixture@example.invalid")
        self.git("config", "user.name", "Fixture")
        self.live = self.commit("apps/desk/index.txt", "initial")
        self.backend = self.commit("apps/api/changes.txt", "backend only")
        self.git("update-ref", "refs/remotes/origin/main", self.backend)

    def git(self, *args):
        return subprocess.check_output(["git", *args], text=True, stderr=subprocess.DEVNULL).strip()

    def commit(self, name, data):
        dest = self.cwd / name
        dest.parent.mkdir(parents=True, exist_ok=True)
        dest.write_text(data)
        self.git("add", "--", name)
        self.git("commit", "-m", name)
        return self.git("rev-parse", "HEAD")

    def test_unrelated_push_and_same_version_skip(self):
        self.assertFalse(plan.needs_deploy(self.backend, self.live, True))
        self.assertFalse(plan.needs_deploy(self.backend, self.backend, True))

    def test_cumulative_desk_diff_is_not_lost_after_backend_only_push(self):
        self.commit("apps/desk/index.txt", "release Desk")
        target = self.commit("apps/api/other.txt", "backend follow-up")
        self.git("update-ref", "refs/remotes/origin/main", target)
        self.assertTrue(plan.needs_deploy(target, self.live, True))

    def test_independent_push_does_not_discard_in_flight_main_or_desk(self):
        ci = Path(__file__).resolve().parents[1] / "workflows/ci.yml"
        target = self.commit(".github/workflows/ci.yml", ci.read_text(encoding="utf-8"))
        desk = self.commit("apps/desk/index.txt", "new release")
        self.assertTrue(main_release_current.is_current(target, desk))
        api = self.commit("apps/api/handler.py", "changed")
        self.git("update-ref", "refs/remotes/origin/main", api)
        self.assertFalse(main_release_current.is_current(target, api))
        self.assertTrue(plan.needs_deploy(desk, self.live, True))
        brand = self.commit("apps/web/public/favicon.png", "shared input")
        self.git("update-ref", "refs/remotes/origin/main", brand)
        self.assertTrue(plan.needs_deploy(desk, self.live, True))
        self.assertFalse(plan.needs_deploy(brand, desk, True))
        self.assertFalse(main_release_current.is_current(api, brand))

    def test_docker_context_changes_are_released(self):
        target = self.commit("apps/desk/.dockerignore", "tmp/")
        self.git("update-ref", "refs/remotes/origin/main", target)
        self.assertTrue(plan.needs_deploy(target, self.live, True))

    def test_automatic_does_not_enable_disabled_desk_but_manual_can(self):
        self.assertFalse(plan.needs_deploy(self.backend, "disabled", True))
        self.assertTrue(plan.needs_deploy(self.backend, "", False))
        self.assertTrue(plan.needs_deploy(self.live, "", False))

    def test_interrupted_release_is_retried_even_if_target_has_no_net_desk_changes(self):
        self.assertTrue(plan.needs_deploy(self.backend, f"pending:{self.live}:{self.backend}", True))
        self.assertTrue(plan.needs_deploy(self.backend, f"pending:{self.live}:none", True))

    def test_off_main_target_and_non_ancestor_baseline_stop(self):
        self.git("switch", "-c", "unreleased", self.live)
        other = self.commit("apps/desk/index.txt", "not main")
        with self.assertRaises(subprocess.CalledProcessError):
            plan.needs_deploy(other, self.live, False)
        with self.assertRaises(subprocess.CalledProcessError):
            plan.needs_deploy(self.backend, other, True)
        with self.assertRaises(subprocess.CalledProcessError):
            plan.needs_deploy(self.backend, f"pending:{self.live}:{other}", True)

    def test_operator_change_cannot_replay_an_old_desk_switch(self):
        newer = self.commit(".github/scripts/desk_switch.sh", "updated operator")
        self.git("update-ref", "refs/remotes/origin/main", newer)
        with self.assertRaisesRegex(ValueError, "release rules changed"):
            plan.check_operator(self.backend)
        plan.check_operator(newer)

    def test_owned_brand_files_and_cross_boundary_moves_are_desk_inputs(self):
        for name in ("favicon.png", "apple-touch-icon.png", "app-icon-192.png", "logo-lines-mark.png"):
            external = self.commit("apps/web/public/" + name, name)
            self.git("update-ref", "refs/remotes/origin/main", external)
            self.assertFalse(plan.needs_deploy(external, self.backend, True))
            target = self.commit("apps/desk/brand/" + name, name)
            self.git("update-ref", "refs/remotes/origin/main", target)
            self.assertTrue(plan.needs_deploy(target, self.backend, True))
            self.assertFalse(plan.needs_deploy(self.backend, self.live, True))
            self.backend = target
        self.git("mv", "apps/desk/index.txt", "index.txt")
        self.git("commit", "-m", "move source out of Desk")
        target = self.git("rev-parse", "HEAD")
        self.git("update-ref", "refs/remotes/origin/main", target)
        self.assertTrue(plan.needs_deploy(target, self.backend, True))

    def test_never_accept_unverified_marker(self):
        for value in ("", "latest", "123\n456", "--help", "pending:a:none", f"pending:{self.live}:latest"):
            with self.subTest(value=value), self.assertRaises(ValueError):
                plan.needs_deploy(self.backend, value, True)
