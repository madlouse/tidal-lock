import csv,sys,json
from pathlib import Path
from collections import defaultdict
root=Path(sys.argv[1]);secs=defaultdict(list)
with (root/'summary'/'transitions.csv').open('w',encoding='utf-8-sig') as f:
 w=csv.writer(f);w.writerow(['sample','action','start_estimate_ms','window_ms','max_gap_ms','receipt_ms','drawn_ms'])
 for a in sorted(root.glob('*/*-*.json')):
  d=json.load(a.open())
  if 'summary' not in d:continue
  keys=[(x['held']+'_'+x['kind'],x['at'],x.get('receipt'),x.get('drawn')) for x in d['inputs'] if x['kind']!='turn']
  keys.extend((k,round(d['gaps'][0][0]+300+t,1),None,None) for k,t in [('V_to_shoulder',7890),('X_switch',8780),('V_to_first',14500)])
  for key,t,r,v in sorted(keys,key=lambda x:x[1]):
   peak=max(delta for end,delta in d['gaps'] if end>=t-25 and end-delta<=t+520)
   w.writerow([a.relative_to(root),key,t,545,peak,r,v]);secs[key].append((peak,r or 0))
for k,pairs in secs.items():print(k,len(pairs),'peak',max(x[0] for x in pairs),'receipt range',min(x[1] for x in pairs),max(x[1] for x in pairs))
