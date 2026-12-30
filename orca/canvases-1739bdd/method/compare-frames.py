"""Compare the existing screenshot pixels, retaining just counts and differences."""
import json,csv,sys,hashlib,collections
from pathlib import Path
from PIL import Image,ImageChops
root=Path('local')/sys.argv[1]
rows=[]
for record in json.loads((root/'compare.json').read_text()):
 name=record['quality']+'-'+record['take']
 n=str(record['n'])
 a,b=[root/(k+'-'+name)/(n+'.png')for k in ('base','fix')]
 inputs=[f.with_name('input.json').read_bytes() for f in [a,b]]
 assert inputs[0]==inputs[1],name
 left,right=Image.open(a).convert('RGB'),Image.open(b).convert('RGB')
 assert left.size==right.size==(1280,720)
 d=ImageChops.difference(left,right)
 parts=d.split()
 delta=ImageChops.lighter(parts[0],ImageChops.lighter(*parts[1:]))
 h=delta.histogram();box=delta.getbbox()
 assert record['screen']==(box is None)
 rows.append(dict(scene=name,frame=n,same_canvas=record['canvas'],same_screen=record['screen'],changed=sum(h[1:]),over1=sum(h[2:]),over2=sum(h[3:]),over5=sum(h[6:]),over10=sum(h[11:]),over32=sum(h[33:]),maximum=delta.getextrema()[1],mean=round(sum(n*m for n,m in enumerate(h))/sum(h),7),box=' '.join(map(str,box or [])),input_sha=hashlib.sha256(inputs[0]).hexdigest()))
with (root/'pixel.csv').open('w')as f:
 w=csv.DictWriter(f,fieldnames=list(rows[0]));w.writeheader();w.writerows(rows)
for name in dict.fromkeys(x['scene']for x in rows):
 a=[v for v in rows if v['scene']==name]
 print(name,len(a),sum(t['same_screen']for t in a),*[max(t[k] for t in a)for k in ['changed','over1','over5','over32','maximum','mean']])
print('all',len(rows),sum(t['same_screen']for t in rows),*[sum(t[k]for t in rows)for k in ['changed','over1','over5','over32']],max(t['maximum']for t in rows))
