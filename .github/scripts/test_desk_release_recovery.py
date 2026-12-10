"""Run the actual Desk publish and readback shell code against fixture commands."""

import os
from pathlib import Path
import shutil
import subprocess
import tempfile
import textwrap
import unittest


HERE = Path(__file__).resolve().parent
SHELL = shutil.which("sh") or str(Path(shutil.which("git")).parents[1] / "bin/sh.exe")
OLD, NEW, OTHER = "a" * 40, "b" * 40, "c" * 40
IMAGE = "sha256:" + "d" * 64


class DeskRecoveryTests(unittest.TestCase):
    def setUp(self):
        tmp = tempfile.TemporaryDirectory()
        self.addCleanup(tmp.cleanup)
        self.root = Path(tmp.name)
        self.state = self.root / ".deployment"
        self.state.mkdir()
        self.marker = self.state / "desk-enabled"
        self.pending = self.state / "desk-release-pending"
        self.marker.write_text(OLD + "\n", newline="\n")
        self.write("read.sh", (HERE / "read_desk_release.sh").read_text(encoding="utf-8"))
        workflow = (HERE.parent / "workflows/desk-ops.yml").read_text(encoding="utf-8")
        body = workflow.split("<<'DESK_DEPLOY_LOCKED'\n", 1)[1].split("            DESK_DEPLOY_LOCKED", 1)[0]
        self.write("deploy.sh", textwrap.dedent(body).replace("/tmp/parallellines-desk-", "./parallellines-desk-")
                   .replace("(cd /tmp &&", "(cd . &&"))
        self.write(".github/scripts/select_compose_files.sh", 'DESK_ENABLED=true\nCOMPOSE_FILES="-f base.yml"\n')
        self.write(f"parallellines-desk-web-{NEW}.tar.gz", "archive")
        self.write(f"parallellines-desk-web-{NEW}.tar.gz.sha256", "fixture")
        self.write("bin/sha256sum", "#!/bin/sh\nexit 0\n")
        self.write("bin/curl", '#!/bin/sh\nprintf "%s" "$MOCK_HTTP"\n')
        self.write("bin/sudo", """#!/bin/sh
[ "$1" != -n ] || shift
shift  # docker
case "$1:$2" in
  ps:*) printf '%s\n' "$MOCK_CONTAINER";;
  image:inspect)
    case "$*" in
      *revision*) printf '%s\n' "$MOCK_TARGET";;
      *candidate-*) printf '%s\n' "$MOCK_CANDIDATE";;
      *) printf '%s\n' "$MOCK_PINNED";;
    esac;;
  inspect:*)
    case "$*" in
      *revision*) printf '%s\n' "$MOCK_RUNNING";;
      *Health.Status*) printf '%s\n' "$MOCK_HEALTH";;
      *Image*) printf '%s\n' "$MOCK_IMAGE";;
      *) exit 98;;
    esac;;
  load:*) ;;
  tag:*) printf 'tag\n' >> events;;
  image:rm) ;;
  compose:version) ;;
  compose:*)
    case "$*" in
      *'up '*desk-web)
        test "$(cat .deployment/desk-enabled)" = "$MOCK_OLD" || exit 71
        test "$(cat .deployment/desk-release-pending)" = "$MOCK_OLD:$MOCK_TARGET" || exit 72
        test ! -e events || exit 73
        for arg do
          case "$arg" in *desk-compose.*) grep -q "image: parallellines-desk-web:candidate-$MOCK_TARGET" "$arg" || exit 74;; esac
        done
        test "$MOCK_INTERRUPT" = no;;
      *'ps -q desk-web') printf '%s\n' "$MOCK_CONTAINER";;
      *'up '*nginx|*'exec -T nginx'*) ;;
      *) exit 99;;
    esac;;
  *) exit 99;;
esac
""")

    def write(self, relative, contents):
        path = self.root / relative
        path.parent.mkdir(parents=True, exist_ok=True)
        path.write_text(contents, encoding="utf-8", newline="\n")
        if path.parent.name == "bin":
            path.chmod(0o755)

    def run_shell(self, script, *args, **overrides):
        env = os.environ | {
            "MOCK_OLD": OLD, "MOCK_TARGET": NEW, "MOCK_RUNNING": OLD,
            "MOCK_CONTAINER": "1" * 64, "MOCK_HEALTH": "healthy",
            "MOCK_IMAGE": IMAGE, "MOCK_PINNED": IMAGE, "MOCK_CANDIDATE": IMAGE,
            "MOCK_HTTP": "200", "MOCK_INTERRUPT": "no",
        } | overrides
        return subprocess.run(
            [SHELL, "-c", 'PATH="$PWD/bin:$PATH"; export PATH; exec sh "$@"', "test", script, *args],
            cwd=self.root, env=env, text=True, capture_output=True, timeout=20,
        )

    def test_interruption_before_recreation_keeps_previous_good_release(self):
        result = self.run_shell("deploy.sh", NEW, MOCK_INTERRUPT="yes")
        self.assertEqual(result.returncode, 1, result.stderr)
        self.assertEqual(self.marker.read_text().strip(), OLD)
        self.assertEqual(self.pending.read_text().strip(), f"{OLD}:{NEW}")
        self.assertFalse((self.root / "events").exists())
        self.assertEqual(self.run_shell("read.sh", ".").stdout.strip(), OLD)

    def test_failed_edge_probe_is_pending_and_next_publish_can_commit(self):
        result = self.run_shell("deploy.sh", NEW, MOCK_HTTP="502")
        self.assertEqual(result.returncode, 1, result.stderr)
        self.assertEqual(self.marker.read_text().strip(), OLD)
        self.assertFalse((self.root / "events").exists())
        result = self.run_shell("read.sh", ".", MOCK_RUNNING=NEW, MOCK_PINNED="", MOCK_CANDIDATE=IMAGE)
        self.assertEqual(result.stdout.strip(), f"pending:{OLD}:{NEW}", result.stderr)
        result = self.run_shell("deploy.sh", NEW)
        self.assertEqual(result.returncode, 0, result.stderr)
        self.assertEqual(self.marker.read_text().strip(), NEW)
        self.assertFalse(self.pending.exists())
        self.assertEqual((self.root / "events").read_text().splitlines(), ["tag", "tag"])

    def test_unknown_running_image_still_blocks_and_no_container_is_retryable_only_with_pending(self):
        self.assertNotEqual(self.run_shell("read.sh", ".", MOCK_RUNNING=OTHER).returncode, 0)
        self.assertNotEqual(self.run_shell("read.sh", ".", MOCK_CONTAINER="").returncode, 0)
        self.pending.write_text(f"{OLD}:{NEW}\n")
        self.assertNotEqual(self.run_shell(
            "read.sh", ".", MOCK_RUNNING=OTHER, MOCK_PINNED="wrong", MOCK_CANDIDATE="wrong",
        ).returncode, 0)
        self.assertEqual(self.run_shell("read.sh", ".", MOCK_CONTAINER="").stdout.strip(), f"pending:{OLD}:none")

    def test_interrupted_manual_enable_does_not_auto_enable(self):
        self.marker.unlink()
        self.pending.write_text(f"disabled:{NEW}\n")
        self.assertEqual(self.run_shell("read.sh", ".").stdout.strip(), "disabled")

    def test_retry_interrupted_before_switch_recovers_the_earlier_candidate(self):
        self.pending.write_text(f"{OLD}:{OTHER}\n")
        result = self.run_shell("read.sh", ".", MOCK_RUNNING=NEW, MOCK_PINNED="", MOCK_CANDIDATE=IMAGE)
        self.assertEqual(result.stdout.strip(), f"pending:{OLD}:{NEW}", result.stderr)
