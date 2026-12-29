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
  activate)
    printf '%s\n' "$size" | grep -Eq '^[1-9][0-9]{0,8}$'
    printf '%s\n' "$reminder_hash" | grep -Eq '^[0-9a-f]{64}$'
    reminder=$(mktemp /tmp/reminders-image.XXXXXXXXXXXX)
    head -c "$size" > "$reminder"
    printf '%s  %s\n' "$reminder_hash" "$reminder" | sha256sum --check --status -
    printf '%s\n' "$worker_hash" | grep -Eq '^[0-9a-f]{64}$'
    # 主任务复用平台镜像加载器，不变更 API 或目录容器及其标签。
    worker=$(mktemp /tmp/catalog-api-image.XXXXXXXXXXXX)
    cat > "$worker"
    printf '%s  %s\n' "$worker_hash" "$worker" | sha256sum --check --status -
    timeout 90 git fetch --quiet --no-tags origin main
    test "$(git rev-parse FETCH_HEAD)" = "$sha"
    operator=$sha ;;
  recover|rollback)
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
if [ "$1" = activate ]; then
  test "$(git rev-parse FETCH_HEAD)" = "$2"
  # 工作树只允许快进已批准的提醒差异，运行版本另由交接回执约束。
  before=$(git rev-parse HEAD)
  git merge-base --is-ancestor "$before" "$2"
  test "$(git show "$2:deploy/desk-reminders/scope.py" | python3 -I -B - "$before" "$2")" = handoff
  git merge --ff-only --quiet "$2"
  test "$(git rev-parse HEAD)" = "$2"
fi
case "$1" in
  activate) sudo -n python3 -I -B deploy/desk-reminders/handoff_reminders.py "$@" ;;
  *) sudo -n python3 -I -B deploy/desk-reminders/handoff_reminders.py "$1" "$2" "$3" ;;
esac
LOCKED
} | sudo -n python3 -B -c "$runner" "$operator"
