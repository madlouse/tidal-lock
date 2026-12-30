"""Analyze camera starts and frame timing on a fixed sequence of ordinary lockdown inputs."""
from pathlib import Path
import csv,json,math,statistics,sys,collections
d=Path(sys.argv[1]);out=Path(sys.argv[2])
out.mkdir(exist_ok=True,parents=True)
def load(p):return json.loads(p.read_text())
def save(title,rows):
 if rows:
  with (out/(title+'.csv')).open('w',encoding='utf-8-sig')as h:
   w=csv.DictWriter(h,fieldnames=list(rows[0]));w.writeheader();w.writerows(rows)
def r(n):return round(n,3)
def q95(t):return sorted(t)[math.ceil(len(t)*.95)-1]if t else None
def peak(t):return max(t,default=None)
def hit(l,a,b):return [v for v in l if v[0]>a and v[0]-v[1]<b]
def full(l,a,b):return [v for v in l if v[0]-v[1]>=a and v[0]<=b]
def key(d,k):return next((x['at']for x in d['inputs']if x['action']=='keydown' and x['key']==k),None)
def by_tick(t):return [[s,r(s-x)]for x,s in zip(t,t[1:])]
def grow(bucket,name,vals):
 key=(bucket,name)
 sums[key].extend(vals)
 counts[key]+=1
sums=collections.defaultdict(list);counts=collections.Counter()
runs=[];traces=[];alerts=[];tags=[];pairs=[];state=[];matches=[];pulse_rows=[];actions=[];trace_rows=[];ticks_near=[]
def jsonseq():
 batch=sorted((d/'trials').glob('*.ndjson'))
 if batch:
  for p in batch:
   for row in p.read_text().splitlines():
    item=json.loads(row);yield item['run'],item['signals']
 else:
  for p in sorted(d.glob('encounter-???-signals.json')):
   yield load(d/(p.name[:-13]+'.json')),load(p)
for index,(run,clock)in enumerate(jsonseq(),1):
 meta=run['meta'];end=run['gaps'][-1][0]
 assert meta['n']==index and meta['mode']=='lockdown'and not meta['swap']
 view=meta['view'];assert view==['third','first','first','third'][(index-1)%4]
 assert run['init']['camera']==('shoulder'if view=='third'else'first')and run['init']['side']==1
 assert run['init']['focus']and run['init']['visible']and not run['hidden']and run['focus']and run['visible']and not run['detail']['focus']
 assert run['detail']['workerReady']and not clock['loss']and clock['skew']<4
 assert all(t['threads']==1 for t in clock['span'].values())
 assert not run['sizes'] or run['sizes'][0][1:]==run['buffer']
 assert run['dataset']['software']=='false'and run['dataset']['requested']=='auto'
 assert key(run,'KeyX')is None and key(run,'KeyE')is not None
 start=key(run,'KeyW');assert start!=None
 q=key(run,'KeyQ')
 acks=[i['receipt']for i in run['inputs']if i.get('receipt')!=None]
 handles=[e for e in run['inputs']if e['action']=='keydown'and e['key']=='Space']
 assert len(handles)==2
 for h,v in enumerate(handles,1):
  actions.append(dict(round=index,view=view,press=h,at_ms=v['at'],queue_ms=v['queue'],trusted=v['trusted'],held=v['held'],receipt_ms=v.get('receipt'),ammo_ms=v.get('hud')))
 for kind in ['raf','rt','worker','node','tasks','loaf']:
  for item in run['detail'][kind]:
   stop,ms=item[:2];first=r(stop-ms)
   stage='entry'if first<0 else 'tail' if stop>end else 'active'
   pulse_rows.append(dict(round=index,view=view,source=kind,stage=stage,start_ms=first,end_ms=stop,ms=ms))

 watch=run['events']
 call=next((i[0]for i in watch if '通信兵呼援'in i[8]),None)
 before=[];during=[];good=[];exact=[];mark4=[]
 channels={'scene':run['gaps']}
 for k,array in clock['clockTimes'].items():
  gaps=by_tick(array)
  assert min(v for t,v in gaps)>0
  assert q95([v for t,v in gaps])==clock['span'][k]['p95'] and len(gaps)==clock['span'][k]['count']
  channels[k]=gaps
 narrow=[];empty=[];threat=[];aligned=[]
 i=0
 for t,gap in run['gaps']:
  left=round(t-gap,1)
  while i+1<len(watch)and watch[i+1][0]<=left:i+=1
  hud=watch[i];near=left>=start+3000 and t<=start+5000
  if near:aligned.append(gap)
  if left<=start+4007.7<t:mark4.append(gap)
  if call is not None and call-300<=left and t<=call:before.append(gap)
  if '通信兵呼援'in hud[8]:during.append(gap)
  if '多名守卫锁定'in hud[8]and '身后脚步'in hud[8]:threat.append(gap)
  if int(hud[5]or -1)==0 and 0<int(hud[1]or 0)<=20 and left>=start:
   empty.append(gap)
   if hud[2].endswith(' m') and 30<=int(hud[2].split()[-2])<=42 and '多名守卫锁定'in hud[8]and '身后脚步'in hud[8]:
    narrow.append(gap)
    hp=int(hud[1]);meters=int(hud[2].split()[-2])
    literal=(hp==11 and meters==37 and view=='third')
    if literal:exact.append(gap)
    if near:good.append(gap)
    matches.append(dict(round=index,view=view,hud_ms=hud[0],left_ms=left,end_ms=t,ms=gap,after_W_ms=r(left-start),hp=hp,meters=meters,alert=hud[8],ammo=hud[5],in_window=int(near),same_values_right=int(literal),first_call_ms=call))
 for subset,seq in [('W+3..5',aligned),('empty-low-hp',empty),('rear-contact',threat),('combined',narrow),('combined-W',good),('same-values-right',exact),('W+4.0077',mark4),('before-call',before),('call-sampled',during)]:
  state.append(dict(round=index,view=view,condition=subset,intervals=len(seq),duration_ms=r(sum(seq)),p95_ms=q95(seq),peak_ms=peak(seq),over100=sum(e>100 for e in seq)))
  if seq:
   for tag in ['all',view]:grow(tag+'/'+subset,'scene',seq)
 for signal,marks in channels.items():
  values=[v for _,v in marks]
  for tag in ['all',view]:grow(tag,signal,values)
  timespan=end if signal=='scene'else clock['span'][signal]['last']-clock['span'][signal]['first']
  traces.append(dict(round=index,view=view,signal=signal,duration_ms=r(timespan),intervals=len(values),hz=r(1000*len(values)/timespan),p95_ms=q95(values),peak_ms=max(values),over25=sum(v>25 for v in values),over100=sum(v>100 for v in values)))
  for t,gap in marks:
   if gap<=25:continue
   left=r(t-gap)
   hud=next((e for e in reversed(watch)if e[0]<=left),None)
   near={k:peak([v for _,v in hit(marks2,left,t)]) for k,marks2 in channels.items()}
   timers={k:peak([item[1]for item in hit(run['detail'][k],left,t)]) for k in ('rt','raf','worker','node','tasks','loaf')}
   selected=[v for v in clock['record']if v[0]<t and v[0]+v[1]>left]
   page=[v for v in selected if v[3]=='page']
   for at,wall,cpu,thread,name in selected:
    trace_rows.append(dict(round=index,channel=signal,gap_start=left,gap_end=t,start_ms=at,wall_ms=wall,cpu_ms=cpu,thread=thread,event=name))
   for k,points in channels.items():
    for at,ms in hit(points,left-25,t+25):
     ticks_near.append(dict(round=index,channel=signal,gap_start=left,gap_end=t,source=k,at_ms=at,interval_ms=ms))
   main=max(page,key=lambda z:z[1],default=[None,None,None,'',''])
   sub=[v for v in page if 'GC'in v[-1]or 'CollectGarbage'in v[-1]or 'Compilation'in v[-1]or 'DrawFrame'in v[-1]]
   alerts.append(dict(round=index,view=view,signal=signal,start_ms=left,end_ms=t,ms=gap,run_ms_since_W=r(left-start),since_Q_ms=r(left-q)if q else None,hp=hud[1]if hud else None,distance=hud[2]if hud else '',ammo=hud[5]if hud else None,contact=hud[8]if hud else '',page_task=main[-1],page_start=main[0],page_wall=main[1],page_cpu=main[2],**near,**timers))
   for item in page:
    if item[1]>=2 or item in sub:
     tags.append(dict(round=index,signal=signal,gap_end=t,start_ms=item[0],wall_ms=item[1],cpu_ms=item[2],name=item[-1]))
 vals=[v for _,v in run['gaps']]
 pair=[index//2+index%2]
 chronological=next((i[0]for i in watch if '通信兵呼援'in i[8]),None)
 runs.append(dict(round=index,id=meta['id'],pair=pair[0],view=view,utc=run['date'],rendered=run['init']['camera'],initial_side=run['init']['side'],buffer='x'.join(map(str,run['buffer'])),scales=len(run['sizes'])-1,entry_ms=meta['entry'],active_ms=end,scene_hz=r(1000*len(vals)/end),p95_ms=q95(vals),peak_ms=max(vals),shots=len(handles),acks=len(acks),max_receipt_ms=peak(acks),move_at=start,first_call_hud_ms=chronological,healing_at=q,won=int('撤离成功'in run['report']),over100=sum(x>100 for x in vals),trace_skew_ms=clock['skew'],trace_events=clock['events'],lost=clock['loss'],rear_lock_intervals=len(threat),combined_intervals=len(narrow),stable_focus=not run['detail']['focus'],timers_active=run['detail']['workerReady']))
groups=[]
for (name,source),v in sums.items():
 groups.append(dict(group=name,signal=source,rounds=counts[name,source],intervals=len(v),seconds=r(sum(v)/1000),hz=r(1000*len(v)/sum(v)),median_ms=r(statistics.median(v)),p95_ms=q95(v),peak_ms=peak(v),over25=sum(x>25 for x in v),over50=sum(x>50 for x in v),over100=sum(x>100 for x in v)))
if (d/'gauges.json').exists():
 gauges=load(d/'gauges.json')
 counters=[]
 for sample in gauges:
  row=dict(round=sample['round'],collect=sample['collect'],available=int('unavailable'not in sample))
  for k in ['usedSize','totalSize','embedderHeapUsedSize','backingStorageSize']:
   v=sample.get('heap',{}).get(k)
   row[k+'_MiB']=r(v/1048576)if v!=None else None
  for k in ['documents','nodes','jsEventListeners']:row[k]=sample.get('counts',{}).get(k)
  for k in ['world','host','entries']:row[k]=sample.get('live',{}).get(k)
  counters.append(row)
 save('counters',counters)
for label,items in [('runs',runs),('channels',traces),('alerts',alerts),('page-events',tags),('states',state),('groups',groups),('matches',matches),('events',pulse_rows),('actions',actions),('threads',trace_rows),('nearby',ticks_near)]:save(label,items)
if (d/'result.json').exists():
 ending=load(d/'result.json')
 assert len(runs)==ending['rounds']and not ending['errors']
 assert abs(ending['active_ms']-sum(a['active_ms']for a in runs))<.01
print('total',len(runs),'anomalies',len(alerts),'worst skew',max((t['trace_skew_ms']for t in runs),default=None))
for row in groups:
 if row['group'].startswith('all'):print(*row.values())
for v in alerts:
 if v['ms']>80:print('notable',v)
