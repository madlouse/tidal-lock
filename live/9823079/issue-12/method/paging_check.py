"""Use the ISO time captured at the beginning of each local round.
Take wide windows because the macOS epoch and the browser monotonic origin drift.
"""
from pathlib import Path
import csv,json,datetime,gzip,sys
from bisect import bisect_left,bisect_right
def save(directory,build):
 root=Path(directory); raw=root/'field/raw'
 def games():
  if (raw/'rounds.jsonl.gz').exists():
   with gzip.open(raw/'rounds.jsonl.gz','rt',encoding='utf8')as f:
    for line in f:yield json.loads(line)
  else:
   for p in sorted(raw.glob('round-*.json')):yield json.loads(p.read_bytes())
 names=['epoch_ms','probe_ms','host_swapin','host_swapout','r0_pageins','r1_pageins','r2_pageins']
 def source():
  if (raw/'telemetry.csv.gz').exists():return gzip.open(raw/'telemetry.csv.gz','rt')
  return (raw/'telemetry.csv').open()
 with source()as f:
  table=csv.reader(f);cols=next(table);find=[cols.index(x)for x in names]
  rows=[[float(row[j])for j in find]for row in table]
 t=[row[0]for row in rows]
 assert all(a<b for a,b in zip(t,t[1:]))
 delays=[];align=[]
 for d in games():
  t0=datetime.datetime.fromisoformat(d['date'].replace('Z','+00:00')).timestamp()*1000
  for stop,gap in d['gaps']:
   if gap<=25:continue
   for r in [0,25,100]:
    start=stop-gap
    i=bisect_right(t,t0+start-r)-1
    j=bisect_left(t,t0+stop+r)
    assert 0<=i<j<len(rows)
    counters={names[k]:int(rows[j][k]-rows[i][k])for k in range(2,len(names))}
    delays.append(dict(round=d['meta']['number'],start_ms=round(start,2),gap_ms=gap,pad_ms=r,span_ms=round(t[j]-t[i],2),max_poll_interval_ms=round(max(t[h+1]-t[h]for h in range(i,j)),2),max_sampler_cost_ms=round(max(a[1]for a in rows[i:j+1]),2),**counters))
  align.append((d['meta']['number'],t0,t0+d['gaps'][-1][0]))
 stalls=[]
 for i,row in enumerate(rows):
  if row[1]<=25:continue
  num=next(((j,lo,hi)for j,lo,hi in align if lo<row[0]+row[1] and hi>row[0]),None)
  stamp=datetime.datetime.fromtimestamp(row[0]/1000,datetime.timezone.utc).isoformat(timespec='milliseconds')
  stalls.append(dict(sampler_start=stamp,runtime_ms=round(row[1],2),near_round=num[0]if num else'',near_ms=round(row[0]-num[1],2)if num else''))
 for file,values,headers in [('paging-sensitive',delays,'round start_ms gap_ms pad_ms span_ms max_poll_interval_ms max_sampler_cost_ms host_swapin host_swapout r0_pageins r1_pageins r2_pageins'),('sampler-time',stalls,'sampler_start runtime_ms near_round near_ms')]:
  p=root/'diagnostics'/(file+'.csv')
  if build:
   with p.open('w',encoding='utf-8-sig',newline='')as handle:
    w=csv.DictWriter(handle,fieldnames=headers.split(),lineterminator='\n')
    w.writeheader();w.writerows(values)
  with p.open(encoding='utf-8-sig')as handle:assert list(csv.DictReader(handle))==[{k:str(v)for k,v in a.items()}for a in values]
 print('时钟敏感性核对',len(delays)//3,'异常间隔，采集器本身超过 25 ms',len(stalls),'次')
if __name__=='__main__':save(sys.argv[1],True)
