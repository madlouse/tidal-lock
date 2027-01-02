"""Derive an independent summary from check.html exports and aligned public camera states."""
import math,json,sys,csv,statistics,collections
from pathlib import Path
base=Path(sys.argv[1]);dest=Path(sys.argv[2])
dest.mkdir(parents=True,exist_ok=True)
def load(p):return json.loads(p.read_text())
def r(x):return round(x,3)
def q(a):return sorted(a)[math.ceil(.95*len(a))-1]
def write(name,data):
 if data:
  with (dest/(name+'.csv')).open('w',encoding='utf-8-sig')as f:
   w=csv.DictWriter(f,fieldnames=list(data[0]),lineterminator='\n');w.writeheader();w.writerows(data)
audits=[];profiles=[];events=[];curves=[];notices=[];transitions=[];peaks=[];late=[]
pools=collections.defaultdict(list)
for d in sorted(base.glob('fixCold?')):
 if not (d/'entry.json').is_file():continue
 entry=load(d/'entry.json')
 gpu=load(d/'gpu.json')
 status=load(d/'status.json')
 assert all(e['lock'] or e.get('headless')for e in status)
 assert entry['dataset']['visible'] and entry['dataset']['focus']
 assert 'Metal Renderer: Apple M4'in gpu['renderer']
 phases=load(d/'phases.json')if (d/'phases.json').is_file()else{}
 rosters=[x for x in phases.get('sessions',[])if x['events']]
 if phases:assert len(rosters)==9 and not phases['visibility']
 profiles.append(dict(profile=d.name,version=gpu['version'],initial_ms=entry['ms'],locks=sum(bool(e['lock']) for e in status),snapshots=len(status),headless=gpu.get('headless',False),initialFocus=entry['dataset']['focus'],initialVisible=entry['dataset']['visible'],cameraSamples=len(rosters),changes=len(phases.get('visibility',[])) if phases else 'pending'))
 for i,quality in enumerate(['auto']*3+['high']*3+['low']*3):
  path=d/(quality+'-'+str(i)+'.json')
  if not path.exists():break
  f=load(path)
  assert f['auto'] and f['range'] and f['complete'] and not f['software'] and not f['compat']
  assert f['requested']==quality and f['dpr']==1 and f['resolution']==[1920,1080] and f['thread']=='page'
  ms=f['activeMs'];gaps=[v for _,v in f['gaps']]
  assert ms==f['gaps'][-1][0]
  hv=1000*len(gaps)/ms
  pressed=[e for e in f['inputs']if e['kind']=='fire']
  assert len(pressed)==6 and all(v.get('receipt')is not None and v.get('drawn')is not None for v in pressed)
  top=max(gaps)
  audits.append(dict(profile=d.name,trial=i+1,file=path.name,preset=quality,applied=f['quality'],buffer='x'.join(map(str,f['buffer'])),entry_ms=f['entryMs'],active_ms=ms,intervals=len(gaps),hz=r(hv),p95_ms=q(gaps),max_ms=top,gt25=sum(x>25 for x in gaps),gt50=sum(x>50 for x in gaps),gt100=sum(x>100 for x in gaps),first_ack_ms=pressed[0]['receipt'],first_drawn_ms=pressed[0]['drawn'],ack_peak_ms=max(x['receipt'] for x in pressed),drawn_peak_ms=max(x['drawn']for x in pressed)))
  for kind in ['all',d.name,quality]:
   pools[kind].append((ms,gaps,pressed))
  for v in f['inputs']:
   row=dict(profile=d.name,trial=i+1,file=path.name,action=v['kind'],held=v['held'],at=v['at'],hud_ms=v.get('hud'),ack_ms=v.get('receipt'),drawn_ms=v.get('drawn'))
   events.append(row)
   if (v.get('receipt')or 0)>100 or (v.get('drawn')or 0)>100:late.append(row)
  intervals=[]
  for stop,v in f['gaps']:
   if v<=25:continue
   start=r(stop-v)
   before=next((e for e in reversed(f['inputs'])if e['at']<=start),None)
   after=next((e for e in f['inputs']if e['at']>stop),None)
   row=dict(profile=d.name,trial=i+1,file=path.name,start=start,stop=stop,gap_ms=v,prev=before['kind']if before else'',since_ms=r(start-before['at'])if before else None,following=after['kind']if after else'',ahead_ms=r(after['at']-stop) if after else None)
   notices.append(row)
   intervals.append(row)
  if not rosters:continue
  s=rosters[i]
  keys=s['events']
  assert [k[1]for k in keys]==['Space','ADS','Space','Digit2','Space','KeyV','KeyX','Space','Digit3','ADS','Space','KeyV','ADS','Space']
  frames=s['frames']
  offset=statistics.median(k[0]-v['at'] for k,v in zip([keys[j]for j in [0,1,2,3,4,7,8,9,10,12,13]],(v for v in f['inputs']if v['kind']!='turn')))
  calibration=max(abs(e[0]-a['at']-offset) for e,a in zip([keys[j]for j in [0,1,2,3,4,7,8,9,10,12,13]],(v for v in f['inputs']if v['kind']!='turn')))
  beforeAt=[(a[0],b[0],r(b[0]-a[0]))for a,b in zip(frames,frames[1:])]
  t0=keys[6][0]; moved=next(a[0]for a in frames if a[0]>=t0 and a[2]==-1);done=next(a[0]for a in frames if a[0]>=t0 and a[3]>=.99)
  within=[v for t,k,v in beforeAt if k>=t0 and t<done]
  transitions.append(dict(profile=d.name,trial=i+1,file=path.name,requested=s['requested'],firstSide_ms=r(moved-t0),complete99_ms=r(done-t0),peakSwap_ms=max(within),raw_peak_ms=max(item[2]for item in beforeAt),raw_count=len(frames),skew_ms=r(calibration),offset_ms=r(offset)))
  for y,z in enumerate(phases['loaf']):
   if frames[0][0]<=z[0]<=frames[-1][0]:curves.append(dict(profile=d.name,trial=i+1,file=path.name,start_ms=r(z[0]-offset),duration_ms=z[1],blocking_ms=z[2],id=y))
  for row in intervals:
   if row['gap_ms']<=50:continue
   a=row['start']+offset;b=row['stop']+offset
   linked=[f'{e[0]-offset:.1f}/{e[1]}'for e in phases['loaf']if e[0]+e[1]>a and e[0]<b]
   matched=[x for t,j,x in beforeAt if j>a and t<b]
   peaks.append(dict(**row,skew_ms=r(calibration),independent_max_ms=max(matched,default=None),long_frames=' | '.join(linked)))
groups=[]
for name,items in pools.items():
 ms=sum(x[0]for x in items);gaps=[v for x in items for v in x[1]];shots=[v for x in items for v in x[2]]
 ac=[v['receipt']for v in shots];draw=[v['drawn']for v in shots]
 groups.append(dict(group=name,runs=len(items),seconds=r(ms/1000),hz=r(1000*len(gaps)/ms),p95_ms=q(gaps),peak_ms=max(gaps),over100=sum(x>100 for x in gaps),shots=len(ac),ack_p95_ms=q(ac),ack_max_ms=max(ac),draw_p95_ms=q(draw),draw_max_ms=max(draw)))
for key,vals in [('rounds',audits),('entries',profiles),('groups',groups),('input',events),('gt100',late),('alerts',notices),('camera',transitions),('long-frames',curves),('correlated',peaks)]:write(key,vals)
print('rounds',len(audits),'active camera',len(transitions),'slower than 100 ms',collections.Counter(v['action']for v in late))
for x in groups:print(*x.values())
for x in peaks:print('over50',*x.values())
if transitions:
 for key in ['firstSide_ms','complete99_ms','peakSwap_ms','skew_ms']:
  values=[x[key]for x in transitions]
  print(key,min(values),max(values))
