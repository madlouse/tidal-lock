from pathlib import Path
import csv,subprocess
import sys
p=Path(__file__).resolve().parent
def read(q):
 with q.open()as f:
  r=list(csv.DictReader(f))
  out={(a['seed'],a['bank'],a['difficulty'],a['hz'],a['route']):a for a in r}
  assert len(out)==len(r)==1600,q
  return out
rows=[]
for paired,shore in [('shoreline','final'),('extra','holdout')]:
 lf=p/(paired+'.log')
 if not lf.exists() or len(lf.read_text().splitlines())<1601:continue
 a,b=read(p.parent/'balance'/(shore+'.csv')),read(lf)
 assert a.keys()==b.keys()
 for key in a:
  for col in ['first','shoreX']:
   assert a[key][col]==b[key][col]
 for hz in ('60','30'):
  for level in ('lockdown','standard'):
   r=dict(batch=paired,hz=hz,difficulty=level)
   for path in ('rail','inside'):
    k=[m for m in a if m[2:]==(level,hz,path)]
    assert len(k)==200
    def wins(u,j):return int(u[j]['result']=='escaped')
    r[path+'PR32']=sum(wins(a,j)for j in k)
    r[path+'Pair']=sum(wins(b,j)for j in k)
    r[path+'WinToLoss']=sum(wins(a,j)>wins(b,j)for j in k)
    r[path+'LossToWin']=sum(wins(a,j)<wins(b,j)for j in k)
    r[path+'DamageChanged']=sum(a[j]['hp']!=b[j]['hp']for j in k)
    r[path+'EarlierHit']=sum(b[j]['hit']!=''and (a[j]['hit']==''or float(a[j]['hit'])>float(b[j]['hit']))for j in k)
   print(*r.values())
   rows.append(r)
if len(rows)==8:
 with (p/'comparison.csv').open('w')as f:
  w=csv.DictWriter(f,fieldnames=list(rows[0]));w.writeheader();w.writerows(rows)
print('same first box and patrol spawn in',len(rows)*400,'pairs')
