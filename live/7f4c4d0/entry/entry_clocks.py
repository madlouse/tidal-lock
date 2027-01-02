"""Keep every original wall-time result next to the no-progress duration."""
import csv,json
from pathlib import Path
def clocks(root,write=False):
 def js(p):return json.loads(p.read_bytes())
 meta=js(root/'release.json')
 index=js(root/'manifest.json')['index.html'][1]
 runs={meta['plan']['new']:root/'new'}
 for a in (root/'earlier').glob('new*'):
  if a.is_dir():runs[a.name]=a
 checked=[]
 def rank(k):return 1 if k=='new'else int(k.split('_')[-1])
 for label in sorted(runs,key=rank):
  folder=runs[label]
  for c in sorted(folder.glob('*/log.json')):
   if c.parent.name=='field-error-desktop':continue
   s=js(c)
   assert s['index']==index and s['live'] and s['headless'] and 'Apple M4'in s['renderer']
   items={e['label']:e for e in s['checks']}
   measured=s.get('interval',{})
   progress=s.get('progress',[])
   t=items.get('slow',{}).get('ms')
   origGate=s.get('clickGate')
   if t is not None:assert bool(origGate)==(t<10000)
   if measured:
    k=next(j for j,v in enumerate(progress)if v['visible'])
    assert k>0 and progress[k]['ms']==measured['fromClick']
    assert progress[k-1]['ms']==measured['lastProgress']
    assert 0<measured['fromClick']-measured['lastProgress']==measured['fromLast']
   if s['passed']:
    assert measured and measured['fromLast']<10000 and items['late']['worlds']==1
    assert items['ledger']['worlds']==0 and items['ledger']['balance']=='0'
    if 'timeout'in s['tag']:
     assert 24900<=measured['expiredFromLast']<26000 and '超时'in items['expired']['dialog']
   if label=='new'and s['tag']=='field-timeout-touch':
    assert not s['passed'] and 'Timeout 9700ms exceeded'in s['failure']and not measured
   if label=='new'and s['tag']=='core-retry-mini':
    assert not s['passed'] and measured['fromLast']==8001 and t==10148
   checked.append(dict(attempt=label,case=s['tag'],collector_pass=int(s['passed']),wall_from_driver_ms=t or'',strict_wall_gate=''if origGate==None else int(origGate),page_from_click_ms=measured.get('fromClick',''),last_progress_ms=measured.get('lastProgress',''),no_progress_ms=measured.get('fromLast',''),timeout_from_progress_ms=measured.get('expiredFromLast',''),recovery_ms=s.get('arrivedMs',''),raw=str(c.relative_to(root))))
 f=root/'deadline-clocks.csv'
 if write:
  with f.open('w',encoding='utf-8-sig',newline='')as src:
   w=csv.DictWriter(src,fieldnames=list(checked[0]),lineterminator='\n');w.writeheader();w.writerows(checked)
 assert [{k:str(v)for k,v in r.items()}for r in checked]==list(csv.DictReader(f.open(encoding='utf-8-sig')))
 return checked
if __name__=='__main__':clocks(Path(__file__).resolve().parent)
