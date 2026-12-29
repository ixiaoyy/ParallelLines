"""合成归档和内存交接模拟，不访问主机运行目录、Docker、网络或数据库。"""

from copy import deepcopy
import json
from pathlib import Path
import subprocess
import sys
from tempfile import TemporaryDirectory
from types import SimpleNamespace
import unittest
from unittest.mock import patch
from zipfile import ZipFile

HERE = Path(__file__).resolve().parent
sys.path.insert(0, str(HERE))
import release
import stage
from release import host
import frontend_images as images
from test_deploy_artifacts import LoadedFixture, SHA, image_config, make_archive

NEXT = "e" * 40
OTHER = "f" * 40
TAG = images.CATALOG_API + ":" + SHA
LOCAL = (b"CATALOG_DATABASE_URL=mysql+asyncmy://pl_catalog:fixture%20value@db:3306/"
         b"parallellines?charset=utf8mb4\nUPLOAD_STORAGE_BACKEND=local\n")

SCOPED = LOCAL.split(b"UPLOAD_STORAGE_BACKEND=", 1)[0]


class DeliveryTests(unittest.TestCase):
    def setUp(self):
        work = TemporaryDirectory()
        self.addCleanup(work.cleanup)
        self.work = Path(work.name)
        self.archive = self.work / "catalog-api.tar.gz"
        self.operator = self.work / "catalog-api.pyz"
        self.receipt = self.work / "catalog-api.json"
        self.config = image_config()
        self.config["config"].update(Cmd=host.CMD, User=host.USER, Env=["LANG=C.UTF-8"])
        make_archive(self.archive, config=self.config, tags=[TAG])

    def test_self_contained_check_and_replaced_inputs(self):
        """从只有三个文件的目录独立运行 pyz，不能依赖工作树、运行环境或已安装库。"""
        result = release.seal(SimpleNamespace(revision=SHA, archive=self.archive,
                                             operator=self.operator, output=self.receipt))
        manifest = json.loads(self.receipt.read_bytes())
        self.assertEqual(set(manifest["recipes"]), {"local", "s3", "r2-scoped", "private-covers"})
        self.assertEqual(manifest["recipes"]["r2-scoped"], host.digest(host.recipe(SHA, "r2-scoped")))
        with ZipFile(self.operator) as archive:
            self.assertEqual(set(archive.namelist()), {
                "__main__.py", "catalog_host.py", "deploy_artifacts.py", "frontend_images.py",
            })

        def check():
            return subprocess.run([
                sys.executable, "-I", "-B", self.operator.name, "check",
                "--receipt", self.receipt.name, "--receipt-sha256", result["receipt_sha256"],
                "--revision", SHA, "--archive", self.archive.name,
            ], cwd=self.work, capture_output=True, text=True, timeout=15)

        ok = check()
        self.assertEqual(ok.returncode, 0, ok.stderr)
        self.assertEqual(ok.stdout.strip(), "verified=" + SHA)
        data = self.receipt.read_bytes()
        self.receipt.write_bytes(data + b"\n")
        self.assertNotEqual(check().returncode, 0)
        self.receipt.write_bytes(data)
        self.archive.write_bytes(self.archive.read_bytes() + b"replaced")
        self.assertNotEqual(check().returncode, 0)

    def test_configuration_and_tag_boundary(self):
        for changes in ({"Cmd": ["uvicorn", "app.main:app"]}, {"User": "0"},
                        {"Env": ["JWT_SECRET_KEY=fixture"]}, {"ExposedPorts": {"8000/tcp": {}}}):
            with self.assertRaisesRegex(ValueError, "image_contract"):
                release.image_contract(self.config["config"] | changes)
        for tags in ([TAG, images.CATALOG_API + ":latest"], ["parallellines-web:" + SHA]):
            make_archive(self.archive, config=self.config, tags=tags)
            with self.assertRaisesRegex(ValueError, "alias"):
                images.archive_identity(self.archive, SHA, images.CATALOG_API)
        self.assertEqual(images.image_tags(SHA, images.ADMIN), [images.ADMIN + ":" + SHA])
        self.assertEqual(len(images.image_tags(SHA, images.WEB)), 2)

    def test_classic_and_containerd_accept_only_exact_catalog_tag(self):
        for classic in (True, False):
            fixture = LoadedFixture(classic=classic)
            fixture.records = fixture.records[:1]
            with patch.object(images.shutil, "which", return_value="fixture-ctr"):
                images.verify_loaded(SHA, fixture.config_digest, run=fixture.run, image=images.CATALOG_API)
            self.assertEqual(fixture.calls[0][5:], [TAG])

    def test_recipe_and_environment_are_restricted(self):
        self.assertEqual(host.environment(LOCAL)["UPLOAD_STORAGE_BACKEND"], "local")
        s3 = LOCAL.replace(b"local", b"s3") + (
            b"UPLOAD_S3_BUCKET=fixture\nUPLOAD_S3_ENDPOINT_URL=https://example.invalid\n"
            b"UPLOAD_S3_ACCESS_KEY_ID=fixture\nUPLOAD_S3_SECRET_ACCESS_KEY=fixture\n"
        )
        self.assertEqual(host.environment(s3)["UPLOAD_STORAGE_BACKEND"], "s3")
        self.assertEqual(host.storage_mode(host.environment(SCOPED)), "private-covers")
        self.assertEqual(host.storage_mode(host.environment(SCOPED), installed="r2-scoped"), "r2-scoped")
        for data in (
            SCOPED + b"UPLOAD_S3_BUCKET=fixture\n",
            SCOPED + b"UPLOAD_STORAGE_BACKEND=s3\n",
            SCOPED + b"UPLOAD_STORAGE_BACKEND=r2-scoped\n",
            SCOPED + b"CATALOG_R2_SCOPED=true\n",
            s3 + b"CATALOG_R2_SCOPED=true\n",
            LOCAL.replace(b"pl_catalog", b"another"), LOCAL.replace(b"db:", b"remote:"),
            LOCAL.replace(b"utf8mb4", b"utf8mb4#other"), LOCAL + b"JWT_SECRET_KEY=private\n",
            LOCAL + b"UPLOAD_STORAGE_BACKEND=s3\n", LOCAL + b"UPLOAD_S3_REGION=test\n",
            s3.replace(b"https:", b"http:"), s3 + b"UPLOAD_S3_REQUEST_TIMEOUT_SECONDS=16\n",
        ):
            with self.assertRaises(ValueError):
                host.environment(data)
        for mode in ("local", "s3", "r2-scoped", "private-covers"):
            recipe = json.loads(host.recipe(SHA, mode))
            self.assertEqual(list(recipe["services"]), ["catalog-api"])
            service = recipe["services"]["catalog-api"]
            self.assertEqual(service["image"], TAG)
            self.assertEqual(service["user"], "10001:10001")
            self.assertNotIn("ports", service)
            self.assertEqual(service["command"][service["command"].index("--uds") + 1],
                             "/run/parallellines-catalog/api.sock")
            self.assertEqual(len(service["volumes"]), 3 if mode in ("local", "private-covers") else 1)
            self.assertTrue(all(not v["bind"]["create_host_path"] for v in service["volumes"]))
            self.assertNotIn("JWT_SECRET_KEY", json.dumps(recipe))

            fixed = {"CATALOG_REVISION": SHA, "UPLOAD_STORAGE_PATH": host.STORAGE}
            if mode == "private-covers":
                fixed.update(UPLOAD_STORAGE_BACKEND="local", CATALOG_R2_SCOPED="true")
                self.assertEqual([v["target"] for v in service["volumes"]],
                                 [host.RUNTIME, *(host.STORAGE + "/" + d for d in host.PRIVATE)])
            if mode == "r2-scoped":
                fixed.update(UPLOAD_STORAGE_BACKEND="s3", CATALOG_R2_SCOPED="true")
                self.assertEqual(service["volumes"][0]["target"], host.RUNTIME)
            self.assertEqual(service["environment"], fixed)

    def test_scoped_runtime_rejects_credential_or_recipe_drift(self):
        """只接受数据库单行配置和配方注入的模式，禁止长期密钥、上传卷或旧凭据回执。"""
        record = {"revision": SHA, "image": OTHER, "storage": "r2-scoped"}
        env = [SCOPED.decode().strip(), "CATALOG_REVISION=" + SHA,
               "UPLOAD_STORAGE_PATH=" + host.STORAGE, "UPLOAD_STORAGE_BACKEND=s3",
               "CATALOG_R2_SCOPED=true"]
        row = {
            "Id": "cid", "Image": OTHER, "State": {"Status": "running"},
            "Config": {"Labels": {host.REVISION_LABEL: SHA}, "Image": TAG, "User": host.USER,
                       "Cmd": host.CMD, "Env": env},
            "HostConfig": {"ReadonlyRootfs": True},
            "NetworkSettings": {"Networks": {host.NETWORK: {}}},
            "Mounts": [{"Type": "bind", "Source": str(host.RUN), "Destination": host.RUNTIME, "RW": True}],
        }
        with patch.object(host, "command", side_effect=lambda *args: host.encode([row])), \
                patch.object(host, "private_file", return_value=SCOPED):
            self.assertEqual(host.inspect_owned("cid", [record]), (record, "running"))
            with self.assertRaisesRegex(ValueError, "storage_mode_changed"):
                host.inspect_owned("cid", [dict(record, storage="s3")])
            for changed in (env[:-1], env + ["UPLOAD_S3_SECRET_ACCESS_KEY=fixture"],
                            env[:-1] + ["CATALOG_R2_SCOPED=false"]):
                row["Config"]["Env"] = changed
                with self.assertRaises(ValueError):
                    host.inspect_owned("cid", [record])
            row["Config"]["Env"] = env
            row["Mounts"].append({"Type": "bind", "Source": "/fixture", "Destination": host.STORAGE,
                                  "RW": True})
            with self.assertRaisesRegex(ValueError, "mount_drift"):
                host.inspect_owned("cid", [record])

    def test_ready_rejects_stale_version_or_missing_empty_hero(self):
        with patch.object(host, "active", return_value=False), \
                patch.object(host, "container", return_value="fixture"), \
                patch.object(host, "inspect_owned", return_value=({}, "running")), \
                patch.object(host, "check_socket"), patch.object(host, "command") as run:
            header = b"HTTP/1.1 200 OK\r\nX-Catalog-Revision: " + SHA.encode() + b"\r\n\r\n"
            body = host.encode({"status": "ready", "service": images.CATALOG_API, "revision": SHA})
            overview = {"data": {"categories": [], "hero": {"total": 0, "projects": [], "next_offset": None}}}
            run.side_effect = [header + body, header + host.encode(overview), b"(2, 0)\n"]
            host.ready({"revision": SHA})
            run.side_effect = [header.replace(SHA.encode(), NEXT.encode()) + body]
            with self.assertRaisesRegex(ValueError, "revision_mismatch"):
                host.ready({"revision": SHA})
            overview["data"]["hero"]["total"] = 1
            run.side_effect = [header + body, header + host.encode(overview)]
            with self.assertRaisesRegex(ValueError, "wrong_overview"):
                host.ready({"revision": SHA})


class LiveOperations(unittest.TestCase):
    """只模拟封存审批及状态文件，不读取部署机或外部服务。"""

    def setUp(self):
        self.old, self.new = self.approval(SHA), self.approval(NEXT)
        self.current = {"revision": SHA, "storage": stage.PRIVATE}
        self.target = {"revision": NEXT, "storage": stage.PRIVATE}
        self.state = {"current": self.current, "previous": {"revision": OTHER, "storage": stage.LEGACY},
                      "pending": None}
        for name, callback in (("private", lambda *_: host.encode(self.state)),
                               ("saved_approval", self.saved)):
            swap = patch.object(stage, name, side_effect=callback)
            swap.start()
            self.addCleanup(swap.stop)

    def approval(self, sha):
        """构造不对应任何实际部署的固定审批字段。"""
        return {"REVISION": sha, "SOURCE_RUN": "1", "SOURCE_ATTEMPT": "1",
                "RECEIPT_SHA256": "a" * 64, "OPERATOR_SHA256": "b" * 64}

    def saved(self, record, sha, mode):
        """替身必须同样拒绝未知、版本不符或存储方式不同的回执。"""
        stage.require(record == {"revision": sha, "storage": mode}, "identity")
        return self.approval(sha)

    def test_publish_verify_and_rollback(self):
        self.assertEqual(stage.match_state("live-publish", self.new, SHA),
                         ("publish", self.new, ["--expected", SHA]))
        self.state.update(current=self.target, previous=self.current)
        self.assertEqual(stage.match_state("live-verify", self.new), ("verify", self.new, []))
        self.assertEqual(stage.match_state("live-rollback", self.new, SHA),
                         ("rollback", self.old, ["--expected", NEXT]))
        self.state.update(current=self.current, previous=self.target)
        self.assertEqual(stage.match_state("live-verify", self.old), ("verify", self.old, []))

    def test_fail_closed_on_stale_approval_or_history(self):
        for action, approval, old in (
            ("live-publish", self.new, OTHER), ("live-publish", self.new, ""),
            ("live-rollback", self.old, OTHER), ("live-verify", self.old, NEXT),
            ("live-verify", dict(self.old, SOURCE_ATTEMPT="2"), ""),
            ("live-recover", self.new, SHA), ("live-publish", self.old, SHA),
        ):
            with self.subTest(action=action), self.assertRaises(stage.Refused):
                stage.match_state(action, approval, old)
        self.current["storage"] = stage.LEGACY
        with self.assertRaises(stage.Refused):
            stage.match_state("live-publish", self.new, SHA)

    def test_interrupted_directions_are_not_interchangeable(self):
        self.state["pending"] = {"target": self.target, "active": True}
        with self.assertRaises(stage.Refused):
            stage.match_state("live-publish", self.new, SHA)
        self.assertEqual(stage.match_state("live-recover", self.new, SHA),
                         ("recover", self.old, ["--expected", NEXT]))
        self.state.update(current=self.target, previous=self.current,
                          pending={"target": self.current, "active": True})
        self.assertEqual(stage.match_state("live-recover", self.new, SHA),
                         ("recover", self.new, ["--expected", SHA]))
        self.state["pending"]["active"] = False
        with self.assertRaises(stage.Refused):
            stage.match_state("live-recover", self.new, SHA)

    def test_standby_operations_cannot_enter_a_live_or_half_switched_slot(self):
        """原始待命历史不会改变流量归属；标记、首切证明、互斥条件都需满足。"""
        def info(path):
            if path in (stage.ROOT, stage.ROOT / "run"):
                uid = 10001 if path.name == "run" else 0
                mode = 0o040700
            else:
                uid = 0
                mode = 0o100644 if path.name == "catalog-handoff-enabled" else 0o100600
            return SimpleNamespace(st_mode=mode, st_uid=uid, st_gid=uid, st_nlink=1, st_size=3)

        first = {"catalog_exposed": True, "catalog": SHA, "catalog_receipt": "a" * 64}
        with patch.object(Path, "resolve", return_value=stage.ROOT), patch.object(Path, "lstat", info), \
                patch.object(Path, "read_bytes", return_value=b"v1\n") as mark, \
                patch.object(stage, "private", side_effect=lambda path, limit:
                             b"CATALOG_DATABASE_URL=fixture" if path.name == "runtime.env"
                             else host.encode(first)), \
                patch.object(stage.os.path, "lexists", side_effect=lambda p: p.name == "active") as exists:
            stage.guard(True)
            with self.assertRaisesRegex(stage.Refused, "live_traffic"):
                stage.guard(False)
            mark.return_value = b"v2\n"
            with self.assertRaisesRegex(stage.Refused, "registration"):
                stage.guard(True)
            exists.side_effect = lambda p: p.name == "catalog-handoff-pending.json"
            with self.assertRaisesRegex(stage.Refused, "platform_handoff"):
                stage.guard(True)

    def test_public_overview_requires_every_enabled_site_and_exactly_one_version(self):
        header = b"HTTP/1.1 200 OK\r\nX-Catalog-Revision: " + SHA.encode() + b"\r\n"
        body = host.encode({"data": {"categories": [], "hero": {"projects": [], "total": 0,
                                                                  "next_offset": None}}})
        ok = header + b"\r\n" + body
        with patch.object(Path, "is_file", return_value=True), patch.object(host, "command") as get:
            get.return_value = ok
            host.public_overview(SHA)
            self.assertEqual(get.call_count, 3)
            for wrong in (ok.replace(SHA.encode(), NEXT.encode()), header + ok.split(b"\r\n", 1)[1]):
                get.side_effect = [ok, ok, wrong]
                with self.assertRaisesRegex(ValueError, "wrong_public_catalog"):
                    host.public_overview(SHA)


class HandoffTests(unittest.TestCase):
    """切换替身严格拒绝旧实例尚在时启动新实例，模拟版本失败和断电续办。"""

    def setUp(self):
        self.state = {"current": None, "previous": None, "pending": None}
        self.running = None
        self.enabled = False
        self.fail = set()
        self.events = []
        for module, name, callback in (
            (release, "validate", lambda record: None),
            (release, "install", lambda args: {"revision": args.revision, "storage": "private-covers"}),
            (release, "atomic", self.store),
            (release, "read_state", lambda: deepcopy(self.state)),
            (host, "active", lambda: self.enabled),
            (host, "container", lambda: self.running),
            (host, "inspect_owned", self.inspect_owned),
            (host, "retire", self.retire), (host, "command", self.start), (host, "ready", self.ready),
            (release.os.path, "lexists", lambda path: False),
        ):
            swap = patch.object(module, name, side_effect=callback)
            swap.start()
            self.addCleanup(swap.stop)

    def inspect_owned(self, cid, records):
        """不能把故障候选误认为列表中的第一份回执。"""
        return next(r for r in records if r and r["revision"] == cid), "running"

    def store(self, path, blob):
        self.assertEqual(path, release.STATE)
        self.state = json.loads(blob)

    def retire(self, records):
        if self.running:
            self.assertIn(self.running, [r["revision"] for r in records if r])
            self.events.append(("stopped", self.running))
            self.running = None

    def start(self, *args, **kwargs):
        self.assertIsNone(self.running)
        self.assertEqual(args[-1], host.SERVICE)
        self.running = Path(args[args.index("-f") + 1]).name.split(".")[0]
        self.events.append(("started", self.running))

    def ready(self, record):
        self.assertEqual(self.running, record["revision"])
        if self.running in self.fail:
            raise ValueError("wrong_version")

    def apply(self, action, revision, expected=None):
        return release.switch(SimpleNamespace(action=action, revision=revision, expected=expected))

    def test_exact_transfer_and_rollback(self):
        self.apply("prepare", SHA)
        self.assertFalse(self.enabled)
        self.assertEqual(self.apply("verify", SHA), SHA)
        self.enabled = True
        with self.assertRaises(ValueError):
            self.apply("publish", NEXT, OTHER)
        self.apply("publish", NEXT, SHA)
        with self.assertRaises(ValueError):
            self.apply("rollback", OTHER, NEXT)
        self.apply("rollback", SHA, NEXT)
        self.assertEqual(self.events, [
            ("started", SHA), ("stopped", SHA), ("started", NEXT), ("stopped", NEXT), ("started", SHA),
        ])
        self.assertTrue(self.enabled)

    def test_legacy_rollback_is_standby_only(self):
        """新配方接管后不能回到 R2 写入；未切流时仍可恢复精确的私有待命实例。"""
        self.apply("prepare", SHA)
        self.state["current"]["storage"] = "r2-scoped"
        self.apply("publish", NEXT, SHA)
        self.enabled = True
        with self.assertRaisesRegex(ValueError, "unsafe_live_storage"):
            self.apply("rollback", SHA, NEXT)
        self.assertEqual(self.running, NEXT)
        self.assertIsNone(self.state["pending"])
        self.enabled = False
        self.apply("rollback", SHA, NEXT)
        self.assertEqual(self.running, SHA)

    def test_untouched_old_container_is_not_stopped_during_recovery(self):
        """停止前中断时，核实健康的原容器后只补齐回执。"""
        self.apply("prepare", SHA)
        old = deepcopy(self.state)
        with patch.object(host, "retire", side_effect=OSError("private path")) as retire:
            with self.assertRaisesRegex(RuntimeError, "restored_previous") as failure:
                self.apply("publish", NEXT, SHA)
            self.assertEqual(failure.exception.catalog_initial_failure, "retire_io")
            self.assertEqual(retire.call_count, 1)
        self.assertEqual(self.state, old)
        self.assertEqual(self.events, [("started", SHA)])

    def test_recovery_retains_both_failure_stages(self):
        """恢复与首次失败分开记录，底层异常的参数不能进入公开阶段码。"""
        self.apply("prepare", SHA)
        with patch.object(host, "ready", side_effect=[
            None, PermissionError("private path"), subprocess.TimeoutExpired("internal", 1),
        ]):
            with self.assertRaises(subprocess.TimeoutExpired) as failure:
                self.apply("publish", NEXT, SHA)
        self.assertEqual(failure.exception.catalog_initial_failure, "start_permission")
        self.assertEqual(host.reason(failure.exception), "start_timeout")
        self.assertIsNotNone(self.state["pending"])
        self.apply("recover", SHA, NEXT)
        self.assertEqual(self.running, SHA)

    def test_failed_candidate_restores_old_and_preserves_receipt(self):
        self.apply("prepare", SHA)
        before = deepcopy(self.state)
        self.fail.add(NEXT)
        with self.assertRaisesRegex(RuntimeError, "restored_previous"):
            self.apply("publish", NEXT, SHA)
        self.assertEqual(self.state, before)
        self.assertEqual(self.running, SHA)

    def test_interruption_requires_expected_and_target(self):
        self.apply("prepare", SHA)
        self.fail.update((SHA, NEXT))
        with patch.object(host, "ready", side_effect=[None, ValueError(), ValueError()]):
            with self.assertRaises(ValueError):
                self.apply("publish", NEXT, SHA)
        self.assertEqual(self.state["pending"]["target"]["revision"], NEXT)
        with self.assertRaisesRegex(ValueError, "recovery_required"):
            self.apply("publish", OTHER, SHA)
        with self.assertRaisesRegex(ValueError, "recovery_mismatch"):
            self.apply("recover", SHA, OTHER)
        self.fail.clear()
        self.apply("recover", SHA, NEXT)
        self.assertIsNone(self.state["pending"])
        self.assertEqual(self.running, SHA)

    def test_initial_failure_must_not_enable_or_leave_candidate_running(self):
        self.fail.add(SHA)
        with self.assertRaises(ValueError):
            self.apply("prepare", SHA)
        self.assertIsNone(self.running)
        self.assertFalse(self.enabled)
        self.fail.clear()
        self.apply("recover", SHA, SHA)
        self.assertEqual(self.running, SHA)


if __name__ == "__main__":
    unittest.main()
