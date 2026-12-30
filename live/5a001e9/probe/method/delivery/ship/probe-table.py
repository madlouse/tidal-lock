import sys,math,json,csv,statistics as stats
from pathlib import Path
d=Path(sys.argv[1])
runs,markers,tail=[],[],[]
def table(name,rows):
 with (d/(name+'.csv')).open('w',encoding='utf-8-sig') as f:
  w=csv.DictWriter(f,fieldnames=list(rows[0]));w.writeheader();w.writerows(rows)
def peak(a):return max(a,default=0)
def nearest(a,b,d=0):return abs(a-b)<d
def pct(v,q):return sorted(v)[math.ceil(q*len(v))-1]
def r(v):return round(v,1)
groups=[]
for f in sorted(d.glob('trial*.json')):
 a=json.loads(f.read_text())
 diag=a['diag'];clock=a['start']; mark=a['mark']; m=a['meta'];idx=m['i']
 active=a['gaps'][-1][0]; q=next((x['at']for x in a['inputs']if x['action']=='keydown'and x['key']=='KeyQ'),None)
 if not mark or not active:
  print('Missing mark or sample',idx);continue
 assert (q!=None)==m['heal']
 before=next((e for e in reversed(a['events'])if e[0]<=mark),None)
 after=next((e for e in a['events']if e[0]>mark and int(e[12])<int(before[12])),None)
 use=after!=None
 if use:assert q!=None
 cohort='Q' if q!=None else 'no-Q'
 duration=active-mark
 assert duration>0
 def overlap(t0,t1):
  return [delta for end,delta in a['gaps']if end>=t0 and end-delta<t1]
 windows=overlap(mark,active)
 gaps=overlap(0,active)
 starts=[e for e in diag['loaf']if e['startTime']<clock]
 loaded=[e for e in diag['loaf']if clock<=e['startTime']<=clock+active]
 # LongTask timestamps mark a start. All interval sensors stamp the end.
 def stamps(name):
  for at,v,*_ in diag[name]:yield (at+v if name=='tasks' else at,v)
 rel=lambda name:[(at,v)for at,v in stamps(name) if at-v>=0 and at<=active]
 pre=max([x['duration']for x in starts],default=0)
 preCode=max([s[1]for x in starts for s in x['scripts']],default=0)
 samples=[x for x in diag['shot']if 2<=x[0]-mark<=2500]
 row=dict(trial=idx,group=cohort,beforeHP=before[1],ammo=before[5],kitUsed=int(use),entry_ms=a['entry'],preStartLoAF_ms=r(pre),preStartScript_ms=r(preCode),scene_s=round(active/1000,4),scene_n=len(gaps),p95_ms=pct(gaps,.95),max_ms=max(gaps),over100=sum(t>100 for t in gaps),exit_ms=r(mark),toEnd_ms=r(duration),holdPeak_ms=peak(windows),holdFirst1450_ms=peak(overlap(mark,mark+1450)),kitHUD_ms=r(after[0]-mark)if use else '',rafPeak35_ms=r(peak(v for at,v in rel('raf'))),mainPeak40_ms=r(peak(v for at,v in rel('main'))),workerPeak40_ms=r(peak(v for at,v in rel('worker'))),nodePeak40_ms=r(peak(v for at,v in rel('node'))),activeLoAF50_ms=r(peak(v['duration']for v in loaded)),activeLongTask50_ms=r(peak(v for at,v in rel('tasks'))),escaped=int('撤离成功'in a['report']),pageEvents=len(diag['page']),hidden=a['hidden'],svgChanges=len(samples))
 runs.append(row)
 groups.append((row,gaps,windows))
 for at,gap in a['gaps']:
  if gap<50:continue
  related=lambda key:r(peak(v for end,v in rel(key)if end>=at-gap-25 and end-v<=at+25))
  forLoaf=[v for v in loaded if v['startTime']+v['duration']-clock>=at-gap-25 and v['startTime']-clock<=at+25]
  scripts=[z for v in forLoaf for z in v['scripts'] if z[0]=='FrameRequestCallback']
  markers.append(dict(trial=idx,group=cohort,gapStart_ms=r(at-gap),gapEnd_ms=at,gap_ms=gap,startFromMark_ms=r(at-gap-mark),endFromMark_ms=r(at-mark),raf_ms=related('raf'),task_ms=related('tasks'),main_ms=related('main'),worker_ms=related('worker'),node_ms=related('node'),loaf_ms=r(peak(v['duration']for v in forLoaf)),callback_ms=r(peak(z[1] for z in scripts))))
 for key in ['main','worker','raf','tasks','node']:
  for at,v in stamps(key):
   if v>=100:
    part='entry'if at-v<0 else 'post' if at>active else 'active'
    tail.append(dict(trial=idx,kind=key,where=part,start_ms=r(at-v),end_ms=r(at),gap_ms=r(v),lastScene_ms=active))
table('clock',runs)
if markers:table('events50',markers)
if tail:table('other100',tail)
print('All',len(runs),'escaped',sum(x['escaped']for x in runs),'enter range',min(x['entry_ms']for x in runs),stats.median(x['entry_ms']for x in runs),max(x['entry_ms']for x in runs),'preLoaf',min(x['preStartLoAF_ms']for x in runs),stats.median(x['preStartLoAF_ms']for x in runs),max(x['preStartLoAF_ms']for x in runs))
print('peak',[(x['trial'],x['gap_ms'])for x in markers], 'other100',[(x['trial'],x['kind'],x['gap_ms'])for x in tail if x['where']=='active'])
for condition in [None,'Q','no-Q']:
 samples=[(x,g,w)for x,g,w in groups if condition==None or x['group']==condition]
 seq=[v for x,g,w in samples for v in g]; near=[v for x,g,w in samples for v in w]
 print(condition,len(samples),'s',round(sum(x['scene_s'] for x,g,w in samples),2),'Hz',round(len(seq)/sum(x['scene_s'] for x,g,w in samples),2),'p95',pct(seq,.95),'max',max(seq),'hold',max(near),'gt100',sum(y>100 for y in seq),'used',sum(x['kitUsed']for x,g,w in samples),'meds',[(x['trial'],x['beforeHP'])for x,g,w in samples if x['group']=='Q' and not x['kitUsed']])
