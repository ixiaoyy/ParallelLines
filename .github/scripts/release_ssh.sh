#!/usr/bin/env bash
# 仅由 Deploy source。每一步单独清理私钥，同一运行只复用已绑定指纹的主机公钥。
key=$(mktemp)
trap 'rm -f "$key"' EXIT
chmod 600 "$key"
printf '%s\n' "$DEPLOY_SSH_KEY" > "$key"
unset DEPLOY_SSH_KEY
port=${DEPLOY_PORT:-22}
remote="$DEPLOY_USER@$DEPLOY_HOST"
# 预检和传包沿用 ED25519；实际切换仍须匹配原来单独登记的 ECDSA 指纹。
if [[ ${1:-} == apply ]]; then
  type=ecdsa
  algorithms=ecdsa-sha2-nistp256,ecdsa-sha2-nistp384,ecdsa-sha2-nistp521
  pin=${DEPLOY_APPLY_PIN:?}
else
  type=ed25519
  algorithms=ssh-ed25519
  pin=SHA256:kM9wqwNPMslsgV/Cu1NgOf09iUkjCAm+oUVJmxBG9HA
fi
known="$RUNNER_TEMP/platform-$GITHUB_RUN_ID-$GITHUB_RUN_ATTEMPT-$type.known_hosts"
if [[ ! -e "$known" ]]; then
  timeout 15 ssh-keyscan -T 10 -t "$type" -p "$port" "$DEPLOY_HOST" > "$known" 2>/dev/null
fi
test "$(ssh-keygen -lf "$known" | awk '{print $2}')" = "$pin"
options=(-i "$key" -o IdentitiesOnly=yes -o BatchMode=yes -o ConnectTimeout=15
  -o ServerAliveInterval=15 -o ServerAliveCountMax=4 -o StrictHostKeyChecking=yes
  -o HostKeyAlgorithms="$algorithms" -o UserKnownHostsFile="$known" -o UpdateHostKeys=no)
SSH_BASE=(ssh -T -p "$port" "${options[@]}" "$remote")
