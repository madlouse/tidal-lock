"""Supplement to #12. Recalculate optional diagnostics without changing the fixed 27-round criterion."""
from pathlib import Path
import csv,json,hashlib,sys,gzip,math,statistics,io,bisect,collections
groups=['gameA','plainA','liteA','liteB','gameB','plainB','plainC','liteC','gameC']
def p95(s):
 if s:return sorted(s)[math.ceil(.95*len(s))-1]
def intervals(values):
 return [(b,round(b-a,3))for a,b in zip(values,values[1:])]
def peak(s):return max((v for t,v in s),default='')
def read(root,write=False):
 root=Path(root)
 sums=json.loads((root/'source.json').read_bytes())
 def get(path):
  return json.loads(gzip.decompress((root/path).read_bytes()))
 rows=[];outliers=[];shots=[];actions=[];clocks=[];submissions=[];expensive=[]
 for group in groups:
  dataset=get('raw/'+group+'.json.gz')
  method=group[:-1];plain=method=='plain'
  assert dataset['errors']==[] and 'Apple M4'in dataset['entry']['renderer']
  assert dataset['entry']['chrome']==sums['chrome']
  assert all(q['headless']for q in dataset['status'])and len(dataset['status'])>=6
  assert dataset['entry']['expected']==(None if plain else sums['index'])
  for i in range(1,5):
   def value(prefix):return dataset[prefix+'-'+str(i)]
   d=value('auto');times=value('times');status=value('details');slots=value('slots')
   assert d['complete']and not times['loss']and times['skew']<4 and status['span']<5 and status['worker']
   assert status['status']==[True,'visible']and all(status['end']) and status['series']['focus']==[]
   size=[1920,1080] if i==4 else[1600,900]
   assert d['buffer']==size
   if plain:assert d['kind']=='control'
   else:
    assert d['base']==sums['index'] and d['auto']and not d['software'] and not d['compat']
    assert d['requested']==('high'if i==4 else'auto') and d['resolution']==[1920,1080]
   dur=d['activeMs'];gaps=d['gaps'];durations=[a[1] for a in gaps];hz=len(gaps)*1000/dur
   assert abs(dur-gaps[-1][0])<.12
   clocks_in=times['clockTimes']
   if method=='lite':assert not clocks_in and times['mode']=='marks-only'
   else:assert sorted(clocks_in)==['drawSwap','gpuSwap','macLink']
   series={'scene':gaps}
   for name,g in clocks_in.items():
    if not g:
     assert times['span'][name]=={'available':False,'count':0}
    else:
     assert len(g)>100 and times['span'][name]['threads']==1
     series[name]=intervals(g)
     assert all(v>0 for _,v in series[name])
   base=dict(tag=group,trial=i,mode=method,pixels='x'.join(map(str,size)))
   for k in ['scene','drawSwap','gpuSwap','macLink']:
    if k not in series:clocks.append(dict(**base,kind=k,origin='not requested'if method=='lite'else'no samples',count=0,p95='',peak='',over25='',over100=''))
    else:
     delta=[g for _,g in series[k]]
     clocks.append(dict(**base,kind=k,origin='observed',count=len(delta),p95=p95(delta),peak=max(delta),over25=sum(g>25 for g in delta),over100=sum(g>100 for g in delta)))
   stream=gzip.decompress((root/'raw'/group/('counts-'+str(i)+'.csv.gz')).read_bytes()).decode()
   samples=list(csv.DictReader(io.StringIO(stream)))
   t=[float(row['epoch_ms'])-slots['epoch']for row in samples]
   assert all(a<b for a,b in zip(t,t[1:]))and t[0]<0 and t[-1]>dur
   timebase=max(abs(slots[k]['stamp']-slots[k]['epoch'])for k in ['pre','post'])
   assert slots['pre']['focus'] and slots['post']['focus']
   roles={x['role']:'r'+str(x['slot'])+'_'for x in slots['roles']if x['role']in ('browser','page','GPU')and x['exists']}
   assert set(roles)=={'browser','page','GPU'}
   assert all(all(int(q[j+'valid'])for j in roles.values())for q in samples)
   drift=max(abs((float(r['clock_ms'])-float(samples[0]['clock_ms']))-(t[j]-t[0]))for j,r in enumerate(samples))
   denom=sum(v for v in durations)
   first=gaps[0][0]
   frame_longs=[(end,v,round(max(0,min(end,dur)-max(end-v,0)),3))for end,v,*_ in status['series']['loaf']if v>100]
   inputs=d['inputs'];fired=[x for x in inputs if x['kind']=='fire']
   assert len(fired)==(0 if plain else 6)
   for j,f in enumerate(fired):
    delay=round(f['at']-first-300-[910,2520,6480,9510,12420,16100][j],1)
    assert delay>=-.11
    assert 0<=f['hud']<=f['receipt']<=f['drawn']
    shots.append(dict(**base,shot=j+1,weapon=f['held'],event_ms=f['at'],dispatch_delay_ms=delay,hud_ms=f['hud'],ack_ms=f['receipt'],drawn_ms=f['drawn'],scheduled_to_draw_ms=round(delay+f['drawn'],1)))
   for x in inputs:
    for key in ['receipt','drawn']:
     if (x.get(key) or 0)>100:
      elapsed=x[key]
      actions.append(dict(**base,kind=x['kind'],weapon=x.get('held',''),at=x['at'],channel=key,elapsed=elapsed,scene_peak=max((v for t1,v in gaps if t1>=x['at']and t1-v<=x['at']+elapsed),default='')))
   for c,vec in series.items():
    for stop,gap in vec:
     if gap<=25:continue
     start=round(stop-gap,3)
     nearby=[r['kind']+' @'+str(r['at']) for r in inputs if start-200<=r['at']<=stop+200]
     lo=max(0,bisect.bisect_right(t,start-25)-1);hi=min(len(t)-1,bisect.bisect_left(t,stop+25))
     def pages(role):
      field=roles[role]+'pageins'
      return int(samples[hi][field])-int(samples[lo][field])
     def overlap(k):
      a=series.get(k,status['series'].get(k,[]))
      return max((x[1] for x in a if x[0]>start and x[0]-x[1]<stop),default='')
     outliers.append(dict(**base,clock=c,start_ms=start,stop_ms=stop,interval=gap,scene=overlap('scene'),draw=overlap('drawSwap'),swap=overlap('gpuSwap'),raf=overlap('raf'),longtask=overlap('tasks'),worker=overlap('worker'),pageins=pages('page'),gpu_pageins=pages('GPU'),time_window_ms=round(t[hi]-t[lo],2),near_actions=' | '.join(nearby)))
   for end,delay,inside in frame_longs:
    expensive.append(dict(**base,end_ms=end,duration=delay,active_overlap=inside))
   rows.append(dict(**base,entry_ms=dataset['entry'].get('ms','')if i==1 else'',setup_ms=d.get('entryMs',''),active_ms=round(dur,3),count=len(durations),hz=round(hz,4),p95_ms=p95(durations),peak_ms=max(durations),miss=int(hz<60 or p95(durations)>25),over100=sum(g>100 for g in durations),draw_peak=peak(series.get('drawSwap',[])),swap_peak=peak(series.get('gpuSwap',[])),link_peak=peak(series.get('macLink',[])),max_ack=max((a['receipt']for a in fired),default=''),max_drawn=max((a['drawn']for a in fired),default=''),clock_bound_ms=round(timebase,3),drift_ms=round(drift,3),trace_skew_ms=times['skew'],timing_spread_ms=status['span'],sampler_max_ms=max(float(q['probe_ms'])for q in samples)))
 assert len(rows)==36 and len(shots)==144 and len(clocks)==144
 for file,items in [('trials',rows),('shots',shots),('clock-sources',clocks),('long-intervals',outliers),('actions-over-100',actions),('browser-long-frames',expensive)]:
  path=root/(file+'.csv')
  if not items:
   if write:path.write_text('tag,trial,mode,pixels\n',encoding='utf-8-sig')
  elif write:
   with path.open('w',encoding='utf-8-sig',newline='') as out:
    w=csv.DictWriter(out,fieldnames=list(items[0]),lineterminator='\n')
    w.writeheader();w.writerows(items)
  assert [{k:str(v) for k,v in item.items()}for item in items]==list(csv.DictReader(path.open(encoding='utf-8-sig'))),file
 for mode in ('game','lite','plain'):
  m=[x for x in rows if x['mode']==mode]
  print(mode,'trials',len(m),'max',max(x['peak_ms'] for x in m),'misses',sum(x['miss'] for x in m),'swap',max((x['swap_peak'] for x in m if x['swap_peak']!=''),default='n/a'),'maxDrawn',max((x['max_drawn']for x in m if x['max_drawn']!=''),default='n/a'))
 print('events over 100 ms',collections.Counter(x['clock']for x in outliers if x['interval']>100), 'actions',collections.Counter(x['kind']for x in actions),'LoAF overlapping activity by >100ms',len([a for a in expensive if a['active_overlap']>100]))
 return rows
if __name__=='__main__':read(Path(__file__).resolve().parent)
