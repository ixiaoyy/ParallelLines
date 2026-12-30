"""工作台选版边界：使用实际构建配方与内存中的版本差异，不访问远端或生产。"""

from pathlib import Path
from types import SimpleNamespace
import json
import runpy
import sys
import subprocess
import unittest
from unittest.mock import patch

from deploy_artifacts import RELEASE_PATHS
import main_release_current
import plan_desk_service as plan

ROOT = Path(__file__).resolve().parents[2]
LIVE, TARGET, OPERATOR = ("a" * 40, "b" * 40, "c" * 40)
CONFIG = "apps/api/desk_api/config.py"
DELIVERY = "apps/api/desk_reminders/delivery.py"
SHARES = {"apps/api/desk_api/shares.py", "apps/api/desk_api/share_policy.py"}
RESEARCH = "apps/api/desk_api/research.py"
SHARE_HTTP = "apps/api/desk_api/share_endpoints.py"
SHARE_SCHEMA = "apps/api/app/schemas/workspace_mini_share.py"


class DeskServicePlanTests(unittest.TestCase):
    def setUp(self):
        self.diffs = {(LIVE, TARGET): set(), (TARGET, plan.MAIN): set(), (OPERATOR, plan.MAIN): set()}
        self.recipes = {}
        self.ancestry = set()
        for name in ("git", "changed"):
            stub = patch.object(plan, name, getattr(self, name))
            stub.start()
            self.addCleanup(stub.stop)

    def git(self, command, *args):
        if command == "ls-tree":
            # 历史版本无锁，保留原来对跨版本共享差异的严格保护。
            return b""
        if command == "show":
            rev, file = args[0].split(":")
            self.assertIn(rev, (LIVE, TARGET))
            return self.recipes.get((rev, file), (ROOT / file).read_bytes())
        self.assertEqual((command, args[0]), ("merge-base", "--is-ancestor"))
        self.ancestry.add(args[1:])

    def changed(self, base, target, paths):
        return any(
            item == path or (path.endswith("/") and item.startswith(path))
            for item in self.diffs[base, target] for path in paths
        )

    def check(self, service="api", action="publish"):
        return plan.plan(service, action, TARGET, LIVE, OPERATOR)

    def test_api_and_reminders_are_independent(self):
        # 首次提醒版本修改的共享 worker 文件不在 API 镜像构建范围。
        self.diffs[LIVE, TARGET] = {
            "apps/api/app/services/workspace_email.py", "apps/api/app/services/background_jobs.py",
            "apps/api/app/db/reminder_owner.py", "apps/api/Dockerfile", DELIVERY,
        }
        with self.assertRaisesRegex(ValueError, "unchanged"):
            self.check()
        self.diffs[LIVE, TARGET].add(CONFIG)
        self.diffs[TARGET, plan.MAIN] = {DELIVERY, "apps/api/app/services/workspace_email.py"}
        self.assertIsNone(self.check())
        self.assertEqual(self.ancestry, {
            (OPERATOR, plan.MAIN), (TARGET, plan.MAIN), (LIVE, TARGET),
        })
        self.diffs[LIVE, TARGET] = {DELIVERY, "apps/desk/src/App.vue", CONFIG}
        self.diffs[TARGET, plan.MAIN] = {CONFIG, "apps/api/app/api/workspace_contract.py"}
        self.assertIsNone(self.check("reminders"))

    def test_platform_accepts_a_mixed_independent_push(self):
        # 使用现有主站候选判断器解析真实 CI 表；独立服务与游戏同时变更不能取消主站候选。
        ci = (ROOT / ".github/workflows/ci.yml").read_text(encoding="utf-8")
        paths = [CONFIG, DELIVERY, "apps/desk/src/App.vue", "apps/games/minesweeper/src/index.ts",
                 "apps/api/app/weather_data/ipv4.bin"]
        for extra, keep in (([], True), ([RESEARCH], True), ([*SHARES], True),
                            (["apps/api/desk_api/embedded/shares.py"], False),
                            (["apps/api/desk_api/embedded/research.py"], False),
                            ([SHARE_HTTP], False), ([SHARE_SCHEMA], False),
                            (["apps/api/desk_api/routes.py"], False),
                            (["apps/api/app/api/workspace_contract.py"], False)):
            delta = (chr(0).join(paths + extra) + chr(0)).encode()
            with patch.object(main_release_current, "require_ancestor"), patch.object(
                subprocess, "check_output", side_effect=[ci, delta]
            ):
                self.assertEqual(main_release_current.is_current(TARGET, OPERATOR), keep)

    def test_share_contract_during_compatibility(self):
        """主站仅运行已冻结的分享实现。旧无锁候选仍然不能带入业务变化。"""
        mode = runpy.run_path(str(ROOT / "deploy/desk-api/scope.py"))["mode"]
        self.assertEqual(mode(SHARES, False), "service")
        excludes = set(RELEASE_PATHS["backend"])
        for path in SHARES:
            self.assertIn(":(exclude)" + path, excludes)
            self.diffs[LIVE, TARGET] = {path}
            with self.assertRaisesRegex(ValueError, "shared_contract"):
                self.check()
        for contract in (SHARE_HTTP, SHARE_SCHEMA):
            self.assertNotIn(":(exclude)" + contract, excludes)
            self.assertEqual(mode(SHARES | {contract}, False), "platform")
            self.diffs[LIVE, TARGET] = SHARES | {contract}
            with self.assertRaisesRegex(ValueError, "shared_contract"):
                self.check()

        recipe = "apps/api/Dockerfile.desk"
        # 即使公共文件未编辑，旧版配方未包含这些输入也不能直接走服务单发。
        self.recipes[LIVE, recipe] = (ROOT / recipe).read_bytes().replace(
            b"desk_api/share_endpoints.py", b""
        )
        self.diffs[LIVE, TARGET] = SHARES | {recipe}
        with self.assertRaisesRegex(ValueError, "shared_contract"):
            self.check()
        self.check(action="rollback-service")

    def test_research_implementation_owned_by_desk(self):
        """计划实现独立交付，旧无锁版本的调度和 HTTP 合同仍受保护。"""
        mode = runpy.run_path(str(ROOT / "deploy/desk-api/scope.py"))["mode"]
        self.assertEqual(mode({RESEARCH}, False), "service")
        self.assertIn(":(exclude)" + RESEARCH, RELEASE_PATHS["backend"])
        self.diffs[LIVE, TARGET] = {RESEARCH}
        with self.assertRaisesRegex(ValueError, "shared_contract"):
            self.check()
        for shared in ("apps/api/desk_api/research_endpoints.py",
                       "apps/api/app/services/research_subscription_policy.py",
                       "apps/api/app/schemas/workspace_research.py"):
            self.diffs[LIVE, TARGET] = {CONFIG, shared}
            with self.assertRaisesRegex(ValueError, "shared_contract"):
                self.check()

    def test_shared_inputs_and_later_replacements(self):
        for service, own, shared in (
            ("api", CONFIG, "apps/api/desk_api/endpoints.py"),
            ("api", CONFIG, "apps/api/app/services/workspace_hot_lists.py"),
            ("api", "apps/api/app/weather_data/ipv4.bin", "apps/api/app/models/user.py"),
            ("reminders", DELIVERY, "apps/api/app/services/todo_channels.py"),
            ("reminders", DELIVERY, "apps/api/app/db/reminder_owner.py"),
            ("reminders", DELIVERY, "apps/api/uv.lock"),
        ):
            with self.subTest(service=service, shared=shared):
                self.diffs[LIVE, TARGET] = {own, shared}
                with self.assertRaisesRegex(ValueError, "shared_contract"):
                    self.check(service)
                self.diffs[LIVE, TARGET] = {own}
                for newer in (own, shared):
                    self.diffs[TARGET, plan.MAIN] = {newer}
                    with self.assertRaisesRegex(ValueError, "superseded"):
                        self.check(service)

    def test_dockerfile_change_cannot_add_shared_inputs(self):
        recipe = "apps/api/Dockerfile.desk"
        self.diffs[LIVE, TARGET] = {recipe}
        original = (ROOT / recipe).read_bytes()
        self.recipes[TARGET, recipe] = original + b"\nENV TZ=UTC\n"
        self.check()
        for statement in (
            b"COPY app/services/email.py ./app/services/",
            b"COPY desk_api/ ./desk_api/",
            b"COPY unrelated/ ./unrelated/",
            b"RUN --mount=type=bind,target=/src true",
        ):
            self.recipes[TARGET, recipe] = original + b"\n" + statement
            with self.assertRaises(ValueError):
                self.check()

    def test_recovery_needs_current_operator_not_historical_source(self):
        del self.diffs[LIVE, TARGET], self.diffs[TARGET, plan.MAIN]
        for action in ("verify", "recover-service", "rollback-service"):
            self.check(action=action)
        for action in ("pause", "resume", "return-platform"):
            self.check("reminders", action)
            with self.assertRaises(ValueError):
                self.check("api", action)
        self.assertEqual(self.ancestry, {(OPERATOR, plan.MAIN)})
        self.diffs[OPERATOR, plan.MAIN] = {"deploy/desk-api/api_profile.py"}
        self.check("reminders", "verify")
        with self.assertRaisesRegex(ValueError, "operator_changed"):
            self.check(action="recover-service")
        self.diffs[OPERATOR, plan.MAIN] = {"deploy/nginx/run-deploy-with-tls-lock.py"}
        self.check("reminders", "pause")
        self.check(action="rollback-service")
        self.diffs[OPERATOR, plan.MAIN] = {"deploy/desk-reminders/owner_control.py"}
        with self.assertRaisesRegex(ValueError, "operator_changed"):
            self.check("reminders", "pause")

    def test_invalid_actions_or_untrusted_history(self):
        for args in (("web", "verify", TARGET, LIVE), ("api", "activate", TARGET, LIVE),
                     ("api", "verify", "main", LIVE), ("reminders", "pause", TARGET, "")):
            with self.assertRaises(ValueError):
                plan.plan(*args, OPERATOR)
        with patch.object(plan, "git", side_effect=subprocess.CalledProcessError(1, "git")):
            with self.assertRaises(subprocess.CalledProcessError):
                self.check()


class DeskSwitchTests(unittest.TestCase):
    """模拟既有服务操作器的失败和恢复，不访问 Docker 或真实主机。"""

    def test_workbench_contract_changes_need_a_compatible_pair(self):
        with patch.object(sys, "path", sys.path.copy()):
            release = runpy.run_path(str(ROOT / "deploy/desk-api/release.py"))
        host = release["host"]
        record = {"image": "fixture", "revision": LIVE}
        platform = {"Config": {"Labels": {host.CONTRACT: host.VERSION}}}
        flags = {"WORKSPACE_RESEARCH_ENABLED": "true", "WORKSPACE_EXTENDED_TRANSPORT": "socket"}
        service = {host.REVISION_LABEL: LIVE}
        with patch.multiple(host, check_root=lambda: None, environment=lambda data: flags,
                            private_file=lambda path: json.dumps({"current": record, "pending": None}),
                            command=lambda *args: json.dumps(service)), patch.object(host, "ready") as ready:
            # 先部署工作台时旧主站仍可使用旧功能；新主站切换前必须能认领新合同。
            local = {"WORKSPACE_RESEARCH_ENABLED": "true"}
            host.check_pair(None, local, record)
            host.check_pair(host.VERSION, local, record)
            host.before_platform_switch(platform, local)
            ready.assert_not_called()
            with self.assertRaisesRegex(host.ContractError, "invalid_extended_transport"):
                host.before_platform_switch(platform, {"WORKSPACE_EXTENDED_TRANSPORT": "invalid"})
            # 新旧主站可用同一代镜像；首次显式启用不能因为业务开关相同跳过服务核验。
            same_image = {**platform["Config"], "Env": ["WORKSPACE_RESEARCH_ENABLED=on"]}
            with self.assertRaisesRegex(host.ContractError, "desk_upgrade_required"):
                host.before_platform_switch(platform, flags, same_image)
            with self.assertRaisesRegex(host.ContractError, "desk_upgrade_required"):
                host.before_platform_switch(platform, flags)
            service[host.CONTRACT] = host.VERSION
            with self.assertRaisesRegex(host.ContractError, "desk_switch_mismatch"):
                host.before_platform_switch(platform, {"WORKSPACE_EXTENDED_TRANSPORT": "socket"})
            ready.assert_not_called()
            host.before_platform_switch(platform, {**flags, "WORKSPACE_RESEARCH_ENABLED": "1"})
            ready.assert_called_once_with(record)

        # 以后主站无关更新不应因为工作台不可用而被拦住。
        current = {**platform["Config"], "Env": ["WORKSPACE_RESEARCH_ENABLED=on",
                                                   "WORKSPACE_EXTENDED_TRANSPORT=socket"]}
        with patch.object(host, "check_root", side_effect=AssertionError("unrelated check")):
            host.before_platform_switch(platform, flags, current)

    def test_private_readiness_failure_restores_previous_api_without_platform(self):
        with patch.object(sys, "path", sys.path.copy()):
            entry = runpy.run_path(str(ROOT / "deploy/desk-api/release.py"))
        switch = entry["switch"]
        host = entry["host"]
        old, new = {"revision": LIVE}, {"revision": TARGET}
        state = {"current": old, "previous": None, "pending": None}
        running = [old]
        probed = []

        def start(*args, **kwargs):
            self.assertEqual(args[-1], "desk-api")
            self.assertIn("--no-deps", args)
            running[0] = new if running[0] == old else old

        def ready(record):
            sha = record["revision"]
            probed.append(sha)
            if sha == TARGET:
                raise host.ContractError("not_ready")

        with patch.dict(switch.__globals__, {
            "validate": lambda _: None, "read_state": lambda: state.copy(),
            "install": lambda *_: new, "command": start,
            "atomic": lambda _, data: state.update(json.loads(data)),
        }), patch.multiple(host, active=lambda: True, container=lambda: "only-api",
                          ready=ready, retire=lambda _: None,
                          weather=lambda _: self.fail("independent update probed the platform"),
                          before_service_switch=lambda _: None,
                          inspect_owned=lambda *_: (running[0], "running")):
            with self.assertRaisesRegex(host.ContractError, "previous_restored_start_not_ready"):
                switch(SimpleNamespace(action="publish", revision=TARGET, expected=LIVE), 1, True)
            self.assertEqual(probed, [TARGET, LIVE])
            self.assertEqual(state, {"current": old, "previous": None, "pending": None})
            with self.assertRaisesRegex(host.ContractError, "current_revision_mismatch"):
                switch(SimpleNamespace(action="publish", revision=TARGET, expected=OPERATOR), 1, True)
            self.assertEqual(running, [old])

    def test_reminder_rollback_never_claims_delivery(self):
        with patch.object(sys, "path", sys.path.copy()):
            entry = runpy.run_path(str(ROOT / "deploy/desk-reminders/release.py"))
        operate = entry["operate"]
        args = SimpleNamespace(action="rollback", revision=LIVE, expected=TARGET)
        state = {"current": {"revision": TARGET}, "previous": {"revision": LIVE}, "pending": None}
        switches = []
        with patch.dict(operate.__globals__, {
            "state": lambda: state.copy(), "owner": lambda: "reminders",
            "activate": lambda item, _, owner: switches.append((item["revision"], owner)),
            "confirm": lambda _: None, "validate": lambda _: None,
            "atomic": lambda _, data: state.update(json.loads(data)),
            "transfer": lambda *_: self.fail("rollback must not change ownership"),
        }):
            with self.assertRaisesRegex(entry["ContractError"], "pause_or_revision_required"):
                operate(args, None)
            self.assertEqual(switches, [])
            operate.__globals__["owner"] = lambda: "paused"
            operate(args, None)
            self.assertEqual(switches, [(LIVE, "paused")])
            self.assertEqual(state["current"]["revision"], LIVE)


if __name__ == "__main__":
    unittest.main()
