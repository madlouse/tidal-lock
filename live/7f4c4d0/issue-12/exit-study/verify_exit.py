"""Compare the approach to the exit with and without sprinting in that segment.
The standing observation windows are 12-18 m on the last HUD readout,
and the 500 ms window from 250 ms before through 250 ms after Shift release.
"""
import sys,json,math,io,datetime,csv,gzip,re,hashlib,collections
from pathlib import Path
from bisect import bisect_right,bisect_left
def check(root,build=False):
 root=Path(root).resolve()
 out=root/'exit-study'
 def js(path):return json.loads(path.read_bytes())
 def field():
  raw=root/'field/raw'
  if (raw/'rounds.jsonl.gz').exists():
   with gzip.open(raw/'rounds.jsonl.gz','rt',encoding='utf8')as f:
    for row in f:yield json.loads(row)
  else:
   for p in sorted(raw.glob('round-*.json')):yield js(p)
 def read_csv(path):return list(csv.DictReader(path.open(encoding='utf-8-sig')))
 def save(name,items):
  path=out/(name+'.csv')
  if build:
   with path.open('x',encoding='utf-8-sig',newline='')as f:
    w=csv.DictWriter(f,fieldnames=list(items[0]),lineterminator='\n')
    w.writeheader();w.writerows(items)
  assert [{k:str(v)for k,v in row.items()}for row in items]==read_csv(path)
 def at_event(q):
  if q is None:return ''
  a=re.search(r'(\d+) m',q[2])
  return int(a[1])if a else ''
 def peak(g):
  if g:return max(g)
  return ''
 def p95(g):
  if g:return sorted(g)[math.ceil(len(g)*.95)-1]
  return ''
 def telemetry(path):
  lines=[]
  with gzip.open(path,'rt')as f:
   reader=csv.reader(f);cols=next(reader)
   keys=['epoch_ms','probe_ms','r0_valid','r1_valid','r2_valid','r0_pageins','r1_pageins','r2_pageins','host_swapin','host_swapout']
   ix=[cols.index(k)for k in keys]
   for row in reader:lines.append([float(row[j])for j in ix])
  times=[row[0]for row in lines]
  assert all(a<b for a,b in zip(times,times[1:]))
  assert all(all(r[2:5])for r in lines)
  return times,lines
 builds=js(root/'builds.json');manifest=builds['published'];chrome=js(root/'machine.json')['chrome']
 records=[];detail=[];timings=[];assets=[];focus=[];long=[];sides=[]
 def assess(r,tag,cutoff,collector=None,events=()):
  meta=r['meta'];n=meta['number'];assert meta['mode']=='scout'
  study=collector!=None
  framecount=len(r['gaps']);total=r['gaps'][-1][0]
  assert not r['hidden'] and r['init']['focus']and r['init']['visible']and r['exit']['contextLost']and r['exit']['canvases']==0
  assert r['exit']['focus']and r['exit']['visible']and not r['exit']['connected'] and r['exit']['lost']==1
  assert r['dataset']['software']=='false' and r['dataset']['thread']=='page' and r['dataset']['requested']=='auto'
  assert r['init']['view']==('first'if meta['view']=='first'else'shoulder')
  shift=[x for x in r['inputs']if x['action']=='keyup'and x['key']=='ShiftLeft']
  if study:assert len(shift)==1 and shift[0]['trusted']
  release=shift[0]['at']if shift else None
  fire=[x for x in r['inputs']if x['action']=='keydown'and x['key']=='Space']
  assert len(fire)==(2 if meta['style']=='clear'else 0)
  assert all(x.get('receipt')!=None and x['trusted']for x in fire)
  stamp=[x[0]for x in r['events']];assert sorted(stamp)==stamp
  def last(t):
   j=bisect_right(stamp,t)-1
   return r['events'][j]if j>=0 else None
  def dist(t):return at_event(last(t))if t!=None else ''
  epoch=datetime.datetime.fromisoformat(r['date'].replace('Z','+00:00')).timestamp()*1000
  base=dict(batch=tag,trial=n,route=meta['style'],view=meta['view'],cutoff_m=cutoff)
  if study:
   clock,values=collector
   assert clock[0]<epoch and clock[-1]>epoch+total
   for e in events:
    if e['type']not in ['longtask','long-animation-frame']:continue
    start=e['start']-r['start'];finish=start+e['duration']
    if finish<=0 or start>=total:continue
    long.append(dict(**base,kind=e['type'],start_ms=round(start,2),duration_ms=round(e['duration'],2),overlap_ms=round(min(finish,total)-max(start,0),2)))
  groups=collections.defaultdict(list)
  for end,gap in r['gaps']:
   start=round(end-gap,2)
   current=last(start);m=at_event(current)
   onroad=m!='' and 12<=m<=18
   onrelease=release!=None and start<release+250 and end>release-250
   offset=round(end-release,2)if release!=None else ''
   if onroad:groups['road'].append(gap)
   if onrelease:groups['release'].append(gap)
   if onroad and not onrelease:groups['road_only'].append(gap)
   if onrelease and not onroad:groups['release_only'].append(gap)
   if onroad and onrelease:groups['both'].append(gap)
   if not onroad and not onrelease:groups['outside'].append(gap)
   groups['all'].append(gap)
   if gap>25:
    detail.append(dict(**base,start_ms=start,gap_ms=gap,age_of_hud_ms=round(start-current[0],2)if current else '',m=m,at_route=int(onroad),at_release=int(onrelease),end_minus_release_ms=offset,latest_view=current[6]if current else '',contact=current[8]if current else '',ammo=current[5]if current else ''))
    if study:
     lo=bisect_right(clock,epoch+start-25)-1;hi=bisect_left(clock,epoch+end+25)
     assert 0<=lo<hi<len(clock)
     fields=dict(zip(['pageins','gpu_pageins','browser_pageins','swapin','swapout'],[int(b-a)for a,b in zip(values[lo][5:],values[hi][5:])]))
     timings.append(dict(**base,start_ms=start,gap_ms=gap,span_ms=round(clock[hi]-clock[lo],3),cost_ms=round(max(v[1]for v in values[lo:hi+1]),3),**fields))
  hz=framecount*1000/total
  at13=next((e for e in r['events']if at_event(e)==13),None)
  play=dict(**base,entry_ms=r['entry'],active_ms=total,updates=framecount,callback_intervals=r['frames']-1,hz=round(hz,4),p95_ms=p95(groups['all']),peak_ms=peak(groups['all']),miss=int(hz<60 or p95(groups['all'])>25),released_ms=release if release!=None else '',m_before=dist(release),m_100ms_later=dist(release+100 if release!=None else None),view_at_13m=at13[6]if at13 else '',outcome=r['debrief']['caption'],shots=len(fire),ack_max_ms=peak([t['receipt']for t in fire]))
  for label in ['road','release','road_only','release_only','both','outside']:
   vals=groups[label]
   play[label+'_intervals']=len(vals)
   play[label+'_max_ms']=peak(vals)
  assert sum(play[k+'_intervals'] for k in ('road_only','release_only','both','outside'))==len(groups['all'])
  records.append(play)
  for label in ['road','release','road_only','release_only','both','outside','all']:sides.append((base,label,groups[label]))
 for r in field():
  if r['meta']['mode']=='scout':
   n=r['meta']['number']
   assess(r,'first54' if n<=54 else 'later',13)
 for offset,letter in enumerate('ABC'):
  raw=out/'raw'/letter
  with gzip.open(raw/'sprint.json.gz','rt',encoding='utf-8')as f:d=json.load(f)
  plan=d['design'];result=d['result'];hardware=d['gpu']
  assert hardware['headless']and 'Apple M4'in hardware['renderer']and hardware['version']==chrome
  assert plan['sha']==manifest['index.html'][1] and plan['profile']==offset
  assert len(d['status'])==14 and all(t['headless']for t in d['status'])
  assert not result['errors']and result['rounds']==len(plan['steps'])==12
  assert collections.Counter((row['cutoff'],row['style'])for row in plan['steps'])==collections.Counter({(distance,route):2 for distance in [9,13,21]for route in ('rush','clear')})
  assert [(x['role'],x['exists'])for x in d['roles']['roles']]==[('page',True),('GPU',True),('browser',True)]
  assert d['roles']['before']['origin']==d['roles']['after']['origin']
  for k,v in d['assets'].items():
   assert v==manifest[k][1];assets.append(dict(profile=letter,file=k,sha256=v))
  assert all(k in d['assets']for k in ['index.html'])
  ev=d['observer']
  for e in ev:
   if e['type']in ['blur','visibilitychange','pagehide']or not e['focus']or e['visible']!='visible':
    focus.append(dict(profile=letter,t=e['t'],kind=e['type']))
  counter=telemetry(raw/'telemetry.csv.gz')
  active=0
  for j,design in enumerate(plan['steps'],1):
   r=d['round-%03d'%j]
   assert r['meta']['number']==j and all(design[k]==r['meta'][k]for k in ('style','view','cutoff'))
   assess(r,letter,design['cutoff'],counter,ev)
   active+=r['gaps'][-1][0]
  assert abs(result['active_ms']-active)<.51
 assert not focus,focus[:4]
 summary=[]
 for group in ['first54','later','study']:
  for cut in ([13]if group!='study'else [9,13,21]):
   for label in ['all','road','release','road_only','release_only','both','outside']:
    rows=[items for base,b,items in sides if ('study'if base['batch']in ('A','B','C')else base['batch'])==group and base['cutoff_m']==cut and label==b]
    vals=[x for t in rows for x in t]
    summary.append(dict(group=group,cutoff_m=cut,window=label,rounds=len(rows),measured=sum(bool(row)for row in rows),affected=sum(any(v>25 for v in row)for row in rows),intervals=len(vals),peak_ms=peak(vals),p95_ms=p95(vals),over25=sum(v>25 for v in vals),over100=sum(v>100 for v in vals)))
 save('trials',records);save('summary',summary);save('over25',detail);save('assets',assets)
 if long:save('task-overlap',long)
 if timings:save('counters',timings)
 tests=[r for r in records if r['batch']in ('A','B','C')]
 assert len(tests)==36
 print('出口附近对照',len(tests),'局，逐局未过线',sum(v['miss']for v in tests),'局，全场最长',max(v['peak_ms']for v in tests),'ms。')
 return summary
if __name__=='__main__':check(Path(__file__).resolve().parent.parent)
