#!/bin/sh
set -eu
cd /opt/parallellines
# 标准输入首行为固定动作及完整版本；仅有备用、升级或不同版本接管时才携带主 API 归档。
IFS=" " read -r action platform catalog previous digest
transfer=no
case "$action" in
  reserve|upgrade) transfer=yes ;;
  activate) if [ "$platform" != "$previous" ]; then transfer=yes; fi ;;
  verify-api|recover-api|rollback-api|verify|recover|rollback|resume) ;;
  *) exit 1 ;;
esac
for sha in "$platform" "$catalog" "$previous"; do
    printf '%s\n' "$sha" | grep -Eq '^[0-9a-f]{40}$' || exit 1
done
archive=none
if [ "$transfer" = yes ]; then
  printf '%s\n' "$digest" | grep -Eq '^[0-9a-f]{64}$' || exit 1
  umask 077
  archive=$(mktemp /tmp/catalog-api-image.XXXXXXXXXXXX)
  trap 'rm -f -- "$archive"' EXIT
  cat > "$archive"
  printf '%s  %s\n' "$digest" "$archive" | sha256sum -c -
  timeout 90 git fetch --quiet --no-tags origin main
  test "$(git rev-parse FETCH_HEAD)" = "$platform"
else
  test "$digest" = none
  test "$(git rev-parse HEAD)" = "$platform"
fi
runner=$(git show "$platform:deploy/nginx/run-deploy-with-tls-lock.py")
{
  printf 'set -- %s %s %s %s %s %s\n' "$action" "$platform" "$catalog" "$previous" "$archive" "$digest"
  cat <<'LOCKED'
set -eu
test -z "$(git status --porcelain --untracked-files=no)"
if [ "$5" != none ]; then
  test "$(git rev-parse FETCH_HEAD)" = "$2"
  # 工作台独立构建的源码、测试不挂载到主 API。仅允许这些非运行输入及本次目录接线快进。
  # 主站和恢复版的实际后端输入在锁内另按三个不可变版本逐项核对。
  git diff --quiet --no-renames HEAD "$2" -- . ':(exclude)deploy/catalog-api/' \
    ':(exclude)apps/api/catalog_api/' ':(exclude)apps/api/tests/test_catalog_*.py' \
    ':(exclude)apps/desk/src/' ':(exclude)apps/desk/tests/' ':(exclude).github/workflows/desk-ops.yml' \
    ':(exclude).github/workflows/catalog-volume.yml' ':(exclude).github/workflows/catalog-stage.yml' \
    ':(exclude).github/workflows/read-capacity.yml' ':(exclude).github/ops-domains.json' ':(exclude).github/workflows/catalog-cover-check.yml' \
    ':(exclude).github/workflows/catalog-handoff.yml' ':(exclude).github/workflows/deploy.yml' \
    ':(exclude).github/workflows/ci.yml' ':(exclude).github/scripts/select_compose_files.sh' \
    ':(exclude).github/scripts/frontend_images.py' \
    ':(exclude).github/scripts/backend_pool_release.py' ':(exclude).github/scripts/release_preflight.py'
  git merge --ff-only --quiet "$2"
fi
test "$(git rev-parse HEAD)" = "$2"
if [ "$5" != none ]; then
  sudo -n python3 -I -B deploy/catalog-api/handoff.py "$1" --platform "$2" --catalog "$3" --previous "$4" \
      --archive "$5" --digest "$6"
else
  sudo -n python3 -I -B deploy/catalog-api/handoff.py "$1" --platform "$2" --catalog "$3" --previous "$4"
fi
LOCKED
} | sudo -n python3 -B -c "$runner" "$platform"
