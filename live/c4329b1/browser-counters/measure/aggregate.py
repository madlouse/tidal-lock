import gzip
def counters(path):
 # Public archives use gzip; a fresh, isolated measurement writes raw CSV.
 return gzip.open(path,'rt') if path.exists() else path.with_suffix('').open()
from pathlib import Path
from bisect import bisect_left,bisect_right
import json,csv,math,collections,sys,statistics as st
folder=Path('measure/traced');out=Path('proof')
read=lambda p:json.loads(p.read_text())
def write(file,items):
 if not items:return
 keys=list(dict.fromkeys(k for row in items for k in row))
 with (out/(file+'.csv')).open('w',encoding='utf-8-sig')as f:
  csvw=csv.DictWriter(f,lineterminator='\n',fieldnames=keys);csvw.writeheader();csvw.writerows(items)
def q(arr,p=.95):
 return sorted(arr)[math.ceil(len(arr)*p)-1] if arr else None
r=lambda n:round(n,3)
def get(rows,prefix,k):
 return [float(line[prefix+k])for line in rows]
def covering(t,x,y):
 # Capture a whole counting interval on each edge. Report window sizes separately.
 return max(0,bisect_right(t,x)-1),min(len(t)-1,bisect_left(t,y))
def anyoverlap(lo,hi,series):
 return max([v for t,v,*_ in series if t>lo and t-v<hi] or [0])
def steps(ts):return [(b,r(b-a))for a,b in zip(ts,ts[1:])]
groups=collections.defaultdict(list)
trials=[];over=[];profiles=[];shot=[];anomalies=[];subtasks=[]
for d in sorted(folder.iterdir()):
 if not d.is_dir() or d.name.startswith('_'):continue
 tag=d.name
 group=tag[:-1]
 assert group in ('game','plain','lite')
 entry=read(d/'entry.json');assert 'Apple M4'in entry['renderer']
 if (d/'errors.json').exists():
  assert read(d/'errors.json')==[]
  assert all(a['lock']for a in read(d/'status.json'))
 for n in [1,2,3]:
  if not (d/f'times-{n}.json').exists():continue
  run=read(d/f'auto-{n}.json');details=read(d/f'details-{n}.json')
  tr=read(d/f'times-{n}.json');roles=read(d/f'slots-{n}.json')
  assert not tr['loss'] and tr['skew']<4 and details['span']<5 and details['worker']
  assert details['status']==[True,'visible'] and all(details['end']) and not details['series']['focus']
  assert run['buffer']==[1600,900] and run['complete']
  if group in ('game','lite'):
   assert run['base']==entry['expected']=='a9078df8caa7b0a3a72f17283235947cf13b79bd53ec8b697374ce26663fcc90'
   assert not run['software']and run['requested']=='auto'and run['auto']
  raw=list(csv.DictReader(counters(d/f'counts-{n}.csv.gz')))
  t=[float(v['epoch_ms'])-roles['epoch']for v in raw]
  mono=get(raw,'','clock_ms')
  drift=[a-b-(t[0]-mono[0])for a,b in zip(t,mono)]
  duration=run['activeMs']
  assert all(b>a for a,b in zip(t,t[1:])) and t[0]<0 and t[-1]>duration
  assert max(map(abs,drift))<=3
  delta=max(abs(roles[k]['stamp']-roles[k]['epoch'])for k in ['pre','post'])
  assert all(roles[k]['focus']for k in ['pre','post'])and delta<5
  channels={'macLink':[], 'drawSwap':[], 'gpuSwap':[]}
  if group=='lite':
   assert not tr['clockTimes'] and tr['mode']=='marks-only'
   channels={}
  for ch in channels:
   assert tr['span'][ch]['threads']==1
   channels[ch]=steps(tr['clockTimes'][ch])
  channels['scene']=run['gaps']
  gaps=[v for _,v in run['gaps']]
  assert min(gaps)>0 and abs(duration-sum(gaps))<15
  base={'group':group,'browser':tag,'run':n}
  cs={}
  for role in roles['roles']:
   key=role['role']
   if key not in ('browser','page','GPU'):continue
   prefix='r'+str(role['slot'])+'_'
   assert all(int(x[prefix+'valid'])==1 for x in raw)
   m={k:get(raw,prefix,k)for k in ['cpu_ms','sys_ms','faults','csw','pageins','footprint','read']}
   cs[key]=m
   for k in ['cpu_ms','sys_ms','faults','csw','pageins','read']:
    assert all(b>=a for a,b in zip(m[k],m[k][1:])),(tag,n,key,k)
   l,h=covering(t,0,duration)
   inside=lambda k:m[k][h]-m[k][l]
   profiles.append(dict(**base,role=key,span_ms=r(t[h]-t[l]),cpu_ms=r(inside('cpu_ms')),native_all_ms=r(m['cpu_ms'][-1]-m['cpu_ms'][0]),cdp_envelope_ms=role['cdpMs'],pageins=int(inside('pageins')),faults=int(inside('faults')),read=int(inside('read')),max_mb=r(max(m['footprint'][l:h+1])/1048576)))
  hostrows=[x for x in raw if x['sample']==x['host_sample']]
  ht=[float(v['epoch_ms'])-roles['epoch']for v in hostrows]
  sysc={k:get(hostrows,'host_',k)for k in ['swapin','swapout','decomp','comp','pagein']}
  clips=[v for v in raw if 0<=float(v['epoch_ms'])-roles['epoch']<=duration]
  call=get(clips,'','probe_ms')
  dt=[v for t1,v in steps(t)if 0<=t1<=duration]
  if group in ('game','lite'):
   clicks=[a for a in run['inputs']if a['kind']=='fire']
   assert len(clicks)==6
   for j,ev in enumerate(clicks):
    shot.append(dict(**base,num=j+1,weapon=ev['held'],start=ev['at'],receipt=ev['receipt'],drawn=ev['drawn']))
   for a in run['inputs']:
    if max(a.get(k)or 0 for k in ('hud','receipt','drawn'))>100:
     anomalies.append(dict(**base,kind=a['kind'],start=a['at'],hud=a.get('hud'),receipt=a.get('receipt'),drawn=a.get('drawn'),scene=anyoverlap(a['at'],a['at']+max(a.get(k)or 0 for k in ('hud','receipt','drawn')),channels['scene'])))
  meta=dict(**base,time=details['begin'],active_ms=r(duration),scene_n=len(gaps),hz=r(len(gaps)*1e3/duration),p95=q(gaps),peak=max(gaps),over25=sum(g>25 for g in gaps),over100=sum(g>100 for g in gaps),entry_lobby_ms=entry.get('ms'),entry_range_ms=run.get('entryMs'),skew=tr['skew'],span=details['span'],drift=r(max(map(abs,drift))),clock_delta=r(delta),probe_n=len(call),probe_p95_ms=q(call),probe_max_ms=max(call),sampling_p95_ms=q(dt),sampling_max_ms=max(dt),pressure=min(int(a['pressure'])for a in clips),pressure_max=max(int(a['pressure'])for a in clips))
  trials.append(meta)
  for ch,series in channels.items():
   groups[(group,ch)].extend(v for _,v in series)
   for stop,gap in series:
    if gap<=25:continue
    start=r(stop-gap)
    event=dict(**base,channel=ch,start=start,stop=stop,gap=gap)
    event.update({field:r(anyoverlap(start,stop,data))for field,data in {**channels,**details['series']}.items()if field!='focus'})
    lo,hi=covering(t,start-1.5,stop+1.5)
    event.update(measure_start=r(t[lo]),measure_end=r(t[hi]),measure_span=r(t[hi]-t[lo]),max_period=r(max(v for _,v in steps(t[lo:hi+1]))))
    # Counter calls with a measured start or tail overlapping the gap.
    calls=[float(a['probe_ms'])for index,a in enumerate(raw) if t[index]<stop and t[index]+float(a['probe_ms'])>start]
    event['probe_peak_in_gap_ms']=max(calls or [0])
    for role,m in cs.items():
     for key in ['cpu_ms','sys_ms','faults','pageins','read','csw']:
      event[role+'_'+key]=r(m[key][hi]-m[key][lo])
    l,h=covering(ht,start-1.5,stop+1.5)
    event.update(host_start=r(ht[l]),host_end=r(ht[h]),host_complete=ht[h]>=stop)
    for key,x in sysc.items():event['host_'+key]=int(x[h]-x[l])
    over.append(event)
    if ch=='scene':
     for row in tr['record']:
      if row[0]<stop and row[0]+row[1]>start and row[1]>3:
       subtasks.append(dict(**base,scene_start=start,at=row[0],wall=row[1],cpu=row[2],role=row[3],name=row[4]))
summaries=[]
for (group,ch),vals in groups.items():
 summaries.append(dict(group=group,channel=ch,n=len(vals),p95=q(vals),p99=q(vals,.99),max=max(vals),gt25=sum(v>25 for v in vals),gt50=sum(v>50 for v in vals),gt100=sum(v>100 for v in vals)))
for f,items in [('summary',summaries),('trials',trials),('intervals',over),('profiles',profiles),('shot',shot),('long-actions',anomalies),('tasks',subtasks)]:write(f,items)
print('trials',len(trials),'shots',len(shot),'long actions',collections.Counter(a['kind']for a in anomalies))
for s in summaries:
 if s['channel']=='scene'or s['gt100']:print(*s.values())
for z in over:
 if z['channel']=='scene'and z['gap']>50:print(z['browser'],z['run'],z['gap'],'renderer CPU',z['page_cpu_ms'],'pageins',z['page_pageins'],'GPU pageins',z['GPU_pageins'],'system swapin',z['host_swapin'])
