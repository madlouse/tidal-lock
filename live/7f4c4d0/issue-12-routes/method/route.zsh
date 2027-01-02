#!/bin/zsh
set -euo pipefail
cd "$0:A:h/.."
source lab/live-env.zsh
test -z "${HEADED:-}"
python3 -B lab/route-source.py
export PAGING=1
mkdir -p extra12/log
if [[ ! -x extra12/method/sample ]];then
 /usr/bin/clang -O2 extra12/method/counters.c -o extra12/method/sample
fi
if [[ $# == 0 ]];then set -- A B C D; fi
for tag in "$@";do
 phase=prod
 case "$tag" in
 pilot*)n=0;phase=pilot;;A)n=0;;B)n=1;;C)n=2;;D)n=3;;*)exit 3;;
 esac
 f="extra12/log/$tag.log"
 test ! -e "$f"
 test ! -d "extra12/method/prod/$tag"
 echo "$tag start $(date -u +%FT%TZ)"|tee -a extra12/log/batches
 if (cd extra12/method;node route.mjs prod "$tag" "$n" "$phase") >"$f" 2>&1;then
  echo "$tag done $(date -u +%FT%TZ)"|tee -a extra12/log/batches
  tail -3 "$f" |cut -c1-114
 else
  echo "$tag incomplete $(date -u +%FT%TZ)" |tee -a extra12/log/batches
  tail -18 "$f"|cut -c1-136
  exit 1
 fi
done
