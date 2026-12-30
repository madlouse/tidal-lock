#!/bin/zsh
set -eu
cd "$0:A:h/../../.."
rel=$1
logs=delivery/logs/$rel
mkdir -p "$logs"
test ! -e "prod/$rel"
function runQa(){
 local id=$1 tool=$2
 shift 2
 date -u >> "$logs/status"
 ioreg -n Root -d1 | grep -oE '"CGSSessionScreenIsLocked"=(Yes|No|true|false)'|head -1 >>"$logs/status" || true
 if node --import ./delivery/ship/relay/passive.mjs "$tool.mjs" prod "$rel/$id" "$@" >"$logs/$id" 2>&1;then echo "$id pass" >> "$logs/status";else echo "$id fail" >> "$logs/status"; fi
}
runQa cold1 bench
runQa cold2 bench
runQa cold3 bench
for id in first1 first2 first3;do runQa "$id" single;done
runQa soak play 600
python3 followup/measure.py prod/$rel > "$logs/metrics"
python3 followup/windows.py prod/$rel >> "$logs/metrics"
tail -14 "$logs/metrics"
