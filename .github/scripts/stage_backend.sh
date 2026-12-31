#!/usr/bin/env bash
# 由 Deploy 在已验收同次制品的后台子进程中 source，复用 release_ssh.sh 的固定主机身份。
set -euo pipefail
umask 077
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
umask 077
image="parallellines-backend:$1"
if ! command -v rsync >/dev/null || ! command -v ctr >/dev/null; then echo full; exit 0; fi
old=$(sudo -n docker image ls --no-trunc -q "$image")
if [ -z "$old" ]; then echo full; exit 0; fi
test "$(sudo -n docker image inspect --format '{{index .Config.Labels "org.opencontainers.image.revision"}}' "$image")" = "$1"
file=$(mktemp /tmp/pl-backend.XXXXXXXXXXXX)
trap 'rm -f -- "$file"' EXIT
# docker save 再次导出时层顺序和编码未必相同。只从该版本清单读取原始大层，作为差量字典。
sudo -n python3 -B - "$old" > "$file" <<'LAYERS'
import json
import re
import subprocess
import sys

def read(*args):
    """读取固定的容器元数据；仅层内容写到调用方的私有临时文件。"""
    return json.loads(subprocess.check_output(args, timeout=10))

image_id = sys.argv[1]
if not re.fullmatch(r"sha256:[0-9a-f]{64}", image_id):
    raise SystemExit("unexpected backend image id")
info = read("docker", "info", "--format", "{{json .Containerd}}")
if not info:
    sys.exit(0)
address = info["Address"]
namespace = info["Namespaces"]["Containers"]
if not address.startswith("/") or not re.fullmatch(r"[a-zA-Z0-9_.-]+", namespace):
    raise SystemExit("invalid containerd location")
ctr = ("ctr", "--address", address, "--namespace", namespace, "content", "get")
manifest = read(*ctr, image_id)
layers = manifest.get("layers", [])
if len(layers) > 128:
    raise SystemExit("unexpected backend layer count")
for layer in layers:
    # 小层和配置直接从 CI 原件传输，避免对每个空层单独启动进程。
    if layer["size"] < 256 * 1024:
        continue
    digest = layer["digest"]
    if not re.fullmatch(r"sha256:[0-9a-f]{64}", digest):
        raise SystemExit("invalid backend layer identity")
    subprocess.run([*ctr, digest], stdout=sys.stdout.buffer, timeout=20, check=True)
LAYERS
if [ ! -s "$file" ]; then echo full; exit 0; fi
printf '%s\n' "$file"
trap - EXIT
PREPARE
  )
  [[ "$basis" == full || "$basis" =~ ^/tmp/pl-backend\.[[:alnum:]]{12}$ ]]
fi

if [[ -n "$basis" && "$basis" != full ]]; then
  # 保留旧层直到整个归档重建完毕，避免原地覆盖后无法匹配排在后面的相同层。
  digest=$(jq -er '.tar_sha256' "$RUNNER_TEMP/platform-image/backend.json")
  [[ "$digest" =~ ^[0-9a-f]{64}$ ]]
  gzip -dc -- "$archive" > "$work/backend.tar"
  echo "[deploy] prepared backend basis in $((SECONDS-start))s"
  # rsync 的远端 shell 仅复用本步已固定的连接，不经 shell 插入主机或私钥内容。
  # 连接丢失时直接失败，不使用其他身份或主机重新连接。
  [[ "$port" =~ ^[0-9]{1,5}$ && -S "$control" ]]
  timeout 900 rsync --no-whole-file --ignore-times --stats --timeout=90 \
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
