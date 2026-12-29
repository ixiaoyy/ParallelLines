#!/bin/sh
set -eu
cd /opt/parallellines
IFS=" " read -r action sha previous size reminder_hash worker_hash
for rev in "$sha" "$previous"; do printf '%s\n' "$rev" | grep -Eq '^[0-9a-f]{40}$'; done
umask 077
reminder=none
worker=none
cleanup() {
  if [ "$reminder" != none ]; then rm -f -- "$reminder"; fi
  if [ "$worker" != none ]; then rm -f -- "$worker"; fi
}
trap cleanup EXIT
case "$action" in
  activate|publish)
    printf '%s\n' "$size" | grep -Eq '^[1-9][0-9]{0,8}$'
    printf '%s\n' "$reminder_hash" | grep -Eq '^[0-9a-f]{64}$'
    reminder=$(mktemp /tmp/reminders-image.XXXXXXXXXXXX)
    head -c "$size" > "$reminder"
    printf '%s  %s\n' "$reminder_hash" "$reminder" | sha256sum --check --status -
    if [ "$action" = activate ]; then
      printf '%s\n' "$worker_hash" | grep -Eq '^[0-9a-f]{64}$'
      # 主任务复用平台镜像加载器，不变更 API 或目录容器及其标签。
      worker=$(mktemp /tmp/catalog-api-image.XXXXXXXXXXXX)
      cat > "$worker"
      printf '%s  %s\n' "$worker_hash" "$worker" | sha256sum --check --status -
    else
      test "$worker_hash" = none
    fi
    timeout 90 git fetch --quiet --no-tags origin main
    test "$(git rev-parse FETCH_HEAD)" = "$sha"
    operator=$sha ;;
  verify|recover|rollback|recover-service|rollback-service|pause|resume|return-platform)
    test "$size,$reminder_hash,$worker_hash" = 0,none,none
    operator=$(git rev-parse HEAD) ;;
  *) exit 1 ;;
esac
runner=$(git show "$operator:deploy/nginx/run-deploy-with-tls-lock.py")
{
  printf 'set -- %s %s %s %s %s %s %s\n' "$action" "$sha" "$previous" "$reminder" "$reminder_hash" "$worker" "$worker_hash"
  cat <<'LOCKED'
set -eu
test -z "$(git status --porcelain --untracked-files=no)"
if [ "$1" = activate ] || [ "$1" = publish ]; then
  test "$(git rev-parse FETCH_HEAD)" = "$2"
  if [ "$1" = activate ]; then
    # 主机工作树必须是此次提交的直接前版；在用的通用 worker 由锁内回执另行绑定。
    before=$(git rev-parse HEAD)
    test "$(git rev-parse "$2^")" = "$before"
    test "$(git show "$2:deploy/desk-reminders/scope.py" | python3 -I -B - "$before" "$2")" = handoff
  else
    # 后续更新不得把其他站点的配置或新主站接线顺带加载到当前工作树。
    test "$(git show "$2:deploy/desk-reminders/scope.py" | python3 -I -B - HEAD "$2")" = service
  fi
  git merge --ff-only --quiet "$2"
  test "$(git rev-parse HEAD)" = "$2"
fi
# 恢复前只保留本次尚未交接的待命进程的固定退出类别。不可因诊断失败阻挡恢复。
if [ "$1" = recover ]; then
  sudo -n python3 -I -B - "$2" <<'STANDBY'
import json, pathlib, subprocess, sys
root = pathlib.Path.cwd()
sys.path[:0] = [str(root / "deploy/desk-reminders"), str(root / ".github/scripts")]
reason = "unknown"
try:
    import owner_control as c
    c.validate_root()
    state = json.loads(c.read_file(c.ROOT / "state.json"))
    record = state["pending"]["target"]
    if record["revision"] == sys.argv[1] and state["current"] is None and c.owner() == "platform":
        cid = c.container()
        if cid and c.check_instance(cid, [record]) == "exited":
            logs = subprocess.run(["docker", "logs", "--tail", "6", cid], stdout=subprocess.PIPE,
                                  stderr=subprocess.STDOUT, timeout=8, check=True).stdout.splitlines()
            allowed = ("ValidationError", "OperationalError", "ProgrammingError", "TimeoutError",
                       "RuntimeError", "ValueError", "OSError", "PermissionError", "FileNotFoundError",
                       "reminder_settings_invalid", "reminder_smtp_invalid", "reminder_vapid_invalid")
            reason = next((code for code in allowed
                           if ("desk_reminders_stopped reason=" + code).encode() in logs), "other_exit")
except Exception:
    reason = "unavailable"
print("reminders_stage=standby_" + reason.lower())
STANDBY
fi
case "$1" in
  activate) sudo -n python3 -I -B deploy/desk-reminders/handoff_reminders.py "$@" ;;
  publish) sudo -n python3 -I -B deploy/desk-reminders/handoff_reminders.py "$1" "$2" "$3" "$4" "$5" ;;
  *) sudo -n python3 -I -B deploy/desk-reminders/handoff_reminders.py "$1" "$2" "$3" ;;
esac
LOCKED
} | sudo -n python3 -B -c "$runner" "$operator"
