#!/bin/sh
# Read only the marker and selected runtime identity, never container environment.
set -eu
cd "${1:-/opt/parallellines}"
marker=.deployment/desk-enabled
pending=.deployment/desk-release-pending
is_sha() {
  case "$1" in ''|*[!a-f0-9]*) return 1 ;; esac
  [ "${#1}" -eq 40 ]
}
[ ! -L "$marker" ] && [ ! -L "$pending" ] || exit 1
candidate=
previous=
if [ -e "$pending" ]; then
  [ -f "$pending" ] || exit 1
  attempt=$(cat "$pending")
  previous=${attempt%:*}
  candidate=${attempt#*:}
  if [ "$previous" != disabled ]; then is_sha "$previous" || exit 1; fi
  is_sha "$candidate" || exit 1
fi
if [ ! -f "$marker" ]; then
  [ ! -e "$marker" ] || exit 1
  [ -z "$previous" ] || [ "$previous" = disabled ] || exit 1
  printf '%s\n' disabled
  exit 0
fi
revision=$(cat "$marker")
is_sha "$revision" || exit 1
if [ -n "$candidate" ]; then
  [ "$revision" = "$previous" ] || [ "$revision" = "$candidate" ] || exit 1
fi
container=$(sudo -n docker ps --no-trunc --filter 'label=com.docker.compose.project=parallellines' \
  --filter 'label=com.docker.compose.service=desk-web' \
  --filter 'label=com.docker.compose.oneoff=False' --format '{{.ID}}')
if [ -z "$container" ] && [ -n "$candidate" ]; then
  printf 'pending:%s:none\n' "$revision"
  exit 0
fi
case "$container" in
  ''|*[!a-f0-9]*) exit 1 ;;
esac
[ "${#container}" -eq 64 ] || exit 1
actual=$(sudo -n docker inspect --format '{{index .Config.Labels "org.opencontainers.image.revision"}}' "$container")
health=$(sudo -n docker inspect --format '{{.State.Health.Status}}' "$container")
is_sha "$actual" || exit 1
if [ "$health" = healthy ] && [ "$actual" = "$revision" ] &&
   { [ "$candidate" != "$revision" ] || [ "$previous" != "$revision" ]; }; then
  # 相同版本标签不代表同一镜像；读取时也要确认已登记的不可变版本。
  image=$(sudo -n docker inspect --format '{{.Image}}' "$container")
  pinned=$(sudo -n docker image inspect --format '{{.Id}}' "parallellines-desk-web:$actual")
  [ -n "$image" ] && [ "$image" = "$pinned" ] || exit 1
  printf '%s\n' "$actual"
elif [ -n "$candidate" ]; then
  # The original, or a previously interrupted candidate, may still be running.
  # Trust neither its label alone nor a tag: verify both resolve to the same image.
  image=$(sudo -n docker inspect --format '{{.Image}}' "$container")
  case "$image" in sha256:*) ;; *) exit 1 ;; esac
  pinned=$(sudo -n docker image inspect --format '{{.Id}}' "parallellines-desk-web:$actual" 2>/dev/null || true)
  if [ "$image" != "$pinned" ]; then
    candidate_id=$(sudo -n docker image inspect --format '{{.Id}}' "parallellines-desk-web:candidate-$actual" 2>/dev/null)
    [ "$image" = "$candidate_id" ] || exit 1
  fi
  printf 'pending:%s:%s\n' "$revision" "$actual"
else
  exit 1
fi
