#!/usr/bin/env bash
# 仅由 Deploy 在本仓成功的 main CI 后调用，复用已核对的 SSH 主机与部署队列。
set -euo pipefail
key=$1; known=$2; port=$3
[[ "$DEPLOY_SHA" =~ ^[0-9a-f]{40}$ ]]
timeout 280 ssh -T -p "$port" -i "$key" -o BatchMode=yes -o IdentitiesOnly=yes -o ConnectTimeout=15 \
    -o StrictHostKeyChecking=yes -o HostKeyAlgorithms=ssh-ed25519 -o UserKnownHostsFile="$known" \
    "$DEPLOY_USER@$DEPLOY_HOST" "sh -se -- '$DEPLOY_SHA'" <<'REMOTE'
set -eu
cd /opt/parallellines
target=$1
timeout 75 git fetch --quiet --no-tags origin main
test "$(git rev-parse FETCH_HEAD)" = "$target"
runner=$(git show "$target:deploy/nginx/run-deploy-with-tls-lock.py")
sudo -n python3 -B -c "$runner" "$target" <<'LOCKED'
set -eu
target=$1
before=$(git rev-parse HEAD)
test "$(git rev-parse FETCH_HEAD)" = "$target"
test -z "$(git status --porcelain --untracked-files=no)"
git merge-base --is-ancestor "$before" "$target"
# 性能监控必须先发布 API 和后台，要求现场精确处于路由提交的父版本，不夹带旧发布。
route_delta=$(git diff --unified=0 "$target^" "$target" -- deploy/nginx/admin.conf)
if printf '%s\n' "$route_delta" | grep -Fq '/api/v1/admin/performance$'; then
    test "$before" = "$(git rev-parse "$target^")"
fi
# 生产工作树可能落后一个仅含只读探针的提交。仅允许该探针及本次发布输入，拒绝累计发布。
git diff --quiet --no-renames "$before" "$target" -- . \
    ':(exclude).github/workflows/read-capacity.yml' ':(exclude)deploy/catalog-api/check_covers.py' \
    ':(exclude).github/workflows/deploy.yml' ':(exclude)deploy/admin/evidence_release.py' \
    ':(exclude)deploy/admin/evidence_release.sh' ':(exclude)deploy/catalog-api/ACCESS.md' \
    ':(exclude)deploy/nginx/admin.conf'
program=$(git show "$target:deploy/admin/evidence_release.py")
test -n "$program"
# 仅切换持久化路由；当前后台不重新构建。校验成功后再快进工作树，保证后续配方核对一致。
sudo -n python3 -I -B -c "$program" apply "$target"
if ! git merge --quiet --ff-only "$target"; then
    test "$(git rev-parse HEAD)" = "$before"
    sudo -n python3 -I -B -c "$program" undo "$target"
    exit 1
fi
test "$(git rev-parse HEAD)" = "$target"
echo admin_route_release_complete
LOCKED
REMOTE
