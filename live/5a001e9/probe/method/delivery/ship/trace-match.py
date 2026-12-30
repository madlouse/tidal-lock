"""Match only overlapping events. Trace durations are nested and must not be added."""
import csv,json,sys,statistics as st
from pathlib import Path
root=Path(sys.argv[1]);rows=[];windows=[]
def table(name,rows):
 if not rows:return
 with (root/name).open('w',encoding='utf-8-sig')as out:
  writer=csv.DictWriter(out,fieldnames=list(rows[0]))
  writer.writeheader()
  writer.writerows(rows)
def inside(d,l,r):return [(a,b)for a,b in d['gaps'] if a>l and a-b<r]
def longest(entries):
 return max(entries,key=lambda t:t[1],default=[None,None,None,'',''])
def match(events,l,r):
 return [t for t in events if t[0]<r and t[0]+t[1]>l]
def ms(x):return round(x,2)if x!=None else ''
def span(m):
 return (min(m),st.median(m),max(m))if m else ()
for path in sorted(root.glob('trial*-timing.txt')):
 run=path.name.split('-')[0]
 d=json.loads((root/(run+'.json')).read_text())
 trace=json.loads(path.read_text())
 assert not trace['loss'] and trace['anchor_ms']>trace['lastScene_ms']
 assert trace['schema']==['at_ms','duration_ms','thread_cpu_ms','thread','event']
 last=trace['lastScene_ms'];mark=d['mark']
 assert last==d['gaps'][-1][0]and 0<mark<last
 events=trace['record'];inputs=d['inputs']
 page=[t for t in events if t[3]=='page']
 init=longest([t for t in page if t[0]<0])
 gl=longest([t for t in page if t[0]<0 and 'WaitForToken'in t[4]])
 q=next((t['at']for t in inputs if t['action']=='keydown'and t['key']=='KeyQ'),None)
 shots=[t for t in inputs if t['action']=='keydown'and t['key']=='Space']
 assert bool(q)==d['meta']['heal'] and len(shots)==2
 treat=[t for t in d['diag']['shot']if t[0]>=mark]
 start=next((t[0]for t in treat if t[1]=='treat'),None)
 stop=next((t[0]for t in treat if t[1]=='idle' and start and t[0]>start),None)
 row=dict(run=run,escaped=int('撤离成功'in d['report']),lateKey=ms(q),firstFire_ms=shots[0]['at'],firstReceipt_ms=shots[0].get('receipt',''),secondFire_ms=shots[1]['at'],secondReceipt_ms=shots[1].get('receipt',''),exitMark_ms=ms(mark),treatAfterQ_ms=ms(start-q)if q and start else '',treatSpan_ms=ms(stop-start)if start and stop else '',entryEvent=init[4],entryEvent_ms=init[1],entryThreadCPU_ms=init[2],entryWaitToken_ms=gl[1],entryWaitTokenCPU_ms=gl[2],largestInExit2s_ms=max(v for t,v in inside(d,mark,mark+2000)),largestInExit400ms_ms=max(v for t,v in inside(d,mark,mark+400)),largestAfterFire1s_ms=max([v for s in shots for t,v in inside(d,s['at'],s['at']+1000)]),longFrameCount35=sum(b>=35 for a,b in d['gaps']))
 rows.append(row)
 for end,v in d['gaps']:
  if v<35:continue
  lo=round(end-v,1);hi=end
  recent=match(events,lo,hi)
  r=dict(run=run,start_ms=lo,end_ms=hi,scene_ms=v,startFromExit_ms=ms(lo-mark),startFromFirstShot_ms=ms(lo-shots[0]['at']))
  for label,thread,event in [('page','page','ThreadControllerImpl::RunTask'),('rAF','page','FireAnimationFrame'),('gpuProcess','CrGpuMain','ThreadControllerImpl::RunTask'),('webgl','CrGpuMain','WebGL'),('compositor','Compositor','ThreadControllerImpl::RunTask')]:
   t=longest([t for t in recent if t[3]==thread and t[4]==event])
   r[label+'Start_ms'],r[label+'Wall_ms'],r[label+'CPU_ms']=t[:3]
  windows.append(r)
table('trace-input.csv',rows);table('overlap.csv',windows)
print('runs',len(rows),'escapes',sum(t['escaped']for t in rows),'35+ windows',len(windows))
for key in list(rows[0])[3:]:
 nums=[r[key]for r in rows if type(r[key])in(float,int)]
 if nums:print(key,len(nums),*span(nums))
print('non-escape',[t['run'] for t in rows if not t['escaped']])
print('35+ windows',[(r['run'],r['start_ms'],r['scene_ms'],r['pageWall_ms'],r['pageCPU_ms'])for r in windows])
