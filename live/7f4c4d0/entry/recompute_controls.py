from pathlib import Path
import json
root=Path(__file__).resolve().parent
def get(path):return json.loads((root/path).read_text())
def recompute():
 old=get('baseline/manifest.json');new=get('manifest.json')
 assert get('release/pre-promote.json')['deployment']['sha']==get('release.json')['head45']
 rows=[]
 for label in ['natural2','natural48']:
  prior=label=='natural2'
  m=old if prior else new
  d=get(('baseline/'if prior else 'controls/')+label+'/log.json')
  assert d['live'] and d['index']==m['index.html'][1]and d['passed']
  assert len(d['runs'])==12 and d['last']['total']==d['detached']['total']==0
  assert not d['errors'] and max(x['cancel']for x in d['runs'])<1000
  assert all(x['visible']and x['focus']for x in d['checks'])
  assert len(set(x['jsEventListeners']for x in d['runs'][3:]))==1
  req=[r for r in d['net'] if r['path'].endswith('.glb')]
  finished=[x for x in req if x.get('end')]
  aborted=[x for x in req if x.get('cancelled')]
  assert len(finished)+len(aborted)==len(req)
  assert all(x['path'][1:]in m for x in req)
  assert len(finished)==len({x['path']for x in finished})==6
  assert all(x['status']==200 for x in finished)
  assert all(x['drop']<d['click']for x in aborted)
  if prior:assert len(req)==78 and d['enterMs']==22359
  ordered=[r['t']for r in d['checks'] if r['label'].startswith('home-')]+[1e30]
  turns=[];lo=-1
  for limit in ordered:
   turns.append(sum(lo<x['start']<=limit for x in req))
   lo=limit
  assert sum(turns)==len(req) and len(turns)==13
  rows.append(dict(label=label,requests=len(req),cancelled=len(aborted),completed=len(finished),last_ms=d['enterMs'],cancelMin=min(q['cancel']for q in d['runs']),cancelMax=max(q['cancel']for q in d['runs']),waves='/'.join(map(str,turns))))
 for name in ('field-timeout-touch','game-escape-desktop','core-retry-mini'):
  d=get('new/'+name+'/log.json')
  a=d['progress'];i=next(i for i,x in enumerate(a)if x['visible'])
  assert 0<a[i]['at']-a[i-1]['at']==d['interval']['fromLast']<10000
  if 'timeout'in name:
   expired=next(x for x in a if x['failed'])
   assert 24900<=expired['at']-a[i-1]['at']==d['interval']['expiredFromLast']<26000
 return rows
