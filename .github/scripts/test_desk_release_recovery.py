"""Run the actual Desk publish and readback shell code against fixture commands."""

import os
from pathlib import Path
import shutil
import subprocess
import tempfile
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
        self.write("deploy.sh", "read_live() (sh read.sh .)\n" +
                   (HERE / "desk_switch.sh").read_text(encoding="utf-8"))
        self.write("bin/sleep", "#!/bin/sh\nexit 0\n")
        self.write("bin/curl", r"""#!/bin/sh
while [ "$1" != -o ]; do shift; done
printf '%s\n' "$5" >> probes
case "$5" in
  *.js)
    if [ "$MOCK_WRONG_JS" = yes ] && [ "$(cat active)" = candidate ]; then
      printf stale > "$2"
    else
      printf %s "$MOCK_JS" > "$2"
    fi
    printf '%s:application/javascript' "$MOCK_HTTP" ;;
  *)
    if [ "$MOCK_WRONG_PAGE" = yes ] && [ "$(cat active)" = candidate ]; then
      printf stale > "$2"
    elif [ "$(cat active)" = candidate ]; then
      printf %s "$MOCK_HTML" > "$2"
    else
      printf %s "$MOCK_OLD_HTML" > "$2"
    fi
    printf '%s:text/html' "$MOCK_HTTP" ;;
esac
""")
        self.write("bin/sudo", """#!/bin/sh
[ "$1" != -n ] || shift
shift  # docker
case "$1:$2" in
  ps:*) printf '%s\n' "$MOCK_CONTAINER";;
  image:inspect)
    case "$*" in
      *revision*"$MOCK_OLD") printf '%s\n' "$MOCK_OLD";;
      *revision*:staged-*) printf '%s\n' "$MOCK_STAGE_LABEL";;
      *revision*) printf '%s\n' "$MOCK_TARGET";;
      *candidate-*) printf '%s\n' "$MOCK_CANDIDATE";;
      *) printf '%s\n' "$MOCK_PINNED";;
    esac;;
  inspect:*)
    case "$*" in
      *Mounts*)
        test "$MOCK_MOUNT" = yes || exit 1
        echo "$PWD/deploy/nginx/desk-main.conf /etc/nginx/desk-main/desk.conf false"
        if test -f .deployment/desk-root-enabled; then
          echo "$PWD/deploy/nginx/desk-root-switch.conf /etc/nginx/desk-main/root-switch.conf false"
        fi ;;
      *revision*) printf '%s\n' "$MOCK_RUNNING";;
      *Health.Status*) printf '%s\n' "$MOCK_HEALTH";;
      *Image*) printf '%s\n' "$MOCK_IMAGE";;
      *) exit 98;;
    esac;;
  image:ls) ;;
  exec:*)
    case "$*" in
      *.js) printf %s "$MOCK_JS" ;;
      *)
        if [ "$(cat active)" = candidate ]; then
          printf %s "$MOCK_HTML"
        else
          printf %s "$MOCK_OLD_HTML"
        fi ;;
    esac ;;
  tag:*)
    case "$*" in
      *:staged-*) echo candidate > staged ;;
      *) printf 'tag\n' >> events ;;
    esac ;;
  image:rm) ;;
  compose:version) ;;
  compose:*)
    case "$*" in
      *'up '*desk-web)
        test "$(cat .deployment/desk-enabled)" = "$MOCK_OLD" || exit 71
        test "$(cat .deployment/desk-release-pending)" = "$MOCK_OLD:$MOCK_TARGET" || exit 72
        while [ "$1" != -f ]; do shift; done
        if grep -q "image: parallellines-desk-web:candidate-$MOCK_TARGET" "$2"; then
          echo candidate > active
        elif grep -q "image: parallellines-desk-web:$MOCK_TARGET" "$2"; then
          echo rollback > active
        elif grep -q "image: parallellines-desk-web:$MOCK_OLD" "$2"; then
          echo restored > active
        else exit 74; fi
        test "$MOCK_INTERRUPT" = no;;
      *'ps -q desk-web') printf '%s\n' "$MOCK_CONTAINER";;
      *nginx*) exit 76;;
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
            "MODE": "automatic", "EXPECTED": OLD, "LOADED_ID": IMAGE,
            "ROLLBACK_FROM": OLD, "STAGED": "staged-1-1", "MOCK_MOUNT": "yes", "MOCK_STAGE_LABEL": NEW,
            "MARKER_POLICY": "optional" if overrides.get("MODE") == "rollback" else "required",
            "MOCK_HTML": f'<meta name="desk-revision" content="{NEW}">'
                         '<script type="module" crossorigin src="/desk/assets/main-X.js"></script>',
            "MOCK_OLD_HTML": '<script type="module" src="/desk/assets/main-X.js"></script>',
            "MOCK_JS": "fixture-code", "MOCK_WRONG_JS": "no", "MOCK_WRONG_PAGE": "no",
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

    def test_wrong_page_even_with_http_200_restores_known_good_version(self):
        result = self.run_shell("deploy.sh", NEW, MOCK_WRONG_PAGE="yes")
        self.assertNotEqual(result.returncode, 0)
        self.assertEqual((self.root / "active").read_text().strip(), "restored")
        self.assertIn("restored revision=" + OLD, result.stderr)
        self.assertEqual(self.marker.read_text().strip(), OLD)
        self.assertFalse(self.pending.exists())

    def test_rollback_requires_expected_version_and_preserves_root_without_gateway(self):
        root = self.state / "desk-root-enabled"
        root.write_text("keep")
        stale = self.run_shell("deploy.sh", NEW, MODE="rollback", EXPECTED=OTHER)
        self.assertNotEqual(stale.returncode, 0)
        self.assertFalse((self.root / "active").exists())
        result = self.run_shell("deploy.sh", NEW, MODE="rollback")
        self.assertEqual(result.returncode, 0, result.stderr)
        self.assertEqual((self.root / "active").read_text().strip(), "rollback")
        self.assertEqual(self.marker.read_text().strip(), NEW)
        self.assertEqual(root.read_text(), "keep")
        self.assertEqual((self.root / "probes").read_text().splitlines(), [
            "https://pingxingxian.space/desk/", "https://pingxingxian.space/",
            "https://pingxingxian.space/desk/assets/main-X.js",
        ])

    def test_new_candidate_requires_marker_and_matching_live_script(self):
        """不能把 200 兜底、主站脚本或缺少提交号的旧页面视为新版成功。"""
        for invalid in (
            {"MOCK_HTML": '<script type="module" src="/desk/assets/main-X.js"></script>'},
            {"MOCK_WRONG_JS": "yes"},
        ):
            result = self.run_shell("deploy.sh", NEW, **invalid)
            self.assertNotEqual(result.returncode, 0)
            self.assertEqual((self.root / "active").read_text().strip(), "restored")
            self.assertEqual(self.marker.read_text().strip(), OLD)
            self.assertFalse(self.pending.exists())

    def test_missing_mount_and_stale_preimage_cannot_start_switch(self):
        for invalid in (
            {"MOCK_MOUNT": "no"}, {"EXPECTED": OTHER}, {"MOCK_PINNED": "wrong"},
            {"MOCK_STAGE_LABEL": OTHER}, {"LOADED_ID": "sha256:" + "e" * 64},
        ):
            result = self.run_shell("deploy.sh", NEW, **invalid)
            self.assertNotEqual(result.returncode, 0)
            self.assertFalse((self.root / "active").exists())
            self.assertFalse(self.pending.exists())

    def test_unknown_running_image_still_blocks_and_no_container_is_retryable_only_with_pending(self):
        self.assertNotEqual(self.run_shell("read.sh", ".", MOCK_PINNED="wrong").returncode, 0)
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
