from pathlib import Path
import csv,json,sys,math
folder=Path(__file__).resolve().parent
qa=folder.parent.parent.parent
root=qa/'prod/c4329b1'
raids=sorted(root.glob('soak/raid*.json'))
marks=[];stalls=[]
def save(name,rs):
 if not rs:return
 with (root/'summary'/(name+'.csv')).open('w',encoding='utf-8-sig')as fh:
  out=csv.DictWriter(fh,fieldnames=list(rs[0]))
  out.writeheader();out.writerows(rs)
for p in raids:
 d=json.loads(p.read_text())
 pressed=next((x['at'] for x in d['inputs'] if x['key']=='KeyQ' and x['action']=='keydown'),None)
 if pressed:
  state=next((e for e in reversed(d['events'])if e[0]<=pressed),[])
  gaps=[delta for t,delta in d['gaps'] if t>=pressed and t-delta<=pressed+1450]
  rest=[(t,delta)for t,delta in d['gaps']if t>=pressed]
  peak=max(rest,key=lambda x:x[1]) if rest else [None,None]
  after=next((round(e[0]-pressed,1)for e in d['events']if e[0]>=pressed and int(e[12])<int(state[12])),None)
  marks.append(dict(run=p.stem,key_ms=pressed,prev_hp=state[1],kits_before=state[12],kits_end=d['events'][-1][12],max_window_ms=max(gaps,default=None),gt100=sum(v>100 for v in gaps),kit_decrease_delay_ms=after,observed_after_key_ms=round(d['gaps'][-1][0]-pressed,1),peak_to_end_ms=peak[1],peak_end_ms=peak[0],gt100_to_end=sum(delta>100 for t,delta in rest),escaped=int('撤离成功'in d['report'])))
 for at,dt in d['gaps']:
  if dt<=50:continue
  event=next((e for e in reversed(d['events'])if e[0]<at),None)
  def since(predicate):
   x=next((j for j in reversed(d['inputs']) if j['at']<at and predicate(j)),None)
   return round(at-dt-x['at'],1) if x else None
  stalls.append(dict(run=p.stem,gameStartUTC=d['date'],from_ms=round(at-dt,1),to_ms=at,duration_ms=dt,keyQ_to_from_ms=since(lambda x:x['key']=='KeyQ'and x['action']=='keydown'),lastFire_to_from_ms=since(lambda x:x['key']=='Space'and x.get('receipt')!=None),prevUI_ms=event[0],hp=event[1],distance=event[2],ammo=event[5],camera=event[6],radio=event[8],task=event[9],kits=event[12],state=event[14],hidden=d['hidden']))
print('Q',len(marks),'consumed',sum(int(r['kits_end'])<int(r['kits_before'])for r in marks),'outlier',sum(r['gt100']>0 for r in marks))
print([(r['run'],r['from_ms'],r['duration_ms'],r['keyQ_to_from_ms'],r['lastFire_to_from_ms'])for r in stalls])
if (root/'summary').is_dir():save('heal',marks);save('stalls',stalls)
