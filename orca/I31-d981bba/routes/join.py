from pathlib import Path
import csv
import statistics
p=Path(__file__).parent
def rd(name):return list(csv.DictReader((p/(name+'.csv')).open()))
def write(name,rows):
 with (p/(name+'.csv')).open('w')as f:
  w=csv.DictWriter(f,fieldnames=list(rows[0]));w.writeheader();w.writerows(rows)
a,b,c=({r['seed']for r in rd(k)}for k in ['final','holdout','audit-shore'])
assert len(a|b|c)==300
prior={(r['seed'],r['level'],r['route']):r for r in rd('edges')}
ctrl=[r for r in rd('old')if r['route']=='rail' and r['hz']=='60']
for x in ctrl:
 v=prior[x['seed'],x['difficulty'],x['bank']]
 for left,right in [('result','result'),('hp','hp'),('banked','banked'),('seconds','time')]:
  assert x[left]==v[right],(x[left],v[right])
print(len(ctrl),'matched original routes: outcomes, HP, loot, time')
rows=rd('paired')
out=[]
for hz in ('60','30'):
 for mode in ('standard','lockdown'):
  s=[r for r in rows if r['hz']==hz and r['mode']==mode and r['bank']=='both']
  assert len(s)==3
  row={'hz':hz,'difficulty':mode}
  for k in 'n old rail inside saved lost patrol sight shot'.split():row[k]=sum(int(x[k]) for x in s)
  assert row['inside']-row['rail']==row['saved']-row['lost']
  row['minLead_s']=min(float(x['leadMin_s'])for x in s)
  print(*row.values())
  out.append(row)
write('aggregate',out)
first={r['seed']:int(r['value'])for r in rd('first')}
out=[]
for level in ['scout','standard','lockdown']:
 for tactic in ['rush','flank']:
  data=[d for d in rd('mid1')if d['difficulty']==level and d['tactic']==tactic]
  assert len(data)==100 and all(d['rounds']=='0' for d in data)
  wins=[x for x in data if x['status']=='escaped']
  row={'level':level,'route':tactic,'n':len(data),'wins':len(wins),'valuePerSec':round(sum(first[x['seed']] for x in wins)/sum(float(y['time'])for y in data),2)}
  out.append(row);print(*row.values())
write('middle',out)
