import json,csv,statistics,collections,hashlib
from pathlib import Path
p=Path('proof/balance')
def rows(f):return list(csv.DictReader(f.open(encoding='utf-8-sig')))
def save(f,a):
 with (p/f).open('w',encoding='utf-8-sig',newline='')as h:
  w=csv.DictWriter(h,fieldnames=list(a[0]));w.writeheader();w.writerows(a)
cases=[];paired=[];all_seeds=set();sides=[]
old=rows(Path('proof/balance/prior.csv'))
for key,batch in [('pace','original'),('pace-reserve','reserve')]:
 data=rows(p/(key+'.txt'))
 assert len(data)==1600
 seeds={r['seed']for r in data}
 assert len(seeds)==100 and not seeds&all_seeds
 all_seeds.update(seeds)
 for step in ['60','30']:
  both=[r for r in data if r['hz']==step]
  for side in ['east','west','both']:
   selected=[r for r in both if side=='both' or r['bank']==side]
   a=collections.defaultdict(dict)
   for r in selected:
    assert r['difficulty']=='lockdown'
    a[r['seed'],r['bank']][r['route']]=r
   assert len(a)==(200 if side=='both'else 100)
   assert all(set(g)=={'old','rail','early','cover'} for g in a.values())
   def won(r):return int(r['result']=='escaped')
   outcomes={k:sum(won(t[k])for t in a.values())for k in ['rail','old','cover','early']}
   sides.append(dict(batch=batch,hz=step,bank=side,per_route=len(a),**outcomes))
   if side!='both':continue
   orig=next(x for x in old if x['set']==batch and x['hz']==step)
   assert all(int(orig[route])==n for route,n in outcomes.items())
   for r,t in a.items():
    assert len(set(g['pickup']for g in t.values()))==len(set(g['loaded']for g in t.values()))==1
    cases.append(dict(batch=batch,hz=step,seed=r[0],bank=r[1],take=t['rail']['pickup'],value=t['rail']['loaded'],**{k:won(v)for k,v in t.items()}))
   for left,right in [('rail','cover'),('cover','early'),('rail','early')]:
    cnt=collections.Counter((won(v[left]),won(v[right]))for v in a.values())
    paired.append(dict(batch=batch,hz=step,first=left,second=right,count=len(a),both=cnt[1,1],only_first=cnt[1,0],only_second=cnt[0,1],neither=cnt[0,0],net=cnt[0,1]-cnt[1,0]))
save('paired.csv',paired);save('summary.csv',sides);save('outcomes.csv',cases)
for key in ['default','reserve']:
 assert len(rows(p/(key+'.txt')))==1600
print('paired profiles',len(cases),'simulated runs',4*1600)
for row in sides:
 if row['bank']=='both':print(*row.values())
