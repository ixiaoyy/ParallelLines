#!/usr/bin/env bash
# 由 Deploy 在已验收同次制品的后台子进程中 source，复用 release_ssh.sh 的固定主机身份。
set -euo pipefail
export LC_ALL=C
start=$SECONDS
basis=""
work=$(mktemp -d /tmp/pl-transport.XXXXXXXXXXXX)
control="$work/transport"
link=(ssh -T -p "$port" "${options[@]}" -S "$control" -o ControlMaster=auto -o ControlPersist=45)
host=("${link[@]}" "$remote")

# 每次只清理本次 mktemp 的原料与连接。失败后不动已装载镜像或上一版的运行标签。
finish_stage() {
  local status=$?
  trap - EXIT
  if [[ "$basis" =~ ^/tmp/pl-backend\.[[:alnum:]]{12}$ ]]; then
    timeout 20 "${host[@]}" "rm -f -- '$basis'" || status=1
  fi
  if [[ -S "$control" ]]; then
    timeout 10 ssh -S "$control" -O exit -p "$port" "$remote" || status=1
  fi
  rm -f -- "$work/backend.tar" "$control"
  rmdir -- "$work"
  exit "$status"
}
trap finish_stage EXIT

# 只有同次 platform 制品使用差量。已部署版本只作为 rsync 的对照，绝不作为候选。
if [[ "$PREBUILT" == true && -n "$BACKEND_BASE" ]] && command -v rsync >/dev/null; then
  [[ "$BACKEND_BASE" =~ ^[0-9a-f]{40}$ ]]
  basis=$(timeout 120 "${host[@]}" "sh -se -- '$BACKEND_BASE'" <<'PREPARE'
set -eu
image="parallellines-backend:$1"
if ! command -v rsync >/dev/null; then echo full; exit 0; fi
old=$(sudo -n docker image ls --no-trunc -q "$image")
if [ -z "$old" ]; then echo full; exit 0; fi
test "$(sudo -n docker image inspect --format '{{index .Config.Labels "org.opencontainers.image.revision"}}' "$image")" = "$1"
file=$(mktemp /tmp/pl-backend.XXXXXXXXXXXX)
trap 'rm -f -- "$file"' EXIT
sudo -n docker save "$image" > "$file"
printf '%s\n' "$file"
trap - EXIT
PREPARE
  )
  [[ "$basis" == full || "$basis" =~ ^/tmp/pl-backend\.[[:alnum:]]{12}$ ]]
fi

if [[ -n "$basis" && "$basis" != full ]]; then
  # 只传与旧镜像不同的块。原地修改的是一次性私有文件，绝不修改 Docker 存储目录。
  digest=$(jq -er '.tar_sha256' "$RUNNER_TEMP/platform-image/backend.json")
  [[ "$digest" =~ ^[0-9a-f]{64}$ ]]
  gzip -dc -- "$archive" > "$work/backend.tar"
  echo "[deploy] prepared backend basis in $((SECONDS-start))s"
  # rsync 的远端 shell 仅复用本步已固定的连接，不经 shell 插入主机或私钥内容。
  # 连接丢失时直接失败，不使用其他身份或主机重新连接。
  [[ "$port" =~ ^[0-9]{1,5}$ && -S "$control" ]]
  timeout 900 rsync --inplace --no-whole-file --ignore-times --stats --timeout=90 \
    -e "ssh -S $control -o ProxyCommand=false -o BatchMode=yes -o StrictHostKeyChecking=yes -p $port" \
    "$work/backend.tar" "$remote:$basis"
  echo "[deploy] reconstructed backend in $((SECONDS-start))s; checking CI tar before load"
  timeout 150 "${host[@]}" "set -eu; echo '$digest  $basis' | sha256sum -c -; sudo -n docker load -i '$basis'"
else
  # 首次、无在用镜像、缺 rsync 或手动全栈仍走原完整包；差量失败不得重传或跳过校验。
  echo "[deploy] using full backend archive"
  timeout 1200 "${SSH_BASE[@]}" "set -eu; a=\$(mktemp); trap 'rm -f \"\$a\"' EXIT; cat > \"\$a\"; \
    echo '$sha  '\"\$a\" | sha256sum -c -; sudo -n docker load -i \"\$a\"" < "$archive"
fi
echo "[deploy] backend image staged in $((SECONDS-start))s"
