"""Look for counterexamples to a paging explanation. The 105 ms / 100 page
cutoff follows the previous #12 investigation, not an acceptance threshold.
Count each increment at its readout endpoint. Do not infer a specific resource.
"""
from pathlib import Path
import csv,json,gzip,io,bisect,datetime,collections,math,sys
def read(root,write=False):
 root=Path(root)
 def obj(path):
  return json.loads(path.read_bytes())
 def data(path):
  if path.suffix=='.gz':return gzip.open(path,'rt',encoding='utf8')
  return path.open(encoding='utf8')
 def samples(path,page,gpu):
  values=[]
  with data(path)as f:
   reader=csv.reader(f)
   keys=next(reader)
   ix=[keys.index(x)for x in ('epoch_ms','probe_ms',page,gpu,'host_swapin','host_swapout')]
   for row in reader:values.append(tuple(float(row[i])for i in ix))
  stamps=[r[0]for r in values]
  assert all(a<b for a,b in zip(stamps,stamps[1:]))
  return (stamps,values)
 def field():
  path=root/'field/raw'
  if (path/'rounds.jsonl.gz').is_file():
   with data(path/'rounds.jsonl.gz')as f:
    for line in f:yield json.loads(line)
  else:
   for f in sorted(path.glob('round-*.json')):yield obj(f)
 flat=[];notable=[];coverage=[]
 names='phase shift_ms tag trial start_ms end_ms pageins gpu_pageins swapin swapout readings max_poll_gap_ms max_cost_ms interval_peak_ms over25 over100'.split()
 def series(method,tag,num,gaps,t0,src):
  t,rows=src
  assert t[0]<t0 and t[-1]>t0+gaps[-1][0]
  times=[q[0]for q in gaps]
  assert times==sorted(times)
  duration=gaps[-1][0]
  for shift in (0,52.5):
   count=math.floor((duration-shift)/105)
   assert count>0
   boundary=shift+count*105
   impact=0;records=0;poor=0
   for k in range(count):
    start=shift+105*k;end=start+105
    # Each completed interval is assigned to the window of its endpoint.
    a,b=bisect.bisect_right(times,start),bisect.bisect_right(times,end)
    dur=[v for _,v in gaps[a:b]]
    i,j=bisect.bisect_right(t,t0+start)-1,bisect.bisect_right(t,t0+end)-1
    assert 0<=i<=j<len(t)
    page,gpu,si,so=[int(rows[j][m]-rows[i][m])for m in range(2,6)]
    assert min(page,gpu,si,so)>=0
    poll=max([t[l]-t[l-1]for l in range(i+1,j+1)]+[t0+end-t[j]])
    cost=max([rec[1] for rec in rows[i:j+1]])
    peak=max(dur,default=0)
    records+=len(dur)
    impact+=sum(x>25 for x in dur)
    poor+=int(poll>25 or cost>25)
    flat.append((method,shift,page>=100,gpu>=100,peak,poll,cost,len(dur)))
    if page>=100 or gpu>=100 or peak>25 or poll>25 or cost>25 or not dur:
     notable.append(dict(zip(names,[method,shift,tag,num,start,end,page,gpu,si,so,j-i,round(poll,3),round(cost,3),peak if dur else '',sum(x>25 for x in dur),sum(x>100 for x in dur)])))
   assert records==sum(shift<x<=boundary for x in times)
   coverage.append(dict(phase=method,shift_ms=shift,tag=tag,trial=num,active_ms=duration,first_boundary_ms=shift,last_boundary_ms=boundary,windows=count,delayed_measurements=poor,all_intervals=len(gaps),inside_intervals=records,outside_intervals=len(gaps)-records,outside_over25=sum(dt>25 for _,dt in gaps)-impact))
 path=root/'field/raw/telemetry.csv'
 if not path.exists():path=path.with_suffix('.csv.gz')
 src=samples(path,'r0_pageins','r1_pageins')
 for n,r in enumerate(field(),1):
  t0=datetime.datetime.fromisoformat(r['date'].replace('Z','+00:00')).timestamp()*1000
  series('field','ordinary30',n,r['gaps'],t0,src)
 del src
 matches=root/'matched/raw'
 files=sorted(matches.glob('*.json.gz'))
 assert len(files)==9
 for f in files:
  tag=f.name.split('.')[0];phase=tag[:-1]
  with data(f)as file:rows=json.load(file)
  for n in range(1,5):
   key='-'+str(n);sample=rows['auto'+key];slots=rows['slots'+key]
   roles={q['role']:'r'+str(q['slot'])+'_pageins'for q in slots['roles']if q['exists']}
   src=samples(matches/tag/('counts'+key+'.csv.gz'),roles['page'],roles['GPU'])
   series(phase,tag,n,sample['gaps'],slots['epoch'],src)
 summary=[]
 for method in ('field','game','lite','plain'):
  for offset in (0,52.5):
   allgroup=[e for e in flat if e[0]==method and e[1]==offset]
   assert len(allgroup)==sum(e['windows']for e in coverage if e['phase']==method and e['shift_ms']==offset)
   for typ,idx in [('page',2),('GPU',3)]:
    for high in [True,False]:
     group=[x for x in allgroup if x[idx]==high]
     summary.append(dict(phase=method,shift_ms=offset,process=typ,pageins='>=100' if high else '<100',windows=len(group),
        ended_over25=sum(q[4]>25 for q in group),ended_over100=sum(q[4]>100 for q in group),
        none_ended=sum(q[7]==0 for q in group),delayed_measurements=sum(q[5]>25 or q[6]>25 for q in group),
        peak_ms=max((q[4]for q in group),default='')))
 for filename,rows,fields in [('all-windows',summary,list(summary[0])),('window-coverage',coverage,list(coverage[0])),('window-examples',notable,names)]:
  file=root/'diagnostics'/(filename+'.csv')
  if write:
   with file.open('x',encoding='utf-8-sig',newline='')as stream:
    out=csv.DictWriter(stream,fieldnames=fields,lineterminator='\n')
    out.writeheader();out.writerows(rows)
  assert [{k:str(v)for k,v in row.items()}for row in rows]==list(csv.DictReader(file.open(encoding='utf-8-sig')))
 print('计数器对照',len(flat),'窗，含平移复核。高调入、长帧或计时不稳',len(notable),'窗。')
 return summary
if __name__=='__main__':read(sys.argv[1],True)
