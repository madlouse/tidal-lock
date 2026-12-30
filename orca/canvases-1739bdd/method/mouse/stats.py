"""Rerun local first-shot controls. Windows use the same page clock as the game."""
from pathlib import Path
import csv,json,math,sys,collections
src,dest=map(Path,sys.argv[1:3])
dest.mkdir(exist_ok=True,parents=True)
def read(path):return json.loads(path.read_text())
def q(values,p=.95):return sorted(values)[math.ceil(len(values)*p)-1]
def r(value):return round(value,3)
def table(name,records):
 if not records:return
 with (dest/(name+'.csv')).open('w',encoding='utf-8-sig')as h:
  out=csv.DictWriter(h,fieldnames=list(records[0]))
  out.writeheader()
  out.writerows(records)
def peak(gaps,start,stop):
 return max((gap for t,gap in gaps if t>start and t-gap<stop),default=None)
shots=[];roll=[];hot=[];delays=[];actions=[];slow=[]
pools=collections.defaultdict(list)
def add_slow(tag,run,gaps):
 for t,gap in gaps:
  if gap>25:slow.append(dict(profile=tag,trial=run,start=r(t-gap),stop=t,ms=gap))
for tag in ['baseA','fixA','fixB','baseB','baseC','fixC']:
 folder=src/tag;group=tag[:-1]
 final=read(folder/'final.json')
 expected=read(src.parent.parent/'gates'/('integrated.json'if group=='base' else 'spritefix.json'))
 assert all(d==expected[n]for n,d in final['seen']) and final['seen'][0][0]=='index.html'
 assert len(final['seen'])==(2 if tag.endswith('C')else 1)
 assert not final['errors']and 'Apple M4'in final['renderer']
 assert all(v['lock'] for v in read(folder/'status.json'))
 for n in range(1,5):
  d=read(folder/('shot-%d.json'%n))
  assert d['order']==n and d['dataset']['software']=='false' and d['dataset']['requested']=='auto'
  assert d['dataset']['held']=='ar' and d['dataset']['camera']=='first'and d['dataset']['thread']=='page'
  assert not d['hidden']and d['final']['focus']and d['final']['visible']
  assert d['final']['camera']==d['shoulder']['name']=='shoulder'
  assert d['final']['side']==-d['shoulder']['side']and abs(d['final']['side'])==1
  assert abs(d['final']['offhand']-(1 if d['final']['side']==-1 else 0))<=.01
  taps=[x for x in d['inputs']if x['action'] in ('mousedown','keydown')]
  assert [x['key']for x in taps]==['mouse0','KeyV','KeyX']and all(x['trusted']for x in taps)
  mouse,view,side=taps;g=d['gaps']
  ms=g[-1][0];intervals=[gap for t,gap in g]
  assert min(intervals)>0 and abs(sum(intervals)-ms)<2
  assert not [z for z in d['diagnostics']['changes']if d['start']<=z[0]<=d['start']+ms]
  first=mouse['receipt'];assert first>=0
  delta=r(first+mouse['queue'])
  add_slow(tag,'raid-'+str(n),g)
  shots.append(dict(profile=tag,order=n,entered_ms=d['entry'],active_ms=ms,hz=r(len(intervals)*1000/ms),p95_ms=q(intervals),longest_ms=max(intervals),over100=sum(t>100 for t in intervals),tap=mouse['at'],queue=mouse['queue'],hud=mouse.get('hud'),ack_ms=first,event_to_ack_ms=delta,fire_window=peak(g,mouse['at']-18,mouse['at']+500),view_window=peak(g,view['at']-18,view['at']+500),shoulder_window=peak(g,side['at']-18,side['at']+500),shoulder_from=d['shoulder']['side'],shoulder_to=d['final']['side'],lock_at_end=d['final']['lock']))
  pools[group,'all'].append(shots[-1])
  pools[group,'first' if n==1 else 'repeat'].append(shots[-1])
 if not tag.endswith('C'):continue
 for key in ['auto','high','low']:
  sample=read(folder/('warm-'+key+'.json'))
  assert sample['base']==expected['index.html']and sample['requested']==key
  assert sample['complete']and sample['range']and sample['auto']and not sample['software']and not sample['compat']
  assert not any(sample.get(k)for k in ['resized','resumed','interrupted'])
  g=sample['gaps'];intervals=[d for t,d in g]
  add_slow(tag,key,g)
  firing=[e for e in sample['inputs']if e['kind']=='fire']
  assert len(firing)==6 and all(e['receipt']is not None and e['drawn']is not None for e in firing)
  for e in sample['inputs']:
   item=dict(profile=tag,quality=key,action=e['kind'],weapon=e.get('held'),time=e['at'],hud=e.get('hud'),ack=e.get('receipt'),drawn=e.get('drawn'),peak_until_ack=peak(g,e['at'],e['at']+(e.get('receipt')or 0)))
   actions.append(item)
   if max(e.get('receipt')or 0,e.get('drawn')or 0,e.get('hud')or 0)>100:delays.append(item)
  hot.append(dict(profile=tag,quality=key,entered_ms=sample['entryMs'],hz=r(len(g)*1000/sample['activeMs']),p95_ms=q(intervals),max_ms=max(intervals),over100=sum(v>100 for v in intervals),shots=len(firing),peak_ack_ms=max(x['receipt']for x in firing),peak_draw_ms=max(x['drawn']for x in firing)))
for (group,phase),rs in pools.items():
 def c(key):return [z[key]for z in rs]
 roll.append(dict(group=group,phase=phase,n=len(rs),best_entry=min(c('entered_ms')),worst_entry=max(c('entered_ms')),ack_low=min(c('ack_ms')),ack_p95=q(c('ack_ms')),ack_high=max(c('ack_ms')),event_to_ack_max=max(c('event_to_ack_ms')),peak_fire=max(c('fire_window')),peak_shoulder=max(c('shoulder_window')),peak_view=max(c('view_window')),peak_all=max(c('longest_ms')),over100=sum(c('over100'))))
assert len(shots)==24 and len(hot)==6
for name,rows in [('ordinary',shots),('summary',roll),('warm',hot),('actions',actions),('over100',delays),('alerts',slow)]:table(name,rows)
for x in roll:print(*x.values())
for x in hot:print(*x.values())
print('actions >100',collections.Counter(x['action']for x in delays),'intervals >25',len(slow))
