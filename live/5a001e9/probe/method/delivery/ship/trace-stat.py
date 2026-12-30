from pathlib import Path
import csv,json,sys,math
folder=Path(sys.argv[1])
records=[]; traces=[]
def summarize(d):
 name=d.stem.split('-')[0]
 x=json.loads(d.read_text())
 g=json.loads((folder/(name+'.json')).read_text())
 assert not x['loss'] and x['anchor_ms']>x['lastScene_ms']
 last=x['lastScene_ms'];mark=g['mark'];treat=g['meta']['heal']
 tasks=x['record']
 main=[t for t in tasks if t[3]=='page']
 maxBoard=lambda group:max((t[1]for t in group),default=0)
 observed=[t for t in main if t[0]>=0 and t[0]+t[1]<=last]
 enter=[t for t in main if t[0]<0]
 after=[t for t in main if t[0]+t[1]>last]
 steps=[v[:5]for v in g['diag']['shot']if v[0]>mark]
 row=dict(run=name,heal=int(treat),dataLoss=int(x['loss']),nEvents=x['events'],traceBytes=x['bytes'],peakScene_ms=max(v for _,v in g['gaps']),peakExit_ms=max(v for at,v in g['gaps']if at>mark),maxMainEntry_ms=maxBoard(enter),maxMainActive_ms=maxBoard(observed),maxMainFinish_ms=maxBoard(after),maxActiveGC_ms=maxBoard([t for t in observed if 'GC'in t[4]]),treatTransitions=' / '.join(str(s[0])+' '+str(s[1])for s in steps[:6]))
 traces.append(row)
 print(name,int(treat),*(list(row.values())[5:]))
 for at,v in g['gaps']:
  if v<35:continue
  recent=[t for t in tasks if t[0]<=at+20 and t[0]+t[1]>=at-v-20]
  info={'run':name,'start':round(at-v,2),'end':at,'gap':v,'fromMark':round(at-mark,2)}
  for k in ['page','other']:
   current=[t for t in recent if (t[3]=='page')==(k=='page')]
   largest=sorted(current,key=lambda a:-a[1])[:5]
   info[k]=' | '.join(f'{t[3]}/{t[4]} {t[0]} +{t[1]} CPU {t[2]}'for t in largest)
  records.append(info)
for f in sorted(folder.glob('trial*-timing.txt')):summarize(f)
for name,rows in [('traces',traces),('trace-windows',records)]:
 if not rows:continue
 with (folder/(name+'.csv')).open('w',encoding='utf-8-sig')as f:
  w=csv.DictWriter(f,fieldnames=list(rows[0]));w.writeheader();w.writerows(rows)
