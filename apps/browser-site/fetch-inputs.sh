#!/usr/bin/env bash
# 仅在选中的 CI 构建中补齐源锁提交，不切换工作树，绝不从 main 猜依赖版本。
set -euo pipefail
case "$1" in
  admin|afei|catalog|dongjing|forum|local-tools|parallel-life|wish-star) ;;
  *) exit 1 ;;
esac
revision=$(jq -er '.revision | select(type == "string")' "apps/$1/source-lock.json")
[[ "$revision" =~ ^[0-9a-f]{40}$ ]]
if ! git cat-file -e "$revision^{commit}" 2>/dev/null; then
  timeout 60 git fetch --no-tags --quiet --depth=1 origin "$revision"
fi
git cat-file -e "$revision^{commit}"

# 部分克隆可能仅有提交树；只在受限只读步骤补齐历史文件，应用安装和构建不接触凭据。
jq -r '.revision as $r | .files[] | $r + ":apps/" + .' "apps/$1/source-lock.json" |
  timeout 60 git cat-file --batch-check | awk '$2 != "blob" { bad=1 } END { exit bad }'
