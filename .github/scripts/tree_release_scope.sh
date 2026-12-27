#!/usr/bin/env bash
# 只有从仍携带两站静态文件的旧外壳迁入时，才需要额外的范围和并行预置检查。
set -euo pipefail
state="$RUNNER_TEMP/parallellines-release-state.json"
old=$(jq -er '.revisions.frontend // empty' "$state") || exit 0
[[ "$old" =~ ^[0-9a-f]{40}$ && "$DEPLOY_SHA" =~ ^[0-9a-f]{40}$ ]]
git cat-file -e "$old^{commit}"
if git cat-file -e "$old:apps/tree-sites/christmas-tree/index.html" 2>/dev/null; then
    exit 0
fi
if [[ "$*" != 'true true false false false false' ]] ||
   ! jq -e '.forum_enabled and .forum_assets' "$state" >/dev/null; then
    echo "::error::The initial tree handoff requires a Web-only release with the existing forum shell."
    exit 1
fi

# 两站在同一提交并行预置，不能把一个完成或跳过的作业当成两个已就绪。
# 这里只等候触发的作业；最终版本与内容仍须在部署锁内核对。
for attempt in {1..20}; do
    runs=$(timeout 15 gh api "repos/$GITHUB_REPOSITORY/actions/runs?head_sha=$DEPLOY_SHA&event=push&per_page=100" \
        --jq '[.workflow_runs[] | select(.path == ".github/workflows/christmas-tree.yml" or .path == ".github/workflows/legacy-tree.yml") | {path,status,conclusion}]')
    if jq -e 'any(.[]; .status != "completed")' <<<"$runs" >/dev/null; then
        sleep 6
        continue
    fi
    # 重派预置可以在同一提交恢复失败的 push，精确指针由 --handoff 把关。
    jq -r '.[] | [.path, .conclusion] | join(": ")' <<<"$runs"
    exit 0
done
echo "::error::Tree preparation is still running. Re-run this Deploy after the matching versions are ready."
exit 1
