"""Overlay full browser long-frame durations on the unmodified active intervals.
Does not treat a LoAF or action response as an additional scene gap.
"""
import csv, json, collections, sys, gzip
from pathlib import Path
def read(root, f):
 return json.loads((root/f).read_bytes())
def table(root, f):
 with (root/f).open(encoding='utf-8-sig') as src:return list(csv.DictReader(src))
def values(root):
 def get(f):return read(root,f)
 def rows(f):return table(root,f)
 def iter_field():
  directory=root/'field/raw'
  file=directory/'rounds.jsonl.gz'
  if file.is_file():
   with gzip.open(file, 'rt', encoding='utf-8')as f:
    for row in f:yield json.loads(row)
  else:
   for f in sorted(directory.glob('round-*.json')):yield get(f)
 def f(v):return round(v,2)
 def name(x):
  if not x:return ''
  if 'key'in x:return x['key']+' '+x['action']
  return (x.get('held') or '')+' '+x['kind']
 def adjacent(t,obj):
  if obj['inputs']:return min(obj['inputs'],key=lambda s:abs(t-s['at']))
 records=rows('diagnostics/browser-over-100.csv')
 index=collections.defaultdict(list)
 for e in records:
  if e['sample']:index[e['method'],e['profile'],int(e['sample'])].append(e)
 contacts=[];outliers=[]
 def sample(mode,group,num,offset,obj):
  raw=obj['gaps'];duration=raw[-1][0]
  for e in index[mode,group,num]:
   base=float(e['start_ms'])-offset
   delay=float(e['duration_ms'])
   assert abs(base-float(e['offset_ms']))<.11
   end=base+delay
   lo=max(0,base);hi=min(duration,end)
   active=max(0,hi-lo)
   overlap=[dt for t,dt in raw if min(t,hi)>max(t-dt,lo)+.05]
   taps=[x for x in obj['inputs']if lo<=x['at']<=hi]
   contacts.append(dict(method=mode,profile=group,sample=num,id=e['id'],start_ms=f(base),duration_ms=delay,active_overlap_ms=f(active),outside_ms=f(delay-active),longest_overlapping_gap_ms=max(overlap,default=''),actions=' | '.join(map(name,taps)),relation=e['relation'],source=e['source']))
  for t,dt in raw:
   if dt<=25:continue
   a=t-dt
   nearby=adjacent(a,obj)
   around=[x for x in obj['inputs']if a-200<=x['at']<=t+200]
   last=[x for x in obj.get('events',[])if isinstance(x,list) and len(x)>9 and isinstance(x[0],(int,float))and x[0]<=a]
   outliers.append(dict(method=mode,profile=group,sample=num,start_ms=f(a),end_ms=t,gap_ms=dt,nearest=name(nearby),nearest_minus_start_ms=f(nearby['at']-a)if nearby else'',within_200_ms=' | '.join(name(x)+' @'+str(x['at'])for x in around),last_hp=last[-1][1]if last else'',last_cue=last[-1][9]if last else''))
 for rec in rows('rig/camera.csv'):
  d=get('rig/source/'+rec['profile']+'/'+rec['file'])
  sample('fixed',rec['profile'],int(rec['trial']),float(rec['offset_ms']),d)
 for ch in 'ABC':
  group='live'+ch
  for j in range(1,5):
   d=get('mouse/source/'+group+'/shot-'+str(j)+'.json')
   sample('mouse',group,j,d['start'],d)
 if (root/'field/raw').exists():
  for v in iter_field():sample('field','ordinary30',v['meta']['number'],v['start'],v)
 assert len(contacts)==sum(bool(r['sample'])for r in records)
 return contacts,outliers
def check(root,create=False):
 contacts,spikes=values(root.resolve())
 for file,rr,fields in [
  ('overlap','contacts','method profile sample id start_ms duration_ms active_overlap_ms outside_ms longest_overlapping_gap_ms actions relation source'),
  ('scene-over-25','spikes','method profile sample start_ms end_ms gap_ms nearest nearest_minus_start_ms within_200_ms last_hp last_cue')]:
  path='diagnostics/'+file+'.csv'
  items=contacts if rr=='contacts'else spikes
  if create:
   with (root/path).open('w',encoding='utf-8-sig',newline='')as out:
    t=csv.DictWriter(out,fieldnames=fields.split(),lineterminator='\n')
    t.writeheader();t.writerows(items)
  saved=table(root,path)
  assert [{k:str(a)for k,a in e.items()}for e in items]==saved,path
 return contacts,spikes
if __name__=='__main__':
 contacts,outliers=check(Path(sys.argv[1]),True)
 print('scene gaps above 25',collections.Counter(a['method']for a in outliers),'LoAF >100 with active overlap >25',[(a['profile'],a['sample'],a['duration_ms'],a['active_overlap_ms'])for a in contacts if a['active_overlap_ms']>25])
