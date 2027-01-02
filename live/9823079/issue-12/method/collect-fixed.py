"""Validate unfiltered fixed scenes, including every input during an intentional animation."""
from pathlib import Path
import sys,json,csv,math,statistics,collections,shutil,datetime
p=Path('proof')
def js(f):return json.loads(f.read_bytes())
def tab(f):return list(csv.DictReader(f.open(encoding='utf-8-sig')))
def save(f,rows):
 if not rows:return
 with f.open('w',encoding='utf-8-sig',newline='')as h:
  w=csv.DictWriter(h,fieldnames=list(rows[0]));w.writeheader();w.writerows(rows)
def keep(a,b):
 b.parent.mkdir(parents=True,exist_ok=True)
 if b.exists():assert a.read_bytes()==b.read_bytes()
 else:shutil.copyfile(a,b)
def p95(a):return sorted(a)[math.ceil(len(a)*.95)-1]
man=js(p/'builds.json')['published']
def accepted(f):
 assert f['base']==man['index.html'][1] and f['resolution']==[1920,1080] and f['auto'] and f['complete'] and f['range'] and not any(f.get(k) for k in ['software','compat','interrupted','resized','resumed'])
 assert len([x for x in f['inputs']if x['kind']=='fire'])==6
 assert f['activeMs']==f['gaps'][-1][0]
def source(tag,name):
 d=Path('measure',tag,'prod',name)
 for f in sorted(d.iterdir()):
  if f.suffix in ['.jpg','.json']:keep(f,p/tag/'source'/name/f.name)
 return d
if 'rig' in sys.argv:
 to=p/'rig'
 assets=[];receipts=[];miss=[];gaps=[];first=[];summary=[];counts=collections.Counter()
 for letter in 'ABC':
  name='fixCold'+letter
  d=source('rig',name)
  status=js(d/'status.json')
  assert len(status)==10 and all(s['lock'] or s['headless'] for s in status)
  assert 'Metal Renderer: Apple M4' in js(d/'gpu.json')['renderer'] and all(s['headless']==js(d/'gpu.json')['headless'] for s in status)
  ss=js(d/'phases.json')
  assert ss['visibility']==[]
  assert len([x for x in ss['sessions'] if x['events']])==9
  for line in(d/'log.txt').read_text().splitlines():
   if ' asset ' not in line:continue
   utc,event,url,code,edge,sha=line.split()
   k=url.removeprefix('https://tidal-lock.vercel.app/')or'index.html'
   assert code=='200'and sha==man[k][1]
   assets.append(dict(profile=name,utc=utc,asset=k,status=code,sha256=sha))
  assert {x['asset']for x in assets if x['profile']==name}>={'index.html','check.html'}
  for n,quality in enumerate(['auto']*3+['high']*3+['low']*3):
   f=d/(quality+'-'+str(n)+'.json')
   a=js(f);accepted(a)
   assert a['requested']==quality
   core=dict(profile=name,round=n+1,quality=quality,sample=f.name)
   for end,delta in a['gaps']:
    gaps.append(delta)
    if delta>25:
     prev=[e for e in a['inputs']if e['at']<=end]
     miss.append(dict(**core,ms=delta,start_ms=round(end-delta,1),end_ms=end,nearest_action=prev[-1]['kind']if prev else '',over100=delta>100))
   shot=0
   for i,e in enumerate(a['inputs']):
    start=e['at'];ack=e['receipt'];gpu=e.get('drawn');end=start+max(ack,gpu or 0)
    frame=[dt for t,dt in a['gaps']if t>=start and t-dt<=end]
    assert frame
    if e['kind']=='fire':
     shot+=1
     assert 0<=e['hud']<=ack<=gpu
    row=dict(**core,index=i+1,action=e['kind'],gun=e['held'],shot=shot if e['kind']=='fire'else '',at_ms=start,hud_ms=e.get('hud'),receipt_ms=ack,draw_ms=gpu,intervals=len(frame),longest_ms=max(frame),over100_gap=max(frame)>100,over100_response=max(ack,gpu or 0)>100)
    receipts.append(row)
    if row['shot']==1:first.append(row)
    if row['over100_response']:counts[row['action']]+=1
   assert shot==6
   summary.append(dict(**core,entry_ms=a['entryMs'],active_ms=a['activeMs'],gaps=len(a['gaps']),hz=round(1000*len(a['gaps'])/a['activeMs'],3),p95=p95([d for t,d in a['gaps']]),worst=max(d for t,d in a['gaps'])))
 save(to/'assets.csv',assets);save(to/'all-actions.csv',receipts);save(to/'first.csv',first);save(to/'slow-intervals.csv',miss)
 profile=tab(to/'groups.csv')[0]
 fire=[x for x in receipts if x['action']=='fire']
 assert len(first)==27 and len(fire)==162 and len(receipts)==351
 hz=len(gaps)*1000/sum(c['active_ms']for c in summary)
 assert int(profile['runs'])==27 and float(profile['hz'])==round(hz,3)and p95(gaps)==float(profile['p95_ms'])and max(gaps)==float(profile['peak_ms'])
 assert max(x['draw_ms']for x in fire)==float(profile['draw_max_ms'])
 print(len(gaps),'intervals',round(hz,3),'Hz','p95',p95(gaps),'max',max(gaps),'slow',len(miss),'over100 response',counts,'over100 gap',sum(x['over100_gap']for x in receipts))
 print('shot:',len(fire),'first',max(x['receipt_ms']for x in first),max(x['draw_ms']for x in first),'all',max(x['receipt_ms']for x in fire),max(x['draw_ms']for x in fire))
if 'mouse' in sys.argv:
 to=p/'mouse'
 for letter in 'ABC':
  name='live'+letter
  d=source('mouse',name)
  a=js(d/'final.json')
  assert not a['errors']and 'Apple M4'in a['renderer']and a['tag']==name and all(s['lock'] or s['headless'] for s in js(d/'status.json'))
  for k,sha in a['seen']:assert sha==man[k][1]
  assert (d/'shoulder.jpg').exists()
  assert len(list(d.glob('shot-*.json')))==4
 rows=tab(to/'ordinary.csv')
 assert len(rows)==12
 print('mouse',max(float(x['ack_ms'])for x in rows),max(float(x['longest_ms'])for x in rows))
