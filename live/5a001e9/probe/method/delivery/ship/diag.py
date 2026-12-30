import json,sys,csv,math,statistics as st
from pathlib import Path
d=Path(sys.argv[1])
out=[]
for path in sorted(d.glob('trial*.json')):
 a=json.loads(path.read_text());m=a['meta']; mark=a.get('mark')
 t=a['diag']; base=a['start']
 q=next((x['at']for x in a['inputs']if x['action']=='keydown'and x['key']=='KeyQ'),None)
 if q or mark:assert bool(q)==m['heal']
 gap=[v for at,v in a['gaps']if mark and 0<=at-mark<=1450]
 # firstAid is an SVG. The original observer read the HTML .hidden
 # property, so use only the independent HUD counter for kit consumption.
 kit=lambda event:int(event[12]) if str(event[12]).isdigit() else None
 before=next((kit(e)for e in reversed(a['events'])if mark and e[0]<=mark and kit(e)!=None),None)
 after=next((kit(e)for e in reversed(a['events'])if mark and e[0]>mark and kit(e)!=None),None)
 consumed=next((e[0] for e in a['events']if mark and e[0]>mark and before!=None and kit(e)!=None and kit(e)<before),None)
 if consumed is not None:assert q is not None

 hp=next((x[1]for x in reversed(a['events'])if mark and x[0]<=mark),None)
 g=[v for at,v in a['gaps']]
 row=dict(id=m['i'],keyQ=int(m['heal']),hp=hp,kitUsed=int(consumed!=None),kitsBefore=before,kitsAfter=after,exitWindow_ms=round(mark,1)if mark else '',keyDown_ms=q,consumption_ms=consumed,scene_Hz=round(1000*len(g)/a['gaps'][-1][0],2),p95_ms=sorted(g)[math.ceil(len(g)*.95)-1],maxGap_ms=max(g),exitGap_ms=max(gap,default=None),over100=sum(v>100 for v in g),gt50=sum(v>50 for v in g),escaped=int('撤离成功'in a['report']),hidden=a['hidden'],elapsed_ms=a['gaps'][-1][0],heap=a['heap'],loaf=len(t['loaf']),longTasks=len(t['tasks']),mainTimers=len(t['main']),workerTimers=len(t['worker']),nodeTimers=len(t['node']),visibility=len(t['page']))
 out.append(row)
 for at,delta in a['gaps']:
  if delta<50:continue
  print(m['i'],at,delta, 'since mark',round(at-mark,2) if mark else None)
  print({k:[v[:3]for v in t[k] if abs(v[0]-at)<450] for k in ['raf','tasks','main','worker','node']})
  print([(round(x['startTime']-base,1),x['duration'],x['blockingDuration'],x['scripts'][:1])for x in t['loaf']if abs(x['startTime']-base-at)<450])
if out:
 with (d/'result.csv').open('w',encoding='utf-8-sig')as h:
  w=csv.DictWriter(h,fieldnames=list(out[0]));w.writeheader();w.writerows(out)
 for label,group in [('all',out),('Q',[x for x in out if x['keyQ']]),('no-Q',[x for x in out if not x['keyQ']]),('consumed',[x for x in out if x['kitUsed']])]:
  if not group:continue
  print(label,len(group),'duration',round(sum(v['elapsed_ms']for v in group)/1000,2),'peak',max(v['maxGap_ms']for v in group),'in circle',max((v['exitGap_ms']for v in group if v['exitGap_ms']),default='-'),'gt100',sum(v['over100']for v in group),'no exit',sum(not v['exitWindow_ms']for v in group),'hidden',sum(v['hidden']for v in group))
