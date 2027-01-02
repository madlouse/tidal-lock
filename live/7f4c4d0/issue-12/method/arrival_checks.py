"""Compare ordinary entry, explicit stage messages and Resource Timing from the same click.
The stopwatch on the driver includes Playwright actionability. HUD and console clocks differ.
"""
from pathlib import Path
import json,sys,csv
def read(root,write=False):
 root=Path(root).resolve()
 def get(p):return json.loads((root/p).read_bytes())
 def rows(p):return list(csv.DictReader((root/p).open(encoding='utf-8-sig')))
 manifest=get('builds.json')['published']
 mouse=rows('mouse/ordinary.csv')
 result=[];resources=[];stages=[]
 for label in 'ABC':
  tag='live'+label
  timelines=get('mouse/source/'+tag+'/timings.json')
  assert len(timelines)==4
  for i,r in enumerate(timelines,1):
   assert r['trusted']and r['focus']and r['visible']and r['completeFocus'] and i==r['attempt']
   assert 0<r['hpMounted']<=r['shown']<=r['first']<=r['second']
   match=[v for v in mouse if v['profile']==tag and int(v['order'])==i]
   assert len(match)==1
   driver=int(match[0]['entered_ms'])
   assert driver==get('mouse/source/'+tag+'/shot-'+str(i)+'.json')['entry']
   glbs=[v for v in r['resources']if v['path'].endswith('.glb')]
   assert len(glbs)==(6 if i==1 else 0)
   sky=[v for v in r['resources']if '/bank-' in v['path']]
   assert len(sky)<=1
   for a in glbs:
    assert a['status']==200 and a['decoded']==manifest[a['path'][1:]][0]
    assert 0<=a['start']<=a['request']<=a['receive']<=a['finish']<=r['shown']
   for elem in r['resources']:
    resources.append(dict(profile=tag,attempt=i,**elem))
   before=0;pauses=[]
   for j,(t,labelText,origin)in enumerate(r['stages']):
    end=r['shown'] if j==len(r['stages'])-1 else r['stages'][j+1][0]
    assert t>=before and end>=t
    stages.append(dict(profile=tag,attempt=i,stage=labelText,begin_ms=t,end_ms=end,observed_ms=round(end-t,3)))
    before=t;pauses.append((end-t,labelText))
   def seen(q):
    a=[t for t,labelText,origin in r['stages']if labelText.startswith(q)]
    return min(a)if a else None
   clip=seen('加载场景程序');decode=seen('解析装备');port=seen('搭建封锁港')
   assert 0<clip<=decode<=port<=r['shown']
   start=seen('下载装备')or clip
   assert 0<start<=clip
   model=round(max(q['finish']for q in glbs)-min(q['start']for q in glbs),3)if glbs else 0
   parts=[round(v,3)for v in [start,clip-start,decode-clip,port-decode,r['shown']-port]]
   assert abs(sum(parts)-r['shown'])<.01
   worst,s=max(pauses)
   result.append(dict(profile=tag,attempt=i,driver_ms=driver,visible_ms=r['shown'],framing_ms=r['first'],prepare_ms=parts[0],model_stage_ms=parts[1],scene_code_ms=parts[2],decode_sky_ms=parts[3],port_to_visible_ms=parts[4],
      models=len(glbs),model_span_ms=model,sky_status=sky[0]['status']if sky else '',sky_resource_ms=round(sky[0]['finish']-sky[0]['start'],3)if sky else '',
      max_label_time_ms=round(worst,3),stage=s,long_task_max_ms=max((v for t,v in r['long']),default=0)))
 for name,results in [('entry-stages',stages),('entry-resources',resources),('entry-paths',result)]:
  path=root/'mouse'/(name+'.csv')
  if write:
   with path.open('x',encoding='utf-8-sig',newline='')as f:
    w=csv.DictWriter(f,fieldnames=list(results[0]),lineterminator='\n')
    w.writeheader();w.writerows(results)
  assert [{k:str(v)for k,v in d.items()}for d in results]==rows(path)
 print('普通对局进场',len(result),'次，模型请求',sum(t['models']for t in result),'条，重进',sum(t['models']for t in result if t['attempt']>1),'条。')
 return result
if __name__=='__main__':read(sys.argv[1],True)
