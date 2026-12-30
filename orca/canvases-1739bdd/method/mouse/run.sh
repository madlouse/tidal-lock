#!/bin/bash
set -euo pipefail
cd "$(dirname "$0")"
for tag in "$@"; do
 case "$tag" in
  base[ABC]) port=4292; ref=../../integrated/dist;;
  fix[ABC]) port=4291; ref=../../spritefix/dist;;
  *) exit 2;;
 esac
 test ! -d "local/$tag"
 for file in index.html check.html; do
  cmp "$ref/$file" <(curl -fsSL --max-time 15 "http://127.0.0.1:$port/$file")
 done
 echo "$tag $(date -u +%T)"
 index=$(shasum -a 256 "$ref/index.html"|cut -f1 -d' ')
 check=$(shasum -a 256 "$ref/check.html"|cut -f1 -d' ')
 if ! node compare.mjs "$tag" "$port" "$index" "$check" >"../../log/mouse-$tag.log" 2>&1;then
  tail -14 "../../log/mouse-$tag.log" |cut -c1-140
  exit 1
 fi
 tail -2 "../../log/mouse-$tag.log" |cut -c1-116
done
