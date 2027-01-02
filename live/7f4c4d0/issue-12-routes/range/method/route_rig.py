"""Recalculate the desktop localhost control, including the nine supplementary warm rounds."""
from pathlib import Path
import sys, gzip,json, csv,math,statistics,hashlib,shutil
from collections import Counter,defaultdict
def js(f):return json.loads(f.read_bytes())
def p95(v):return sorted(v)[math.ceil(.95*len(v))-1]
def read(root,write=False,tags='ABC'):
 base=Path(root)
 target=base/'range'
 tab=defaultdict(list)
 manifest=js(base/'manifest.json')
 assert len(manifest)==62 and manifest==js(target/'preview.json')
 allgaps=defaultdict(list);allshots=defaultdict(list)
 profiles=[]
 def collect(name,entry):
  rows=tab[name]
  if rows:assert tuple(rows[0])==tuple(entry)
  rows.append(entry)
 for tag in tags:
  source=json.loads(gzip.decompress((target/(tag+'.json.gz')).read_bytes()))
  gpu=source['gpu'];status=source['status'];logs=source['log'];entry=source['entry']
  assert gpu['headless'] and 'Apple M4'in gpu['renderer']and 'Metal'in gpu['renderer'] and gpu['version']=='159.0.8154.113'
  assert gpu['status']['webgl']=='enabled'and len(status)==13 and all(t['headless']for t in status)
  assert entry['dataset']['software']=='false'and entry['dataset']['focus']and entry['dataset']['visible']
  assert entry['dataset']['held']=='ar'and entry['dataset']['thread']=='page'
  assert ' ERROR 'not in logs and ' CRASH'not in logs
  matching=set()
  for ln in logs.splitlines():
   if ' asset 'in ln:
    url,code,sha=ln.split(' asset ')[1].split()
    assert code=='200'and url.startswith('http://127.0.0.1:46153/')
    rel=url.split('46153/')[1]or'index.html'
    assert sha==manifest[rel][1],rel
    matching.add(rel)
  assert {'index.html','check.html'}<=matching and any(f.startswith('assets/game-')for f in matching)
  phases=source['phases'];frames=[s for s in phases['sessions']if s['events']]
  assert not phases['visibility'] and len(frames)==12
  profiles.append(tag)
  collect('entry',dict(profile=tag,utc=status[0]['at'],lobby_entry_ms=entry['ms'],host_checks=len(status),lock_checks=sum(q['lock']for q in status),focus_loss=len(phases['visibility']),files_checked=len(matching),renderer=gpu['renderer'],browser=gpu['version']))
  for i,preset in enumerate(['auto']*3+['high']*3+['low']*3+['auto','high','low']):
   phase='fixed'if i<9 else'warm'
   row=dict(phase=phase,profile=tag,seq=i+1,preset=preset)
   f=source[preset+'-'+str(i)]
   assert f['base']==manifest['index.html'][1] and f['auto']and f['range']and f['complete']and not f['compat']and not f['software']
   assert f['thread']=='page'and f['requested']==preset and f['resolution']==[1920,1080]and f['dpr']==1
   assert f['buffer']==dict(auto=[1600,900],high=[1920,1080],low=[640,360])[preset]
   times=f['gaps'];ms=f['activeMs'];values=[n for t,n in times]
   assert abs(times[-1][0]-ms)<.01 and all(n>0 for n in values)
   assert all(abs(d-(t-prev))<.16 for (prev,y),(t,d)in zip(times,times[1:]))
   hz=1000*len(values)/ms
   hits=[v for v in f['inputs']if v['kind']=='fire']
   assert len(hits)==6 and all(v.get('receipt')is not None and v.get('drawn')is not None for v in hits)
   assert Counter(e['kind']for e in f['inputs']if e['kind']!='turn')==Counter(fire=6,aim=3,swap=2)
   for group in ['all',preset]:
    allgaps[phase,group]+=values;allshots[phase,group]+=hits
   keys=frames[i]['events'];Motion=frames[i]['frames']
   assert [k[1] for k in keys]==['Space','ADS','Space','Digit2','Space','KeyV','KeyX','Space','Digit3','ADS','Space','KeyV','ADS','Space']
   origin=keys[6][0]
   move=next(x[0]for x in Motion if x[0]>=origin and x[2]==-1)
   near=next(x[0]for x in Motion if x[0]>=origin and x[3]>=.99)
   peak=max(b[0]-a[0]for a,b in zip(Motion,Motion[1:])if b[0]>=origin and a[0]<near)
   collect('rounds',{**row,'buffer':'x'.join(map(str,f['buffer'])),'entry_ms':f['entryMs'],'duration':ms,'intervals':len(values),'ticks':f['ticks'],'hz':round(hz,5),'p95_ms':p95(values),'peak_ms':max(values),'over25':sum(v>25 for v in values),'over100':sum(v>100 for v in values),'met':int(hz>=60 and p95(values)<=25),'first_ack':hits[0]['receipt'],'first_drawn':hits[0]['drawn'],'max_ack':max(a['receipt']for a in hits),'max_drawn':max(a['drawn']for a in hits),'shoulder_start_ms':round(move-origin,2),'shoulder_99_ms':round(near-origin,2),'shoulder_peak_ms':round(peak,2)})
   for index,event in enumerate(f['inputs']):
    t=event['at'];delay=event.get('receipt');draw=event.get('drawn')
    stop=t+max(delay or 0,draw or 0)
    overlap=[n for end,n in times if end>=t and end-n<=stop]
    data={**row,'input':index+1,'at':t,'type':event['kind'],'gear':event['held'],'hud':event.get('hud',''),'receipt':delay if delay!=None else'','draw':draw if draw!=None else'','scene_peak':max(overlap,default='')}
    collect('actions',data)
    if (delay or 0)>100 or (draw or 0)>100:collect('actions-over100',data)
   for end,n in times:
    if n<=25:continue
    collect('over25',{**row,'start_ms':round(end-n,2),'end_ms':end,'duration_ms':n,'preceding':next((e['kind']for e in reversed(f['inputs'])if e['at']<=end-n),''),'next':next((e['kind']for e in f['inputs']if e['at']>=end),'')})
 assert len(tab['rounds'])==12*len(tags)
 for phase in ['fixed','warm']:
  for preset in ['all','auto','high','low']:
   r=[v for v in tab['rounds']if v['phase']==phase and (v['preset']==preset or preset=='all')]
   shots=allshots[phase,preset];gaps=allgaps[phase,preset];total=round(sum(v['duration']for v in r),1)
   collect('groups',dict(phase=phase,preset=preset,count=len(r),passed=sum(v['met']for v in r),active_ms=total,intervals=len(gaps),hz=round(1000*len(gaps)/total,5),p95_ms=p95(gaps),peak_ms=max(gaps),over100=sum(n>100 for n in gaps),shots=len(shots),max_ack=max(v['receipt']for v in shots),max_drawn=max(v['drawn']for v in shots),max_first_ack=max(v['first_ack']for v in r),max_first_drawn=max(v['first_drawn']for v in r),max_shoulder_start=max(v['shoulder_start_ms']for v in r)))
 for name,rows in tab.items():
  file=target/(name+'.csv')
  if write:
   with file.open('x',encoding='utf-8-sig',newline='')as out:
    writer=csv.DictWriter(out,fieldnames=list(rows[0]),lineterminator='\n')
    writer.writeheader();writer.writerows(rows)
  with file.open(encoding='utf-8-sig')as f:assert list(csv.DictReader(f))==[{k:str(v)for k,v in r.items()}for r in rows]
 return tab
def pack(root,tags='ABC'):
 target=Path(root)/'range'
 assert not target.exists()
 method=target/'method'
 method.mkdir(parents=True)
 src=Path('extra12/local')
 for f in ['preview.json','runs.txt']:shutil.copyfile(src/f,target/f)
 for f in ['run.mjs','common-relay.mjs']:shutil.copyfile(src/f,method/f)
 for f in ['route-local.zsh','route_rig.py']:shutil.copyfile('lab/'+f,method/f)
 for tag in tags:
  folder=src/'candidate'/('fixCold'+tag)
  files={}
  for f in sorted(folder.glob('*.json')):files[f.stem]=js(f)
  files['log']=(folder/'log.txt').read_text()
  with (target/(tag+'.json.gz')).open('xb')as dest:dest.write(gzip.compress(json.dumps(files,separators=(',',':'),ensure_ascii=False,allow_nan=False).encode(),mtime=0,compresslevel=6))
  for first in (0,11):
   shutil.copyfile(folder/('result'+str(first)+'.jpg'),target/(tag+'-'+('start'if first==0 else'end')+'.jpg'))
 table=read(root,True,tags)
 for r in table['groups']:
  if r['preset']=='all':print(r)
 print('Actions over 100',Counter(r['type']for r in table['actions-over100']),'peak',max(v['scene_peak']for v in table['actions-over100'] if v['scene_peak']!=''))
 print('Misses',[(v['profile'],v['seq'],v['hz'],v['peak_ms'])for v in table['rounds']if not v['met']])
if __name__=='__main__':pack(Path('packets/route-12'))
