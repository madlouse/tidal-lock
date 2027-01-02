"""Audit fixed input responses and ordinary-session warm repeats. Each JSON slice stays intact."""
import math,csv,json,statistics,sys
from pathlib import Path
from collections import defaultdict,Counter
def read(path):return json.loads(path.read_text())
def save(name,rows):
 if not rows:return
 with (Path('proof')/name).with_suffix('.csv').open('w',encoding='utf-8-sig')as f:
  w=csv.DictWriter(f,fieldnames=list(rows[0]));w.writeheader();w.writerows(rows)
def rnd(x):return round(x,3)if x!=None else None
def p95(xs):return sorted(xs)[math.ceil(len(xs)*.95)-1]
def peak(g,t,d):return max(v for at,v in g if at>=t and at-v<=t+d)
def stage():
 expected=read(Path('proof/builds.json'))['published']['index.html'][1]
 rows=[];windows=[];delays=[];over=[];evidence=[];group=defaultdict(list)
 for path in sorted(Path('measure/rig/prod').glob('fixCold?/phases.json')):
  folder=path.parent;name=folder.name
  s=[r for r in read(path)['sessions']if r['events']]
  assert len(s)==9
  for j,run in enumerate(s):
   k=j+1
   index=next(folder.glob('*-'+str(j)+'.json'));obj=read(index)
   assert obj['base']==expected and not any(obj.get(key)for key in ['resized','interrupted','resumed'])
   keys=run['events'];frames=run['frames'];gaps=obj['gaps']
   for i,ip in enumerate(obj['inputs']):
    at=ip['at'];action=ip['kind'];ack=ip['receipt'];draw=ip.get('drawn')
    assert ack>0
    d=draw if draw is not None else ack
    cut=peak(gaps,at,d)
    row=dict(profile=name,trial=k,source=index.name,action=action,held=ip['held'],at_ms=at,hud_ms=ip.get('hud'),ack_ms=ack,draw_ms=draw,max_gap_ms=cut)
    if action=='fire':
     assert 0<=ip['hud']<=ack<=draw
     row['shot']=sum(ent['kind']=='fire' for ent in obj['inputs'][:i+1])
     rows.append(row)
    if d>100:delays.append(row)
    if cut>100:over.append(row)
   for i,title in [(1,'AR aim'),(3,'AR to SMG'),(5,'first to third'),(6,'swap shoulder'),(8,'SMG to SR'),(9,'SR from third'),(11,'third to first'),(12,'SR from first')]:
    event=keys[i][0];before=next(f for f in reversed(frames) if f[0]<event)
    arc=[f for f in frames if event<=f[0]<event+510]
    def first(fn):return next((rnd(f[0]-event)for f in arc if fn(f)),None)
    changed=lambda n:first(lambda f:f[n]!=before[n])
    marker=changed(8)if i in (3,8)else changed(10)if i in(1,9,12)else first(lambda v:v[3]>=.99)if i==6 else changed(1)
    assert marker is not None,(name,k,i,title)
    segment=[(f[0],f[0]-a[0])for a,f in zip([before]+arc,arc)if f[0]<=event+marker+.05]
    row=dict(profile=name,trial=k,preset=obj['requested'],action=title,from_camera=before[1],to_camera=arc[-1][1],side_ms=changed(2),offhand_ms=changed(3),fov_ms=changed(4),glass_ms=changed(5),offset_ms=changed(7),camera_label_ms=changed(1),state_ms=marker,intervals=len(segment),peak_during_ms=rnd(max(v for t,v in segment)))
    windows.append(row);group[title].append(row)
 print('profiles',len(rows)//54,'fire',len(rows),'slow actions',Counter(d['action']for d in delays),'with 100ms gap',len(over))
 for title,rs in group.items():
  record=dict(action=title,n=len(rs))
  for key in ('side_ms','offhand_ms','fov_ms','glass_ms','offset_ms','camera_label_ms','state_ms','intervals','peak_during_ms'):
   xs=[r[key]for r in rs if r[key]!=None]
   record[key+'_p95']=p95(xs)if xs else None
   record[key+'_max']=max(xs,default=None)
  evidence.append(record)
  print(title,record['state_ms_p95'],record['state_ms_max'],record['peak_during_ms_max'])
 print('slowest GPU',max(rows,key=lambda r:r['draw_ms']))
 if '--partial'in sys.argv:return
 assert len(rows)==162 and len(windows)==216
 save('rig/motion',windows);save('rig/motion-summary',evidence);save('rig/receipts',rows);save('rig/slow-actions',delays)
def hot(batch):
 source=Path('measure/raid/prod')/batch
 obs=read(source/'afterplay-health.json')
 assert not obs
 rows=[];events=[];alarms=[]
 for path in sorted(source.glob('afterplay-*.json')):
  if path.stem.endswith('health'):continue
  obj=read(path);g=obj['gaps'];items=obj['inputs']
  assert obj['complete']and obj['requested']=='auto'and obj['base']==read(Path('proof/builds.json'))['published']['index.html'][1]
  fires=[r for r in items if r['kind']=='fire'];assert len(fires)==6
  gaps=[d for t,d in g]
  stats=dict(batch=batch,source=path.name,entry_ms=obj['entryMs'],ms=obj['activeMs'],hz=rnd(1000*len(gaps)/obj['activeMs']),p95=p95(gaps),peak=max(gaps),gt25=sum(d>25 for d in gaps),gt100=sum(d>100 for d in gaps),first_ack_ms=fires[0]['receipt'],first_draw_ms=fires[0]['drawn'],peak_ack_ms=max(e['receipt']for e in fires),peak_draw_ms=max(e['drawn']for e in fires))
  print(stats);rows.append(stats)
  for t,d in g:
   if d>25:alarms.append(dict(batch=batch,source=path.name,at=t,gap_ms=d))
  for ip in items:
   at=ip['at'];wait=ip.get('drawn')or ip['receipt']
   events.append(dict(source=path.name,action=ip['kind'],held=ip['held'],at_ms=at,hud_ms=ip.get('hud'),ack_ms=ip['receipt'],draw_ms=ip.get('drawn'),max_gap_ms=peak(g,at,wait)))
 assert len(rows)==3
 save('field/warm',rows);save('field/warm-input',events);save('field/warm-alerts',alarms)
if len(sys.argv)==1 or '--partial'in sys.argv:stage()
else:hot(sys.argv[1])
