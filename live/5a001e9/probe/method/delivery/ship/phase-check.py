from pathlib import Path
import sys,csv,json
root=Path('../../prod/ship-live')
rows=[]
for f in sorted(root.glob('phase*/phases.json')):
 a=json.loads(f.read_text())
 for n,s in enumerate(x for x in a['sessions']if x['events']):
  fixed=json.load(open(next(f.parent.glob('*-'+str(n)+'.json'))))
  x=s['events'][6][0]
  v=s['frames']
  move=next(t for t,*rest in v if t>=x and rest[1]==-1)
  end=next(t for t,*rest in v if t>=x and rest[2]>=.99)
  marks=[(t[0]-p[0],p[0])for p,t in zip(v,v[1:])]
  cross=[d for d,t in marks if t+d>=x and t<end]
  post=next((round(t-x,1) for d,t in marks if d>=50),None)
  entries=[e for e in a['loaf']if v[0][0]<=e[0]<v[-1][0]]
  rows.append(dict(profile=f.parent.name,round=n+1,quality=s['requested'],entry_ms=fixed['entryMs'],in_game_Hz=fixed['summary']['sceneHz'],in_game_max_ms=max(t[1]for t in fixed['gaps']),in_game_p95_ms=fixed['summary']['p95'],external_max_ms=round(max(m[0]for m in marks),1),first_50ms_relative_X=post,x_to_firstSide_ms=round(move-x,1),x_to_offhand99_ms=round(end-x,1),max_X_active_ms=round(max(cross),1),LoAF_in_round=len(entries),visibility_changes=len(a['visibility'])))
assert len(rows)>=9
with open(root/'camera.csv','w',encoding='utf-8-sig') as f:
 w=csv.DictWriter(f,fieldnames=list(rows[0]));w.writeheader();w.writerows(rows)
for row in rows:print(*list(row.values())[:5],*list(row.values())[5:])
