#!/bin/sh
# Read only the marker and selected runtime identity, never container environment.
set -eu
cd /opt/parallellines
marker=.deployment/desk-enabled
if [ ! -f "$marker" ]; then
  printf '%s\n' disabled
  exit 0
fi
revision=$(cat "$marker")
case "$revision" in
  ''|*[!a-f0-9]*) exit 1 ;;
esac
[ "${#revision}" -eq 40 ] || exit 1
container=$(sudo -n docker ps --no-trunc --filter 'label=com.docker.compose.project=parallellines' \
  --filter 'label=com.docker.compose.service=desk-web' --format '{{.ID}}')
case "$container" in
  ''|*[!a-f0-9]*) exit 1 ;;
esac
[ "${#container}" -eq 64 ] || exit 1
actual=$(sudo -n docker inspect --format '{{index .Config.Labels "org.opencontainers.image.revision"}}' "$container")
health=$(sudo -n docker inspect --format '{{.State.Health.Status}}' "$container")
[ "$health" = healthy ] && [ "$actual" = "$revision" ] || exit 1
printf '%s\n' "$actual"
