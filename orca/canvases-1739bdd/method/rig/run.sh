#!/bin/bash
set -euo pipefail
cd "$(dirname "$0")"
port=4291
ref=../../spritefix/dist
export BUILD_ID=$(shasum -a 256 "$ref/check.html"|cut -f1 -d' ')
for tag in "$@"; do
  test ! -d "local/$tag"
  for file in index.html check.html; do
    cmp "$ref/$file" <(curl -fsSL --max-time 20 "http://127.0.0.1:$port/$file")
  done
  printf 'Start %s %s\n' "$tag" "$(date -u +%T)"
  if ! node run.mjs local "$tag" lobby auto auto auto high high high low low low >"../../log/$tag.log" 2>&1; then
    tail -12 "../../log/$tag.log" | cut -c1-154
    exit 1
  fi
  echo "Done $tag $(date -u +%T)"
done
