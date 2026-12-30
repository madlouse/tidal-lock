import json,csv,sys,math,collections,statistics
from pathlib import Path
src=Path(sys.argv[1]);dest=Path(sys.argv[2])
dest.mkdir(parents=True,exist_ok=True)
def read(f):return json.loads(f.read_text())
def write(label,data):
 if not data:return
 with (dest/(label+'.csv')).open('w',encoding='utf-8-sig')as h:
  w=csv.DictWriter(h,fieldnames=list(data[0]))
  w.writeheader();w.writerows(data)
def q(t):return sorted(t)[math.ceil(.95*len(t))-1]
def gaps(t):return [(b,round(b-a,3))for a,b in zip(t,t[1:])]
def intersect(s,t,series):return [span for k,span,*extra in series if k-span<t and k>s]
delayedActions=[];long=[];window=[];runs=[];threads=[];merged=collections.defaultdict(list)
expected={'base':'a9078df8caa7b0a3a72f17283235947cf13b79bd53ec8b697374ce26663fcc90','fix':'db458c6d42739e4dd096a6fa96f8904561573a6aa94b3a57b43a8f3b6c73b2f3'}
for folder in sorted(path for path in src.iterdir()if path.is_dir()):
 tag=folder.name
 group=tag[:-1]
 entry=read(folder/'entry.json')
 assert 'Apple M4'in entry['renderer']and entry['expected']==expected[group]
 if (folder/'errors.json').exists():
  assert read(folder/'errors.json')==[]
  assert all(s['lock']for s in read(folder/'status.json'))
 for i in range(1,4):
  if not (folder/f'times-{i}.json').is_file():continue
  f=read(folder/f'auto-{i}.json')
  tr=read(folder/f'times-{i}.json')
  y=read(folder/f'details-{i}.json')
  assert f['requested']=='auto'and f['base']==expected[group]
  assert not tr['loss'] and tr['skew']<4 and y['span']<5 and y['worker']
  assert y['status']==[True,'visible'] and all(y['end']) and not y['series']['focus']
  ack=[v['receipt']for v in f['inputs']if v['kind']=='fire']
  draw=[v['drawn']for v in f['inputs']if v['kind']=='fire']
  cs={'scene':f['gaps'],**{k:gaps(t)for k,t in tr['clockTimes'].items()}}
  assert len(ack)==len(draw)==6
  for action in f['inputs']:
   kind=action['kind'];at=action['at']
   until=max((action.get(k)or 0) for k in ['hud','receipt','drawn'])
   if until<=100:continue
   important=intersect(at,at+until,cs['scene'])
   delayedActions.append(dict(browser=tag,trial=i,action=kind,weapon=action.get('held'),start_ms=at,hud_ms=action.get('hud'),ack_ms=action.get('receipt'),draw_ms=action.get('drawn'),peak_scene_ms=max(important,default=None)))
  interval=[v for t,v in cs['scene']]
  runs.append(dict(group=group,browser=tag,trial=i,at=y['begin'],hz=round(len(interval)*1000/f['activeMs'],2),p95_ms=q(interval),peak_ms=max(interval),over100=sum(v>100 for v in interval),focus=y['status'][0],ack_ms=max(ack),draw_ms=max(draw),skew_ms=y['span'],arrow_ms=next(a['t']for a in y['actions']if a['key']=='ArrowRight')))
  for key,points in cs.items():
   vals=[d for _,d in points]
   if key!='scene':
    assert tr['span'][key]['threads']==1 and tr['span'][key]['count']==len(vals)
   merged[group,key,'all'].extend(vals)
   win=intersect(3750,4100,points)
   merged[group,key,'3750-4100'].extend(win)
   if i==3:merged[group,key,'third run 3750-4100'].extend(win)
   window.append(dict(group=group,browser=tag,trial=i,channel=key,n=len(vals),p95_ms=q(vals),peak_ms=max(vals),window_n=len(win),window_ms=max(win)))
   for t,v in points:
    if v<=25:continue
    s=round(t-v,3)
    signals={k:max(intersect(s,t,x),default=None)for k,x in cs.items()}
    timers={k:max(intersect(s,t,x),default=None)for k,x in y['series'].items()if k!='focus'}
    long.append(dict(browser=tag,trial=i,channel=key,start=s,stop=t,ms=v,**signals,**timers))
    for z in tr['record']:
     if z[0]<t and z[0]+z[1]>s and z[1]>=5:
      threads.append(dict(browser=tag,trial=i,channel=key,stop=t,begin=z[0],wall=z[1],cpu=z[2],thread=z[3],event=z[4]))
summary=[]
for (group,key,region),vals in merged.items():
 summary.append(dict(group=group,channel=key,region=region,count=len(vals),p95_ms=q(vals),peak_ms=max(vals),gt25=sum(v>25 for v in vals),gt100=sum(v>100 for v in vals)))
for fn,data in [('over100',delayedActions),('runs',runs),('windows',window),('alerts',long),('related',threads),('groups',summary)]:write(fn,data)
print('runs',len(runs),'incidents',len(long),'over100',sum(t['ms']>100 for t in long))
for v in summary:
 if v['channel']=='scene' or v['channel']=='gpuSwap' and v['region']=='all':print(*v.values())
for v in long:
 if v['ms']>70: print('review',v)
