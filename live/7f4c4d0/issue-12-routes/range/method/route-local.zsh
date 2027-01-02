#!/bin/zsh
# Replay the same check page against the production directory. No in-game changes.
set -euo pipefail
cd "$0:A:h/.."
source lab/live-env.zsh
test -z "${HEADED:-}"
test "$REVISION" = 7f4c4d019ccdf286de06aed36f82035ad7f9aa95
test -z "$(git -C release status --porcelain)"
test ! -e extra12/local
mkdir -p extra12/local
cp measure/rig/{common-relay,run}.mjs extra12/local
export GAME_URL=http://127.0.0.1:46153/
python3 -B - <<'PY'
import json,hashlib
from pathlib import Path
manifest=json.loads(Path('shipping/manifest.json').read_bytes())
dist=Path('release/dist')
assert len(manifest)==62
for asset,(count,h) in manifest.items():
 data=(dist/asset).read_bytes()
 assert len(data)==count and hashlib.sha256(data).hexdigest()==h
print('62 production assets matched')
PY
(cd release && exec node_modules/.bin/vite preview --host 127.0.0.1 --port 46153 --strictPort) >extra12/local/preview.log 2>&1 &
preview=$!
close_preview(){
 kill "$preview" 2>/dev/null||true
 wait "$preview" 2>/dev/null||true
}
trap close_preview EXIT
python3 -B - <<'PY'
from pathlib import Path
import os,sys,json,hashlib,time,urllib.request
for attempt in range(80):
 try:
  with urllib.request.urlopen(os.environ['GAME_URL'],timeout=2)as r:
   assert r.read()==Path('release/dist/index.html').read_bytes()
  break
 except OSError:
  time.sleep(.12)
else:raise RuntimeError('preview failed')
verified={}
for path,(size,sha)in json.loads(Path('shipping/manifest.json').read_bytes()).items():
 with urllib.request.urlopen(os.environ['GAME_URL']+path,timeout=5)as r:
  data=r.read()
  verified[path]=[len(data),hashlib.sha256(data).hexdigest()]
  assert verified[path]==[size,sha],path
Path('extra12/local/preview.json').write_text(json.dumps(verified,indent=1,sort_keys=True)+'\n')
print('62 localhost responses matched')
PY
for group in A B C;do
 kill -0 "$preview"
 file="extra12/local/$group.log"
 echo "$group start $(date -u +%FT%TZ)"|tee -a extra12/local/runs.txt
 if (cd extra12/local && node run.mjs candidate "fixCold$group" lobby auto auto auto high high high low low low auto high low) >"$file" 2>&1;then
  echo "$group done $(date -u +%FT%TZ)"|tee -a extra12/local/runs.txt
  grep -E '^first|^visibility changes' "$file"|cut -c1-113
 else
  echo "$group incomplete $(date -u +%FT%TZ)"|tee -a extra12/local/runs.txt
  tail -13 "$file"|cut -c1-137
  exit 1
 fi
done
