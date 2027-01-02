"""Match game scene intervals by their ending timestamp; retain edges outside ordinary play separately."""
import sys,json,csv,math,statistics,collections
from array import array
from bisect import bisect_left,bisect_right
from pathlib import Path
from datetime import datetime
source=Path(sys.argv[1])
dest=Path(sys.argv[2]);dest.mkdir(parents=True,exist_ok=True)
def read(p):return json.loads(p.read_text())
def table(name,items):
 if not items:return
 with (dest/(name+'.csv')).open('w',encoding='utf-8-sig')as f:
  w=csv.DictWriter(f,fieldnames=list(items[0]));w.writeheader();w.writerows(items)
def r(x):return round(x,3)
def q(x,k=.95):return sorted(x)[math.ceil(len(x)*k)-1]
def convert(x):return datetime.fromisoformat(x.replace('Z','+00:00')).timestamp()*1000
def bucket(v):return '0' if v<1 else '1–9'if v<10 else '10–99'if v<100 else '100+'
roles=read(source/'roles.json')
assert [i['role']for i in roles['roles']]==['page','GPU','browser']
assert all(i['exists']for i in roles['roles'])
origin=roles['before']['origin']
assert origin==roles['after']['origin']
shifts=[v['wall']-(origin+v['time'])for v in (roles['before'],roles['after'])]
fields=['epoch_ms','clock_ms','probe_ms','pressure','host_pagein','host_swapin','host_swapout']
variables=['valid','pageins','faults','csw','cpu_ms','sys_ms','read','footprint']
for slot in range(3):fields+=['r'+str(slot)+'_'+key for key in variables]
vec={k:array('d')for k in fields}
with (source/'telemetry.csv').open()as fi:
 t=csv.reader(fi);header=next(t)
 access=[(vec[k].append,header.index(k)) for k in fields]
 for n,record in enumerate(t):
  assert n==int(record[0])
  for fn,i in access:fn(float(record[i]))
v=vec;ts=v['epoch_ms'];tc=v['clock_ms']
assert len(ts)>10
drifts=[(a-b)-(ts[0]-tc[0])for a,b in zip(ts,tc)]
for i in range(3):assert min(v['r%d_valid'%i])==1
deltas=[b-a for a,b in zip(ts,ts[1:])]
assert min(deltas)>0
agreement=[]
for a in roles['roles']:
 slot=a['slot']
 var=v['r%d_cpu_ms'%slot]
 delta=var[-1]-var[0]
 agreement.append(dict(process=a['role'],cdp_ms=a['cdp_ms'],counter_ms=r(delta),diff_ms=r(delta-a['cdp_ms'])))
table('cpu',agreement)
meta=dict(samples=len(ts),elapsed_ms=r(ts[-1]-ts[0]),median_ms=r(statistics.median(deltas)),p95_ms=r(q(deltas)),max_ms=r(max(deltas)),max_clock_shift=r(max(map(abs,drifts))),start_skew=r(shifts[0]),end_skew=r(shifts[1]),p95_probe_ms=r(q(v['probe_ms'])),max_probe_ms=r(max(v['probe_ms'])),cost_pct=r(100*sum(v['probe_ms'])/(ts[-1]-ts[0])),levels=sorted(set(v['pressure'])),host_swap_in=int(v['host_swapin'][-1]-v['host_swapin'][0]),host_swap_out=int(v['host_swapout'][-1]-v['host_swapout'][0]))
print('clocks',meta)
(dest/'sample.json').write_text(json.dumps(meta,indent=2)+'\n')
stat=[];labels=[];stalls=[];edges=[];origins=[]
for path in sorted(source.glob('round-*.json')):
 d=read(path);rr=d['meta']['number'];start=d['start']+origin
 dateskew=r(convert(d['date'])-start)
 origins.append(dateskew)
 ends=[u for u,z in d['gaps']];gaps=[z for u,z in d['gaps']]
 lo=bisect_right(ts,start)-1;hi=bisect_left(ts,start+ends[-1])
 assert 0<=lo<hi<len(ts)
 def window(i,j):
  a=ts[i]-start;b=ts[j]-start
  l=bisect_right(ends,a);h=bisect_right(ends,b)
  vals=gaps[l:h]
  row=dict(round=rr,mode=d['meta']['mode'],left_ms=r(a),right_ms=r(b),duration_ms=r(b-a),edge=int(a<0 or b>ends[-1]),date_skew_ms=dateskew,frames=h-l,max_end_ms=max(vals,default=0),max_overlap_ms=max(gaps[l:min(h+1,len(gaps))],default=0),gt25=sum(g>25 for g in vals),gt100=sum(g>100 for g in vals),pressure=int(v['pressure'][i]))
  for k,title in enumerate(('page','GPU','browser')):
   for field in ('cpu_ms','sys_ms','pageins','csw','read','faults'):
    col=v['r'+str(k)+'_'+field]
    row[title+'_'+field]=r(col[j]-col[i])
   mem=v['r'+str(k)+'_footprint']
   row[title+'_footprint_mib']=r(mem[j]/1048576)
  return row
 for i in range(lo,hi,8):
  data=window(i,min(hi,i+8))
  stat.append(data)
  if data['edge']:edges.append(data)
  if data['page_pageins']>=100:labels.append(data)
 for end,gap in d['gaps']:
  if gap<=25:continue
  left=bisect_right(ts,start+end-gap-1.5)-1;right=bisect_left(ts,start+end+1.5)
  assert 0<=left<right<len(ts)
  row=window(left,right)
  row.update(event_start_ms=r(end-gap),event_stop_ms=end,gap_ms=gap)
  stalls.append(row)
print('n windows',len(stat),'edge',len(edges),'skew',min(origins),max(origins),'slow',len(stalls),'high',len(labels))
assert len(stalls)==sum(v['gt25']for v in stat)
assert len(origins)==read(source/'result.json')['rounds']
assert len(stat)>len(edges)
for prefix,seq in [('all',stat),('interior',[row for row in stat if not row['edge']])]:
 groups=[]
 for cat in ['0','1–9','10–99','100+']:
  items=[a for a in seq if bucket(a['page_pageins'])==cat]
  if not items:continue
  groups.append(dict(pageins=cat,windows=len(items),seconds=r(sum(a['duration_ms']for a in items)/1000),frames=sum(a['frames']for a in items),p95_end_ms=q([a['max_end_ms']for a in items]),max_end_ms=max(a['max_end_ms']for a in items),gt25=sum(a['gt25']for a in items),slow_windows=sum(a['gt25']>0 for a in items),gt100=sum(a['gt100']for a in items),overlap25=sum(a['max_overlap_ms']>25 for a in items)))
 table('buckets-'+prefix,groups)
 print(prefix,[(a['pageins'],a['windows'],a['slow_windows'],a['gt100'])for a in groups])
table('windows',stat);table('high',labels);table('over25',stalls)
for name,series in [('page',0),('GPU',1),('browser',2)]:
 a=vec['r'+str(series)+'_footprint']
 print(name,'initial / final / peak (MiB)',[r(t/1048576)for t in (a[0],a[-1],max(a))])
if meta['max_clock_shift']>3 or max(map(abs,shifts+origins))>5:print('CHECK CLOCK: do not assign subwindow precision')
