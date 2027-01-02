"""Recalculate the entry release metrics from the files archived with this script. Python 3.10+."""
import json,math,csv,hashlib,statistics
from pathlib import Path
root=Path(__file__).resolve().parent
def load(name):return json.loads((root/name).read_text())
def rows(name):return list(csv.DictReader((root/name).open(encoding='utf-8-sig')))
def tags(folder):return {f.parent.name:json.loads(f.read_text())for f in sorted((root/folder).glob('*/log.json'))}
def sha(data):return hashlib.sha256(data).hexdigest()
def check():
 run=load("release.json")
 m=load('manifest.json')
 previous=load('release/pre-promote.json')
 live=load('release/live.json')
 new=load('release/staged.json')
 checks=load('release/pre-release.json')
 assert live['alias']==previous['alias']=='tidal-lock.vercel.app'
 assert previous['deploymentId']!=live['deploymentId']==new['id']
 assert live['deployment']['state']==new['state']=='READY'
 assert live['deployment']['target']==new['target']=='production'
 assert live['deployment']['sha']==new['sha']==run['head']==checks['sha']
 assert new['ref']=='main'and new['url']==live['host']
 assert len(m)==len(checks['items'])==run['files']
 assert all(v['match']for v in checks['items'])
 assert m=={i['name']:[i['size'],i['sha256']]for i in checks['items']}
 assert m=={i['name']:[int(i['size']),i['sha256']]for i in rows('release/verified.csv')}
 assert run['tree']==load('release/I48.json')['tree']and run['head45']==load('release/I48.json')['parent']
 assert all(load('release/I'+n+'.json')['passed']for n in ('48',))
 room=load('release/room.json')
 assert room['joined']==[0,1]and len(room['opened'])==2 and min(room['opened'])>0
 assert room['dropped']and room['status']=='escaped'and room['hp']>0 and room['kills']==2 and room['value']==room['opened'][1]
 pair=load('pair/log.json')
 assert pair['remote']and pair['passed']and not pair['errors']and len(pair['clients'])==2
 for p in pair['clients']:
  assert p['sha']==m['index.html'][1]
  assert [v for _,v in p['stages']]==['decode','port','actors','frame','present']
  assert any(t==0 and left==180 for at,t,left in p['states'])
  assert any(t>0 and left<180 for at,t,left in p['states'])
 solo=load('check/log.json')
 assert solo['sha']==m['check.html'][1] and solo['passed'] and solo['shots']==6
 trial=load('cycle/cancellations/log.json')
 assert len(trial['runs'])==12 and trial['last']['total']==trial['detached']['total']==0
 pauses=[e['cancel']for e in trial['runs']]
 assert max(pauses)<1000 and len(set(e['jsEventListeners']for e in trial['runs'][3:]))==1
 entries=tags('new')|tags('worker')
 natural=tags('now')
 tests=tags('sky')
 assert len(entries)==5 and len(tests)==2 and len(natural)==1
 for d in [*entries.values(),*natural.values(),*tests.values(),trial]:
  assert d['live']and d['passed']and not d['errors']and d['index']==m['index.html'][1]
  assert 'Apple M4'in d['renderer']and all(e['visible']and e['focus']for e in d['checks'])
  for event in d['events']:
   if event.get('matched')!=None:assert event['matched']and event['sha']==m[event['path'][1:]][1]
 outcomes={}
 for tag,d in entries.items():
  data={e['label']:e for e in d['checks']}
  arrived=data['arrived']
  assert arrived['worlds']==1 and arrived['canvases']==['radar','scope','world']
  assert data['ledger']['balance']=='0'and data['ledger']['worlds']==0
  if 'slow'in data:
   buttons={e['id']for e in data['slow']['buttons']if e['exposed']}
   assert {'retryDeploy','cancelDeploy'}<=buttons and data['preparing']['step']==data['slow']['step']
  if 'timeout'in tag:
   assert '超时'in data['expired']['dialog']and data['expired']['worlds']==0
  if 'late'in data:
   stalled=next(e for e in d['events']if e.get('delay')==35000)
   assert data['late']['worlds']==1 and data['late']['open']
   assert data['late']['t']>=stalled['t']+35000 and stalled['released']-stalled['t']>=34900
  if 'empty'in data:assert d['cancelMs']<1000 and data['empty']['worlds']==0
  if tag.startswith('worker-'):assert arrived['thread']=='worker'
  outcomes[tag]=dict(entry=d['arrivedMs'],cancel=d.get('cancelMs'),notice=data.get('slow',{}).get('ms'),timeout=data.get('expired',{}).get('ms'))
 times={}
 for k,d in (natural|tests).items():
  fresh=d['raids']
  assert all(not v['worlds'] for v in d['checks'] if v['label'].startswith('returned-'))
  assert [v['id']for v in d['final']['closes']]==[v['index']for v in d['final']['entries']]
  if k.startswith('late-'):
   assert len(fresh)==3 and fresh[-1]['bank']==2
   assert not fresh[0]['active']['uploads']and fresh[1]['active']['uploads']
   first=d['final']['requests'][0]
   abort=first['abort']-first['start']
   assert 0<abort<=1000
  else:
   assert len(fresh)==4 and all(v['bank']==1 for v in fresh)
   assert len(d['final']['uploads'])==4
  times[k]=[v['ms'] for v in fresh]
 return dict(head=run['head'],files=len(m),room=room,states=[sum(t==0 for _,t,_ in p['states']) for p in pair['clients']],low=min(pauses),high=max(pauses),retry=trial['enterMs'],listeners=trial['final']['jsEventListeners'],abort=abort,times=times,entries=outcomes)
if __name__=='__main__':
 import recompute_controls,natural_reading
 natural_reading.recalc(root)
 import entry_clocks
 entry_clocks.clocks(root)
 assert [{k:str(v)for k,v in r.items()}for r in recompute_controls.recompute()]==rows('bursts.csv')
 result=check()
 assert result==load('result.json')
 names=set()
 for line in (root/'SHA256SUMS').read_text().splitlines():
  h,f=line.split('  ',1)
  assert f not in names and sha((root/f).read_bytes())==h
  names.add(f)
 print('PASS',result['head'],len(names),'artifacts',result['files'],'staged and public files','cancel',result['low'],result['high'],'ms','sky abort',result['abort'],'ms','natural ms',result['times']['normal-auto-page'])
