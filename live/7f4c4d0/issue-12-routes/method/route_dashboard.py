"""Build a read-only, self-contained view of the instrumented live matches."""
import json,csv,sys,gzip,hashlib,math
from pathlib import Path
def items(folder):
 def rows(name):return list(csv.DictReader((folder/(name+'.csv')).open(encoding='utf-8-sig')))
 def code(row):return row['batch']+'%02d'%int(row['trial'])
 rounds=[x for x in rows('trials') if x['stage']=='main']
 def build_list():
  data={}
  for r in rounds:
   key=r['batch'];idx=int(r['trial']);label='round-%03d'%idx
   if key not in data:data[key]=json.loads(gzip.decompress((folder/'raw'/key/'events.json.gz').read_bytes()))
   v=data[key][label];c=data[key][label+'-clocks']
   a=v['gaps']
   assert len(a)==int(r['updates'])
   assert abs(len(a)*1000/a[-1][0]-float(r['hz']))<.00001
   clocks=c['clockTimes']
   entries=[[t,d]for t,d in a]
   shot=[[q['at'],q.get('receipt')]for q in v['inputs']if q['key']=='Space'and q['action']=='keydown']
   assert len(shot)==2
   yield dict(id=code(r),full=r['trace']=='full',third=r['mode']=='scout',miss=r['miss']=='1',entry=int(r['entry_ms']),result=r['outcome'],p95=float(r['p95_ms']),hz=float(r['hz']),time=r['date'][11:19],scene=entries,shot=shot,draw=clocks.get('drawSwap',[]),gpu=clocks.get('gpuSwap',[]),e=float(r['markE']),shift=float(r['shift_ms'])if r['near_release']=='1' else None,init=[v['dataset']['requested'],*v['buffer']])
 def group(rows):
  return [[code(r),r['clock'],float(r['from_ms']),float(r['to_ms']),float(r['duration_ms']),r['hud_distance'],r['page_duration'],r['page_cpu'],r['CrGpuMain_duration'],r['CrGpuMain_cpu'],r['longtask_overlap'],r['worker_overlap']]for r in rows if r['stage']=='main']
 def counts(rows):
  return [[code(r),r['clock'],float(r['to_ms']),int(r['r0_pageins']),int(r['r1_pageins']),float(r['span']),float(r['poll_gap']),float(r['probe'])]for r in rows if r['stage']=='main'and r['pad_ms']=='25']
 return dict(runs=list(build_list()),gaps=group(rows('intervals')),counts=counts(rows('counters')),version=(json.loads(gzip.decompress((folder/'raw'/rounds[0]['batch']/'events.json.gz').read_bytes()))['design']['head']))
def make(folder):
 data=items(folder)
 chart=Path('lab/route-trace.html').read_text()
 assert chart.count('/*ACTIVE_SAMPLE*/')==1
 payload=json.dumps(data,ensure_ascii=False,separators=(',',':'),allow_nan=False).replace('<',r'\u003c')
 page=chart.replace('/*ACTIVE_SAMPLE*/',payload)
 target=folder/'trace.html'
 with target.open('x')as out:out.write(page)
 print(target,len(data['runs']),len(data['gaps']),target.stat().st_size,hashlib.sha256(payload.encode()).hexdigest())
if __name__=='__main__':make(Path(sys.argv[1]))
