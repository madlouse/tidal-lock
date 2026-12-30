import sys,json,csv,math,statistics
from pathlib import Path
r=Path(sys.argv[1])
rows=[]
fields='profile requested event at_ms first_state_ms first_motion_ms settled_ms max_gap_ms gt50 gt100 before after lens_onset_ms scope_drop_ms scope_return_ms'.split()
for p in sorted(r.glob('phase*/phases.json')):
 data=json.loads(p.read_text())
 assert not data['visibility']
 for n,s in enumerate(x for x in data['sessions'] if x['events']):
  fs=s['frames']
  es=s['events']
  x=json.loads(next(p.parent.glob('*-'+str(n)+'.json')).read_text())
  assert x['requested']==s['requested'] and not x.get('interrupted')
  for i,(at,key,weap) in enumerate(es):
   until=es[i+1][0] if i+1<len(es) else at+1550
   before=next(f for f in reversed(fs) if f[0]<at)
   window=[before]+[f for f in fs if at<=f[0]<until]
   gaps=[round(b[0]-a[0],1) for a,b in zip(window,window[1:])]
   def latency(fn):
    return next((round(f[0]-at,1) for f in window[1:] if fn(f)),None)
   if key=='KeyX':
    state=latency(lambda f:f[2]!=before[2])
    first=latency(lambda f:abs(f[7]-before[7])>.001)
    settled=latency(lambda f:f[3]>=.99 if before[2]==1 else f[3]<=.01)
    assert state!=None and first!=None and settled!=None and before[1]=='shoulder'
   elif key=='KeyV':
    state=latency(lambda f:f[11]!=before[11])
    first=latency(lambda f:abs(f[4]-before[4])>.001 or abs(f[7]-before[7])>.001)
    settled=latency(lambda f:f[1]!=before[1])
    assert state!=None and first!=None and settled!=None
   elif key=='ADS':
    state=None
    first=latency(lambda f:abs(f[4]-before[4])>.01 or abs(f[7]-before[7])>.001)
    settled=latency(lambda f:f[1]=='scope') if weap=='sr' else None
   elif key=='Space':
    state=latency(lambda f:f[9]!=before[9])
    first=settled=None
   else:
    state=latency(lambda f:f[8]!=before[8])
    first=settled=None
   lens=drop=back=None
   if weap=='sr' and key=='ADS':
    lens=latency(lambda f:f[5]>.001)
   if i==10:
    drop=latency(lambda f:f[1]!='scope')
    back=latency(lambda f:f[1]=='scope' and f[0]-at>drop+10)
    assert drop!=None and back!=None
   label=key+'-'+weap+'-'+str(i)
   rows.append([p.parent.name,x['requested'],label,at,state,first,settled,max(gaps),sum(g>50 for g in gaps),sum(g>100 for g in gaps),before[1],window[-1][1],lens,drop,back])
assert rows
with open(r/'phase.csv','w',encoding='utf-8-sig') as out:
 w=csv.writer(out);w.writerow(fields);w.writerows(rows)
for key in dict.fromkeys(z[2]for z in rows):
 a=[z for z in rows if z[2]==key]
 print(key,len(a),'state, first, end, interval max',*(max((z[i] for z in a if z[i]!=None),default='-')for i in (4,5,6,7)),'>100',sum(z[9]for z in a))

for j in (12,13,14):
 pairs=[r[j]for r in rows if r[j]!=None]
 print(fields[j],len(pairs),min(pairs),max(pairs))
