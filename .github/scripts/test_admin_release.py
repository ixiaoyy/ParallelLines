"""管理中心发布合同。仅使用合成镜像、临时版本文件和本地命令替身。"""

import io
import os
from pathlib import Path
import shutil
import subprocess
import sys
import tempfile
import unittest
from unittest import mock

import admin_release as release
import deploy_artifacts as artifacts
import frontend_images as images
from test_deploy_artifacts import BEFORE, ROOT, SHA, LoadedFixture, make_archive
from test_forum_deploy import SHELL


def version(tag=SHA, run="52"):
    """构造具有独立本机 ID、配置摘要和运行号的合成回执。"""
    return artifacts.admin_version(tag, "sha256:" + tag[0] * 64, "sha256:" + "7" * 64, run)


class AdminPlanTests(unittest.TestCase):
    def test_real_tracked_inputs_exclude_public_pages(self):
        """两个路径集合依据实际受管文件验证，不创建临时 Git 仓库或查询远端。"""
        def files(paths):
            return set(subprocess.check_output(
                ["git", "ls-files", "--", *paths], cwd=ROOT, timeout=10, text=True
            ).splitlines())

        admin = files(artifacts.ADMIN_PATHS)
        public = files(artifacts.RELEASE_PATHS["frontend"])
        for name in ("apps/admin/src/router.ts", "apps/admin/nginx.conf",
                     "apps/admin/src/features/console/AdminConsoleShell.vue",
                     "apps/admin/src/features/moderation/ModerationPage.vue",
                     "apps/web/management/index.ts", "apps/web/vite.admin.config.ts"):
            self.assertIn(name, admin)
            self.assertNotIn(name, public)
        for name in ("apps/web/src/features/admin/queries.ts",
                     "apps/web/src/features/auth/unified/session.ts", "apps/web/src/shared/api/client.ts",
                     "apps/web/public/favicon.svg", "pnpm-lock.yaml", "apps/web/Dockerfile.prebuilt"):
            self.assertIn(name, admin & public)
        self.assertIn("apps/web/src/app/standalonePage.ts", public - admin)
        self.assertIn("apps/web/src/features/catalog/covers.ts", public & admin)
        page = "apps/catalog/src/pages/CatalogHomePage.vue"
        self.assertTrue((ROOT / page).is_file())
        self.assertNotIn(page, public | admin)
        self.assertNotIn("apps/web/src/features/auth/unified/session.test.ts", admin)
        self.assertFalse(any(p.endswith(".md") for p in admin))

    def test_legacy_plan_cannot_turn_missing_admin_scope_into_a_release(self):
        plan = artifacts.make_plan({"GITHUB_SHA": SHA, "GITHUB_EVENT_NAME": "push",
                                    "GITHUB_RUN_ID": "45", "GITHUB_REPOSITORY": "demo",
                                    "GITHUB_REF": "refs/heads/main"})
        self.assertEqual(plan["schema"], 2)
        del plan["scopes"]["admin"]
        with self.assertRaisesRegex(ValueError, "scope_missing"):
            artifacts.validate_plan(plan, SHA, "demo", "45", "workflow_run")
        plan.pop("admin_redirects")
        plan["schema"] = 1
        self.assertFalse(artifacts.validate_plan(plan, SHA, "demo", "45", "workflow_run")["admin"])

    def test_disabled_admin_no_active_revision_no_deployment(self):
        state = {"schema": 1, "revisions": dict.fromkeys(artifacts.RELEASE_PATHS, BEFORE),
                 "forum_enabled": True}
        plan = {"revision": SHA, "scopes": {"admin": True}}

        def changed(component, old, new):
            """只有已启用且后台输入变化的站点才需要交付管理端。"""
            return component == "admin" and old != new

        self.assertFalse(any(artifacts.reconcile_scopes(plan, state, changed).values()))
        state["admin_revision"] = BEFORE
        scopes = artifacts.reconcile_scopes(plan, state, changed)
        self.assertEqual([key for key, yes in scopes.items() if yes], ["admin"])
        plan["scopes"]["admin"] = False
        with self.assertRaisesRegex(ValueError, "pending_admin_artifact"):
            artifacts.reconcile_scopes(plan, state, changed)
        state["admin_revision"] = SHA
        self.assertFalse(any(artifacts.reconcile_scopes(plan, state, changed).values()))

    def test_ci_detects_admin_adapter_and_deploy_rechecks_the_receipt(self):
        """真实 plan 与 resolve-deploy 交接；不访问仓库历史和远端。"""
        with tempfile.TemporaryDirectory() as tmp:
            plan, baseline, created, deploy = [Path(tmp) / name for name in ("plan", "base", "ci", "deploy")]
            env = {"GITHUB_EVENT_NAME": "push", "GITHUB_SHA": SHA, "BEFORE_SHA": BEFORE,
                   "GITHUB_REPOSITORY": "test/project", "GITHUB_RUN_ID": "42",
                   "GITHUB_REF": "refs/heads/main", "FRONTEND_CHANGED": "true"}
            args = ["cli", "plan", "--detect-inputs", "--output", str(plan), "--github-output", str(created)]
            with mock.patch.object(artifacts.os, "environ", env), mock.patch.object(sys, "argv", args), \
                 mock.patch.object(artifacts, "changed_since_release", side_effect=lambda key, *_: key == "admin"):
                artifacts.main()
            ci = dict(line.split("=", 1) for line in created.read_text().splitlines())
            self.assertEqual((ci["admin"], ci["frontend"]), ("true", "false"))
            env.update(GITHUB_EVENT_NAME="workflow_run", DEPLOY_SHA=SHA, SOURCE_RUN_ID="42")
            args = ["cli", "resolve-deploy", "--source", str(plan), "--release-state", str(baseline),
                    "--github-output", str(deploy)]
            state = {"schema": 1, "forum_enabled": True, "revisions": dict.fromkeys(artifacts.RELEASE_PATHS, SHA),
                     "admin_revision": BEFORE, "admin_redirects": False,
                     "admin_recipes": artifacts.admin_recipes(ROOT, False)}
            with mock.patch.object(artifacts.os, "environ", env), mock.patch.object(sys, "argv", args), \
                 mock.patch.object(artifacts, "changed_since_release", side_effect=lambda key, *_: key == "admin"), \
                 mock.patch.object(Path, "cwd", return_value=ROOT), mock.patch.object(artifacts, "host_runner_pending", return_value=False):
                artifacts.write_json(baseline, state)
                artifacts.main()
                output = dict(line.split("=", 1) for line in deploy.read_text().splitlines())
                self.assertEqual((output["admin"], output["admin_before"]), ("true", BEFORE))
                for component in ("web_required", "frontend", "backend", "nginx", "compose"):
                    self.assertEqual(output[component], "false")
                artifacts.write_json(baseline, {**state, "admin_recipes": {}})
                with self.assertRaisesRegex(ValueError, "recipe_update"):
                    artifacts.main()

    def test_standalone_and_full_stack_workflow_handoff(self):
        ci = (ROOT / ".github/workflows/ci.yml").read_text("utf8")
        deploy = (ROOT / ".github/workflows/deploy.yml").read_text("utf8")
        build = (ROOT / ".github/actions/build-admin/action.yml").read_text("utf8")
        self.assertIn("plan --detect-inputs", ci)
        self.assertIn("if: needs.changes.outputs.admin == 'true'", ci)
        self.assertEqual(build.count("run: pnpm build:admin"), 1)
        self.assertIn("--dist apps/admin/dist", build)
        self.assertIn("apps/web/Dockerfile.prebuilt", build)
        self.assertNotIn(":latest", build)
        for item in ("Download the exact admin image", "Build enabled admin only",
                     "Verify admin artifact", "Release only the enabled management center"):
            part = deploy.split("- name: " + item, 1)[1].split("- name:", 1)[0]
            self.assertIn("steps.plan.outputs.admin == 'true'", part)
        self.assertIn("parallellines-admin-web-${{ env.DEPLOY_SHA }}", deploy)
        self.assertLess(deploy.index("verify-admin"), deploy.index("Transfer the exact backend"))
        self.assertIn("--run-id $SOURCE_RUN_ID", deploy)
        self.assertIn("admin_release.py update --expected $ADMIN_BEFORE", deploy)


class AdminReleaseTests(unittest.TestCase):
    def setUp(self):
        directory = tempfile.TemporaryDirectory()
        self.addCleanup(directory.cleanup)
        self.repo = Path(directory.name)
        self.pin = self.repo / artifacts.ADMIN_STATE
        self.pin.parent.mkdir()
        self.old = version(BEFORE, "41")
        self.new = version()

    def test_disabled_does_not_need_docker_and_bad_pins_stop(self):
        with mock.patch.object(artifacts, "running_release_containers", side_effect=AssertionError):
            self.assertIsNone(artifacts.admin_snapshot(self.repo)["admin_revision"])
        (self.repo / artifacts.ADMIN_REDIRECTS).touch()
        with self.assertRaisesRegex(ValueError, "requires_enabled"):
            artifacts.read_admin_state(self.repo)
        (self.repo / artifacts.ADMIN_REDIRECTS).unlink()
        release.write_state(self.repo, self.old, None)
        good = self.pin.read_text("ascii")
        for invalid in (good + "OTHER_ENV=1\n", good + good, good.replace(BEFORE, "latest"),
                        good.replace("ADMIN_IMAGE_ID", "ADMIN_IMAGE"), good + "ADMIN_PREVIOUS_IMAGE_ID=1\n"):
            self.pin.write_text(invalid, encoding="ascii")
            with self.assertRaises(ValueError):
                artifacts.read_admin_state(self.repo)

    def test_snapshot_checks_running_image_and_optional_redirect(self):
        release.write_state(self.repo, self.old, None)
        (self.repo / artifacts.ADMIN_REDIRECTS).touch()
        live = {"admin-web": "f" * 64}
        line = f"{self.old['IMAGE_ID']} {images.ADMIN}:{BEFORE} {BEFORE} running healthy"
        with mock.patch.object(subprocess, "check_output", return_value=line):
            self.assertEqual(artifacts.admin_snapshot(self.repo, live),
                             {"admin_revision": BEFORE, "admin_redirects": True})
        with mock.patch.object(subprocess, "check_output", return_value=line.replace(BEFORE, SHA)):
            with self.assertRaisesRegex(ValueError, "drift:admin"):
                artifacts.admin_snapshot(self.repo, live)
        with self.assertRaisesRegex(ValueError, "drift:admin"):
            artifacts.admin_snapshot(self.repo, {})

    def test_register_does_not_auto_enable_invalid_site(self):
        """首次登记必须来自匹配的制品并通过站点检查；错误配置恢复未启用状态。"""
        archive = self.repo / images.archive_name(SHA, images.ADMIN)
        digest = make_archive(archive, tags=[f"{images.ADMIN}:{SHA}"])
        images.write_receipt(self.repo, SHA, digest, SHA, "52", images.ADMIN)
        with mock.patch.object(release, "check_site"), mock.patch.object(
            release, "verify_loaded", return_value={"native_image_id": digest}
        ), mock.patch.object(release, "compose_files", side_effect=[ValueError("bad_config"), []]):
            with self.assertRaisesRegex(ValueError, "bad_config"):
                release.register(self.repo, self.repo, SHA, "52")
            self.assertFalse(self.pin.exists())
            release.register(self.repo, self.repo, SHA, "52")
            current, previous = artifacts.read_admin_state(self.repo)
            self.assertIsNone(previous)
            self.assertEqual(current["SOURCE_RUN_ID"], "52")
            with self.assertRaisesRegex(ValueError, "already_enabled"):
                release.register(self.repo, self.repo, SHA, "52")

    def test_ci_receipt_and_receiver_reject_wrong_family_or_run(self):
        archive = self.repo / images.archive_name(SHA, images.ADMIN)
        digest = make_archive(archive, tags=[f"{images.ADMIN}:{SHA}"])
        images.write_receipt(self.repo, SHA, digest, SHA, "52", images.ADMIN)
        receipt = images.verify_web(self.repo, SHA, "52", images.ADMIN)
        with self.assertRaisesRegex(ValueError, "artifact_identity"):
            images.verify_web(self.repo, SHA, "51", images.ADMIN)
        with self.assertRaisesRegex(ValueError, "alias"):
            images.archive_identity(archive, SHA)
        raw = archive.read_bytes()
        received = release.receive_archive(io.BytesIO(raw), self.repo / "receiver",
                                           receipt["archive_sha256"], SHA, digest)
        self.assertEqual(received["image_config_digest"], digest)
        with self.assertRaisesRegex(ValueError, "archive_changed"):
            release.receive_archive(io.BytesIO(raw + b"!"), self.repo / "bad",
                                    receipt["archive_sha256"], SHA, digest)
        make_archive(archive, tags=[f"{images.ADMIN}:{SHA}", f"{images.ADMIN}:latest"])
        with self.assertRaisesRegex(ValueError, "alias"):
            images.archive_identity(archive, SHA, images.ADMIN)

    def test_loaded_admin_only_uses_exact_tag_for_both_stores(self):
        for classic in (True, False):
            fixture = LoadedFixture(classic=classic)
            fixture.records = fixture.records[:1]
            with mock.patch.object(images.shutil, "which", return_value="fixture-ctr"):
                result = images.verify_loaded(SHA, fixture.config_digest, run=fixture.run, image=images.ADMIN)
            self.assertEqual(result["image_config_digest"], fixture.config_digest)
            self.assertEqual(fixture.calls[0][5:], [f"{images.ADMIN}:{SHA}"])

    def test_success_and_explicit_rollback_even_if_new_instance_unhealthy(self):
        release.write_state(self.repo, self.old, None)
        with mock.patch.object(release, "require_image"), mock.patch.object(release, "check_site"), \
             mock.patch.object(release, "compose_files", return_value=["docker", "compose"]), \
             mock.patch.object(release, "running_release_containers", return_value={}), \
             mock.patch.object(subprocess, "run") as run:
            self.assertEqual(release.switch(self.repo, BEFORE, self.new), SHA)
            self.assertEqual(artifacts.read_admin_state(self.repo), (self.new, self.old))
            self.assertEqual(release.switch(self.repo, SHA, None), BEFORE)
            self.assertEqual(artifacts.read_admin_state(self.repo), (self.old, self.new))
            self.assertEqual([row.kwargs["env"]["ADMIN_IMAGE_TAG"] for row in run.call_args_list],
                             [SHA, BEFORE])
            for row in run.call_args_list:
                self.assertEqual(row.args[0][-1], "admin-web")
                self.assertIn("--no-deps", row.args[0])
                self.assertIn("--no-build", row.args[0])
        self.assertFalse((self.repo / artifacts.RELEASE_STATE).exists())

    def test_origin_html_cannot_substitute_for_script(self):
        html = '<script type="module" src="/assets/index-abc.js"></script><div id="app"></div>'
        response = subprocess.CompletedProcess([], 0, stdout=html + "\n200")
        for asset in ("200 application/javascript 651", "200 text/html 430", "200 text/javascript 0"):
            with mock.patch.object(release, "check_running", return_value="container"), \
                 mock.patch.object(release, "output", side_effect=[html, asset]), \
                 mock.patch.object(subprocess, "run", return_value=response):
                if asset.endswith("651"):
                    release.check_site(self.new)
                else:
                    with self.assertRaisesRegex(ValueError, "entry_script_unavailable"):
                        release.check_site(self.new)

    def test_failed_switch_restores_before_and_interrupt_recovers(self):
        release.write_state(self.repo, self.old, None)
        original = self.pin.read_bytes()
        with mock.patch.object(release, "require_image"), mock.patch.object(release, "check_site"), \
             mock.patch.object(release, "compose_files", return_value=[]), \
             mock.patch.object(release, "activate", side_effect=[ValueError("health"), None, None]) as activate:
            with self.assertRaisesRegex(ValueError, "failed_restored"):
                release.switch(self.repo, BEFORE, self.new)
            self.assertEqual(self.pin.read_bytes(), original)
            self.assertEqual(release.switch(self.repo, BEFORE, None, recover=True), BEFORE)
            self.assertEqual([call.args[1] for call in activate.call_args_list], [self.new, self.old, self.old])
            with self.assertRaisesRegex(ValueError, "baseline_changed"):
                release.switch(self.repo, SHA, self.new)

    @unittest.skipUnless(SHELL, "需要项目已有的 POSIX shell")
    def test_selector_uses_validated_env_even_if_sudo_drops_variables(self):
        for name in ("docker-compose.admin.yml", "docker-compose.admin-redirects.yml",
                     "docker-compose.forum.yml", "docker-compose.unified.yml",
                     "docker-compose.gateway-sites.yml", "deploy/docker-compose.migration.yml",
                     "deploy/docker-compose.worker-isolation.yml", "deploy/nginx/forum.conf",
                     "deploy/nginx/forum-main-redirects.conf", "deploy/nginx/admin-frame.map",
                     "deploy/nginx/admin.conf", "deploy/nginx/admin-redirects.conf",
                     "deploy/nginx/sites.d/00-include-sites.conf", "deploy/nginx/sites.d/verify-gateway-sites.mjs",
                     "deploy/nginx/sites.d/verify_gateway_sites.py", ".github/scripts/deploy_artifacts.py"):
            dest = self.repo / name
            dest.parent.mkdir(parents=True, exist_ok=True)
            shutil.copyfile(ROOT / name, dest)
        sites = self.repo / "sites.d"
        sites.mkdir()
        shutil.copyfile(ROOT / "deploy/nginx/admin.conf", sites / "admin.conf")
        (self.pin.parent / "forum-enabled").write_text("forum-fixture")
        (self.pin.parent / "unified-auth-enabled").write_text("auth-fixture")
        (self.pin.parent / "gateway-sites-enabled").write_bytes(b"admin.conf=admin.pingxingxian.space\n")
        release.write_state(self.repo, self.new, self.old)
        script = """
set -eu
python3() { "$PYTHON" "$@"; }
sudo() {
    case "$1" in
        test) return 0 ;;
        docker) echo "$IMAGE" ;;
        *) return 99 ;;
    esac
}
. "$HELPER"
printf '%s' "$COMPOSE_FILES"
"""
        env = {**os.environ, "PYTHON": Path(sys.executable).as_posix(), "IMAGE": self.new["IMAGE_ID"],
               "GATEWAY_SITES_DIR": sites.as_posix(),
               "HELPER": (ROOT / ".github/scripts/select_compose_files.sh").as_posix()}
        for redirects in (False, True):
            if redirects:
                (self.repo / artifacts.ADMIN_REDIRECTS).touch()
            result = subprocess.run([SHELL, "-c", script], env=env, cwd=self.repo, text=True,
                                    capture_output=True, timeout=15)
            self.assertEqual(result.returncode, 0, result.stderr)
            self.assertIn("--env-file .deployment/admin-enabled -f docker-compose.admin.yml", result.stdout)
            self.assertEqual("docker-compose.admin-redirects.yml" in result.stdout, redirects)
        env["IMAGE"] = self.old["IMAGE_ID"]
        bad = subprocess.run([SHELL, "-c", script], env=env, cwd=self.repo, capture_output=True, timeout=15)
        self.assertNotEqual(bad.returncode, 0)
        self.assertIn(b"pinned admin image", bad.stderr)


if __name__ == "__main__":
    unittest.main()
