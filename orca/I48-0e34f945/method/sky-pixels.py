from PIL import Image, ImageChops, ImageStat
import json,hashlib,csv,sys
from pathlib import Path
# Compare the reference sky, wet floor, container and weapon in a stable first-person spawn.
# No editing, postprocessing or replacement of the browser screenshots.
root=Path(sys.argv[1])
crops={'clouds':(220,30,540,96),'ground':(556,409,625,480),'container':(862,245,1090,395),'weapon':(770,475,932,616)}
results=[]
def compare(group,a,b,kind):
 def read(f):
  v=Image.open(f).convert('RGB')
  assert v.size==(1280,720)
  return v
 src,dst=read(root/group/a),read(root/group/b)
 row=dict(engine=group,baseline=a,sample=b,case=kind)
 for label,box in crops.items():
  ref=src.crop(box);test=dst.crop(box)
  diff=ImageChops.difference(ref,test)
  m=ImageStat.Stat(diff).mean
  row[label+'MeanAbs']=round(sum(m)/3,4)
  row[label+'Peak']=max(x[1]for x in diff.getextrema())
 print(kind,b,' '.join(str(row[x+'MeanAbs'])for x in crops))
 results.append(row)
for name,thread in [('sky','page'),('worker','worker')]:
 if not (root/name).exists():continue
 for q in ['auto','high','low']:
  a='normal-'+q+'-'+thread
  b='warm-'+q+'-'+thread
  for i in range(2,5):
   compare(name,a+'/raid-'+str(i)+'.png',b+'/raid-'+str(i)+'.png','paired')
 for case in ['late','error','corrupt','slowdecode','closed']:
  tag=case+'-auto-'+thread
  if not (root/name/tag).exists():continue
  for i in (1,2):
   compare(name,'normal-auto-'+thread+'/raid-'+str(i)+'.png',tag+'/raid-'+str(i)+'.png','fallback'if i==1 else'restored')
with (root/'pixels.csv').open('w',encoding='utf-8-sig')as fp:
 w=csv.DictWriter(fp,fieldnames=list(results[0]),lineterminator='\n');w.writeheader();w.writerows(results)
