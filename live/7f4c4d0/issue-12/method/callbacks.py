"""Check whether a scene update went unobserved in a counted page callback.
Only compare counts already recorded in the unmodified game samples.
A gap can straddle a long browser frame without a missed update in this sense.
"""
from pathlib import Path
import json,csv,gzip,math,sys,collections
def compare(root,write=False):
 root=Path(root)
 def obj(name):
  return json.loads((root/name).read_bytes())
 def field():
  archive=root/'field/raw/rounds.jsonl.gz'
  if archive.is_file():
   with gzip.open(archive,'rt')as f:
    for line in f:yield json.loads(line)
  else:
   for f in sorted((root/'field/raw').glob('round-*.json')):yield json.loads(f.read_bytes())
 data=[]
 def add(case,tag,i,d):
  field=case=='field'
  g=[x[1] for x in d['gaps']]
  # Opening rAF establishes t0 in the raid sampler. The fixed probe counts only positive deltas.
  calls=d['frames']-1 if field else d['ticks']
  elapsed=d['gaps'][-1][0]if field else d['activeMs']
  assert elapsed>0 and len(g)>0 and calls>=len(g)
  hz=1000*len(g)/elapsed
  p95=sorted(g)[math.ceil(len(g)*.95)-1]
  data.append(dict(category=case,profile=tag,number=i,preset=d['meta']['mode'] if field else d['requested'],
   active_ms=elapsed,callback_intervals=calls,updates=len(g),without_observed_update=calls-len(g),
   update_hz=round(hz,5),callback_hz=round(1000*calls/elapsed,5),meeting_hz=int(hz>=60),
   p95_ms=p95,peak_ms=max(g),over25=sum(x>25 for x in g),over100=sum(x>100 for x in g),
   miss=int(hz<60 or p95>25)))
 for c in 'ABC':
  for j,preset in enumerate(['auto']*3+['high']*3+['low']*3):add('fixed',c,j+1,obj(f'rig/source/fixCold{c}/{preset}-{j}.json'))
 for j,preset in enumerate(['auto','high','low']):add('after mouse','C',j+1,obj(f'mouse/source/liveC/warm-{preset}.json'))
 for j in (1,2,3):add('after field','ordinary30',j,obj(f'field/raw/afterplay-{j}.json'))
 for i,d in enumerate(field(),1):add('field','ordinary30',i,d)
 target=obj('findings.json')
 assert len(data)==33+target['field']['rounds']
 assert [[s['profile'],s['number']-1]for s in data if s['category']=='fixed'and s['miss']]==[t[:2]for t in target['rig']['misses']]
 assert [s['number']for s in data if s['category']=='field'and s['miss']]==[t[0]for t in target['field']['misses']]
 path=root/'diagnostics/callbacks.csv'
 if write:
  with path.open('x',encoding='utf-8-sig',newline='')as out:
   w=csv.DictWriter(out,fieldnames=list(data[0]),lineterminator='\n')
   w.writeheader();w.writerows(data)
 assert [{k:str(v)for k,v in d.items()}for d in data]==list(csv.DictReader(path.open(encoding='utf-8-sig')))
 print('场景采样',len(data),'轮，页面有回调但未观察到场景更新',sum(s['without_observed_update']for s in data),'次，逐轮未达标（含热态）',sum(s['miss']for s in data))
 return data
if __name__=='__main__':compare(Path(sys.argv[1]),True)
