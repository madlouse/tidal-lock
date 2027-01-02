"""Recalculate main-thread LoAFs separately from in-game intervals, including preparation screens."""
from pathlib import Path
import csv,json,statistics,collections,sys,gzip
root=Path(__file__).resolve().parent
def get(path):return json.loads((root/path).read_bytes())
def data(path):return list(csv.DictReader((root/path).open(encoding='utf-8-sig')))
def raw():
 d=root/'field/raw'
 path=d/'rounds.jsonl.gz'
 if path.exists():
  with gzip.open(path,'rt',encoding='utf8')as src:
   for row in src:yield json.loads(row)
 else:
  for p in sorted(d.glob('round-*.json')):yield get(p)
def windows():
 intervals=[];results=[];detail=[]
 def record(kind,group,num,start,ms,blocking,windows,src):
  if ms<=100:return
  # The comparator is a callback timeline, not an extrapolated frame count.
  position='before';closest=None;offset=None
  for i,lo,hi in windows:
   if start<lo:
    position='preparation-or-menu' if start+ms<lo else 'enters-sample'
    closest=i;offset=start-lo
    break
   if start<=hi:
    closest=i;offset=start-lo
    position='before-end'if start+ms<=hi else'crosses-end'
    break
  else:position='after'
  results.append(dict(method=kind,profile=group,id=num,start_ms=round(start,2),duration_ms=round(ms,2),blocking_ms=round(blocking,2),sample=closest or '',offset_ms=round(offset,2)if offset is not None else'',relation=position,source=src))
 for ch in 'ABC':
  group='fixCold'+ch
  d=get('rig/source/'+group+'/phases.json')
  sheet=[s for s in d['sessions']if s['events']]
  rows=[s for s in data('rig/camera.csv')if s['profile']==group]
  assert len(rows)==len(sheet)==9
  classic=[]
  for j,(session,row)in enumerate(zip(sheet,rows),1):
   trial=get('rig/source/'+group+'/'+row['file'])
   offset=float(row['offset_ms']);active=trial['activeMs']
   keys=session['events']
   delta=[k[0]-v['at']for k,v in zip([keys[j]for j in [0,1,2,3,4,7,8,9,10,12,13]],(v for v in trial['inputs']if v['kind']!='turn'))]
   assert abs(statistics.median(delta)-offset)<.11
   classic.append((j,offset,offset+active))
   for x in trial['inputs']:
    if x['kind']!='fire':continue
    if max(x['drawn'],x['receipt'])<50:continue
    at=x['at'];draw=at+x['drawn'];band=(at-200,draw+200)
    related=[(round(z[0]-offset,1),round(z[1],1))for z in d['loaf']if z[0]+z[1]>=band[0]+offset and z[0]<band[1]+offset]
    near=[(t,gap)for t,gap in trial['gaps']if t>=band[0] and t-gap<=band[1] and gap>25]
    detail.append(dict(group=group,trial=j,file=row['file'],preset=trial['requested'],weapon=x['held'],at_ms=at,hud_ms=x['hud'],receipt_ms=x['receipt'],drawn_ms=x['drawn'],near_gaps_ms=json.dumps(near),near_loaf_ms=json.dumps(related)))
  for n,z in enumerate(d['loaf']):
   src=','.join(sorted({s[2]for s in z[3]if s[2]}))
   record('fixed',group,n,*z[:3],classic,src)
  name='live'+ch
  final=get('mouse/source/'+name+'/final.json')
  windows=[]
  for i in range(1,5):
   s=get('mouse/source/'+name+f'/shot-{i}.json')
   windows.append((i,s['start'],s['start']+s['gaps'][-1][0]))
  for n,z in enumerate(final['diagnostics']['long']):
   record('mouse',name,n,*z[:3],windows,'')
 modes=root/'field/raw/observer.ndjson'
 if modes.is_file():
  windows=[]
  for s in raw():
   windows.append((s['meta']['number'],s['start'],s['start']+s['gaps'][-1][0]))
  assert len(windows)==get('field/raw/result.json')['rounds']
  events=[json.loads(k)for k in modes.read_text().splitlines() if k.strip()]
  cases=[v for v in events if v['type']=='long-animation-frame']
  assert len({v['origin']for v in cases})==1
  for n,z in enumerate(cases):record('field','ordinary30',n,z['start'],z['duration'],z.get('blocking',0),windows,'')
 return results,detail
def save(rootdir,write=False):
 global root
 root=Path(rootdir).resolve()
 result,shot=windows()
 out=root/'diagnostics'
 if write:out.mkdir(exist_ok=True)
 for name,fields,values in [('browser-over-100','method profile id start_ms duration_ms blocking_ms sample offset_ms relation source',result),('shots-from-50','group trial file preset weapon at_ms hud_ms receipt_ms drawn_ms near_gaps_ms near_loaf_ms',shot)]:
  if write:
   with (out/(name+'.csv')).open('w',encoding='utf-8-sig',newline='')as h:
    w=csv.DictWriter(h,fieldnames=fields.split(),lineterminator='\n');w.writeheader();w.writerows(values)
  assert [{k:str(v)for k,v in r.items()}for r in values]==data('diagnostics/'+name+'.csv')
 print('LoAF',dict(collections.Counter((x['method'],x['relation'])for x in result)),'fire >=50 ms',len(shot))
if __name__=='__main__':save(sys.argv[1],True)
