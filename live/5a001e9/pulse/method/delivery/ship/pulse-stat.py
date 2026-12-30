"""Match normal check.html exports to timing-only compositor events. No timestamps from different runs are subtracted."""
import json,csv,math,statistics,sys
from pathlib import Path
p=Path(sys.argv[1]);buckets={};lines=[];all_slow=[];shots=[];byRound=[]
def load(name):return json.loads((p/(name+'.json')).read_text())
def percentile(v,q=.95):return sorted(v)[math.ceil(len(v)*q)-1]
def table(name,rows):
 if not rows:return
 with (p/(name+'.csv')).open('w',encoding='utf-8-sig')as f:
  w=csv.DictWriter(f,fieldnames=list(rows[0]));w.writeheader();w.writerows(rows)
def stat(name,signal,count,elapsed,seq):
 row=dict(run=name,signal=signal,intervals=count,seconds=round(elapsed/1000,5),Hz=round(count*1000/elapsed,3),median_ms=round(statistics.median(seq),3),p95_ms=round(percentile(seq),3),max_ms=round(max(seq),3),gt25=sum(t>25 for t in seq),gt50=sum(t>50 for t in seq),gt100=sum(t>100 for t in seq))
 return row
def record(name,key,ends,ds,ms):
 assert len(ends)==len(ds) and min(ds)>0 and len(ds)>100
 byRound.append(stat(name,key,len(ds),ms,ds))
 for when,gap in zip(ends,ds):
  if gap>25:all_slow.append(dict(run=name,signal=key,start_ms=round(when-gap,3),end_ms=round(when,3),duration_ms=round(gap,3)))
 for group in [name.split('-')[0],'all']:
  n,d,g=buckets.setdefault((group,key),[0,0,[]])
  buckets[(group,key)]=[n+len(ds),d+ms,g+ds]
for file in sorted(p.glob('*-clock.json')):
 name=file.name.split('-clock.json')[0]
 t,g=load(name+'-clock'),load(name)
 assert t['name']==name and t['loss']==False and t['active_ms']==g['activeMs']
 assert g['complete']and not g.get('interrupted')and not g.get('resized')and not g['software']
 assert g['base']=='4b3b4c1d114950370d02d26bb4f7dd3895d409565e169ae933d4bc0236c78bd4'
 first=[i for i in g['inputs']if i['kind']=='fire']
 assert len(first)==6 and all(i.get('receipt')is not None and i.get('drawn')is not None for i in first)
 for i,(a,mark)in enumerate(zip(first,t['markers'])):
  shots.append(dict(run=name,index=i+1,weapon=a['held'],time_ms=a['at'],markDifference_ms=round(mark-a['at'],3),receipt_ms=a['receipt'],drawn_ms=a['drawn']))
 lines.append(dict(run=name,quality=g['quality'],width=g['buffer'][0],height=g['buffer'][1],elapsed_ms=g['activeMs'],entry_ms=g['entryMs'],anchorSpread_ms=t['anchorSpread_ms'],initial=t['initialState'][0],focused=t['initialState'][1],changes=len(t['otherStates']),lost=t['loss'],pageEventsAtLeast25ms=len(t['main25'])))
 record(name,'scene',[a for a,v in g['gaps']],[v for a,v in g['gaps']],g['activeMs'])
 for key,marks in t['times'].items():
  assert t['threads'][key]==1 and len(t['phases'][key])==1
  ds=[round(b-a,3)for a,b in zip(marks,marks[1:])]
  record(name,key,marks[1:],ds,marks[-1]-marks[0])
groups=[stat(group,key,n,elapsed,ds)for (group,key),(n,elapsed,ds) in buckets.items()]
for title,rows in [('epochs',lines),('per-run',byRound),('groups',groups),('fire',shots),('over25',all_slow)]:table(title,rows)
print('runs',len(lines),'shots',len(shots),'anchor spread',max(row['anchorSpread_ms']for row in lines),'focus or visibility',[(row['run'],row['initial'],row['focused'],row['changes'])for row in lines if row['changes']or row['initial']!='visible'or not row['focused']])
print('peaks receipt,drawn',max(row['receipt_ms']for row in shots),max(row['drawn_ms']for row in shots))
for row in groups:
 if row['run']=='all' or row['signal']=='gpuSwap':print(*row.values())
print('slow >25',len(all_slow),all_slow[:5])
