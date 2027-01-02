"""Recalculate the fixed probe's planned deadlines from its own deployed HTML.
This is separate from measured event-to-draw and mouse timing. Never adjust emitted events.
"""
from pathlib import Path
from collections import Counter
import sys,re,json,hashlib,csv
def check(root,create=False):
 def get(f):return json.loads((root/f).read_bytes())
 label='diagnostics/fixed-schedule.json'
 version=get('builds.json')['published']['check.html'][1]
 if create:
  b=Path('release/dist/check.html').read_bytes()
  assert hashlib.sha256(b).hexdigest()==version
  html=b.decode()
  start=html.index('function sequence(world)')
  block=html[start:html.index('function monitor(world,fixed)',start)]
  delay=re.findall(r"ready=current\+(\d+)",html)
  assert len(delay)==1
  offset=int(delay[0]);keys=[int(n)for n in re.findall(r"key\((\d+),'Space'",block)]
  assert len(keys)==6 and 'if(!data.gaps.length)'in html
  config=dict(file='check.html',sha256=version,delay_ms=offset,shot_ms=keys)
  (root/label).write_text(json.dumps(config,indent=2)+'\n')
 config=get(label)
 assert config['sha256']==version and config['delay_ms']==300 and config['shot_ms']==[910,2520,6480,9510,12420,16100]
 entries=[('fixed',x['profile'],int(x['trial']),'rig/source/'+x['profile']+'/'+x['file'])for x in csv.DictReader((root/'rig/camera.csv').open(encoding='utf-8-sig'))]
 if (root/'field/raw').is_dir():
  entries+=[('warm','after-mouse',j,'mouse/source/liveC/warm-'+p+'.json')for j,p in enumerate(('auto','high','low'),1)]
  entries+=[('warm','after-field',j,'field/raw/afterplay-'+str(j)+'.json')for j in (1,2,3)]
 rows=[]
 for group,profile,num,file in entries:
  d=get(file)
  origin=d['gaps'][0][0]+config['delay_ms']
  shots=[x for x in d['inputs']if x['kind']=='fire']
  assert len(shots)==6 and d['auto'] and d['complete']
  for i,(x,t) in enumerate(zip(shots,config['shot_ms']),1):
   deadline=round(origin+t,1)
   lag=round(x['at']-deadline,1)
   assert lag>=-.11
   rows.append(dict(batch=group,profile=profile,trial=num,quality=d['requested'],weapon=x['held'],shot=i,planned_ms=deadline,event_ms=x['at'],dispatch_delay_ms=lag,event_to_ack_ms=x['receipt'],event_to_draw_ms=x['drawn'],plan_to_draw_ms=round(lag+x['drawn'],1),file=file))
 path=root/'diagnostics/shot-deadlines.csv'
 if create:
  with path.open('w',encoding='utf-8-sig',newline='')as f:
   w=csv.DictWriter(f,fieldnames=list(rows[0]),lineterminator='\n');w.writeheader();w.writerows(rows)
 assert [{k:str(v)for k,v in x.items()}for x in rows]==list(csv.DictReader(path.open(encoding='utf-8-sig')))
 return rows
if __name__=='__main__':
 rows=check(Path(sys.argv[1]),True)
 print('shot timelines',len(rows), 'max plan-to-draw',max(x['plan_to_draw_ms']for x in rows),'long',[(r['file'],r['shot'],r['dispatch_delay_ms'],r['event_to_draw_ms'],r['plan_to_draw_ms'])for r in rows if r['plan_to_draw_ms']>100])
