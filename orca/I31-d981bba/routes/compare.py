from pathlib import Path
import csv,math,statistics as st
cwd=Path(__file__).resolve().parent
def read(name):
 out={}
 for row in csv.DictReader((cwd/(name+'.csv')).open()):
  key=tuple(row[k]for k in ['hz','difficulty','bank','route','seed'])
  assert key not in out
  out[key]=row 
 assert len(out)==1600
 return out
rows=[]
for label,before,candidate in [('original','old','final'),('additional','old-extra','holdout'),('audit','audit-candidate','audit-shore')]:
 base=read(before)
 trial=read(candidate)
 assert base.keys()==trial.keys()
 assert all(v['first']==trial[k]['first']for k,v in base.items())
 if label=='original':first={key[-1]for key in base}
 else:assert not first.intersection(key[-1]for key in base)
 for hz in ['60','30']:
  for mode in ['standard','lockdown']:
   for side in ['east','west','both']:
    keys=[k for k in base if k[0]==hz and k[1]==mode and k[3]=='rail' and (k[2]==side or side=='both')]
    ok=lambda x:x['result']=='escaped'
    old=[base[k]for k in keys]
    rail=[trial[k]for k in keys]
    det=[trial[(*k[:3],'inside',k[-1])]for k in keys]
    guard=[x for x in rail if x['shoreX']]
    observed=[x for x in guard if x['shoreSight']!='']
    fired=[x for x in observed if x['shoreShot']!='']
    lead=[float(x['shoreShot'])-float(x['shoreSight'])for x in fired]
    assert lead and min(lead)>0
    stat=dict(series=label,hz=hz,mode=mode,bank=side,n=len(keys),old=sum(map(ok,old)),rail=sum(map(ok,rail)),inside=sum(map(ok,det)),saved=sum(not ok(a)and ok(b)for a,b in zip(rail,det)),lost=sum(ok(a)and not ok(b)for a,b in zip(rail,det)),patrol=len(guard),sight=len(observed),shot=len(fired),leadMin_s=round(min(lead),2),leadMedian_s=round(st.median(lead),2),leadMax_s=round(max(lead),2),oldLootPerSecond=round(sum(int(x['banked'])for x in old)/sum(float(x['seconds'])for x in old),2),railLootPerSecond=round(sum(int(x['banked'])for x in rail)/sum(float(x['seconds'])for x in rail),2),insideLootPerSecond=round(sum(int(x['banked'])for x in det)/sum(float(x['seconds'])for x in det),2))
    rows.append(stat)
    if side=='both':print(*stat.values())
with (cwd/'paired.csv').open('w')as f:
 w=csv.DictWriter(f,fieldnames=list(rows[0]))
 w.writeheader();w.writerows(rows)
