#!/bin/bash
set -euo pipefail
cd "$(dirname "$0")"
for tag in "$@"; do
  case "$tag" in
    base*) port=4292;src=../../integrated/dist;;
    fix*) port=4291;src=../../spritefix/dist;;
    *) echo "Unknown group"; exit 2;;
  esac
  test ! -d "traced/$tag"
  for file in index.html check.html; do
    cmp "$src/$file" <(curl -fsSL --max-time 20 "http://127.0.0.1:$port/$file")
  done
  digest=$(shasum -a 256 "$src/index.html"|cut -f1 -d' ')
  printf 'Start %s %s\n' "$tag" "$(date -u +%T)"
  if ! node traces.mjs "$tag" "$port" "$digest" >"../../log/traced-$tag.log" 2>&1;then
    tail -10 "../../log/traced-$tag.log"|cut -c1-142;exit 1
  fi
  tail -1 "../../log/traced-$tag.log"|cut -c1-140
done
