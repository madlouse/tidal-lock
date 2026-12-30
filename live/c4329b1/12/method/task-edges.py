"""Bound browser long tasks to the active interval. Overlaps across APIs must not be added."""
from pathlib import Path
import csv,sys,collections,math,statistics
p=Path(sys.argv[1])
def rows(name):
 return list(csv.DictReader((p/(name+'.csv')).open(encoding='utf-8-sig')))
active={r['file']:float(r['activeMs'])for name in ['fixed','raids','mouse'] for r in rows(name)}
output=[]
for row in rows('observer_tasks'):
 end=active[row['file']]
 start=float(row['start_ms'])
 stop=start+float(row['duration'])
 group='pre'if start<0 else 'after'if start>=end else 'to_end'if stop>end else 'inside'
 overlap=round(max(0,min(end,stop)-max(start,0)),2)
 output.append(dict(file=row['file'],api=row['type'],start_ms=start,stop_ms=round(stop,2),active_end_ms=end,category=group,overlap_ms=overlap))
with (p/'task-edges.csv').open('w',encoding='utf-8-sig')as f:
 w=csv.DictWriter(f,fieldnames=list(output[0]))
 w.writeheader();w.writerows(output)
print('count',len(output),collections.Counter(a['category']for a in output))
for group in sorted(set(x['category']for x in output)):
 matches=[a for a in output if a['category']==group]
 print(group,len(matches),max(a['overlap_ms']for a in matches))
r=rows('raids')
print('entry',r[0]['entryMs'],statistics.median(float(d['entryMs'])for d in r[1:]),max(float(d['entryMs'])for d in r[1:]))
lost=[r for r in rows('heal')if r['kits_before']==r['kits_end']]
print('before kit',len(lost),sum(int(d['escaped'])for d in lost),min(float(d['observed_after_key_ms'])for d in lost),max(float(d['observed_after_key_ms'])for d in lost))
