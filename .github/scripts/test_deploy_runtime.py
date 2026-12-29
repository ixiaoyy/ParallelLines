import json
from pathlib import Path
import stat
import tempfile
import unittest
from unittest import mock

import deploy_artifacts as artifacts


SHA = "a" * 40


class BackendRuntimeReceiptTests(unittest.TestCase):
    @staticmethod
    def runtime_row(container, service):
        return {
            "Id": container, "Image": "sha256:" + "a" * 64, "Name": "/" + service,
            "Path": "python", "Args": ["-m", service],
            "Config": {"Hostname": container[:12], "Env": ["PRIVATE_TOKEN=secret-test"]},
            "HostConfig": {"RestartPolicy": {"Name": "unless-stopped"}},
            "Mounts": [{"Destination": "/var/lib/parallellines/uploads", "Source": "/data/uploads"}],
            "NetworkSettings": {"Networks": {"default": {
                "NetworkID": "network-id", "IPAddress": "192.0.2.1", "Aliases": [service],
            }}},
            "State": {"Status": "running", **({"Health": {"Status": "healthy"}} if service == "api" else {})},
        }

    def test_equivalent_backend_recreate_does_not_hide_real_drift(self):
        containers = {"api": "1" * 64, "worker": "2" * 64}
        with tempfile.TemporaryDirectory() as directory, \
                mock.patch.object(artifacts, "running_release_containers", return_value=containers), \
                mock.patch.object(artifacts.subprocess, "check_output") as inspect:
            repo = Path(directory)
            rows = [self.runtime_row(v, k) for k, v in containers.items()]
            inspect.side_effect = ["running healthy\nrunning none\n", json.dumps(rows)]
            artifacts.record_release(repo, ["backend"], SHA)
            self.assertNotIn("secret-test", (repo / artifacts.RELEASE_STATE).read_text())

            containers["api"] = "3" * 64
            recreated = self.runtime_row(containers["api"], "api")
            recreated["NetworkSettings"]["Networks"]["default"]["IPAddress"] = "192.0.2.2"
            inspect.side_effect = None
            inspect.return_value = json.dumps([recreated, rows[1]])
            self.assertEqual(artifacts.release_snapshot(repo)["revisions"]["backend"], SHA)

            for key, changed in {
                "Image": "sha256:" + "b" * 64,
                "Config": {**recreated["Config"], "Env": ["CHANGED=1"]},
                "Mounts": [{"Destination": "/app", "Source": "/different-code"}],
                "HostConfig": {"Privileged": True},
                "NetworkSettings": {"Networks": {}},
                "State": {"Status": "running", "Health": {"Status": "unhealthy"}},
            }.items():
                with self.subTest(key=key), self.assertRaisesRegex(ValueError, "^deploy_baseline_drift:backend$"):
                    inspect.return_value = json.dumps([{**recreated, key: changed}, rows[1]])
                    artifacts.release_snapshot(repo)

    def test_split_release_uses_covered_for_web_and_requires_exact_instances_and_images(self):
        containers = {"api": "1" * 64, "worker": "2" * 64, "web": "3" * 64}
        versions = {"api": "b" * 40, "worker": "c" * 40}
        covered = "d" * 40
        rows = [self.runtime_row(containers[k], k) for k in versions]
        for row, sha in zip(rows, versions.values()):
            row["Image"] = "sha256:" + sha[0] * 64
            row["Config"]["Labels"] = {"org.opencontainers.image.revision": sha}
        labels = "".join(f"{row['Image']} {sha}\n" for row, sha in zip(rows, versions.values()))
        statuses = "running healthy\nrunning none\n"
        with tempfile.TemporaryDirectory() as directory, \
                mock.patch.object(artifacts, "running_release_containers", return_value=containers), \
                mock.patch.object(artifacts.subprocess, "check_output") as inspect:
            repo = Path(directory)
            inspect.side_effect = [statuses, json.dumps(rows), labels, "running healthy\n"]
            artifacts.record_release(repo, ["backend"], SHA, role_versions=versions, covered=covered)
            artifacts.record_release(repo, ["frontend"], "e" * 40)
            record = artifacts.read_release_state(repo)["backend"]
            self.assertEqual(record, {"revision": SHA, "role_versions": versions, "covered": covered,
                                      "containers": {role: containers[role] for role in versions}})
            inspect.side_effect = [json.dumps(rows), labels]
            self.assertEqual(artifacts.platform_release_state(repo)["revisions"]["backend"], covered)
            self.assertEqual(inspect.call_args.args[0][-2:], [row["Image"] for row in rows])

            # 即便容器声明正确，真实镜像身份不符仍须拒绝；同镜像新容器也不能沿用前像。
            inspect.side_effect = [json.dumps(rows), labels.replace(versions["worker"], SHA)]
            with self.assertRaisesRegex(ValueError, "deploy_baseline_drift:backend"):
                artifacts.release_snapshot(repo)
            with mock.patch.dict(containers, api="4" * 64), self.assertRaisesRegex(
                    ValueError, "deploy_baseline_drift:backend"):
                artifacts.release_snapshot(repo)

            # 联合发版的 pending 和成功都必须替换旧的分角色登记。
            artifacts.record_release(repo, ["backend"], None)
            self.assertIsNone(artifacts.release_snapshot(repo)["revisions"]["backend"])
            inspect.side_effect = [statuses, json.dumps(rows)]
            artifacts.record_release(repo, ["backend"], SHA)
            current = artifacts.read_release_state(repo)["backend"]
            self.assertNotIn("covered", current)
            self.assertNotIn("role_versions", current)
            self.assertIn("runtime_v1", current)

    def test_split_release_requires_complete_backend_versions(self):
        with tempfile.TemporaryDirectory() as directory:
            repo = Path(directory)
            roles = {"api": SHA, "worker": "b" * 40}
            for component, versions, covered in (
                    ("frontend", roles, SHA), ("backend", {"api": SHA}, SHA),
                    ("backend", roles, None), ("backend", roles, "main"), ("backend", None, SHA)):
                with self.subTest(versions=versions, covered=covered), self.assertRaisesRegex(
                        ValueError, "deploy_release_state_invalid"):
                    artifacts.record_release(repo, [component], SHA, role_versions=versions, covered=covered)
            self.assertFalse((repo / artifacts.RELEASE_STATE).exists())

    def test_legacy_backend_requires_matching_instance_before_first_new_release(self):
        original = {"api": "1" * 64, "worker": "2" * 64}
        with tempfile.TemporaryDirectory() as directory:
            repo = Path(directory)
            artifacts.write_json(repo / artifacts.RELEASE_STATE, {"schema": 1, "components":
                dict.fromkeys(artifacts.RELEASE_PATHS) | {"backend": {"revision": SHA, "containers": original}}})
            with mock.patch.object(artifacts, "running_release_containers", return_value=original):
                self.assertEqual(artifacts.release_snapshot(repo)["revisions"]["backend"], SHA)
                original["api"] = "3" * 64
                with self.assertRaisesRegex(ValueError, "^deploy_baseline_drift:backend$"):
                    artifacts.release_snapshot(repo)


class HostRunnerReleaseTests(unittest.TestCase):
    def test_unmanaged_host_has_no_files_created(self):
        with tempfile.TemporaryDirectory() as directory:
            path = Path(directory) / "missing" / "runner.py"
            self.assertEqual(artifacts.sync_host_runner(path, b"print(1)"), "not_managed")
            self.assertFalse(path.parent.exists())
            self.assertFalse(artifacts.host_runner_pending(None, path))

    def test_install_is_atomic_idempotent_and_rejects_invalid_source(self):
        with tempfile.TemporaryDirectory() as directory:
            target = Path(directory) / "runner.py"
            source = Path(directory) / "source.py"
            target.write_bytes(b"print(1)\n")
            source.write_bytes(b"print(2)\n")
            # The real root-owned path guard is separately exercised below.
            with mock.patch.object(artifacts, "installed_host_runner", side_effect=artifacts.checksum):
                self.assertTrue(artifacts.host_runner_pending(artifacts.checksum(target), source))
                with self.assertRaisesRegex(ValueError, "^host_runner_source_invalid$"):
                    artifacts.sync_host_runner(target, b"not python:(")
                self.assertEqual(target.read_bytes(), b"print(1)\n")
                self.assertEqual(artifacts.sync_host_runner(target, source.read_bytes()), "updated")
                self.assertEqual(artifacts.sync_host_runner(target, source.read_bytes()), "unchanged")
                self.assertFalse(artifacts.host_runner_pending(artifacts.checksum(target), source))
                self.assertEqual(sorted(p.name for p in target.parent.iterdir()), ["runner.py", "source.py"])

    def test_runner_rejects_untrusted_path(self):
        target = Path("runner.py")
        for mode, uid in [(stat.S_IFLNK | 0o777, 0), (stat.S_IFREG | 0o666, 0), (stat.S_IFREG | 0o644, 1000)]:
            item = mock.Mock(st_mode=mode, st_uid=uid, st_size=1)
            root = mock.Mock(st_mode=stat.S_IFDIR | 0o755, st_uid=0)
            with mock.patch.object(Path, "lstat", side_effect=[item, root]):
                with self.assertRaisesRegex(ValueError, "^host_runner_path_untrusted$"):
                    artifacts.installed_host_runner(target)
