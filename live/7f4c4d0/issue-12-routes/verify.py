"""Recalculate the #12 matched, ordinary-game comparison. Python 3.10+, no network access."""
import math, json, csv, sys, gzip, hashlib, re, bisect, datetime, io, statistics
from pathlib import Path
from collections import defaultdict, Counter
ROOT=Path(__file__).resolve().parent
REVISION='7f4c4d019ccdf286de06aed36f82035ad7f9aa95'
PROFILE=['pilot1','A','B','C','D']
def js(path):return json.loads(path.read_bytes())
def digest(path):return hashlib.sha256(path.read_bytes()).hexdigest()
def number(v):return int(str(v).replace(',',''))
def tstamp(s):return datetime.datetime.fromisoformat(s.replace('Z','+00:00')).timestamp()*1000
def p95(a):return sorted(a)[math.ceil(len(a)*.95)-1]if a else''
def peak(values):return max(values,default='')
def delta(seq):return [[b,round(b-a,3)] for a,b in zip(seq,seq[1:])]
def match(records,start,end,extra=0):
 return [(t,d)for t,d,*_ in records if t>start-extra and t-d<end+extra]
def peak_in(records,start,end,pad=0):return peak(d for t,d in match(records,start,end,pad))
def dist(row):
 m=re.search(r'(\d+)\s*m',row[2])if row else None
 return int(m[1])if m else ''
def event(d,t):return next((x for x in reversed(d['events'])if x[0]<=t),None)
def plus(n):return round(n,3)if n is not None else''
def load_telemetry(stream):
 rd=csv.reader(stream)
 header=next(rd)
 selected='epoch_ms probe_ms r0_valid r1_valid r2_valid pressure host_pagein host_pageout host_comp host_decomp host_swapin host_swapout r0_pageins r1_pageins r2_pageins r0_cpu_ms r1_cpu_ms r2_cpu_ms host_sample r0_footprint r1_footprint'.split()
 indices=[header.index(c)for c in selected]
 table=[[float(v[i])for i in indices]for v in rd]
 ticks=[row[0]for row in table]
 assert all(a<b for a,b in zip(ticks,ticks[1:])) and all(all(r[2:5])for r in table)
 def window(start,end):
  i=bisect.bisect_right(ticks,start)-1
  j=bisect.bisect_left(ticks,end)
  assert 0<=i<j<len(ticks)
  a,b=table[i],table[j]
  rec=dict(span=plus(b[0]-a[0]),poll_gap=plus(max(ticks[k]-ticks[k-1]for k in range(i+1,j+1))),probe=round(max(r[1] for r in table[i:j+1]),4),level_start=int(a[5]),level_end=int(b[5]))
  rec.update({selected[ix]:int(b[ix]-a[ix])if ix<15 else plus(b[ix]-a[ix])for ix in range(6,18)})
  rec.update(max_level=int(max(row[5]for row in table[i:j+1])),system_samples=1+int((b[18]-a[18])/10))
  return rec
 return window,table
def audit(root=ROOT,write=False,groups=PROFILE,local=None):
 root=Path(root)
 tables=defaultdict(list)
 def keep(page,values):
  tab=tables[page]
  if tab:assert tuple(tab[0])==tuple(values),page
  tab.append(values)
 def publish():
  for name,rows in tables.items():
   f=root/(name+'.csv')
   if write:
    with f.open('x',encoding='utf-8-sig',newline='')as out:
     w=csv.DictWriter(out,fieldnames=list(rows[0]),lineterminator='\n')
     w.writeheader();w.writerows(rows)
   if local is None or write:
    with f.open(encoding='utf-8-sig')as inp:
     assert list(csv.DictReader(inp))==[{k:str(v)for k,v in r.items()}for r in rows],name
 manifest=js((local/'shipping'if local is not None else root)/'manifest.json')
 for tag in groups:
  prefix='calibration'if tag.startswith('pilot')else'main'
  pilot=prefix=='calibration'
  count=4 if pilot else 36
  if local is None:
   base=root/'raw'/tag
   raw=json.loads(gzip.decompress((base/'events.json.gz').read_bytes()))
   get=lambda n:raw[n]
   with gzip.open(base/'telemetry.csv.gz','rt')as f:window,counters=load_telemetry(f)
  else:
   base=local/'extra12/method/prod'/tag
   get=lambda n:js(base/(n+'.json'))if n not in ['log','observer']else (base/('log.txt'if n=='log'else'observer.ndjson')).read_text()
   with (base/'telemetry.csv').open()as f:window,counters=load_telemetry(f)
  plan=get('design');g=get('gpu');status=get('status');roles=get('roles');result=get('result')
  assert len(plan['steps'])==result['rounds']==count and bool(plan['pilot'])==pilot and not result['errors']
  assert plan['sha']==manifest['index.html'][1] and plan['head']==REVISION
  assert g['headless']and g['status']['webgl']=='enabled'and 'Apple M4'in g['renderer']and 'Metal'in g['renderer'] and g['version']=='159.0.8154.113'
  assert all(r['exists']for r in roles['roles']) and [r['role']for r in roles['roles']]==['page','GPU','browser']
  assert all(s['headless']and not re.search(r'Thermal_Level\s*=\s*[1-9]|CPU_Speed_Limit\s*=\s*[0-9][0-9]?\b',s['therm'])for s in status)
  files=set()
  for ln in get('log').splitlines():
   if ' asset 'in ln:
    url,code,rid,sha=ln.split(' asset ')[1].split()
    assert code=='200' and url.startswith('https://tidal-lock.vercel.app/')
    path=url.split('vercel.app/')[1]or'index.html'
    assert sha==manifest[path][1]
    files.add(path)
   if ' page ['in ln:assert json.loads(ln.split(' page ')[1])[2:6]==[1920,1080,1,'visible']
  assert 'index.html'in files and any(k.startswith('assets/game-')for k in files)
  obs=[json.loads(e)for e in get('observer').splitlines()if e]
  assert not any(q['type']in ('pagehide','blur','visibilitychange')for q in obs)
  timings=[r for r in obs if r['type']in ('longtask','long-animation-frame')]
  longtasks=[[q['start']+q['duration'],q['duration']]for q in timings if q['type']=='longtask']
  animtasks=[[q['start']+q['duration'],q['duration']]for q in timings if q['type']=='long-animation-frame']
  trials=[]
  for mode in ['lockdown','scout']:
   for val in (True,False):
    assert sum(s['mode']==mode and s['full']==val for s in plan['steps'])==(1 if pilot else 12 if val else 6)
  last=0;active=0;run_windows=[]
  for i,step in enumerate(plan['steps'],1):
   label='round-%03d'%i
   data=get(label);clocks=get(label+'-clocks');meta=data['meta']
   assert all(meta[k]==v for k,v in step.items())and meta['number']==i and meta['style']=='clear' and meta['cutoff']==13
   full=step['full'];street=step['mode']=='scout'
   base_row=dict(stage=prefix,batch=tag,trial=i,mode=step['mode'],trace='full'if full else'marks')
   assert bool(meta['swap'])==(street and data['init']['side']!=-1)
   assert data['dataset']['thread']=='page' and data['dataset']['requested']=='auto' and data['buffer']==[1600,900]and data['dataset']['software']=='false'
   assert data['dataset']['held']=='ar' and data['init']['view']==('shoulder'if street else 'first')
   assert all(data[q]['focus']and data[q]['visible']for q in ['init','exit']) and data['hidden']==0
   out=data['exit']
   assert out['lost']==1 and out['contextLost']and not out['connected']and out['canvases']==0
   assert not data['tasks']['focus'] and data['tasks']['workerReady'] and not clocks['loss']and clocks['skew']<4
   gaps=data['gaps'];dur=gaps[-1][0];vals=[d for t,d in gaps];rate=1000*len(vals)/dur
   assert all(t>0 and d>0 for t,d in gaps)
   assert all(abs(t1-t0-d1)<.16 for(t0,d0),(t1,d1)in zip(gaps,gaps[1:]))
   active+=dur
   t0=tstamp(data['date']);origin=data['start'];run_windows.append((t0,t0+dur,i))
   assert len(data['anchors'])==2
   a,z=data['anchors']
   assert a['mark'][1]<origin and z['mark'][1]>=origin+dur-.1 and a['origin']==z['origin']
   assert a['mark'][0]=='tl-check-start-'+str(i)and z['mark'][0]=='tl-check-end-'+str(i)
   drift=[q['epoch']-(t0+q['mark'][1]-origin)for q in(a,z)]
   media=clocks['clockTimes'];records=clocks.get('record',[])
   channel={'scene':gaps}
   if full:
    assert sorted(media)==['drawSwap','gpuSwap','macLink']
    for k,clk in media.items():
     if clk:
      assert len(clk)>100 and all(x<y for x,y in zip(clk,clk[1:]))and clocks['span'][k]['threads']==1
      channel[k]=delta(clk)
      assert abs(max(d for t,d in channel[k])-clocks['span'][k]['peak'])<.002
     else:assert clocks['span'][k]['available']==False
    assert all(k in channel for k in ('drawSwap','gpuSwap'))
   else:assert not media and clocks['mode']=='marks-only'and not records
   def localize(seq):return [(round(t-origin,3),round(d,3))for t,d,*_ in seq if t>origin and t-d<origin+dur]
   other={k:localize(data['tasks'][k]) for k in ['worker','rt','raf']}
   other.update(longtask=localize(longtasks),animation=localize(animtasks))
   for name,pairs in other.items():
    for end,d in pairs:
     overlap=plus(max(0,min(end,dur)-max(0,end-d)))
     keep('durations',{**base_row,'source':name,'end_ms':end,'full_ms':d,'active_overlap_ms':overlap})
   inputs=data['inputs']
   assert all(e['trusted']for e in inputs)
   shots=[v for v in inputs if v['key']=='Space'and v['action']=='keydown']
   assert len(shots)==2
   assert inputs and any(e['key']=='KeyE' and e['action']=='keydown'for e in inputs)
   for k,q in enumerate(shots,1):
    keep('shots',{**base_row,'press':k,'at_ms':q['at'],'queued_ms':q['queue'],'hud_ms':q.get('hud',''),'ack_ms':q.get('receipt',''),'scene_250ms':peak_in(gaps,q['at'],q['at'],250),'held':q.get('held','')})
   ePress=next(r['at']for r in inputs if r['key']=='KeyE'and r['action']=='keydown')
   released=next((r['at']for r in inputs if r['key']=='ShiftLeft'and r['action']=='keyup'),None)
   crosses=released is not None and released<dur and dist(event(data,released))!='' and dist(event(data,released))<=16
   areas={'box550':match(gaps,0,550),'nearShift':match(gaps,released-250,released+250)if crosses else[],'afterShift':match(gaps,released+1000,released+2500)if crosses else[],
          'nearExit':[(t,d)for t,d in gaps if dist(event(data,t-d+.001))in(4,5,6)]}
   seat=event(data,shots[0]['at'])[6]
   assert seat==('左肩'if street else '第一人称'),(tag,i,seat)
   loot=data['debrief'];win=loot['caption']=='撤离成功'
   assert win or loot['caption']=='行动阵亡'
   assert number(data['balanceBefore'])==last
   last+=number(loot['value'])if win else 0
   assert number(data['balanceAfter'])==last
   row={**base_row,'camera':seat,'switched':int(meta['swap']),'entry_ms':data['entry'],'date':data['date'],'start_sync_ms':plus(drift[0]),'end_sync_ms':plus(drift[1]),'trace_skew_ms':clocks['skew'],'duration_ms':dur,'updates':len(vals),'callbacks':data['frames']-1,'hz':round(rate,5),'p95_ms':p95(vals),'peak_ms':max(vals),'miss':int(rate<60 or p95(vals)>25),'over25':sum(d>25 for d in vals),'over100':sum(d>100 for d in vals),'drawSwap_peak_ms':peak(d for t,d in channel.get('drawSwap',[])),'gpuSwap_peak_ms':peak(d for t,d in channel.get('gpuSwap',[])),'markE':ePress,'shift_ms':released or'','near_release':int(crosses),'ack_peak_ms':peak(s['receipt'] for s in shots if 'receipt'in s),'outcome':loot['caption'],'credited':number(loot['value'])if win else 0,'balance':last}
   for k,lines in areas.items():
    row[k+'_count']=len(lines);row[k+'_max']=peak(d for end,d in lines)
   keep('trials',row);trials.append(row)
   # This signed distance is descriptive. Never add it to, or subtract it from, the measured FPS.
   keep('cadence',{**base_row,'ms_total':dur,'n_complete':len(gaps),'hz':row['hz'],'miss':row['miss'],'vs_60_ms':plus(dur-len(gaps)*1000/60),'vs_60_frames':plus(dur*.06-len(gaps)),'over25':row['over25'],'peak_ms':max(vals),'scene_callbacks_without_update':data['frames']-1-len(gaps),'n_draw_swap':len(media['drawSwap'])if 'drawSwap'in media else'','n_gpu_swap':len(media['gpuSwap'])if 'gpuSwap'in media else'','first_ms':vals[0],'last_ms':vals[-1]})
   # Exploratory comparison after B16. Align with the last known meter before the interval.
   visible=[(q[0],float(q[1].rstrip('%')))for q in data.get('exitFrames',[])if q[1].endswith('%')]
   endpoints=[t for t,v in visible]
   if visible:
    late=[]
    for t,d in gaps:
     j=bisect.bisect_right(endpoints,t-d+.11)-1
     if j>=0 and 90<=visible[j][1]<=96:late.append((t,d,visible[j][1]))
    biggest=max(late,key=lambda a:a[1])if late else None
    keep('extraction',{**base_row,'outcome':loot['caption'],'first_visible_ms':visible[0][0],'last_visible_ms':visible[-1][0],'last_visible_pct':visible[-1][1],'n_at_90_to_96':len(late),'peak_ms':biggest[1]if biggest else'','peak_at_ms':biggest[0]if biggest else'','pct_before':biggest[2]if biggest else'','over25':sum(d>25 for t,d,v in late),'over100':sum(d>100 for t,d,v in late)})
   for key,seq in channel.items():
    durations=[d for t,d in seq]
    keep('clocks',{**base_row,'clock':key,'count':len(seq),'p95_ms':p95(durations),'max_ms':max(durations),'over25':sum(d>25 for d in durations),'over100':sum(d>100 for d in durations)})
    for at,length in seq:
     if length<=25:continue
     left=round(at-length,3)
     base_slow={**base_row,'clock':key,'from_ms':left,'to_ms':at,'duration_ms':length}
     previous=event(data,left+.01)
     action=','.join(x['key']+'-'+x['action']for x in inputs if left<=x['at']<=at)
     h={'key_events':action,'hud_distance':dist(previous),'held_E':int(ePress<=left and any(x['key']=='KeyE'and x['action']=='keyup'and x['at']>=at for x in inputs)),'after_shift':plus(left-released)if crosses else''}
     for reference in ['scene','drawSwap','gpuSwap','macLink']:
      h[reference+'_max']=peak_in(channel.get(reference,[]),left,at)
     for source,span in other.items():
      h[source+'_overlap']=peak(plus(min(t,at)-max(t-d,left))for t,d in match(span,left,at))
     for role in ['page','CrGpuMain','VizCompositorThread','Compositor','CrBrowserMain']:
      entries=[w for w in records if w[3]==role and w[4]=='ThreadControllerImpl::RunTask'and w[0]<at and w[0]+w[1]>left]
      if entries:
       task=max(entries,key=lambda w:min(w[0]+w[1],at)-max(w[0],left))
       v,d,cpu=task[:3]
       h.update({role+'_duration':d,role+'_overlap':plus(min(v+d,at)-max(v,left)),role+'_cpu':plus(cpu),role+'_start':v})
      else:h.update({role+'_duration':'',role+'_overlap':'',role+'_cpu':'',role+'_start':''})
     keep('intervals',{**base_slow,**h})
     for pad in [0,25,100]:
      keep('counters',{**base_slow,'pad_ms':pad,**window(t0+left-pad,t0+at+pad)})
     if length>=40:
      for start,wall,cpu,role,name,slot in records:
       if start<at+10 and start+wall>left-10 and wall>=2:
        keep('tasks',{**base_slow,'at_ms':start,'wall_ms':wall,'cpu_ms':plus(cpu),'role':role,'name':name,'slot':slot,'active_overlap_ms':plus(max(0,min(at,start+wall)-max(left,start)))})
   # Fixed bins with no overlap. Counters bracket these windows. Associate each completed gap with its end.
   for k in range(int(dur//200)):
    lo,hi=k*200,(k+1)*200
    rr=window(t0+lo,t0+hi)
    def covering(src):
     return peak(d for t,d in channel.get(src,())if lo<t<=hi)
    keep('bins',{**base_row,'lo_ms':lo,'scene_peak':covering('scene'),'drawSwap_peak':covering('drawSwap'),'gpuSwap_peak':covering('gpuSwap'),**rr})
  assert abs(result['active_ms']-active)<1.1,(tag,active,result)
  slow_observers=0
  for readings in counters:
   time,cost=readings[:2]
   if cost<=25:continue
   slow_observers+=1
   near=next(((a,j) for a,b,j in run_windows if time<b and time+cost>a),None)
   keep('probe',{ 'stage':prefix,'batch':tag,'poll_epoch':time,'cost_ms':cost,'trial':near[1]if near else'','at_ms':plus(time-near[0])if near else''})
  keep('profiles',dict(stage=prefix,batch=tag,head=plan['head'],renderer=g['renderer'],browser=g['version'],locked=sum(v['lock']for v in status),host_checks=len(status),source_files=len(files),counter_samples=len(counters),probe_max=max(x[1]for x in counters),probe_over25=slow_observers,active_ms=round(active,1),utc_start=status[0]['when'],utc_end=status[-1]['when'],run_ms=result['elapsed_ms'],credited=last,source_list=' '.join(sorted(files))))
 assert len(tables['trials'])==sum(4 if tag.startswith('pilot')else 36 for tag in groups)
 for stage in ('calibration','main'):
  for trace in ['full','marks','all']:
   for mode in ['lockdown','scout','all']:
    filt=lambda v:v['stage']==stage and(trace=='all'or v['trace']==trace)and(mode=='all'or v['mode']==mode)
    rows=[v for v in tables['trials']if filt(v)]
    if not rows:continue
    shots=[x for x in tables['shots']if filt(x)]
    elapsed=round(sum(x['duration_ms']for x in rows),1);total=sum(x['updates']for x in rows)
    si=[x for x in tables['intervals']if filt(x)and x['clock']=='scene']
    bins=[x for x in tables['bins']if filt(x)]
    sample=dict(stage=stage,trace=trace,mode=mode,trials=len(rows),active_ms=elapsed,frames=total,hz=round(1000*total/elapsed,4),miss=sum(v['miss']for v in rows),low_hz=min(v['hz']for v in rows),worst_p95=max(v['p95_ms']for v in rows),peak_ms=max(v['peak_ms']for v in rows),over25=len(si),over100=sum(v['duration_ms']>100 for v in si),draw_peak=peak(v['drawSwap_peak_ms']for v in rows if v['drawSwap_peak_ms']!=''),gpu_peak=peak(v['gpuSwap_peak_ms']for v in rows if v['gpuSwap_peak_ms']!=''),shots=len(shots),ack_count=sum(x['ack_ms']!=''for x in shots),ack_peak=peak(x['ack_ms']for x in shots if x['ack_ms']!=''),escaped=sum(v['outcome']=='撤离成功'for v in rows),bins=len(bins),pressure_high_bins=sum(v['max_level']>1 for v in bins))
    for name in ['box550','nearShift','afterShift','nearExit']:
     sample[name+'_runs']=sum(v[name+'_count']>0 for v in rows)
     sample[name+'_intervals']=sum(v[name+'_count']for v in rows)
     sample[name+'_peak']=peak(v[name+'_max']for v in rows if v[name+'_max']!='')
    keep('summary',sample)
 # Explore the two previously observed paging levels. Count complete time bins by interval END only.
 for stage in ['calibration','main']:
  for page_min,gpu_min in [(0,0),(440,178),(626,298)]:
   for trace in ['full','marks','all']:
    choices=[b for b in tables['bins']if b['stage']==stage and (trace=='all'or b['trace']==trace)and b['r0_pageins']>=page_min and b['r1_pageins']>=gpu_min]
    if not choices:continue
    for category in ['all','level_1','level_above_1']:
     y=[v for v in choices if category=='all'or(category=='level_1'and v['max_level']==1)or(category=='level_above_1'and v['max_level']>1)]
     if not y:continue
     z=[v for v in y if v['scene_peak']!='']
     sm=[v for v in z if v['scene_peak']<=25]
     example=max(sm,key=lambda v:v['r0_pageins']+v['r1_pageins'])if sm else {}
     keep('bins-grouped',dict(stage=stage,page_min=page_min,gpu_min=gpu_min,trace=trace,group=category,windows=len(y),no_endpoints=len(y)-len(z),at_most_25=len(sm),over25=sum(v['scene_peak']>25 for v in z),over100=sum(v['scene_peak']>100 for v in z),max_scene=peak(v['scene_peak']for v in z),max_gpu=peak(v['gpuSwap_peak']for v in z if v['gpuSwap_peak']!=''),max_poll=max(v['poll_gap']for v in y),max_probe=max(v['probe']for v in y),example_batch=example.get('batch',''),example_trial=example.get('trial',''),example_lo_ms=example.get('lo_ms',''),example_scene_max=example.get('scene_peak',''),page=example.get('r0_pageins',''),gpu=example.get('r1_pageins','')))
 if local is None or write:publish()
 return tables
if __name__=='__main__':
 sums=ROOT/'SHA256SUMS'
 if sums.exists():
  files=set()
  for line in sums.read_text().splitlines():
   sha,f=line.split('  ',1)
   assert (ROOT/f).resolve().is_relative_to(ROOT.resolve())and digest(ROOT/f)==sha and f not in files
   files.add(f)
  assert set(p.relative_to(ROOT).as_posix()for p in ROOT.rglob('*')if p.is_file()and p.name!='SHA256SUMS'and not p.name.startswith('.')and '__pycache__'not in p.parts)==files
  print('SHA256 verified',len(files))
 else:raise ValueError('Use the evidence package to run offline verification.')
 rows=audit()
 # Additional checks against the numbers used in this dated report. No moving the pass threshold.
 main=[v for v in rows['trials']if v['stage']=='main']
 assert {(v['batch'],v['trial'])for v in main if v['miss']}=={('B',16),('D',7),('D',33)}
 assert all(v['callbacks']==v['updates']for v in main)
 first=[v['entry_ms']for v in main if v['trial']==1]
 returning=[v['entry_ms']for v in main if v['trial']!=1]
 assert first==[4498,3702,3118,6834]and [len(returning),statistics.median(returning),p95(returning),max(returning)]==[140,617,716,985]
 assert sum(v['credited']for v in main)==172590
 assert max(abs(v[k])for v in main for k in ['start_sync_ms','end_sync_ms'])==1.8
 assert max(v['trace_skew_ms']for v in main)==.128
 exits=[v for v in rows['extraction']if v['stage']=='main'and v['n_at_90_to_96']>0]
 assert len(exits)==76 and max(v['peak_ms']for v in exits if (v['batch'],v['trial'])!=('B',16))==18.7
 assert len([v for v in rows['probe']if v['stage']=='main'])==18
 intervals=[v for v in rows['intervals']if v['stage']=='main']
 assert Counter(v['clock']for v in intervals)==Counter(scene=9,drawSwap=2,gpuSwap=16)
 assert all('Space'not in v['key_events']for v in intervals if v['clock']=='scene')
 if (ROOT/'trace.html').exists():
  import importlib.util
  spec=importlib.util.spec_from_file_location('route_dashboard',ROOT/'method'/'route_dashboard.py')
  mod=importlib.util.module_from_spec(spec)
  spec.loader.exec_module(mod)
  chart=(ROOT/'trace.html').read_text()
  stored=json.loads(chart.split('<script type="application/json" id="raw">')[1].split('</script>')[0])
  assert stored==mod.items(ROOT)and stored['version']==REVISION
  assert len(stored['runs'])==144 and sum(s['full']for s in stored['runs'])==96
  values=[d for trial in stored['runs'] for t,d in trial['scene']]
  assert len(values)==117468 and p95(values)==17.7 and max(values)==57.2
  checks=js(ROOT/'visual-checks.json')['results']
  assert all(x['total']==144 and x['errors']==[]and x['offline']for x in checks)
  assert {x['width']for x in checks}=={320,390,640,1024,1366}
  print('Verified data for 144 plotted trials and 5 offline screen sizes.')
 for item in rows['summary']:
  if item['mode']=='all'and item['stage']=='main':
   print(item['trace'],item['trials'],'runs,',item['miss'],'misses,',item['over100'],'scene gaps over 100ms, peak',item['peak_ms'])
 if (ROOT/'range').is_dir():
  import importlib.util
  spec=importlib.util.spec_from_file_location('route_rig',ROOT/'range'/'method'/'route_rig.py')
  mod=importlib.util.module_from_spec(spec)
  spec.loader.exec_module(mod)
  local=mod.read(ROOT)
  for score in local['groups']:
   if score['preset']=='all':print('localhost',score['phase'],score['passed'],'of',score['count'],'rounds passed,',score['shots'],'shots.')
 print('Archive recomputed. Read the results above before making a performance decision.')
