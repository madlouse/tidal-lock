"""Independent, offline checks on the evidence. Python 3.10+, standard library only.
Run via python3 verify.py beside README.md. Matching measurements are independent of gate decisions."""
import csv, math, json, hashlib, statistics, sys, re, collections
from pathlib import Path
if not __debug__:raise RuntimeError('Assertions must be enabled. Remove -O.')
root=Path(__file__).resolve().parent
def read(f):return json.loads(f.read_text(encoding='utf8'))
def table(f):return list(csv.DictReader(f.open(encoding='utf-8-sig',newline='')))
def sha(f):return hashlib.sha256(f.read_bytes()).hexdigest()
def p95(a):return sorted(a)[math.ceil(.95*len(a))-1]
def compare(r,**v):
 for k,t in v.items():
  if isinstance(t,(int,float)):assert math.isclose(float(r[k]),t,abs_tol=.00051),(k,r[k],t)
  else:assert r[k]==t,(k,r[k],t)
def check_index():
 a=root/'SHA256SUMS'
 known={}
 for row in a.read_text().splitlines():
  digest,name=row.split('  ',1)
  assert re.fullmatch('[a-f0-9]{64}',digest) and name not in known
  x=root/name
  assert x.resolve().is_relative_to(root) and x.is_file() and not x.is_symlink()
  assert sha(x)==digest,name
  known[name]=digest
 assert {'README.md','verify.py','rig/first-shot.svg'}<=set(known)
 print('SHA-256 OK',len(known))

def primes(tag):
 obj=read(root/('prime/'+tag+'.json'))
 assert obj['pass'] and not obj['errors'] and obj['begin']['locked']and obj['end']['locked']
 assert {(x['dpr'],x['low'])for x in obj['sessions']}=={(a,b)for a in [1,2]for b in [True,False]}
 for s in obj['sessions']:
  assert s['focus'] and s['visible'] and 'Apple M4'in s['device'] and s['post']==0
  assert len(s['rows'])==8 and sum(bool(r['fault'])for r in s['rows'])==4
  assert all(r['fault']==r['deliberate'] for r in s['rows'])
  for row in s['rows']+[s['factory']]:
   assert row['calls']and row['same']and row['before']==row['after']
 print('WebGL state OK',tag)
def trial(raw,base,quality):
 assert raw['requested']==quality and raw['base']==base
 assert raw['auto']and raw['complete']and raw['range'] and raw['resolution']==[1920,1080] and raw['dpr']==1
 assert not any(raw.get(k)for k in ('interrupted','resized','resumed','compat','software'))
 g=raw['gaps'];gaps=[v for _,v in g]
 assert min(gaps)>0 and all(a[0]<b[0]for a,b in zip(g,g[1:]))
 assert g[-1][0]==raw['activeMs']
 shots=[e for e in raw['inputs']if e['kind']=='fire']
 assert len(shots)==6 and all(0<=e['hud']<=e['receipt']<=e['drawn'] for e in shots)
 return gaps,shots
def controls(path,base):
 mouse=path/'mouse'
 shown=table(mouse/'ordinary.csv');launch=table(mouse/'start.csv')
 assert len(shown)==len(launch)==12
 counts=collections.Counter();acks=[]
 for name in ['liveA','liveB','liveC']:
  src=mouse/'source'/name
  summary=read(src/'final.json')
  assert 'Apple M4'in summary['renderer'] and not summary['errors']
  assert all(x['lock']for x in read(src/'status.json'))
  for i,measured in enumerate(read(src/'timings.json'),1):
   o=read(src/f'shot-{i}.json')
   inp=[x for x in o['inputs']if x['action']in('keydown','mousedown')]
   assert [e['key']for e in inp]==['mouse0','KeyV','KeyX'] and all(x['trusted']for x in inp)
   assert not o['hidden']and o['final']['visible']and o['final']['focus']
   assert o['final']['camera']==o['shoulder']['name']=='shoulder' and o['final']['side']==-o['shoulder']['side']
   t=inp[0];acks.append(t['receipt'])
   g=o['gaps'];a=[v for _,v in g]
   r=next(v for v in shown if v['profile']==name and int(v['order'])==i)
   compare(r,entered_ms=o['entry'],ack_ms=t['receipt'],event_to_ack_ms=round(t['receipt']+t['queue'],3),longest_ms=max(a),p95_ms=p95(a),hz=round(1000*len(g)/g[-1][0],3))
   for tm,kind,_ in o['diagnostics']['locks']:
    if o['start']<=tm<=o['start']+g[-1][0]:counts[kind]+=1
   a=next(v for v in launch if v['profile']==name and int(v['attempt'])==i)
   assert measured['trusted'] and measured['focus']and measured['visible']and measured['completeFocus']
   compare(a,first_framing=measured['first'],first_decode_label=measured['stages'][1][0],max_task=max([v[1]for v in measured['long']],default=0))
 assert len(acks)==12
 compare(table(mouse/'summary.csv')[0],ack_p95=p95(acks),ack_high=max(acks))
 for q in ('auto','high','low'):
  raw=read(mouse/'source/liveC'/('warm-'+q+'.json'))
  a,shots=trial(raw,base,q)
  compare(next(v for v in table(mouse/'warm.csv')if v['quality']==q),p95_ms=p95(a),max_ms=max(a),peak_ack_ms=max(x['receipt']for x in shots),peak_draw_ms=max(x['drawn']for x in shots))
 print('Mouse controls OK',len(acks),max(acks),'ms',dict(counts))
def pointer():
 for browser in ['window','headless']:
  obj=read(root/'pointer'/browser/'observation.json')
  assert obj['pass']and not obj['failures'] and 'Apple M4'in obj['gpu']
  assert obj['index']==read(root/'builds.json')['published']['index.html'][1]
  st={v['name']:v for v in obj['steps']}
  assert all(v['focus']and v['visible']and v['software']=='false'for v in st.values())
  assert st['start']['ammo']==30 and st['shot']['ammo']==st['resumed']['ammo']==29
  assert st['left']['side']==-st['right']['side']==-1
  assert st['first']['fov']==70 and st['ads']['fov']==46
  assert obj['arrowDeg']<0<obj['dragDeg']
  errors=[x for x in obj['events']if x[1]=='pointerlockerror']
  if browser=='window':assert len(errors)==4 and all(not v['locked']for v in st.values())and 'retry'in st
  else:assert not errors and st['F']['locked']and st['resumed']['locked']
  print('Pointer events verified',browser,'lock on F:',st['F']['locked'],'pointer lock errors:',len(errors))

def detached():
 p=root/'memory'
 tests=table(p/'returns.csv')
 assert len(tests)==7
 for row in tests:
  k=row['tag'];src=p/k
  x=read(src/'version.json');s=read(src/'result.json')
  if row['build']=='published':ref=read(root/'builds.json')['published']
  else:ref=read(root/'compare'/row['build']/'builds.json')['local']
  assert x['sha']==ref['index.html'][1]and 'Apple M4'in x['renderer']
  n=int(row['n'])
  assert len(read(src/'rounds.json'))==n==s['rounds']and not s['faults']
  assert all(j['lock']for j in read(src/'status.json'))
  nodes=read(src/'detached.json')['groups'].get('CANVAS#world',{}).get('roots',0)
  steps={e['i']:e for e in read(src/'counts.json')if e['step']=='gc2'}
  assert all(not v['world']and v['focus']and v['visibility']=='visible'for v in steps.values())
  delta=steps[n]['nodes']-steps[4]['nodes']
  increase=max(x['jsEventListeners']for i,x in steps.items()if i>=4)-steps[4]['jsEventListeners']
  compare(row,roots=nodes,from4=steps[4]['nodes'],end=steps[n]['nodes'],delta=delta,max_increase=increase)
  found=[]
  if n==8:
   d=read(src/'canvas-paths.json')
   for group in d['summaries']:
    found=[r for r in group['items']if r['name'].startswith('<canvas')and r['detached']==2]
    via=[v for v in found if v['reachable']and len(v['path'])>=7 and v['path'][-1][0]=='WebGL2RenderingContext' and v['path'][-6][-1]=='_listeners'and v['path'][-5][-1]=='dispose']
    compare(row,via_dispose=len(via),heap_before_dom=len(found))
  accepted=nodes==0 and increase==0 and delta<=5 and not found
  assert row['accepted']==str(accepted)
 print('DOM and heap observations OK',sum(int(r['n'])for r in tests),'exits')
def compositing():
 base=root/'signals';runs=table(base/'trials.csv');stats=table(base/'summary.csv')
 assert len(runs)==27 and len(stats)==9
 channels=collections.defaultdict(list)
 above=[];items=[];ids=set()
 for r in runs:
  stamp=r['browser']+'-'+r['run'];group=r['group']
  assert stamp not in ids;ids.add(stamp)
  f=read(base/'readings'/(stamp+'.json'))
  assert f['status']==[True,'visible']and f['size']==[1600,900]
  counters=f['clockTimes'];assert bool(counters)==(group!='lite')
  intervals={k:[round(b-a,3)for a,b in zip(points,points[1:])]for k,points in counters.items()}
  intervals['scene']=[d for t,d in f['gaps']]
  for k,s in intervals.items():
   channels[group,k].extend(s)
   above.extend((stamp,k,d)for d in s if d>25)
  if group!='plain':
   presses=[e for e in f['inputs']if e['kind']=='fire'];assert len(presses)==6
   items.extend((stamp,j,e['receipt'],e['drawn'])for j,e in enumerate(presses,1))
 for row in stats:
  cur=channels[row['group'],row['channel']]
  compare(row,n=len(cur),p95=p95(cur),max=max(cur),gt25=sum(t>25 for t in cur),gt100=sum(t>100 for t in cur))
 assert sorted(above)==sorted((x['browser']+'-'+x['run'],x['channel'],float(x['gap']))for x in table(base/'intervals.csv'))
 assert len(items)==108
 assert sorted(items)==sorted((x['browser']+'-'+x['run'],int(x['num']),float(x['receipt']),float(x['drawn']))for x in table(base/'shot.csv'))
 print('Browser channels OK',len(runs),len(items),len(above))

def schedule():
 s=root/'signals'
 data=read(s/'schedule.json')
 assert data['check']==read(root/'builds.json')['published']['check.html'][1]
 assert [ms for ms,code,ev in data['schedule']if ev=='mouseup']==[3290,14080,17320]
 assert len(data['schedule'])==36 and len(data['runs'])==18
 ledger=table(s/'schedule.csv')
 assert len(ledger)==648
 rows={(e['tag']+'-'+e['run'],int(e['sequence'])):e for e in ledger}
 all_long=[]
 for trial,markers in data['runs'].items():
  content=read(s/'readings'/(trial+'.json'))
  assert 0<=markers['span']<5 and markers['skew']<4
  assert len(markers['actions'])==36
  origin=content['gaps'][0][0]+300
  for order,(action,planned)in enumerate(zip(markers['actions'],data['schedule']),1):
   observed,code,evt=action
   assert planned[1:]==[code,evt]
   row=rows[trial,order];target=round(planned[0]+origin,3)
   compare(row,key=code,event=evt,target_ms=target,observed_ms=observed,late_ms=round(observed-target,3))
  all_long.extend((trial,m,d)for m,d in content['gaps']if d>50)
 assert sorted(all_long)==sorted((x['trial'],x['stop'],x['scene_ms']) for x in read(s/'interval-details.json'))
 assert [e for e in ledger if float(e['late_ms'])>25]==table(s/'schedule-over25.csv')
 row=next(e for e in ledger if e['tag']=='gameA'and e['run']=='1'and e['relative_ms']=='3290')
 compare(row,key='Mouse2',event='mouseup',target_ms=3595.1,observed_ms=3672.5,late_ms=77.4,peak_at_target=108.4)
 print('Event timing OK',len(ledger),'scheduled events')

def natural():
 partial=root/'natural/baseClean'
 prior=read(partial/'run.json')
 assert len(prior['cases'])==6 and not prior.get('passed')
 assert 'Timeout 47000ms exceeded'in (partial/'interrupted.txt').read_text()
 for name,key in [('baseCentered','exact'),('togetherCentered','together')]:
  d=root/'natural'/name
  run=read(d/'run.json')
  assert run.get('positionAfterEntry')==[900,490] and run['passed'] and not run['errors']and run['tree']==key and run['name']==name
  assert run['entry']==read(root/'compare'/key/'builds.json')['local']['index.html'][1]
  assert all(s['lock']for s in [run['started'],*run['checks'],run['end']])
  assert 'Apple M4'in run['renderer']and len(run['cases'])==12
  total=0;won=0
  for j,r in enumerate(run['cases']):
   assert r['number']==j+1 and r['level']==['standard','lockdown','scout'][j//2%3]
   assert r['view']==('third' if j>=6 else 'first') and r['swap']==(j>=6 and j%2==0)
   assert r['shoot']==(j%2==0)==(r['actual']>0)
   initial=r['initial']
   assert initial['loaded']and initial['visible']and initial['focused'] and initial['software']=='false'and initial['auto']=='auto'
   if r['title']=='撤离成功':total+=r['value'];won+=1
   else:assert r['title'] in ['行动阵亡','行动超时']
   assert r['expected']==total
  counts=read(d/'counters.json')
  assert [x['id']for x in counts]==['end','gc190','idle','gc2']
  obj=read(d/'detached.json')
  assert sum(x['roots']for x in obj['groups'].values())==obj['total']
  old=obj['groups'].get('CANVAS#world',{}).get('roots',0)
  other=obj['groups'].get('CANVAS',{}).get('roots',0)
  heap=read(d/'canvas-paths.json');views=heap['groups']
  assert len(views)==2 and all(item['name'].startswith('<canvas') for v in views for item in v['items'])
  for graph in views:
   world=[x for x in graph['items']if x['reachable'] and len(x['path'])>=7 and x['path'][-1][0]=='WebGL2RenderingContext' and x['path'][-5][-1]=='dispose' and x['path'][-6][-1]=='_listeners']
   atlas=[x for x in graph['items']if x['reachable'] and x['name'].count('1536')==2 and [e[2] for e in x['path']if e[1]=='property'][-3:]==['map','source','data']]
   if key=='exact':assert len(world)==old==12 and len(atlas)==other==3
  print('Uninstrumented local play, end-of-run memory check:',name,won,'extracted.',old,'old worlds,',other,'unnamed canvas roots. Snapshot',[len(v['items'])for v in views])

def field_records(where):
 base=where/'field'
 if (base/'runs').is_dir():
  return [json.loads(line)for file in sorted((base/'runs').glob('*.ndjson'))for line in file.read_text().splitlines()]
 return [read(f)for f in sorted((base/'raw').glob('round-*.json'))]
def landmarks(items):
 # Post-hoc sensitivity check only. Include every trial, including short runs.
 data=[]
 for run in items:
  meta=run['meta'];num=meta['number'];style=meta['style'];g=run['gaps']
  assert style in ['clear','rush']
  lo,hi=(5700,6200)if style=='clear'else (6800,7200)
  early=[d for t,d in g if t>lo and t-d<hi]
  w=[e['at']for e in run['inputs']if e['key']=='KeyW' and e['action']=='keydown']
  inp=[e for e in run['inputs'] if lo<=e['at']<=hi]
  data.append(dict(round=num,mode=meta['mode'],view=meta['view'],style=style,left=lo,right=hi,full=int(g[-1][0]>=hi),movement_ms=w[0] if w else '',new_input_count=len(inp),intervals=len(early),p95=p95(early) if early else '',peak=max(early,default=''),over25=sum(d>25 for d in early),over100=sum(d>100 for d in early)))
 return data
def check_landmarks():
 for place,label in [(root,'live'),(root/'compare/together','candidate')]:
  p=place/'field';runs=field_records(place)
  v=landmarks(runs);stored=table(p/'landmarks.csv')
  assert len(stored)==len(v)==len(table(p/'rounds.csv'))
  for x,y in zip(stored,v):compare(x,**y)
  dates=table(p/'tasks.csv');attach=table(p/'timeline.csv')
  if label=='live':
   offsets=table(p/'paging/offsets.csv')
   bound=12
  else:
   # The original 12 ms tolerance failed. Keep it as a failure, check the wider diagnostic separately.
   review=read(p/'paging/clock-review.json')
   raw=read(p/'paging/sample.json')
   assert review['threshold_ms']==12 and review['passed']==False and not review['per_frame_attribution']
   assert max(abs(raw[k])for k in ['max_clock_shift','start_skew','end_skew'])>review['threshold_ms']
   assert raw['max_clock_shift']==review['raw_clock_drift_ms']==16.437 and raw['end_skew']==review['end_skew_ms']==-17.3
   anchors=table(p/'paging/anchors.csv')
   assert len(anchors)==len(runs) and max(abs(float(e['residual']))for e in anchors)==review['max_round_residual_ms']
   assert len(table(p/'paging/localized.csv'))==len(attach)
   offsets=table(p/'paging/extended-offsets.csv')
   bound=review['secondary_range_ms']
   assert bound==24
  assert len(offsets)==(bound*2+1)*len(attach)
  for event in attach:
   n=int(event['round']);t=float(event['stop_ms']);ms=float(event['duration']);lo=float(event['start_ms'])
   sample=runs[n-1]
   assert [t,ms]in sample['gaps']and abs(lo+ms-t)<.001
   near=[q for q in offsets if int(q['round'])==n and float(q['at'])==t]
   assert sorted(int(e['shift'])for e in near)==list(range(-bound,bound+1))
   if ms<=50:continue
   sub=table(p/('round-%03d-window.csv'%n))
   assert any(float(q['end_ms'])==t and float(q['duration_ms'])==ms for q in sub)
   for row in sub:
    assert [float(row['end_ms']),float(row['duration_ms'])]in sample['gaps']
    if not sample.get('events'):continue
    dest=next((e for e in reversed(sample['events'])if e[0]<=float(row['end_ms'])),['']*16)
    compare(row,last_hud_ms=dest[0],hp=dest[1],distance=dest[2],ammo=dest[5],camera=dest[6],contact=dest[8],hint=dest[9],kits=dest[12],action=dest[14])
   if label=='candidate'and n==89 and ms>100:
    assert t==5944 and ms==110.7 and lo==5833.3
    last=max((a for a in sample['inputs']if a['at']<=lo),key=lambda a:a['at'])
    assert (last['key'],last['action'],last['at'])==('KeyW','keydown',4306.9)
    assert not any(lo<=a['at']<=t for a in sample['inputs'])
    assert any(x['api']=='longtask'and x['round']=='89'and float(x['start_ms'])<lo and float(x['stop_ms'])>lo and float(x['window_ms'])==108 for x in dates)
  for style in ['clear','rush']:
   trials=[x for x in v if x['style']==style and x['full']]
   print('Post-hoc',label,style,len(trials),'complete windows, >25 ms',sum(x['over25']for x in trials),'max',max(x['peak']for x in trials))

def bursts(runs):
 # A burst consists solely of adjacent scene intervals strictly over 25 ms.
 # No missing or below-threshold intervals may bridge two bursts.
 all_bursts=[];scouts=[]
 for r in runs:
  g=r['gaps'];meta=r['meta'];n=meta['number']
  segments=[];cur=[]
  for t,d in g:
   if d>25:cur.append((t,d))
   elif cur:segments.append(cur);cur=[]
  if cur:segments.append(cur)
  for seq in segments:
   a=round(seq[0][0]-seq[0][1],2);b=seq[-1][0];dt=round(b-a,2)
   major=max(x[1]for x in seq)
   assert abs(sum(x[1]for x in seq)-dt)<.4
   all_bursts.append(dict(round=n,style=meta['style'],mode=meta['mode'],view=meta['view'],swap=int(meta['swap']),start_ms=a,stop_ms=b,wall_ms=dt,intervals=len(seq),max_ms=major,individual_over100=sum(d>100 for t,d in seq),values=' / '.join(str(d)for t,d in seq)))
  if meta['style']=='clear'and meta['mode']=='scout':
   sub=[(t,d)for t,d in g if t>5500 and t-d<7000]
   note=[e for e in r['inputs']if 5500<=e['at']<=7000]
   scouts.append(dict(round=n,view=meta['view'],swap=int(meta['swap']),full=int(g[-1][0]>=7000),inputs=len(note),intervals=len(sub),peak=max((d for t,d in sub),default=''),over25=sum(d>25 for t,d in sub),over100=sum(d>100 for t,d in sub)))
 return all_bursts,scouts
def audit_bursts():
 for home,stage in [(root,'live'),(root/'compare/together','local')]:
  runs=field_records(home)
  clusters,scouted=bursts(runs)
  folder=home/'field'
  for rows,name in [(clusters,'bursts'),(scouted,'scout')]:
   kept=table(folder/(name+'.csv'))
   assert len(kept)==len(rows)
   for row,rec in zip(kept,rows):compare(row,**rec)
  assert sum(a['intervals']for a in clusters)==len(table(folder/'timeline.csv'))
  largest=max(clusters,key=lambda x:x['wall_ms'])
  if stage=='local':
   assert any(b['round']==131 and b['start_ms']==6593.8 and b['stop_ms']==6807.5 and b['values']=='39.9 / 90.1 / 83.7'and b['individual_over100']==0 and b['wall_ms']==213.7 for b in clusters)
  print(stage,'bursts',len(clusters),'longest span',largest['wall_ms'], 'ms across',largest['intervals'],'intervals. Scout windows',len(scouted),'with >25 ms',sum(r['over25']>0 for r in scouted))

def check_public():
 official=read(root/'intro/release.json')
 assert official['commit']=='f29bc9115c3d1396dce90b9ea45ea24166c61a26'
 index=read(root/'builds.json')['published']
 assert len(index)==59 and sum(v[0]for v in index.values())==9312630
 for end in ('start','end'):
  a=read(root/f'intro/public-{end}.json')
  assert a['site']=='https://tidal-lock.vercel.app/' and a['sha']==official['commit']
  assert len(a['members'])==59 and all(v['valid'] and v['code']==200 and not v['redirects']for v in a['members'])
  assert {v['file']:[v['size'],v['hash']]for v in a['members']}==index
 assert index==read(root/'compare/exact/builds.json')['local']
 return index['index.html'][1]
def cold(location=''):
 directory=root/location
 base=read(directory/'builds.json')['local'if location else 'published']['index.html'][1]
 summary=table(directory/'rig/groups.csv')[0]
 checks=table(directory/'rig/rounds.csv')
 longfile=directory/'rig/alerts.csv'
 long=table(longfile)if longfile.exists()else[]
 fields=table(directory/'rig/gt100.csv')
 count=0;total=0;slow=[];delays=[];gaps=[];receipts=[];rendered=[]
 if not location:windows=read(root/'rig/windows.json')
 for letter in 'ABC':
  profile='fixCold'+letter
  src=directory/'rig/source'/profile
  if not location:
   marks=read(src/'markers.json')
   assert len(marks['sessions'])==9 and not marks['visibility']
  for i,choice in enumerate(['auto']*3+['high']*3+['low']*3):
   fname=choice+'-'+str(i)+'.json'
   obj=read(src/fname);g,shots=trial(obj,base,choice)
   ms=obj['activeMs'];total+=ms;gaps.extend(g)
   row=checks[count];count+=1
   compare(row,profile=profile,file=fname,preset=choice,intervals=len(g),active_ms=ms,hz=round(len(g)*1000/ms,3),p95_ms=p95(g),max_ms=max(g),gt100=sum(v>100 for v in g))
   slow.extend((profile,fname,t,d)for t,d in obj['gaps']if d>25)
   delays.extend((profile,fname,e['kind'],e['at']) for e in obj['inputs']if max(e.get('receipt')or 0,e.get('drawn')or 0)>100)
   if not location:
    session=marks['sessions'][i]
    clock=[ev[0]for ev in session['keys']if ev[1]=='Space'];frames=session['frames']
    assert len(clock)==len(shots)
   for j,shot in enumerate(shots):
    if not location:
     w=windows[len(receipts)]
     t=shot['at'];epoch=clock[j]
     compare(w,source=profile+'/'+fname,run=i+1,number=j+1,weapon=shot['held'],listener_at=epoch,sample_at=t,hud=shot['hud'],ack=shot['receipt'],drawn=shot['drawn'])
     assert w['scene']==[[round(u-d-t,3),round(u-t,3),d]for u,d in obj['gaps']if u>=t-150 and u-d<=t+300]
     assert w['camera']==[[round(a[0]-epoch,3),round(b[0]-epoch,3),round(b[0]-a[0],3)]for a,b in zip(frames,frames[1:])if b[0]>=epoch-150 and a[0]<=epoch+300]
     assert [(v['start'],v['duration'])for v in w['loaf']]==[(round(a-epoch,3),round(b,3))for a,b,_ in marks['long']if a+b>=epoch-150 and a<=epoch+300]
    receipts.append(shot['receipt']);rendered.append(shot['drawn'])
 assert len(checks)==count==27 and len(receipts)==162
 assert slow==[(v['profile'],v['file'],float(v['stop']),float(v['gap_ms']))for v in long]
 assert delays==[(v['profile'],v['file'],v['action'],float(v['at']))for v in fields]
 compare(summary,group='all',runs=count,shots=len(receipts),p95_ms=p95(gaps),peak_ms=max(gaps),hz=round(len(gaps)*1000/total,3),over100=sum(d>100 for d in gaps),ack_p95_ms=p95(receipts),ack_max_ms=max(receipts),draw_p95_ms=p95(rendered),draw_max_ms=max(rendered))
 print(location or 'published',count,'trials',len(slow),'scene intervals above 25 ms. Peak',max(gaps),'ms')
def inspect_field(base,home=root):
 p=home/'field';raw=p/'raw';res=read(raw/'result.json')
 sessions=[json.loads(s)for f in sorted((p/'runs').glob('*.ndjson'))for s in f.read_text().splitlines()]
 ledger=table(p/'rounds.csv');stat=read(p/'verification.json')
 assert len(ledger)==len(sessions)==res['rounds']==stat['rounds']
 times=[];calls=[];slow=[];active=0
 for i,(run,row)in enumerate(zip(sessions,ledger),1):
  assert i==run['meta']['number']and not run['hidden']
  assert run['exit']['lost']==1 and run['exit']['contextLost']and not run['exit']['canvases']and not run['exit']['connected']
  assert all(run[k]['focus']and run[k]['visible']for k in ['init','exit'])
  data=run['gaps'];a=[v for _,v in data];ms=data[-1][0]
  assert 0<min(a)and abs(sum(a)-ms)<2
  active+=ms;times.extend(a)
  compare(row,round=i,intervals=len(a),p95_ms=p95(a),peak_ms=max(a),hz=round(len(a)*1000/ms,3),over25=sum(x>25 for x in a),over100=sum(x>100 for x in a))
  slow.extend((i,t,v)for t,v in data if v>25)
  calls.extend((i,a['at'],a.get('receipt'))for a in run['inputs']if a['key']=='Space'and a['action']=='keydown')
 assert not res['errors']and abs(active-res['active_ms'])<=.51 and active>=1800000
 compare(stat,active_ms=round(active,2),intervals=len(times),p95=p95(times),max=max(times),over100=sum(d>100 for d in times),pooled_hz=round(1000*len(times)/active,4))
 assert slow==[(int(r['round']),float(r['stop_ms']),float(r['duration']))for r in (table(p/'timeline.csv')if (p/'timeline.csv').is_file() else [])]
 assert calls==[(int(r['round']),float(r['at']),float(r['ack'])if r['ack']else None)for r in table(p/'triggers.csv')]
 labels=read(raw/'detached.json')['groups'];n=labels.get('CANVAS#world',{}).get('roots',0)
 gate=read(p/'retention-gate.json')
 assert gate['detached']==n and gate['passed']==(n==0)
 for i,record in enumerate(table(p/'warm.csv'),1):
  g,taps=trial(read(raw/f'afterplay-{i}.json'),base,'auto')
  compare(record,peak=max(g),p95=p95(g),peak_ack_ms=max(t['receipt']for t in taps),peak_draw_ms=max(t['drawn']for t in taps))
 print(len(ledger),'raids',len(times),'intervals. Peak',max(times),'ms. Detached canvases',n)
if __name__=='__main__':
 check_index()
 base=check_public()
 for label in ('published','combined'):primes(label)
 for target in ('','compare/exact','compare/together'):cold(target)
 controls(root,base)
 pointer()
 inspect_field(base)
 check_landmarks()
 audit_bursts()
 joint=root/'compare/together'
 inspect_field(read(joint/'builds.json')['local']['index.html'][1],joint)
 detached()
 natural()
 compositing()
 schedule()
 print('Evidence is consistent. Refer to README.md for acceptance and unresolved test failures.')
