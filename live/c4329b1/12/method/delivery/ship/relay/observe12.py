from pathlib import Path
from datetime import datetime
import csv,json,statistics,collections,sys,shutil
base=Path(__file__).resolve().parent
qa=base.parent.parent.parent
rel=(base/'revision').read_text().splitlines()[0][:7]
source=qa/'prod'/rel
dest=qa/'issue-assets/live'/rel/'12'
def table(name,rows):
 if not rows:return
 (dest/'summary').mkdir(exist_ok=True,parents=True)
 with (dest/'summary'/(name+'.csv')).open('w',encoding='utf-8-sig') as handle:
  w=csv.DictWriter(handle,fieldnames=list(rows[0]));w.writeheader();w.writerows(rows)
def r(t):return round(t,2)
profiles=[];window=[];events=[];focus=[];clocks=[];notices=[];stalls=[]
for name in sys.argv[1:] or ['cold1','cold2','cold3','first1','first2','first3','soak']:
 d=source/name
 obs=[json.loads(line)for line in(d/'observer.ndjson').read_text().splitlines()]
 begin=[x for x in obs if x['type']=='begin']
 fixed=[x for x in begin if x['id']=='testAuto']
 combat=[x for x in begin if x['id']=='go']
 files=sorted(d.glob('*-?.json'),key=lambda f:int(f.stem[-1]))
 print(name,len(files),len(fixed),len(combat),collections.Counter(x['type']for x in obs))
 assert len(files)==len(fixed)
 sessions=[]
 for i,(f,opening) in enumerate(zip(files,fixed)):
  out=json.loads(f.read_text())
  end=fixed[i+1]['t'] if i+1<len(fixed) else float('inf')
  key=[x for x in obs if x['origin']==opening['origin']and x['type']=='input' and opening['t']<x['at']<end]
  fires=sorted(x['at']for x in key if x['code']=='Space')
  shots=[e for e in out['inputs']if e['kind']=='fire']
  assert len(fires)==len(shots)==6,(f,len(fires))
  offsets=[t-e['at']for t,e in zip(fires,shots)]
  # The check page stamps inputs at start of the animation callback, the observer at dispatch.
  # Use the median difference and disclose offset spread rather than claiming sub-frame accuracy.
  start=statistics.median(offsets)
  clocks.append(dict(file=str(f.relative_to(source)),offset_ms=r(start),first_ms=r(offsets[0]),max_minus_min_ms=r(max(offsets)-min(offsets)),begin_to_active_ms=r(start-opening['t']),entry_ms=out['entryMs'],received=len(key)))
  sessions.append((f,out,opening,start))
 others=sorted(d.glob('raid*.json'))+list(d.glob('run.json'))
 for f in others:
  out=json.loads(f.read_text())
  # The lobby button wraps its text in a span. Match ordinary rounds to
  # the document clock directly, independent of which node got the click.
  target=datetime.fromisoformat(out['date'].replace('Z','+00:00')).timestamp()*1000-out['start']
  origin=min({e['origin'] for e in obs},key=lambda origin:abs(origin-target))
  assert abs(target-origin)<40,(name,str(f),target-origin)
  earlier=[e for e in obs if e['origin']==origin and e['t']<=out['start']]
  opening=max(earlier,key=lambda e:e['t'])
  sessions.append((f,out,opening,out['start']))
 profiles.append(dict(profile=name,recorded=len(obs),gameplay_samples=len(sessions),changes=sum(e['type']in('blur','visibilitychange')for e in obs),hidden_rows=sum(x['visible']!='visible'for x in obs),unfocused_rows=sum(not x['focus']for x in obs),loaf=sum(e['type']=='long-animation-frame'for e in obs),longtasks=sum(e['type']=='longtask'for e in obs)))
 for e in obs:
  if e['type']in('focus','blur','pageshow','pagehide','visibilitychange')or not e['focus']or e['visible']!='visible':notices.append(dict(profile=name,origin=e['origin'],event=e['type'],ms=e['t'],visible=e['visible'],focus=e['focus']))
 for f,out,opening,start in sessions:
  key=str(f.relative_to(source));end=out['gaps'][-1][0]
  same=[v for v in obs if v['origin']==opening['origin']]
  live=[v for v in same if start<=v['t']<=start+end]
  signals=[v for v in same if v['type']=='input'and -0.5<=v['at']-start<=end+1]
  diag=[v for v in same if v['type'] in ('longtask','long-animation-frame') and v['start']<start+end and v['start']+v['duration']>start]
  focus.append(dict(file=key,observations=len(live),visible_on_begin=opening['visible'],focus_on_begin=opening['focus'],loss_in_run=sum(int(v['visible']!='visible'or not v['focus'])for v in live),input_count=len(signals),trace_count=len(diag),loaf_count=sum(v['type']=='long-animation-frame'for v in diag),dur_max_ms=max([v['duration'] for v in diag]+[0])))
  for v in diag:
   events.append(dict(file=key,type=v['type'],start_ms=r(v['start']-start),duration=v['duration'],blocking=v.get('blocking'),render_ms=r(v['render']-start)if v.get('render')else '',style_ms=r(v['style']-start)if v.get('style')else '',script_ms=round(sum(s[1]for s in v.get('scripts',[])),1)))
  for k in signals:
   begin_at=k['at']-start
   peak=max([gap for t,gap in out['gaps']if t>=begin_at-25 and t-gap<=begin_at+520]or[0])
   window.append(dict(file=key,action=k['code'],at_ms=r(begin_at),peak_545_ms=peak))
  for t,gap in out['gaps']:
   if gap<=50:continue
   left=t-gap
   past=sorted([s for s in signals if s['at']-start<=t],key=lambda a:a['at'])
   last=past[-1]if past else None
   overlaps=[e for e in diag if e['start']<start+t and e['start']+e['duration']>start+left]
   def hit(kind):return max([v['duration']for v in overlaps if v['type']==kind]or[0])
   state=[v for v in out.get('events',[])if v[0]<=t]
   notes=dict(file=key,start_ms=r(left),duration_ms=gap,last_control=last['code']if last else '',from_control_ms=r(left+start-last['at'])if last else '',overlap_loaf_ms=hit('long-animation-frame'),overlap_longtask_ms=hit('longtask'),lostfocus=any(x['visible']!='visible'or not x['focus']for x in live),state=' / '.join(str(t)for t in state[-1][1:10])if state else '')
   if gap>100:print('>100',notes)
   stalls.append(notes)
 (dest/name).mkdir(exist_ok=True,parents=True)
 shutil.copyfile(d/'observer.ndjson',dest/name/'observer.ndjson')
table('observer_profiles',profiles);table('observer_alignment',clocks);table('observer_focus',focus);table('observer_tasks',events);table('observer_lifecycle',notices);table('control_windows',window);table('observer_stalls',stalls)
print('focus loss',sum(e['loss_in_run']for e in focus),'max anchor spread',max([e['max_minus_min_ms']for e in clocks]+[0]))
for cat in ['cold','first','soak']:
 for code in ['Space','mouse0','Digit2','Digit3','ADS','KeyX','KeyV','KeyQ']:
  hits=[e['peak_545_ms']for e in window if e['file'].startswith(cat)and e['action']==code]
  if hits:print(cat,code,len(hits),max(hits),sum(t>100 for t in hits))
