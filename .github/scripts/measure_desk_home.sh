#!/usr/bin/env bash
set -euo pipefail

# Same runner, public hostname and anonymous navigation for both snapshots.
# The three samples expose network noise; they are not a browser or China-route benchmark.
phase="${1:?expected before or after}"
{
  printf '\n### Desk homepage: %s\n\n' "$phase"
  printf '| Sample | HTTP | TTFB (s) | Total (s) | HTML wire bytes |\n|---|---|---:|---:|---:|\n'
  for sample in 1 2 3; do
    if result="$(curl --silent --show-error --compressed --max-time 8 \
      --output /dev/null --write-out '%{http_code} | %{time_starttransfer} | %{time_total} | %{size_download}' \
      'https://pingxingxian.space/')"; then
      printf '| %s | %s |\n' "$sample" "$result"
    else
      printf '| %s | unavailable | — | — | — |\n' "$sample"
    fi
  done
} | tee -a "$GITHUB_STEP_SUMMARY"
