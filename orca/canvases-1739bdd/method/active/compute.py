"""Recompute the long ordinary-session run from compact JSON lines, or a raw run folder."""
from pathlib import Path
from datetime import datetime
import math,statistics as stats,csv,sys,json,collections
source=Path(sys.argv[1])
target=Path(sys.argv[2])
target.mkdir(parents=True,exist_ok=True)
def jsonread(p):return json.loads(p.read_text())
def readlines(p):return [json.loads(row)for row in p.read_text().splitlines()if row]
def table(name,rows):
 if not rows:return
 with (target/(name+'.csv')).open('w',encoding='utf-8-sig') as fh:
  out=csv.DictWriter(fh,fieldnames=list(rows[0]))
  out.writeheader();out.writerows(rows)
def q(a,p=.95):return sorted(a)[math.ceil(len(a)*p)-1]if a else None
def med(a):return round(stats.median(a),3)if a else None
def r(t):return round(t,3)
def key(d,code):return next((i for i in d['inputs'] if i['key']==code and i['action']in ('keydown','mousedown')),None)
archive=sorted((source/'trials').glob('*.ndjson'))
if archive:
 data=[s for f in archive for s in readlines(f)]
else:
 data=[jsonread(f)for f in sorted(source.glob('round-*.json'))]
extras=readlines(source/'observer.ndjson')
therm=jsonread(source/'status.json')
runs=[];alarms=[];marked=[];tasks=[];windows=[];releases=[];matches=[];segments=[]
last=0
pools=collections.defaultdict(list)
def unique(s):return sorted(set(s))
def report(s):return 1 if '撤离成功'in s else 0
def inrange(seq,t0,t1):
 return [gap for t,gap in seq if t>=t0 and t-gap<=t1]
def co(t):return 'call+scope'if '通信兵呼援'in t and '狙击 · 找掩体'in t else 'call'if '通信兵呼援'in t else 'sent'if '增援已出发'in t else 'scope'if '狙击 · 找掩体'in t else 'other'
def add(group,d):pools[group].append(d)
begins=[v for v in extras if v['type']=='begin'and v['id']=='go']
clock_delta=[]
# The play button contains a span and an icon, so a click on a child does not emit
# an id=go mark. Use the unique page clock, verified against every run's UTC start.
page_start=[v for v in extras if v['type']=='pageshow']
assert len(page_start)==1 and page_start[0]['focus'] and page_start[0]['visible']=='visible'
print('direct button events',len(begins),'page time origins',len(unique(x['origin']for x in extras)))
assert len(unique(x['origin']for x in extras))==1
for n,d in enumerate(data,1):
 flags=d['meta']
 assert n==flags['number']
 mode=flags['mode'];style=flags['style'];view=flags['view'];swap=flags['swap']
 assert (mode,style,view)==(['standard','lockdown','scout'][((n-1)//2)%3],'clear'if n%2 else'rush','first'if ((n-1)//6)%2==0 else 'third')
 init=d['init'];exit=d['exit']
 assert d['dataset']['software']=='false' and d['dataset']['requested']=='auto'
 assert init['view']==('first'if view=='first'else'shoulder'),(n,init,view)
 ms=d['gaps'][-1][0];g=[x for _,x in d['gaps']]
 assert 0<min(g)and math.isclose(ms,sum(g),abs_tol=2)
 assert all(t1<t2 for (t1,_),(t2,_)in zip(d['gaps'],d['gaps'][1:]))
 assert abs(ms+last-d['cumulative_ms'])<=.51
 start=d['start']
 origin=page_start[0]['origin']
 delta=round(datetime.fromisoformat(d['date'].replace('Z','+00:00')).timestamp()*1000-origin-start,3)
 clock_delta.append(delta)
 page=[v for v in extras if start<=v['t']<=start+ms]
 lost=sum(v['visible']!='visible'or not v['focus']for v in page)
 spawned=init['focus']and init['visible']
 assert abs(delta)<=40,(n,delta)
 if n>1:assert data[n-2]['start']+data[n-2]['gaps'][-1][0]<start
 signals=[a for a in page if a['type']=='input']
 for sig in signals:
  assert abs(sig['start']-start)<1,(n,sig)
  assert any(abs(i['at']-(sig['at']-start))<6 and i['key']==('mouse2' if sig['code']=='ADS'else sig['code'])for i in d['inputs']),(n,sig)
 ok=exit['lost']==1 and exit['contextLost']and not exit['connected']and exit['canvases']==0
 assert bool(key(d,'KeyX'))==swap
 qpress=key(d,'KeyQ')
 calls=[e for e in d['events']if '通信兵呼援'in e[8]]
 seen=[e for e in d['events']if '增援已出发'in e[8]]
 assert d['entry']>0
 events=d['events']
 stamps={}
 for e in extras:
  if e['type']!='input'or abs(e['start']-start)>1:continue
  k='mouse2' if e['code']=='ADS' else e['code']
  seq=[v for v in d['inputs'] if v['key']==k and v['action']in('keydown','mousedown')]
  if not seq:raise ValueError((n,k,e))
  delta_ms=min(abs(e['at']-start-v['at'])for v in seq)
  matches.append(dict(round=n,input=e['code'],time_ms=r(e['at']-start),delta_ms=r(delta_ms),visible=e['visible'],focused=e['focus']))
 for t in extras:
  if t['type']not in ('long-animation-frame','longtask'):continue
  rt=r(t['start']-start)
  until=r(rt+t['duration'])
  if rt>=ms or until<=0:continue
  overlaps=r(max(0,min(ms,until)-max(rt,0)))
  task=dict(round=n,api=t['type'],start_ms=rt,stop_ms=until,window_ms=r(t['duration']),overlap_ms=overlaps,blocking_ms=t.get('blocking',''),script_ms=r(sum(s[1]for s in t.get('scripts',[]))),boundary='entry'if rt<0 else'exit'if until>ms else'active')
  tasks.append(task)
  stamps[(rt,until,t['type'])]=task
 firing=[i for i in d['inputs']if i['action']in ['keydown','mousedown']and i['key']in ['Space','mouse0']]
 shots=[i for i in firing if i.get('receipt')!=None]
 for i in d['inputs']:
  if i['action']not in ('keydown','mousedown'):continue
  time=i['at']
  if i['key']in ['KeyQ','KeyX','Space','mouse2','KeyW','KeyE']:
   sample=inrange(d['gaps'],time-25,time+520)
   windows.append(dict(round=n,key=i['key'],at_ms=time,receipt_ms=i.get('receipt'),queue_ms=i.get('queue'),event_to_ack_ms=r(i['queue']+i['receipt'])if i.get('receipt')is not None else None,peak_ms=max(sample,default=None),gt100=sum(x>100 for x in sample)))
  if i.get('receipt',0)>100:
   alarms.append(dict(round=n,metric='receipt',start_ms=time,stop_ms=r(time+i['receipt']),gap_ms=i['receipt'],hud_ms=None,text='',key=i['key'],since_key_ms=0,started_during='',call='',overlapping_tasks=''))
 complete=False;qpeak=None
 if qpress:
  when=qpress['at']
  hud=next(x for x in reversed(events)if x[0]<=when)
  used=next((x for x in events if x[0]>when and int(x[12])<int(hud[12])),None)
  complete=used!=None
  qg=inrange(d['gaps'],when,ms)
  qpeak=max(qg,default=None)
  marked.append(dict(round=n,view=view,mode=mode,style=style,key_ms=when,hp=hud[1],distance=hud[2],kits_before=hud[12],kits_end=events[-1][12],consumed=int(complete),kit_update_ms=r(used[0]-when)if used else None,sampled_after_ms=r(ms-when),peak_to_end_ms=qpeak,gt100=sum(v>100 for v in qg),won=report(d['report'])))
 slow=[at for at,dt in d['gaps']if dt>50]
 if slow:
  timeline=[]
  for stamp,gap in d['gaps']:
   if not any(abs(stamp-time)<=820 for time in slow):continue
   v=next((e for e in reversed(d['events'])if e[0]<=stamp),['']*16)
   timeline.append(dict(end_ms=stamp,duration_ms=gap,last_hud_ms=v[0],hp=v[1],distance=v[2],ammo=v[5],camera=v[6],contact=v[8],hint=v[9],kits=v[12],action=v[14]))
  table('round-%03d-window'%n,timeline)
 for where,a,b in [('opening',0,550),('after_open',550,ms)]:
  sub=[gap for at,gap in d['gaps']if at>a and at<=b]
  if not sub:continue
  segments.append(dict(round=n,window=where,view=view,count=len(sub),p95_ms=q(sub),peak_ms=max(sub),over25=sum(x>25 for x in sub),over50=sum(x>50 for x in sub),over100=sum(x>100 for x in sub)))
 for t,gap in d['gaps']:
  if gap<=25:continue
  a=r(t-gap)
  prev=next((v for v in reversed(events)if v[0]<=a),None)
  contact=prev[8]if prev else ''
  k=next((i for i in reversed(d['inputs'])if i['at']<=a and i['action']in ['keydown','mousedown']),None)
  concurrent=[i['key']+' @'+str(i['at'])+' ms' for i in d['inputs']if a<i['at']<=t and i['action']in ['keydown','mousedown']]
  interacting=[v+' @'+str(s)for s,e,v in stamps if s<t and e>a]
  alarms.append(dict(round=n,metric='scene',start_ms=a,stop_ms=t,gap_ms=gap,hud_ms=prev[0]if prev else None,text=contact,key=k['key']if k else '',since_key_ms=r(a-k['at'])if k else None,started_during=' | '.join(concurrent),call=co(contact),overlapping_tasks=' | '.join(interacting)))
 resolution='x'.join(map(str,d['buffer']))
 history=[e[6]for e in events]
 visible=spawned and init['focus']and init['visible']and exit['focus']and exit['visible']and d['hidden']==0 and not lost
 batch=min(2,int(last//600000))
 row=dict(round=n,date=d['date'],elapsed_ms=round(last),start_block=batch+1,mode=mode,style=style,requested=view,swap=int(swap),actual=init['view'],side_init=init['side'],swapped_visible=int(swap and ('左肩'if init['side']==1 else '右肩')in history),seen_left=int('左肩'in history),buffer=resolution,resizes=len(d['sizes'])-1,entry_ms=d['entry'],active_ms=ms,intervals=len(g),hz=round(len(g)*1000/ms,3),median_ms=med(g),p95_ms=q(g),p99_ms=q(g,.99),peak_ms=max(g),over25=sum(v>25 for v in g),over50=sum(v>50 for v in g),over100=sum(v>100 for v in g),fire_input=len(firing),fire_ack=len(shots),peak_ack_ms=max((a['receipt']for a in shots),default=None),call=int(bool(calls)),dispatched=int(bool(seen)),pressed_Q=int(bool(qpress)),kit=int(complete),post_Q_peak=qpeak,escaped=report(d['report']),visible_and_focused=int(visible),cleanup=int(ok),heap_end_MiB=r(exit['heap']/1048576),clock_delta_ms=delta)
 runs.append(row)
 releases.append(dict(round=n,lost_events=exit['lost'],lost=exit['contextLost'],connected=exit['connected'],remaining=exit['canvases'],init_focus=init['focus'],final_focus=exit['focus'],hidden=d['hidden'],bad_observations=lost,heap_at_result=d['heap'],heap_exit=exit['heap']))
 for grp in ['all',view,'block'+str(batch+1),mode,style]:
  add(grp,(row,g))
 if swap:add('started_swap',(row,g))
 last+=ms
def group(name,seq):
 rs=[s for s,g in seq];gaps=[v for s,g in seq for v in g]
 col=lambda k:[i[k]for i in rs]
 elapsed=sum(col('active_ms'))
 return dict(group=name,rounds=len(rs),active_s=r(elapsed/1000),intervals=len(gaps),pooled_hz=r(1000*len(gaps)/elapsed),min_hz=min(col('hz')),p95_ms=q(gaps),highest_p95_ms=max(col('p95_ms')),p99_ms=q(gaps,.99),peak_ms=max(gaps),over25=sum(col('over25')),over50=sum(col('over50')),over100=sum(col('over100')),Q=sum(col('pressed_Q')),consumed=sum(col('kit')),release=sum(col('cleanup')),focused=sum(col('visible_and_focused')),calls=sum(col('call')),sent=sum(col('dispatched')),wins=sum(col('escaped')),median_entry_ms=med(col('entry_ms')),p95_entry_ms=q(col('entry_ms')),max_entry_ms=max(col('entry_ms')),heap_exit_median_MiB=med(col('heap_end_MiB')),min_heap_MiB=min(col('heap_end_MiB')),max_heap_MiB=max(col('heap_end_MiB')))
sums=[group(name,items)for name,items in pools.items()]
control=[]
for keyname,subset in [('Q','KeyQ'),('X','KeyX'),('fire','Space'),('aim','mouse2'),('loot','KeyE'),('walk','KeyW')]:
 values=[w for w in windows if w['key']==subset]
 if not values:continue
 peaks=[v['peak_ms']for v in values if v['peak_ms']is not None]
 receipts=[v['receipt_ms']for v in values if v['receipt_ms']is not None]
 queue=[v['queue_ms']for v in values if v['queue_ms']!=None]
 full=[v['event_to_ack_ms']for v in values if v['event_to_ack_ms']!=None]
 control.append(dict(input=keyname,presses=len(values),p95_local_peak_ms=q(peaks),max_local_peak_ms=max(peaks,default=None),activity_gt100=sum(v['gt100']>0 for v in values),acks=len(receipts),p95_ack_ms=q(receipts),max_ack_ms=max(receipts,default=None),p95_queue_ms=q(queue),max_queue_ms=max(queue,default=None),p95_event_ack_ms=q(full),max_event_ack_ms=max(full,default=None)))
for label,rows in [('rounds',runs),('groups',sums),('releases',releases),('treatment',marked),('alerts',alarms),('tasks',tasks),('controls',control),('windows',windows),('matches',matches),('segments',segments)]:table(label,rows)
if (source/'result.json').exists():
 result=jsonread(source/'result.json')
 assert result['rounds']==len(runs)
 assert len(matches)==sum(e['type']=='input'for e in extras)
 assert all(v['focused']and v['visible']=='visible' for v in matches)
 assert all(r['swapped_visible']==r['swap']for r in runs)
 assert all(abs(i['delta_ms'])<6 for i in matches)
 assert all(any(abs(v['start']-d['start'])<1 for d in data)for v in extras if v['type']=='input')
 assert abs(last-result['active_ms'])<=.51
 assert len(runs)==sum(v['cleanup']for v in runs)==sum(v['visible_and_focused']for v in runs)
 assert not result['errors'] and last>=result['goal_ms']
print('observer',len(matches),max([r['delta_ms'] for r in matches]or[0]))
print('runs',len(runs),'active',r(last/1000),'max clock delta',max(map(abs,clock_delta)))
for i in sums:
 if i['group']in ('all','block1','block2','block3','first','third'):
  print(i['group'],i['rounds'],i['pooled_hz'],i['min_hz'],i['p95_ms'],i['highest_p95_ms'],i['peak_ms'],i['over100'],i['Q'],i['consumed'],i['release'],i['heap_exit_median_MiB'])
print('alerts',len(alarms),[a for a in alarms if a['gap_ms']>100][:4])
print('Q peak',max((t['peak_to_end_ms']for t in marked if t['peak_to_end_ms']!=None),default=None),'swap',sum(r['swap']for r in runs),'left',sum(r['seen_left']for r in runs))
print('task overlaps',len(tasks),collections.Counter(t['boundary']for t in tasks),max((t['overlap_ms']for t in tasks),default=None))
print('thermal checks',len(therm),sum('No thermal warning'in x['therm']for x in therm),'lock',all(t['lock']for t in therm))
