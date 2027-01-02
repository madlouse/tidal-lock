"""Context check for the slow frame in #23, with rounds 25 onward held apart.
Label an interval by the latest sampled HUD at its start, never the next visible state.
These are observational matches. Positions, layouts and timings may still vary.
"""
from pathlib import Path
from bisect import bisect_right
import json,math,csv,gzip,sys,re,collections
def read(root,write=False):
 root=Path(root)
 def games():
  src=root/'field/raw'
  if (src/'rounds.jsonl.gz').is_file():
   with gzip.open(src/'rounds.jsonl.gz','rt',encoding='utf8')as f:
    for line in f:yield json.loads(line)
  else:
   for p in sorted(src.glob('round-*.json')):yield json.loads(p.read_bytes())
 def stats(items):
  g=sorted(v for t,v in items)
  return dict(samples=len(g),p95_ms=g[math.ceil(.95*len(g))-1]if g else '',max_ms=g[-1]if g else '',
              over25=sum(e>25 for e in g),over100=sum(e>100 for e in g))
 def outcsv(name,rows):
  path=root/'diagnostics'/(name+'.csv')
  if write:
   with path.open('x',encoding='utf-8-sig',newline='')as f:
    w=csv.DictWriter(f,fieldnames=list(rows[0]),lineterminator='\n')
    w.writeheader();w.writerows(rows)
  assert [{k:str(v)for k,v in r.items()}for r in rows]==list(csv.DictReader(path.open(encoding='utf-8-sig')))
 aggregate=collections.defaultdict(list);detail=[];samples=[];allrows=[]
 presets=['scoutClearShoulder','sprint13to17','emptyLeftLocked','exactScoutCase','call','reinforcements','exit','other']
 for d in games():
  meta=d['meta'];n=meta['number'];subset='first24' if n<=24 else 'rest'
  t=[x[0]for x in d['events']]
  assert t==sorted(t)
  run={k:[]for k in presets}
  keys=sorted((x['at'],x['key'],x['action']=='keydown')for x in d['inputs'] if x['key']in ['ShiftLeft','KeyW'])
  state={};p=0;counter=0
  for stop,v in d['gaps']:
   start=round(stop-v,2)
   at=bisect_right(t,start)-1
   while p<len(keys)and keys[p][0]<=start:
    _,key,down=keys[p];state[key]=down;p+=1
   if at<0:continue
   counter+=1
   event=d['events'][at]
   m=re.search(r'(\d+) m',event[2]or'')
   distance=int(m[1])if m else None
   sprint=bool(state.get('ShiftLeft')and state.get('KeyW'))
   chosen=meta['mode']=='scout'and meta['style']=='clear'and meta['view']=='third'
   part=sprint and distance!=None and 13<=distance<=17
   match=part and event[5]=='0'and event[6]=='左肩'and '锁定'in event[8] and '脚步'in event[8]
   labels=[k for k,b in zip(presets,[chosen,part,match,chosen and match,'呼援'in event[8],'增援已出发'in event[8],'撤离中'in event[9]])if b]
   if not labels:labels=['other']
   for key in labels:run[key].append((stop,v))
   if (match and chosen)or v>25:
    samples.append(dict(round=n,subset=subset,begin_ms=start,interval_ms=v,prev_hud_ms=event[0],age_ms=round(start-event[0],3),m=distance or 0 if distance!=None else '',ammo=event[5],view=event[6],sprint=int(sprint),contacts=event[8],prompt=event[9],matches=' | '.join(labels)))
  for label,case in run.items():
   aggregate[subset,label].append(case)
   detail.append(dict(round=n,subset=subset,mode=meta['mode'],route=meta['style'],view=meta['view'],case=label,total=len(d['gaps']),with_hud=counter,**stats(case)))
 summary=[]
 for (subset,label),cases in sorted(aggregate.items()):
  summary.append(dict(subset=subset,case=label,total_rounds=len(cases),matching_rounds=sum(bool(s)for s in cases),
    affected_rounds=sum(any(v>25 for t,v in s)for s in cases),**stats([x for s in cases for x in s])))
 assert any(row['round']==23 and 'exactScoutCase'in row['matches']and row['interval_ms']==33.8 for row in samples)
 outcsv('situations',summary);outcsv('situations-by-round',detail);outcsv('situation-samples',samples)
 print('核对场景',n,'局，25 局起侦察组相应条件',next(x['matching_rounds']for x in summary if x['case']=='exactScoutCase'and x['subset']=='rest'),'局。')
 return summary
if __name__=='__main__':read(sys.argv[1],True)
