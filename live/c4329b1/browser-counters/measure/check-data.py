import csv,json,math,statistics
from pathlib import Path
def rows(key):
 return list(csv.DictReader((Path('proof')/(key+'.csv')).open(encoding='utf-8-sig')))
trials=rows('trials')
gaps=rows('intervals')
shots=rows('shot')
actions=rows('long-actions')
profiles=rows('profiles')
assert len(trials)==27 and len(shots)==108 and len(profiles)==81
def q(a,p=.95):
 return sorted(a)[math.ceil(len(a)*p)-1] if len(a) else None
def sub(group,items):return [r for r in items if r['group']==group]
def nums(field,items):return [float(r[field])for r in items if r[field]]
def rp(v):return round(v,3)
def col(f,l):return [min(nums(f,l)),q(nums(f,l)),max(nums(f,l))]
for g in ('game','plain','lite'):
 t=sub(g,trials);p=sub(g,shots)
 assert len(t)==9
 print(g,len(t),'scene /s',rp(1000*sum(nums('scene_n',t))/sum(nums('active_ms',t))),'min',min(nums('hz',t)),'p95(max)',max(nums('p95',t)),'max',max(nums('peak',t)))
 print('sample p95 cost/delta max',max(nums('probe_p95_ms',t)),max(nums('sampling_p95_ms',t)),'max cost',max(nums('probe_max_ms',t)))
 if p:
  first=[r for r in p if r['num']=='1']
  assert len(p)==54 and len(first)==9
  print('shoot',col('receipt',p),col('drawn',p),'first',col('receipt',first),col('drawn',first))
  print('open',col('entry_lobby_ms',t),col('entry_range_ms',t))
print('precision max',*[max(nums(k,trials))for k in ['skew','span','drift','clock_delta','probe_max_ms','sampling_max_ms']])
print('over100 actions',len(actions),set(r['kind']for r in actions),'max overlapping scene',max(nums('scene',actions)))
print('cdp surrounds',min(float(r['cdp_envelope_ms'])-float(r['native_all_ms'])for r in profiles),max(float(r['cdp_envelope_ms'])-float(r['native_all_ms'])for r in profiles))
print('sparse intervals')
for row in gaps:print(*(row[k]for k in ['browser','run','channel','start','stop','gap','page_pageins','GPU_pageins','measure_span']))
for v in rows('by-pages'):
 if v['role']=='page'and v['bucket']=='100+':print('100+ pages',v['group'],v['bins'],v['gt100'],v['slow'],v['slow_windows'])
print('comparison in time')
for v in gaps:
 if v['channel']!='scene':continue
 c=[r for r in rows('matching')if r['browser']==v['browser']and r['run']==v['run']and r['at_ms']==v['stop']and r['self']=='0']
 assert len(c)==8
 print(v['browser'],v['run'],v['gap'],max(nums('window_peak_ms',c)))
for t in trials:assert float(t['hz'])>=60 and float(t['p95'])<=25
