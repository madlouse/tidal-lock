import csv,json,statistics,math,sys
from pathlib import Path
p=Path(sys.argv[1]);stats=[];trials=[];slow=[];memo={}
def r(t):return round(t,3)
def quantile(a,f=.95):return sorted(a)[math.ceil(len(a)*f)-1]
def table(name,rows):
 if not rows:return
 with (p/(name+'.csv')).open('w',encoding='utf-8-sig')as f:
  w=csv.DictWriter(f,fieldnames=list(rows[0]));w.writeheader();w.writerows(rows)
def row(name,which,channel,gaps,elapsed):
 return dict(run=name,window=which,source=channel,count=len(gaps),seconds=round(elapsed/1000,5),Hz=r(len(gaps)*1000/elapsed),p95_ms=r(quantile(gaps)),median_ms=r(statistics.median(gaps)),peak_ms=r(max(gaps)),over25=sum(t>25 for t in gaps),over50=sum(t>50 for t in gaps),over100=sum(t>100 for t in gaps))
def stat(name,channel,times,beg,end):
 for which,start,stop in [('whole',0,times[-1][0]),('call',beg,end)]:
  if start is None or stop is None: continue
  data=[(t,d)for t,d in times if t-d>=start-.001 and t<=stop+.001]
  if len(data)<3:print('short',name,channel,which);continue
  elapsed=data[-1][0]-(data[0][0]-data[0][1])
  gaps=[a[1]for a in data]
  stats.append(row(name,which,channel,gaps,elapsed))
  for group in [name.split('-')[0],'all']:
   totals=memo.setdefault((group,which,channel),[[],0])
   totals[0].extend(gaps);totals[1]+=elapsed
  if which=='whole':
   for t,d in data:
    if d>25:slow.append(dict(run=name,channel=channel,from_ms=r(t-d),to_ms=r(t),ms=d,overlaps_call=bool(beg!=None and end!=None and t>=beg and t-d<=end)))
for f in sorted(p.glob('*-*-*.json')):
 a=json.loads(f.read_text()); name=a['run']
 assert f.stem==name and not a['loss']and not a['hidden']and a['anchorSpread_ms']<=5 and all(t==1 for t in a['threads'].values())
 assert all(t[1:] ==['visible',True]for t in a['state'])
 q,view,action=name.split('-')
 start=a['cue'];stop=a['sent'] if a['sent'] is not None else a['endCall']
 diff=lambda val:r(val-start)if val!=None and start!=None else ''
 detail=dict(run=name,quality=q,requested=a.get('requested'),perspective=view,rendered_view=a.get('view'),buffer='x'.join(map(str,a['buffer'])),scales=len(a['sizes'])-1,cue_ms=r(start)if start!=None else '',turn_after_ms=diff(a['turn']),off_after_ms=diff(a['endCall']),dispatch_after_ms=diff(a['sent']),overlap_samples=a['dual'],hp=a.get('remaining'),interrupted=a['interrupted'],anchorSpread=a['anchorSpread_ms'],states=len(a['state']),events=a['events'],bytes=a['traceBytes'])
 trials.append(detail)
 stat(name,'scene',a['scene'],start,stop)
 for key,times in a['times'].items():
  ds=[(t,r(t-last))for last,t in zip(times,times[1:])]
  assert all(dt>0 for t,dt in ds)
  stat(name,key,ds,start,stop)
groups=[row(*k,*v)for k,v in memo.items()]
table('trials',trials);table('intervals',stats);table('groups',groups);table('over25',slow)
print('n',len(trials),'missing',sum(t['cue_ms']==''for t in trials),'overlap',sum(t['overlap_samples']for t in trials),'lost view',sum(t['states']!=1 for t in trials))
for t in trials:print(t['run'],t['buffer'],t['rendered_view'],t['turn_after_ms'],t['off_after_ms'],t['dispatch_after_ms'],t['overlap_samples'])
for t in groups:
 if t['run']=='all' and t['source'] in ['gpuSwap','scene','drawSwap']:print(*t.values())
print('long',len(slow),'over100',len([s for s in slow if s['ms']>100]))
