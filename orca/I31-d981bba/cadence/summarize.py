import csv
def read(name):
 with open(name+'.csv')as f:rows=list(csv.DictReader(f))
 key=lambda r:(int(r['wait_ms']),r['bank'],int(r['seed']),r['route'])
 result={key(r):r for r in rows}
 assert len(result)==len(rows)==2000
 return result
base=read('base');pr=read('pr32')
assert set(base)==set(pr)
sums=[]
for delay in sorted({k[0]for k in base}):
 for side in ['east','west','both']:
  ids=[k for k in base if k[0]==delay and (side=='both'or k[1]==side)and k[-1]=='rail']
  wins=lambda r:r['result']=='escaped'
  row=dict(wait_ms=delay,side=side,planned=len(ids),complete=0,oldRail=0,newRail=0,newInside=0,saved=0,lost=0,contact=0,before20s=0)
  for k in ids:
   records=[base[k],pr[k],pr[k[:-1]+('inside',)],base[k[:-1]+('inside',)]]
   if any(t['error']for t in records):continue
   assert len(set(t['first']for t in records))==1
   row['complete']+=1
   old,a,b,orig=map(wins,records)
   row['oldRail']+=old;row['newRail']+=a;row['newInside']+=b
   row['saved']+=not a and b;row['lost']+=a and not b
   row['contact']+=bool(pr[k]['shoreShot'])
   row['before20s']+=bool(pr[k]['hit'])and float(pr[k]['hit'])<20+delay/1000
  assert row['newInside']-row['newRail']==row['saved']-row['lost']
  sums.append(row)
  if side=='both':print(row)
with open('results.csv','w')as f:
 w=csv.DictWriter(f,fieldnames=list(sums[0]))
 w.writeheader();w.writerows(sums)
for name,rows in [('base',base),('pr32',pr)]:
 errors=[(key,t['error'])for key,t in rows.items()if t['error']]
 print(name,'non-completions',len(errors),errors[:6])
