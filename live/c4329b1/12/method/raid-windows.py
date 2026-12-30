"""Rebuild descriptive exposure groups from ordinary-session HUD observations. No game state changes."""
from pathlib import Path
import json, csv, math,statistics,collections,sys
p=Path(sys.argv[1])
target=Path(sys.argv[2])
groups=collections.defaultdict(list)
sessions=collections.defaultdict(set)
above=[]
detail=[]
def dump(name,items):
 if not items:return
 target.mkdir(exist_ok=True,parents=True)
 with (target/(name+'.csv')).open('w',encoding='utf-8-sig') as f:
  w=csv.DictWriter(f,fieldnames=list(items[0]));w.writeheader();w.writerows(items)
def desc(key,ts,n):
 return dict(stage=key,raids=n,intervals=len(ts),seconds=round(sum(ts)/1000,3),median=round(statistics.median(ts),3),p95=sorted(ts)[math.ceil(.95*len(ts))-1],peak=max(ts),over25=sum(d>25 for d in ts),over100=sum(d>100 for d in ts))
for path in sorted(p.glob('raid*.json')):
 data=json.loads(path.read_text())
 n=path.stem
 marks=data['events'];gaps=data['gaps'];keys=data['inputs']
 i=0;prev=None;local=collections.defaultdict(list)
 for at,d in gaps:
  start=round(at-d,1)
  while i<len(marks) and marks[i][0]<=start:
   prev=marks[i];i+=1
  alert=prev[8]if prev else ''
  stage='other'
  if prev is None:stage='before_readout'
  elif '通信兵呼援'in alert:stage='call_and_sniper' if '狙击 · 找掩体'in alert else 'call_only'
  elif '增援已出发'in alert:stage='dispatched'
  elif '狙击 · 找掩体'in alert:stage='sniper_only'
  for k in [('all',stage),('call_combined',) if stage.startswith('call_') else ()]:
   for z in k:
    sessions[z].add(n);groups[z].append(d);local[z].append(d)
  if d>25:
   q=next((x['at']for x in keys if x['key']=='KeyQ'and x['action']=='keydown'),None)
   above.append(dict(raid=n,mode=data['meta']['mode'],start=start,end=at,gap=d,category=stage,hud_timestamp=prev[0]if prev else '',health=prev[1]if prev else '',range=prev[2]if prev else '',contact=alert,action=prev[9]if prev else '',keyQ=q,difference_ms=round(start-q,1)if q else None))
 for k,seq in local.items():detail.append({'run':n,**desc(k,seq,1)})
stats=[desc(k,seq,len(sessions[k])) for k,seq in groups.items()]
assert len(groups['all'])==sum(len(v) for k,v in groups.items()if k not in ['all','call_combined'])
dump('contact-intervals',stats)
dump('contact-runs',detail)
dump('contact-over25',above)
for x in stats:print(*x.values())
for x in above[:5]:print(*x.values())
