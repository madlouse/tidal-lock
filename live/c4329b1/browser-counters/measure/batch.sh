#!/bin/bash
set -euo pipefail
cd "$(dirname "$0")"
mkdir -p ../log
for tag in "$@";do
 test ! -e "traced/$tag"
 for file in index.html check.html;do
  cmp "$DIST/$file" <(curl -sfSL --max-time 20 "http://127.0.0.1:4292/$file")
 done
 digest=$(shasum -a 256 "$DIST/index.html"|cut -d' ' -f1)
 echo "$tag start $(date -u +%T)"
 if ! node traces.mjs "$tag" 4292 "$digest" 3 >"../log/$tag.log" 2>&1;then
  tail -16 "../log/$tag.log"|cut -c1-135;exit 1
 fi
 tail -3 "../log/$tag.log" |cut -c1-121
done
