"""Pair the original strict single-transfer check with actual observed fallback / recovery.
Use all public fresh-profile runs, including failed strict assertions, in chronological order.
"""
from pathlib import Path
import json,csv,re,sys
def recalc(root,write=False):
 def get(f):return json.loads((root/f).read_bytes())
 run=get('release.json')
 m=get('manifest.json')
 cases={run['plan']['now']:'now'}
 for q in (root/'earlier').glob('now*'):
  if q.is_dir():cases[q.name]='earlier/'+q.name
 rows=[]
 def sort(x):
  return 1 if x=='now'else int(x.split('_')[1])
 for name in sorted(cases,key=sort):
  k=cases[name];file=k+'/normal-auto-page/log.json'
  s=get(file)
  assert s['mode']=='natural'and s['live']and s['index']==m['index.html'][1]and 'Apple M4'in s['renderer']
  assert all(t['visible']and t['focus']for t in s['checks'])
  assert len(s['raids'])==4 and not s['errors']
  assert [r['label']for r in s['checks']]==[t+str(n)for n in range(1,5)for t in ('raid-','returned-')]
  assert all((t['worlds']==1 and t['hp']=='100')if t['label'].startswith('raid-')else not(t['worlds']or t['canvases']) for t in s['checks'])
  z=s['final']
  assert [a['id']for a in z['closes']]==[v['index']for v in z['entries']]
  assert [a['id']for a in z['uploads']]==[v['index']for v in z['entries']]
  req=[r for r in s['events']if r['key']=='bank']
  assert len(z['requests'])==len(req)
  assert all(a.get('matched') and a['sha']==m[a['path'][1:]][1]for a in req if a.get('matched')is not None)
  times=[r['ms']for r in s['raids']];counts=[len(r['active']['uploads'])for r in s['raids']]
  first=z['requests'][0]
  if s['passed']:
   assert len(req)==1 and counts==[1,2,3,4] and not first.get('abort')
   trigger=''
  else:
   assert '3 !== 4'in s['failure'] and counts==[0,1,2,3]
   assert len(req)==2 and [r['bank']for r in s['raids']]==[1,2,2,2]
   trigger=first['abort']-first['start']
   assert 0<trigger<1000
  rows.append(dict(case=name,strict_original=int(s['passed']),first_ms=times[0],second_ms=times[1],third_ms=times[2],fourth_ms=times[3],sky_calls=len(req),first_abort_ms=trigger,bitmap_uploads=len(z['uploads']),bitmap_closes=len(z['closes']),raw=file))
 assert len(rows)>=2 and rows[0]['case']=='now' and not rows[0]['strict_original']
 assert rows[0]['first_ms']==3438 and rows[0]['first_abort_ms']==751
 file=root/'natural.csv'
 if write:
  with file.open('w',encoding='utf-8-sig',newline='')as f:
   w=csv.DictWriter(f,fieldnames=list(rows[0]),lineterminator='\n')
   w.writeheader();w.writerows(rows)
 assert list(csv.DictReader(file.open(encoding='utf-8-sig')))==[{k:str(v)for k,v in r.items()}for r in rows]
 print('natural screens including original fallback',len(rows),'first texture missed',sum(not s['strict_original']for s in rows))
 return rows
if __name__=='__main__':recalc(Path(__file__).resolve().parent)
