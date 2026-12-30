import gzip
def counters(path):
 # Public archives use gzip; a fresh, isolated measurement writes raw CSV.
 return gzip.open(path,'rt') if path.exists() else path.with_suffix('').open()
from pathlib import Path
from bisect import bisect_left,bisect_right
import json,csv,math,collections,statistics
src=Path('measure/traced');out=Path('proof')
read=lambda f:json.loads(f.read_text())
def write(name,items):
 if not items:return
 with (out/(name+'.csv')).open('w',encoding='utf-8-sig')as f:
  w=csv.DictWriter(f,lineterminator='\n',fieldnames=list(items[0]));w.writeheader();w.writerows(items)
def q95(v):return sorted(v)[math.ceil(.95*len(v))-1]if v else None
def r(a):return round(a,3)
def category(v):return 'zero' if v==0 else '1-9'if v<10 else '10-99'if v<100 else '100+'
def groups(r,key):
 o=collections.defaultdict(list)
 for a in r:o[key(a)].append(a)
 return o
bins=[];channels=[];details=[];controls=[]
for path in sorted(src.iterdir()):
 if path.name.startswith('_')or not path.is_dir():continue
 group=path.name[:-1]
 for n in [1,2,3]:
  if not (path/f'times-{n}.json').exists():continue
  b={'group':group,'browser':path.name,'run':n}
  state=read(path/f'auto-{n}.json');meta=read(path/f'slots-{n}.json')
  stats=list(csv.DictReader(counters(path/f'counts-{n}.csv.gz')))
  tt=[float(z['epoch_ms'])-meta['epoch']for z in stats]
  t=[x for x,y in state['gaps']];frames=[y for x,y in state['gaps']]
  pref={z['role']:'r'+str(z['slot'])+'_'for z in meta['roles']if z['role']in ('page','GPU','browser')}
  start=bisect_right(tt,0)-1;end=bisect_left(tt,t[-1])
  assert start>=0 and end<len(tt)
  def interval(lo,hi):
   a=tt[lo];z=tt[hi]
   profile={**b,'left_ms':r(a),'right_ms':r(z),'duration_ms':r(z-a),'edge':int(a<0 or z>t[-1]),'host_level_a':stats[lo]['pressure'],'host_level_b':stats[hi]['pressure']}
   x=bisect_right(t,a);y=bisect_right(t,z)
   visible=frames[x:y]
   profile.update(n=y-x,peak_end=max(visible,default=0),peak_intersect=max(frames[x:min(len(frames),y+1)],default=0),slow=sum(v>25 for v in visible),gt100=sum(v>100 for v in visible))
   for role in ('page','GPU','browser'):
    for key in ('pageins','read','faults','csw','cpu_ms','sys_ms'):
     ix=pref[role]+key
     profile[role+'_'+key]=r(float(stats[hi][ix])-float(stats[lo][ix]))
   return profile
  for k in range(start,end,8):
   bins.append(interval(k,min(k+8,end)))
  for z,span in state['gaps']:
   if span<=25:continue
   a=z-span
   left=bisect_right(tt,a-1.5)-1;right=bisect_left(tt,z+1.5)
   assert left>=0 and right<len(tt)
   act=[i for i in state['inputs']if i['at']<=a]
   act_before=act[-1]if act else None
   act_after=next((i for i in state['inputs']if i['at']>=z),None)
   summary=dict(**b,at_ms=z,gap_ms=span,prior=act_before['kind']if act_before else '',after_prior_ms=r(a-act_before['at'])if act_before else '',next=act_after['kind']if act_after else '',before_next_ms=r(act_after['at']-z)if act_after else '')
   for label,u,v in [('before',left-(right-left),left),('gap',left,right),('after',right,right+(right-left))]:
    if u<0 or v>=len(tt):continue
    row=interval(u,v)
    channels.append({**summary,'region':label,**row})
    for index in range(u,v):details.append({**summary,'region':label,**interval(index,index+1)})
   # Same action window on different runs. Do not compare the dissimilar plain control here.
   for p in sorted(src.glob(group+'*')):
    for trial in [1,2,3]:
     if not (p/f'times-{trial}.json').exists():continue
     x=read(p/f'auto-{trial}.json')
     window=[dur for at,dur in x['gaps']if at>a-40 and at-dur<z+40]
     if not window:continue
     controls.append({**summary,'related':p.name,'rep':trial,'self':int(p.name==path.name and trial==n),'window_n':len(window),'window_peak_ms':max(window),'over25':sum(v>25 for v in window)})
for (s,tag,n),rows in groups(bins,lambda r:(r['group'],r['browser'],r['run'])).items():
 state=read(src/tag/f'auto-{n}.json')
 assert sum(x['n']for x in rows)==len(state['gaps'])
 assert sum(x['slow']for x in rows)==sum(y>25 for _,y in state['gaps'])
 assert max(x['peak_end']for x in rows)==max(y for _,y in state['gaps'])
totals=[]
for role in ['page','GPU','browser']:
 for (g,c),rows in sorted(groups(bins,lambda r:(r['group'],category(r[role+'_pageins']))).items()):
  peaks=[r['peak_end']for r in rows]
  totals.append(dict(group=g,role=role,bucket=c,bins=len(rows),edges=sum(r['edge']for r in rows),frames=sum(r['n']for r in rows),pageins=int(sum(r[role+'_pageins']for r in rows)),slow_windows=sum(r['slow']>0 for r in rows),slow=sum(r['slow']for r in rows),gt100=sum(r['gt100']for r in rows),peak_ms=max(peaks),p95_of_window_max=q95(peaks),avg_duration_ms=r(statistics.mean(row['duration_ms']for row in rows))))
write('bins',bins);write('by-pages',totals);write('context',channels);write('detail',details);write('matching',controls)
print('summary windows',len(bins),'events',len(set((r['browser'],r['run'],r['at_ms'])for r in channels)))
for v in totals:
 if v['role']=='page':print(*v.values())

write('high-pages',[v for v in bins if v['page_pageins']>=100])
