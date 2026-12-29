#!/bin/sh
set -eu
cd /opt/parallellines
IFS=" " read -r action sha previous size desk_hash api_hash
for rev in "$sha" "$previous"; do printf '%s\n' "$rev" | grep -Eq '^[0-9a-f]{40}$'; done
umask 077
desk=none
api=none
cleanup() {
  if [ "$desk" != none ]; then rm -f -- "$desk"; fi
  if [ "$api" != none ]; then rm -f -- "$api"; fi
}
trap cleanup EXIT
case "$action" in
  activate)
    printf '%s\n' "$size" | grep -Eq '^[1-9][0-9]{0,8}$'
    printf '%s\n' "$desk_hash" | grep -Eq '^[0-9a-f]{64}$'
    desk=$(mktemp /tmp/desk-api-image.XXXXXXXXXXXX)
    head -c "$size" > "$desk"
    printf '%s  %s\n' "$desk_hash" "$desk" | sha256sum --check --status -
    printf '%s\n' "$api_hash" | grep -Eq '^[0-9a-f]{64}$'
    # 平台镜像复用现有主 API 归档加载器，不操作目录容器或其标签。
    api=$(mktemp /tmp/catalog-api-image.XXXXXXXXXXXX)
    cat > "$api"
    printf '%s  %s\n' "$api_hash" "$api" | sha256sum --check --status -
    timeout 90 git fetch --quiet --no-tags origin main
    test "$(git rev-parse FETCH_HEAD)" = "$sha"
    operator=$sha ;;
  verify|recover|rollback|restore-cache)
    test "$size,$desk_hash,$api_hash" = 0,none,none
    operator=$(git rev-parse HEAD) ;;
  *) exit 1 ;;
esac
runner=$(git show "$operator:deploy/nginx/run-deploy-with-tls-lock.py")
{
  printf 'set -- %s %s %s %s %s %s %s\n' "$action" "$sha" "$previous" "$desk" "$desk_hash" "$api" "$api_hash"
  cat <<'LOCKED'
set -eu
test -z "$(git status --porcelain --untracked-files=no)"
if [ "$1" = activate ]; then
  test "$(git rev-parse FETCH_HEAD)" = "$2"
  # 主机工作树必须是此次提交的直接前版；在用的主 API 由锁内回执另行绑定。
  before=$(git rev-parse HEAD)
  test "$(git rev-parse "$2^")" = "$before"
  test "$(git show "$2:deploy/desk-api/scope.py" | python3 -I -B - "$before" "$2")" = handoff
  git merge --ff-only --quiet "$2"
  test "$(git rev-parse HEAD)" = "$2"
fi
case "$1" in
  activate) sudo -n python3 -I -B deploy/desk-api/handoff_desk.py "$@" ;;
  *) sudo -n python3 -I -B deploy/desk-api/handoff_desk.py "$1" "$2" "$3" ;;
esac
LOCKED
} | sudo -n python3 -B -c "$runner" "$operator"
