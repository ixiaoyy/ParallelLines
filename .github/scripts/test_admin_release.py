"""管理中心发布合同。仅使用合成镜像、临时版本文件和本地命令替身。"""

import io
import json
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
import plan_admin_release as standalone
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
                     "apps/web/management/index.ts", "apps/web/vite.admin.config.ts",
                     ".github/actions/build-admin/action.yml"):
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
        workflow = (ROOT / ".github/workflows/admin-web.yml").read_text("utf8")
        self.assertIn("plan --detect-inputs --platform-only", ci)
        self.assertIn("plan --platform-only", deploy)
        self.assertIn("resolve-deploy --platform-only", deploy)
        self.assertNotIn("uses: ./.github/actions/build-admin", ci + deploy)
        self.assertNotIn("admin_release.py update", deploy)
        self.assertNotIn("parallellines-admin-web-", ci + deploy)
        self.assertIn("uses: ./.github/actions/build-admin", workflow)
        self.assertIn("steps.plan.outputs.build == 'true'", workflow)
        self.assertIn("needs.candidate.outputs.build == 'true'", workflow)
        self.assertEqual(build.count("run: pnpm build:admin"), 1)
        self.assertIn("--dist apps/admin/dist", build)
        self.assertIn("apps/web/Dockerfile.prebuilt", build)
        self.assertNotIn(":latest", build)
        self.assertIn("group: deploy-production", workflow.split("\n  release:", 1)[1])
        for name in ("Download the exact admin image", "Verify admin artifact"):
            step = workflow.split("- name: " + name, 1)[1].split("- name:", 1)[0]
            self.assertIn("if: env.OPERATION == 'publish'", step)
        publish = workflow.split("- name: Release only the enabled management center", 1)[1]
        self.assertIn("steps.check.outputs.ready == 'true'", publish)
        self.assertEqual(workflow.count("name: parallellines-admin-web-${{ github.sha }}"), 2)
        self.assertIn("SOURCE_RUN_ID: ${{ github.run_id }}", workflow)
        self.assertIn('--run-id "$SOURCE_RUN_ID"', workflow)
        self.assertLess(workflow.index("verify-admin"), workflow.index("admin_release.py update"))
        self.assertIn("--run-id $SOURCE_RUN_ID", publish)
        self.assertIn("admin_release.py update --expected $ADMIN_BEFORE", publish)
        self.assertIn("rollback|recover)", workflow)
        self.assertNotIn("admin_release.py register", workflow)


class PlatformPlanTests(unittest.TestCase):
    """用内存中的计划和回执验证主站无权补发后台，保留权限及故障检查。"""

    def plan(self, *, event="push", repair=False, web=False, **extra):
        """运行真实 CLI 的计划分支，不读取远端提交或写入文件。"""
        env = {"GITHUB_EVENT_NAME": event, "GITHUB_SHA": SHA, "BEFORE_SHA": BEFORE,
               "GITHUB_REPOSITORY": "test/project", "GITHUB_RUN_ID": "42",
               "GITHUB_REF": "refs/heads/main", "FRONTEND_CHANGED": "true",
               "CHECK_FRONTEND": "true", "REPAIR_ARTIFACTS": str(repair).lower(), **extra}
        args = ["cli", "plan", "--platform-only", "--detect-inputs",
                "--output", "plan", "--github-output", "output"]
        with (
            mock.patch.object(sys, "argv", args), mock.patch.object(artifacts.os, "environ", env),
            mock.patch.object(artifacts, "changed_since_release", return_value=web) as diff,
            mock.patch.object(artifacts, "write_json") as write,
            mock.patch.object(artifacts, "outputs") as emit,
        ):
            artifacts.main()
        plan = write.call_args.args[1]
        self.assertEqual(plan["schema"], 3)
        self.assertEqual(set(plan["scopes"]), set(artifacts.RELEASE_PATHS))
        self.assertNotIn("admin", emit.call_args.args[1])
        self.assertTrue(emit.call_args.args[1]["check_frontend"])
        if event == "push" and not repair:
            expected = [mock.call("frontend", BEFORE, SHA)]
            if web:
                expected.append(mock.call("forum_shell", BEFORE, SHA))
            self.assertEqual(diff.call_args_list, expected)
        else:
            diff.assert_not_called()
        return plan

    def resolve(self, plan, *, changes=(), **overrides):
        """按各组件在用版本模拟累计补发，禁止读取独立后台的业务差异。"""
        state = {"schema": 1, "revisions": dict.fromkeys(artifacts.RELEASE_PATHS, BEFORE),
                 "forum_enabled": True, "admin_revision": BEFORE, "admin_redirects": False,
                 "admin_recipes": artifacts.admin_recipes(ROOT, False), **overrides}
        args = ["cli", "resolve-deploy", "--platform-only", "--source", "plan",
                "--release-state", "baseline", "--github-output", "output"]
        env = {"GITHUB_EVENT_NAME": "workflow_run" if plan["event"] == "push" else "workflow_dispatch",
               "DEPLOY_SHA": SHA, "GITHUB_REPOSITORY": "test/project", "SOURCE_RUN_ID": "42"}
        with (
            mock.patch.object(sys, "argv", args), mock.patch.object(artifacts.os, "environ", env),
            mock.patch.object(Path, "cwd", return_value=ROOT),
            mock.patch.object(Path, "read_text", side_effect=[json.dumps(plan), json.dumps(state)]),
            mock.patch.object(artifacts, "host_runner_pending", return_value=False),
            mock.patch.object(artifacts, "changed_since_release",
                              side_effect=lambda name, *_: name in changes) as diff,
            mock.patch.object(artifacts, "outputs") as emit,
        ):
            artifacts.main()
        result = emit.call_args.args[1]
        self.assertFalse(result["admin"])
        self.assertNotIn("admin", [call.args[0] for call in diff.call_args_list])
        return result

    def test_admin_only_and_repair_pushes_do_not_redeploy_unmodified_web(self):
        # 后台适配器变动不构建 Web；修复工具可备份制品，但不替换净差为空的 Web。
        for repair in (False, True):
            plan = self.plan(repair=repair)
            self.assertIs(plan["scopes"]["frontend"], repair)
            result = self.resolve(plan)
            self.assertFalse(any(result[key] for key in artifacts.RELEASE_PATHS))
            self.assertFalse(result["web_required"])
            self.assertEqual(result["admin_before"], BEFORE)
            self.assertTrue(result["forum_enabled"])
        self.assertTrue(self.plan(event="pull_request")["scopes"]["frontend"])
        self.assertTrue(self.plan(web=True)["scopes"]["frontend"])
        self.assertTrue(self.resolve(self.plan(repair=True), changes={"frontend"})["web_required"])

    def test_platform_only_hands_off_forum_once_and_preserves_unaffected_shell(self):
        plan = self.plan(web=True)
        first = self.resolve(plan, changes={"frontend"})
        self.assertTrue(first["forum_shell"] and first["forum_handoff"])
        main = self.resolve(plan, changes={"frontend"}, forum_assets=True)
        self.assertTrue(main["web_required"])
        self.assertFalse(main["forum_shell"] or main["forum_handoff"])
        shared = self.resolve(plan, changes={"frontend", "forum_shell"}, forum_assets=True)
        self.assertTrue(shared["forum_shell"])
        self.assertFalse(shared["forum_handoff"])
        disabled = self.resolve(plan, changes={"frontend", "forum_shell"}, forum_enabled=False)
        self.assertTrue(disabled["forum_handoff"])
        self.assertFalse(disabled["forum_shell"])

    def test_platform_scope_and_admin_registration_are_not_interchangeable(self):
        plan = self.plan()
        for schema in (1, 2):
            scopes = dict(plan["scopes"])
            if schema == 2:
                scopes["admin"] = True
            with self.assertRaisesRegex(ValueError, "requires_platform_plan"):
                self.resolve({**plan, "schema": schema, "scopes": scopes})
        with self.assertRaisesRegex(ValueError, "scope_missing"):
            self.resolve({**plan, "scopes": {**plan["scopes"], "admin": False}})
        with self.assertRaisesRegex(ValueError, "admin_redirect_invalid"):
            self.resolve({**plan, "admin_redirects": "false"})
        with self.assertRaisesRegex(ValueError, "requires_unified_login"):
            self.plan(VITE_ADMIN_SITE_ENABLED="true")
        with self.assertRaisesRegex(ValueError, "pending_backend_checks"):
            self.resolve(plan, changes={"backend"})

    def test_manual_full_scope_never_publishes_admin_and_retains_recipe_guards(self):
        for event in ("push", "workflow_dispatch"):
            plan = self.plan(event=event)
            if event == "workflow_dispatch":
                result = self.resolve(plan)
                self.assertTrue(all(result[key] for key in artifacts.RELEASE_PATHS))
                self.assertTrue(result["web_required"] and result["host_runner"])
                with self.assertRaisesRegex(ValueError, "manual_full_stack_scope_required"):
                    self.resolve({**plan, "scopes": {**plan["scopes"], "compose": False}})
            with self.assertRaisesRegex(ValueError, "recipe_update"):
                self.resolve(plan, admin_recipes={})
            with self.assertRaisesRegex(ValueError, "redirect_requires_enabled"):
                self.resolve(plan, admin_revision=None, admin_redirects=True)
            with self.assertRaisesRegex(ValueError, "redirect_build_state_mismatch"):
                self.resolve(plan, changes={"frontend"}, admin_redirects=True,
                             admin_recipes=artifacts.admin_recipes(ROOT, True))

    def test_platform_state_checks_forum_but_only_full_guard_verifies_admin_runtime(self):
        entries = dict.fromkeys(artifacts.RELEASE_PATHS)
        live = {"web": "a" * 64, "forum-web": "f" * 64, "admin-web": "b" * 64}
        entries["frontend"] = {"revision": BEFORE, "containers": {
            key: live[key] for key in ("web", "forum-web")}}
        with (
            mock.patch.object(artifacts, "read_release_state", return_value=entries),
            mock.patch.object(artifacts, "read_admin_state", return_value=(version(), None)) as pin,
            mock.patch.object(artifacts, "running_release_containers", return_value=live),
            mock.patch.object(artifacts, "installed_host_runner", return_value=None),
            mock.patch.object(Path, "exists", autospec=True, side_effect=lambda path: path.name == "forum-enabled"),
            mock.patch.object(Path, "is_file", return_value=False),
            mock.patch.object(artifacts, "verify_admin_runtime", side_effect=ValueError("drift:admin")) as verify,
        ):
            result = artifacts.platform_release_state(ROOT)
            self.assertEqual(result["admin_revision"], SHA)
            self.assertEqual(result["revisions"]["frontend"], BEFORE)
            verify.assert_not_called()
            with self.assertRaisesRegex(ValueError, "drift:admin"):
                artifacts.admin_snapshot(ROOT)
            with self.assertRaisesRegex(ValueError, "drift:admin"):
                artifacts.release_snapshot(ROOT)
            pin.return_value = (None, None)
            with self.assertRaisesRegex(ValueError, "drift:admin"):
                artifacts.platform_release_state(ROOT)
            live.pop("forum-web")
            with self.assertRaisesRegex(ValueError, "drift:frontend"):
                artifacts.platform_release_state(ROOT)


class IndependentAdminPlanTests(unittest.TestCase):
    def test_enabled_site_requires_matching_revision_recipe_and_target(self):
        state = {"admin_revision": None, "admin_redirects": False}
        self.assertEqual(standalone.release_input(state, SHA, "", SHA), "disabled")
        state.update(admin_revision=BEFORE, admin_recipes=artifacts.admin_recipes(ROOT, False))
        with self.assertRaisesRegex(ValueError, "baseline_changed"):
            standalone.release_input(state, SHA, SHA, SHA)
        with (
            mock.patch.object(Path, "cwd", return_value=ROOT),
            mock.patch.object(standalone.subprocess, "run") as git,
            mock.patch.object(standalone, "changed_since_release") as diff,
        ):
            with self.assertRaisesRegex(ValueError, "recipe_update"):
                standalone.release_input({**state, "admin_recipes": {}}, SHA, "", SHA)
            git.assert_not_called()
            diff.return_value = True
            latest = "c" * 40
            self.assertEqual(standalone.release_input(state, SHA, "", latest), "superseded")
            with self.assertRaisesRegex(ValueError, "target_superseded"):
                standalone.release_input(state, SHA, BEFORE, latest)
            diff.return_value = False
            self.assertEqual(standalone.release_input(state, SHA, "", SHA), "unchanged")

    def test_approval_waits_only_for_changed_backend_or_compose_receipts(self):
        state = {"admin_revision": BEFORE, "admin_redirects": False,
                 "admin_recipes": artifacts.admin_recipes(ROOT, False)}
        for dependency in ("backend", "compose", None):
            def changed(component, start, target):
                return component in {"admin", dependency} and start != target

            with (
                self.subTest(dependency=dependency), mock.patch.object(Path, "cwd", return_value=ROOT),
                mock.patch.object(standalone.subprocess, "run"),
                mock.patch.object(standalone, "changed_since_release", side_effect=changed),
            ):
                pending = standalone.readiness(state, SHA, "", SHA, None)
                self.assertEqual(pending, "pending" if dependency else BEFORE)
                if dependency:
                    for live in (None, BEFORE, SHA):
                        platform = {"revisions": {dependency: live}}
                        self.assertEqual(standalone.readiness(state, SHA, "", SHA, platform),
                                         BEFORE if live == SHA else "pending")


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
