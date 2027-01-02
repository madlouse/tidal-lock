#!/bin/zsh
set -euo pipefail
cd "$0:A:h/.."
source lab/live-env.zsh
export EVENTS=1
for tag in "$@";do
  test ! -e "logs/cycle-$tag"
  where=prod
  unset NATURAL ABORT NTRIES
  case $tag in
  pub*) ;;
  loc*) where=local;;
  natural*) export NATURAL=1;;
  abort*) export ABORT=1;;
  single*) export NTRIES=1;;
  *) exit 4;;
  esac
  echo "$tag $(date -u +%FT%TZ)"
  if node lab/cycle-diag.mjs release/dist online/controls "$tag" "$where" >"logs/cycle-$tag" 2>&1;then
    tail -3 "logs/cycle-$tag"|cut -c1-225
  else
    tail -9 "logs/cycle-$tag"|cut -c1-145
  fi
done
