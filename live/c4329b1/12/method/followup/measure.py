import csv,sys,statistics,math,json,shutil
from pathlib import Path
root=Path(sys.argv[1])
out=root/'summary'
out.mkdir(exist_ok=True)
def pct(v,q=.95):return sorted(v)[math.ceil(q*len(v))-1]
def table(name,rows):
 if not rows:return
 with (out/(name+'.csv')).open('w',encoding='utf-8-sig') as f:
  w=csv.DictWriter(f,fieldnames=list(rows[0].keys()));w.writeheader();w.writerows(rows)
fixed=[];games=[];controls=[];inputs=[];long=[];marks=[];running=[];fires=[]
for fp in sorted(root.glob('*/*.json')):
 if fp.stem=='gpu':continue
 d=json.load(fp.open())
 if not d.get('gaps'):continue
 key=str(fp.relative_to(root));g=d['gaps'];ms=[s for _,s in g];end=g[-1][0]
 row=dict(file=key,buffer='x'.join(map(str,d['buffer'])),entryMs=d.get('entryMs',d.get('entry')),activeMs=end,hz=round(len(ms)*1000/end,2),p95=pct(ms),p99=pct(ms,.99),maxGap=max(ms),over50=sum(t>50 for t in ms),over100=sum(t>100 for t in ms))
 for at,gap in g:
  if gap>100:long.append(dict(file=key,metric='gap',at_ms=round(at-gap,1),duration_ms=gap))
 if 'summary' in d:
  assert d['complete'] and not d['software'] and not d['compat'] and d['resolution']==[1920,1080] and d['dpr']==1
  f=[x for x in d['inputs'] if x['kind']=='fire']
  assert len(f)==6
  for i in d['inputs']:
   inputs.append(dict(file=key,**{k:i.get(k) for k in ['at','kind','held','hud','receipt','drawn']}))
   for k in ['receipt','drawn','hud']:
    if (i.get(k) or 0)>100:long.append(dict(file=key,metric=i['kind']+'-'+i['held']+'-'+k,at_ms=i['at'],duration_ms=i[k]))
  fixed.append(dict(**row,requested=d['requested'],quality=d['quality'],firstHUD=f[0]['hud'],firstReceipt=f[0]['receipt'],firstDrawn=f[0].get('drawn'),maxReceipt=max(x['receipt'] for x in f),maxDrawn=max(x['drawn'] for x in f)))
  for x in f:fires.append(x)
  if row['over100'] or fp.stem=='auto-0' or any(x['receipt']>100 or x['drawn']>100 for x in f):marks.append(key)
 else:
  shots=[x for x in d['inputs'] if x.get('receipt')!=None]
  for x in shots:
   if x['receipt']>100:long.append(dict(file=key,metric='fire-receipt',at_ms=x['at'],duration_ms=x['receipt']))
  if fp.stem.startswith('raid'):
   running.extend(ms);games.append(dict(**row,**d['meta'],hidden=d['hidden'],scales=len(d['sizes'])-1,won=int('撤离成功' in d['report']),settlement=d['report'].replace('\n',' ')))
  else:
   controls.append(dict(**row,hidden=d['hidden'],firstHUD=shots[0]['hud'],firstReceipt=shots[0]['receipt'],key=shots[0]['key']))
table('fixed',fixed);table('inputs',inputs);table('over100',long);table('raids',games);table('mouse',controls)
print(len(fixed),'fixed, flagged or first',marks)
for kind in ['auto','high','low','hot']:
 a=[r for r in fixed if ('soak' in r['file'] if kind=='hot' else r['requested']==kind and 'soak' not in r['file'])]
 if a:print(kind,len(a),'medianHz, max95, maxGap, >100, entry median/max, first receipts',statistics.median(r['hz'] for r in a),max(r['p95'] for r in a),max(r['maxGap'] for r in a),sum(r['over100'] for r in a),statistics.median(r['entryMs'] for r in a),max(r['entryMs'] for r in a),[r['firstReceipt'] for r in a])
if fires:print('fires',len(fires),[(k,statistics.median(i[k] for i in fires),pct([x[k] for x in fires]),max(i[k] for i in fires)) for k in ('receipt','drawn')])
if controls:print('mouse',[(r['firstHUD'],r['firstReceipt']) for r in controls])
if games:print('raids n, ms, hz, p95, max, >100, hidden',len(games),sum(r['activeMs'] for r in games),1000*len(running)/sum(r['activeMs'] for r in games),pct(running),max(running),sum(r['over100'] for r in games),sum(r['hidden'] for r in games))
print('over100 except aim and swap',[r for r in long if not r['metric'].startswith(('aim','swap'))][:10])
