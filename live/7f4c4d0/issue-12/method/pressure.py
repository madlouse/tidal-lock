"""Relate each interval endpoint to the two bracketing readings of the host field.
Record only the actual samples (host_sample == sample), not stale repeated values.
The procedure reports associations and missing observations, not a causal estimate.
"""
import csv,gzip,json,datetime,collections,math,sys
from pathlib import Path
from bisect import bisect_right,bisect_left
def read(root,write=False):
 root=Path(root).resolve()
 def get(p):
  if p.suffix=='.gz':return json.loads(gzip.decompress(p.read_bytes()))
  return json.loads(p.read_bytes())
 def table(file,items):
  path=root/'diagnostics'/(file+'.csv')
  if write:
   with path.open('x',encoding='utf-8-sig',newline='')as o:
    out=csv.DictWriter(o,fieldnames=list(items[0]),lineterminator='\n')
    out.writeheader();out.writerows(items)
  assert [{k:str(v)for k,v in d.items()}for d in items]==list(csv.DictReader(path.open(encoding='utf-8-sig')))
 def series(path,page='r0',gpu='r1'):
  data=[]
  with (gzip.open(path,'rt')if path.suffix=='.gz'else path.open())as f:
   rows=csv.reader(f);h=next(rows)
   ix=[h.index(k)for k in ['epoch_ms','pressure',page+'_pageins',gpu+'_pageins','host_swapin','host_swapout']]
   assert h[0]=='sample'and h[3]=='host_sample'
   for row in rows:
    if row[0]==row[3]:data.append((float(row[ix[0]]),*[int(row[j])for j in ix[1:]]))
  ts=[r[0]for r in data]
  assert len(ts)>=2 and all(a<b for a,b in zip(ts,ts[1:]))
  return ts,data
 def epoch(r):
  return datetime.datetime.fromisoformat(r['date'].replace('Z','+00:00')).timestamp()*1000
 sums=collections.defaultdict(list);events=[];large=[];coverage=[]
 def add(method,profile,num,telem,start,gaps):
  ts,rows=telem
  times=[x for x,dt in gaps]
  stop=times[-1]
  for align in (0,-25,25):
   origin=start+align
   first=bisect_left(ts,origin)
   last=bisect_right(ts,origin+stop)-1
   assert 0<=first<last<len(ts)
   lost=0;seen=0;measured=0
   for j in range(first+1,last+1):
    l=ts[j-1]-origin;u=ts[j]-origin
    a=bisect_right(times,l);b=bisect_right(times,u)
    inside=gaps[a:b]
    peak=max((v for t,v in inside),default=0)
    seen+=b-a;measured+=sum(v>25 for t,v in inside)
    f=rows[j-1][1];t=rows[j][1]
    change='rise'if f<t else 'fall'if f>t else 'stable'+str(f)
    page,gpu,si,so=[a-b for a,b in zip(rows[j][2:],rows[j-1][2:])]
    sums[method,align,change].append((peak,u-l,page,gpu,b-a))
    if align==0 and (f!=t or peak>25 or page>=100 or gpu>=100 or not inside):
     events.append(dict(test=method,tag=profile,round=num,start_ms=round(l,3),stop_ms=round(u,3),span_ms=round(u-l,3),before=f,after=t,change=change,pageins=page,gpu_pageins=gpu,swapin=si,swapout=so,count=len(inside),peak_ms=peak or '',over25=sum(v>25 for t,v in inside)))
   if align==0:
    coverage.append(dict(test=method,tag=profile,round=num,windows=last-first,active_ms=stop,first_host_ms=round(ts[first]-origin,3),last_host_ms=round(ts[last]-origin,3),intervals=len(gaps),excluded=len(gaps)-seen,excluded_over25=sum(v>25 for _,v in gaps)-measured))
   for end,v in gaps:
    if v<=25:continue
    begin=end-v
    i=bisect_right(ts,origin+begin)-1;j=bisect_left(ts,origin+end)
    if i<0 or j>=len(ts):continue
    levels=[r[1]for r in rows[i:j+1]]
    keys=['rise'if a<b else'fall'if a>b else'flat'for a,b in zip(levels,levels[1:])]
    large.append(dict(test=method,tag=profile,round=num,offset=align,start_ms=round(begin,3),stop_ms=end,gap_ms=v,first_host_ms=round(ts[i]-origin,3),last_host_ms=round(ts[j]-origin,3),pressure=' > '.join(map(str,levels)),rise=int('rise'in keys),fall=int('fall'in keys),pageins=rows[j][2]-rows[i][2],gpu_pageins=rows[j][3]-rows[i][3],swapin=rows[j][4]-rows[i][4],swapout=rows[j][5]-rows[i][5]))
 base=root/'field/raw'
 if (base/'rounds.jsonl.gz').exists():
  with gzip.open(base/'rounds.jsonl.gz','rt')as f:rounds=[json.loads(r)for r in f]
  telem=series(base/'telemetry.csv.gz')
 else:
  rounds=[get(p)for p in sorted(base.glob('round-*.json'))]
  telem=series(base/'telemetry.csv')
 for n,r in enumerate(rounds,1):add('field','ordinary30',n,telem,epoch(r),r['gaps'])
 del rounds
 for letter in 'ABC':
  q=root/'exit-study/raw'/letter
  d=get(q/'sprint.json.gz')
  telem=series(q/'telemetry.csv.gz')
  for j in range(1,13):
   r=d['round-%03d'%j];add('exit',letter,j,telem,epoch(r),r['gaps'])
 base=root/'matched/raw'
 for path in sorted(base.glob('*.json.gz')):
  label=path.name.split('.')[0];d=get(path)
  for i in range(1,5):
   s=d['slots-'+str(i)]
   roles={z['role']:'r'+str(z['slot'])for z in s['roles']if z['exists']}
   telem=series(base/label/('counts-%d.csv.gz'%i),roles['page'],roles['GPU'])
   add(label[:-1],label,i,telem,s['epoch'],d['auto-'+str(i)]['gaps'])
 summary=[]
 for (mode,align,change),values in sorted(sums.items()):
  g=[t[0]for t in values]
  summary.append(dict(test=mode,offset=align,change=change,windows=len(g),seconds=round(sum(r[1]for r in values)/1e3,3),no_endpoint=g.count(0),over25=sum(v>25 for v in g),over50=sum(v>50 for v in g),over100=sum(v>100 for v in g),peak_ms=max(g),page_ge100=sum(r[2]>=100 for r in values),gpu_ge100=sum(r[3]>=100 for r in values)))
 assert len(coverage)==get(root/'findings.json')['field']['rounds']+72
 for name,items in [('host-pressure',summary),('host-windows',events),('host-long',large),('host-coverage',coverage)]:table(name,items)
 print('系统压力实际读数，已核对',len(coverage),'轮，完整采样窗',sum(e['windows']for e in coverage))
 return summary
if __name__=='__main__':read(sys.argv[1],True)
