"""Align host-wide macOS VM statistics with ordinary gameplay. Never assign causality from this table."""
from pathlib import Path
import bisect,collections,csv,json,math,sys
src,dest=map(Path,sys.argv[1:3])
dest.mkdir(parents=True,exist_ok=True)
def trace(name):return [json.loads(s)for s in name.read_text().splitlines() if s.strip()]
def stats(label,rows):
 if rows:
  with (dest/(label+'.csv')).open('w',encoding='utf-8-sig')as stream:
   writer=csv.DictWriter(stream,fieldnames=list(rows[0]))
   writer.writeheader();writer.writerows(rows)
def q(values,p=.95):return sorted(values)[math.ceil(len(values)*p)-1]
def r(t):return round(t,3)
def normalize(source,target):
 seq=list(csv.DictReader(source.open()))
 metrics=['pages_in','pages_out','decompress','compress','swap_in','swap_out']
 base=seq[0];last=base;clean=[]
 for a in seq[1:]:
  diffs={key:int(a[key])-int(last[key])for key in metrics}
  assert min(diffs.values())>=0
  clean.append(dict(begin_ms=last['epoch_ms'],end_ms=a['epoch_ms'],span_ms=r(float(a['monotonic_ms'])-float(last['monotonic_ms'])),level=a['pressure'],**diffs,call_ms=a['call_ms']))
  last=a
 with target.open('w')as f:
  writer=csv.DictWriter(f,fieldnames=list(clean[0]))
  writer.writeheader();writer.writerows(clean)
if len(sys.argv)==4:
 normalize(Path(sys.argv[3]),dest/'counters.csv')
 samples=list(csv.DictReader((dest/'counters.csv').open()))
else:
 samples=list(csv.DictReader((src/'counters.csv').open()))
origin=next(v['origin']for v in trace(src/'observer.ndjson')if v['type']=='pageshow')
if (src/'trials').is_dir():rounds=[v for p in sorted((src/'trials').glob('*.ndjson'))for v in trace(p)]
else:rounds=[json.loads(p.read_text())for p in sorted(src.glob('round-*.json'))]
times=[float(v['end_ms'])for v in samples]
diffs=[float(v['span_ms'])for v in samples]
wall=[float(v['end_ms'])-float(v['begin_ms'])for v in samples]
assert all(n>0 for n in diffs+wall)
assert all(v['end_ms']==w['begin_ms']for v,w in zip(samples,samples[1:]))
assert all(abs(a-b)<20 for a,b in zip(diffs,wall))
last_end=0
data=collections.defaultdict(list)
events=[]
for n,d in enumerate(rounds,1):
 t0=origin+d['start']
 assert t0>last_end and t0>float(samples[0]['begin_ms'])
 for t,gap in d['gaps']:
  last_end=t0+t
  if last_end>times[-1]:
   assert not (src/'result.json').is_file(),'VM coverage stopped before session end'
   continue
  idx=bisect.bisect_left(times,last_end)
  start_idx=bisect.bisect_right(times,last_end-gap)
  assert idx>=start_idx>=0
  v=samples[idx]
  data['all'].append(gap)
  data['level_'+v['level']].append(gap)
  data['swapin_seen'if int(v['swap_in'])else'no_swapin'].append(gap)
  data['swapout_seen'if int(v['swap_out'])else'no_swapout'].append(gap)
  if gap<=25:continue
  touched=samples[start_idx:idx+1]
  def delta(key):return sum(int(a[key])for a in touched)
  events.append(dict(round=n,start=r(t-gap),end=t,gap_ms=gap,levels='/'.join(sorted(set(a['level']for a in touched))),bins=len(touched),covered_ms=r(sum(float(a['span_ms'])for a in touched)),pages_in=delta('pages_in'),pages_out=delta('pages_out'),decompress=delta('decompress'),compress=delta('compress'),swap_in=delta('swap_in'),swap_out=delta('swap_out')))
summary=[]
for key,L in sorted(data.items()):
 summary.append(dict(group=key,intervals=len(L),seconds=r(sum(L)*.001),p95_ms=q(L),peak_ms=max(L),gt25=sum(t>25 for t in L),gt50=sum(t>50 for t in L),gt100=sum(t>100 for t in L)))
if (src/'result.json').is_file():
 assert len(data['all'])==sum(len(d['gaps'])for d in rounds)
 assert len(events)==sum(z>25 for z in data['all'])
print('bins',len(samples),'ms',min(diffs),q(diffs),max(diffs),'max clock drift per sample ms',r(max(abs(a-b)for a,b in zip(diffs,wall))))
print('query time (ms) p95',q([float(v['call_ms'])for v in samples]))
for x in summary:print(*x.values())
stats('host',summary)
stats('intervals',events)
