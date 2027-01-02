"""Read CDP Network events for the cancelled and completed model requests separately."""
from pathlib import Path
import json
root=Path(__file__).resolve().parent
def file(name):return json.loads((root/name).read_text())
def recompute():
 m=file('manifest.json')
 rows=[]
 for which,tags in (('controls','pub1 pub2 natural1 natural2 loc1 loc2'),('cold-burst','cold once fast short slow away')):
  assert file(which+'/manifest.json')==m
  for label in tags.split():
   d=file(which+'/'+label+'/log.json')
   assert d['index']==m['index.html'][1] and 'Apple M4'in d['renderer'] and not d['errors']
   assert d['headless']and d['detached']['total']==d['last']['total']==0
   if label=='natural1':assert not d['passed']and '0 !== 13'in d['failure']
   else:assert d['passed']
   assert all(q['cancel']<1000 for q in d['runs'])
   if which=='controls':assert len(d['runs'])==12
   else:assert d['tries']==len(d['runs'])and d['lag']>0
   model=[x for x in d['net']if x['path'].endswith('.glb')]
   completed=[x for x in model if x.get('end')]
   aborted=[x for x in model if x.get('cancelled')]
   assert len(completed)==6 and len(completed)+len(aborted)==len(model)
   assert {x['path'][1:]for x in completed}=={k for k in m if k.endswith('.glb')}
   assert all(x['status']==200 for x in completed)
   if which=='cold-burst':
    assert len(model)==d['totals']['issued']==6*(1+d['tries'])
    assert len(aborted)==d['totals']['aborted']
    assert sum(1 for x in d['events'] if x['path'].endswith('.glb')and x.get('aborted'))==len(aborted)
   if label.startswith(('natural','pub')):assert d['live']and len(model)==78
   timings=[x['receiveHeadersEnd']for x in completed]
   rows.append(dict(label=label,live=d['live'],collectorPassed=d['passed'],localDelay=d.get('lag',0),wait=d.get('patience',0),rest=d.get('rest',0),cancels=len(d['runs']),models=len(model),aborted=len(aborted),headersMin=min(timings),headersMax=max(timings),entry=d['enterMs']))
 x=file('attempts/new/field-timeout-touch/log.json')
 assert not x['passed']and x['checks'][-1]['ms']>=10000
 for label in ['game-escape-desktop','field-timeout-touch','core-retry-mini']:
  b=file('attempts/new_2/'+label+'/log.json')
  assert not b['passed']and b['interval']['fromLast']is None
  d=file('new/'+label+'/log.json')
  assert d['passed']and d['clickGate']
  stages=d['progress'];notice=next(i for i,v in enumerate(stages)if v['visible'])
  assert 0<stages[notice]['at']-stages[notice-1]['at']==d['interval']['fromLast']<10000
  if 'timeout'in label:
   expired=next(v for v in stages if v['failed'])
   assert 24900<=expired['at']-stages[notice-1]['at']==d['interval']['expiredFromLast']<26000
 return rows
