import csv,json,re,math,statistics as s
from pathlib import Path
r=Path('prod')/(Path(__file__).resolve().parent/'revision').read_text().splitlines()[0][:7]
def rows(name):return list(csv.DictReader((r/'summary'/(name+'.csv')).open(encoding='utf-8-sig')))
def values(a,k):return [float(t[k]) for t in a]
def stats(a,k):
 v=sorted(values(a,k))
 return {u:round(i,2) for u,i in zip(('min','median','p95','max'),(v[0],s.median(v),v[math.ceil(.95*len(v))-1],v[-1]))}
fixed=rows('fixed')
entries=[]
for run in ['cold1','cold2','cold3','first1','first2','first3','soak']:
 log=(r/run/'log.txt').read_text()
 assert all(k not in log for k in [' ERROR ',' FAIL ',' CRASH '])
 gpu=json.loads((r/run/'gpu.json').read_text())
 assert 'Metal Renderer: Apple M4' in gpu['renderer'] and gpu['status']['webgl']=='enabled'
 d={'profile':run,'browser':gpu['version'],'renderer':gpu['renderer'],'soloEntry_ms':None}
 if run.startswith('cold'):
  d['soloEntry_ms']=int(re.search(r' first (\d+) ',log).group(1))
  assert len([x for x in fixed if x['file'].startswith(run+'/')])==9
 entries.append(d)
with (r/'summary/profiles.csv').open('w',encoding='utf-8-sig') as out:
 writer=csv.DictWriter(out,fieldnames=list(entries[0]));writer.writeheader();writer.writerows(entries)
print('lobby',[e['soloEntry_ms'] for e in entries[:3]])
assert len(fixed)==30 and len(rows('mouse'))==3
for x in fixed:assert json.loads((r/x['file']).read_text())['base']=='a9078df8caa7b0a3a72f17283235947cf13b79bd53ec8b697374ce26663fcc90'
for group in ['cold','soak']:
 a=[x for x in fixed if x['file'].startswith(group)]
 shots=[x for x in rows('inputs') if x['file'].startswith(group) and x['kind']=='fire']
 print(group,len(a),len(shots),{k:stats(shots,k) for k in ['receipt','drawn']})
 print([(x['file'],x['firstReceipt'],x['firstDrawn']) for x in a if 'auto-0' in x['file'] or group=='soak'])
print('long counts')
for k in sorted(set(x['metric'] for x in rows('over100'))):
 a=[x for x in rows('over100') if x['metric']==k]
 print(k,len(a),stats(a,'duration_ms'))
for f in ('fixed','raids','mouse'):
 a=rows(f)
 print(f,len(a),min(values(a,'hz')),max(values(a,'p95')),max(values(a,'maxGap')),stats(a,'entryMs') if f!='mouse' else '')
 assert min(values(a,'hz'))>=60 and max(values(a,'p95'))<=25
assert sum(values(rows('raids'),'activeMs'))>=600000
