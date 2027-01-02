"""Recompute the actual full samples separately from the score and the deployment checks."""
from pathlib import Path
import json,math,hashlib,statistics,csv,collections,sys,gzip
if not __debug__:raise SystemExit('请勿使用 -O 或 PYTHONOPTIMIZE')
root=Path(__file__).resolve().parent
def get(f):return json.loads((root/f).read_bytes())
def rows(f):return list(csv.DictReader((root/f).open(encoding='utf-8-sig')))
def digest(f):return hashlib.sha256((root/f).read_bytes()).hexdigest()
def q(a,p=.95):return sorted(a)[math.ceil(p*len(a))-1]
def money(n):return int(str(n).replace(',',''))
def hertz(gaps,ms):return len(gaps)*1000/ms
def games():
 src=root/'field/raw'
 if (src/'rounds.jsonl.gz').exists():
  with gzip.open(src/'rounds.jsonl.gz','rt',encoding='utf-8')as z:
   for row in z:yield json.loads(row)
 else:
  for f in sorted(src.glob('round-*.json')):yield get(f)
def benchmark():
 builds=get('builds.json')
 manifest=builds['published'];target=manifest['index.html'][1]
 assert len(manifest)==62
 assert get('site.json')['head']==builds['head']
 for k in ['rig/assets.csv','field/loaded-assets.csv']:
  for r in rows(k):
   assert manifest[r['asset'if k.startswith('rig')else'file']][1]==r['sha256']
 def fixed(obj):
  assert obj['base']==target and obj['complete']and obj['requested']in ['auto','low','high']
  assert obj['range']and obj['auto']and not any(obj.get(x)for x in ['resized','interrupted','resumed','software','compat'])
  assert obj['thread']=='page'and obj['resolution']==[1920,1080]and obj['dpr']==1
  gaps=[v for t,v in obj['gaps']];assert obj['activeMs']==obj['gaps'][-1][0]
  fire=[x for x in obj['inputs']if x['kind']=='fire']
  assert len(fire)==6 and all(0<=x['hud']<=x['receipt']<=x['drawn']for x in fire)
  return gaps,fire
 def hostcheck(ss,headed):
  assert ss and all((x['lock']or x['headless'])and x['headless']!=headed for x in ss)
  return dict(headless=not headed,locked=sum(x['lock']for x in ss),checks=len(ss))
 rr=rows('rig/rounds.csv')
 allruns=[];shots=[];first=[];slow=[];entries=[];low=[];hosts={};gaps=[];late=[]
 for ch in 'ABC':
  name='rig/source/fixCold'+ch+'/'
  gpu=get(name+'gpu.json')
  assert 'Metal Renderer: Apple M4'in gpu['renderer']
  hosts['rig'+ch]=hostcheck(get(name+'status.json'),not gpu['headless'])
  e=get(name+'entry.json')
  assert e['dataset']['visible']and e['dataset']['focus']and e['dataset']['software']=='false'
  entries.append(e['ms'])
  for j,preset in enumerate(['auto']*3+['high']*3+['low']*3):
   obj=get(name+f'{preset}-{j}.json');assert obj['requested']==preset
   gg,ff=fixed(obj)
   allruns.append(obj);shots+=ff;first.append(ff[0]);gaps+=gg
   hz=hertz(gg,obj['activeMs']);idx=len(allruns)
   assert (float(rr[idx-1]['hz']),float(rr[idx-1]['p95_ms']),float(rr[idx-1]['max_ms']))==(round(hz,3),q(gg),max(gg))
   if hz<60 or q(gg)>25:low.append([ch,j,round(hz,3),q(gg)])
   late.extend([ch,j,t,v]for t,v in obj['gaps']if v>100)
   for event in obj['inputs']:
    delay=max(event['receipt'],event.get('drawn')or 0)
    if delay>100:
     overlap=[v for t,v in obj['gaps']if t>=event['at']and t-v<=event['at']+delay]
     slow.append((event['kind'],delay,max(overlap)))
 assert len(allruns)==len(rr)==len(first)==27 and len(shots)==162
 data=next(r for r in rows('rig/groups.csv')if r['group']=='all')
 hz=hertz(gaps,sum(o['activeMs']for o in allruns))
 assert (float(data['hz']),float(data['p95_ms']),float(data['peak_ms']))==(round(hz,3),q(gaps),max(gaps))
 assert len(rows('rig/all-actions.csv'))==351
 assert len(rows('rig/gt100.csv'))==len(slow)
 def times(f):return dict(count=len(f),maxAck=max(x['receipt']for x in f),maxDraw=max(x['drawn']for x in f))
 cams=rows('rig/camera.csv')
 assert len(cams)==27
 rig=dict(entries=entries,first=times(first),all=times(shots),frames=len(gaps),hz=round(hz,3),p95=q(gaps),peak=max(gaps),late=late,misses=low,actions=dict(collections.Counter(a for a,_,_ in slow)),actionPeak=max(v for a,m,v in slow),swapPeak=max(float(r['peakSwap_ms'])for r in cams),side=max(float(r['firstSide_ms'])for r in cams))
 taps=[];mouseEntries=[];outer=[]
 for ch in 'ABC':
  name='mouse/source/live'+ch+'/'
  r=get(name+'final.json')
  assert not r['errors']and all(manifest[k][1]==h for k,h in r['seen'])
  hosts['mouse'+ch]=hostcheck(get(name+'status.json'),not r['headless'])
  assert 'Metal Renderer: Apple M4'in r['renderer']
  for j in range(1,5):
   v=get(name+'shot-'+str(j)+'.json')
   event=next(i for i in v['inputs'] if i['key']=='mouse0'and i['action']=='mousedown')
   assert event['trusted']and event['receipt']>=event['hud'] and not v['hidden']and v['final']['focus']and v['final']['visible']
   assert v['shoulder']['side']==-v['final']['side']
   taps.append(event);mouseEntries.append(v['entry']);outer+=v['gaps']
 assert len(taps)==12
 ordinary=rows('mouse/ordinary.csv')
 assert len(ordinary)==len(taps)
 assert [float(r['ack_ms'])for r in ordinary]==[i['receipt']for i in taps]
 mouse=dict(count=len(taps),entries=mouseEntries,peak=max(i['receipt']for i in taps),total=max(float(v['event_to_ack_ms'])for v in ordinary),largest=max(i[1]for i in outer),late=sum(v>100 for t,v in outer))
 warm={}
 for loc,p in [('mouse/source/liveC/warm-',p)for p in ('auto','high','low')]+[('field/raw/afterplay-',str(j))for j in (1,2,3)]:
  obj=get(loc+p+'.json')
  win,bullets=fixed(obj)
  warm[loc+p]=dict(hz=round(hertz(win,obj['activeMs']),3),p95=q(win),peak=max(win),**times(bullets))
 result=get('field/verification.json')
 G=[];alls=[];active=0;late=[];wallet=0;success=0;low=[];groups=[];runEntries=[]
 tracked=rows('field/rounds.csv')
 raw=get('field/raw/result.json')
 assert len(tracked)==raw['rounds']and not raw['errors']
 gpu=get('field/raw/gpu.json')
 assert 'Apple M4'in gpu['renderer']
 hosts['field']=hostcheck(get('field/raw/status.json'),not gpu['headless'])
 for n,d in enumerate(games(),1):
  assert d['meta']['number']==n and d['dataset']['software']=='false'and not d['hidden'] and d['init']['focus']and d['init']['visible']
  e=d['exit'];assert e['focus']and e['visible']and e['lost']==1 and e['contextLost']and not e['connected']and e['canvases']==0
  intervals=d['gaps'];elapsed=intervals[-1][0];g=[dt for t,dt in intervals]
  hz=hertz(g,elapsed)
  if hz<60 or q(g)>25:low.append([n,round(hz,4),q(g)])
  active+=elapsed;assert abs(active-d['cumulative_ms'])<.51
  G.extend(g);late.extend([n,t,v]for t,v in intervals if v>100)
  shot=[i['receipt'] for i in d['inputs']if i['action']=='keydown'and i['key']=='Space']
  row=tracked[n-1]
  assert (int(row['round']),row['mode'],row['style'],row['requested'],int(row['entry_ms']))==(n,d['meta']['mode'],d['meta']['style'],d['meta']['view'],d['entry'])
  assert (int(row['intervals']),float(row['active_ms']),float(row['p95_ms']),float(row['peak_ms']))==(len(g),elapsed,q(g),max(g))
  assert (int(row['over25']),int(row['over100']),int(row['fire_input']),int(row['fire_ack']))==(sum(v>25 for v in g),sum(v>100 for v in g),len(shot),len(shot))
  assert int(row['escaped'])==(d['debrief']['caption']=='撤离成功') and row['cleanup']==row['visible_and_focused']=='1'
  assert int(row['swap'])==d['meta']['swap'] and row['actual']==d['init']['view']
  if shot:assert max(shot)==float(row['peak_ack_ms'])
  alls+=shot
  runEntries.append(d['entry'])
  assert wallet==money(d['balanceBefore'])
  if d['debrief']['caption']=='撤离成功':
   success+=1;wallet+=money(d['debrief']['value'])
  assert wallet==money(d['balanceAfter'])
 assert (n,len(G),success,wallet)==(result['rounds'],result['intervals'],result['results'].get('撤离成功',0),result['balance'])
 assert active>=1800000 and abs(active-raw['active_ms'])<.51 and len(tracked)==n
 assert round(hertz(G,active),4)==result['pooled_hz']and max(G)==result['max']and q(G)==result['p95']
 assert len(late)==result['over100']
 old=get('field/retention-gate.json')
 assert old['passed']and not old['detached']
 field=dict(rounds=n,frames=len(G),seconds=round(active/1e3,3),hz=round(hertz(G,active),4),p95=q(G),peak=max(G),late=late,misses=low,entries=[runEntries[0],statistics.median(runEntries[1:]),max(runEntries[1:])],large=sum(t>10000 for t in runEntries),shots=len(alls),maxAck=max(alls,default=None),wins=success,balance=wallet)
 version=get('memory/version.json')
 assert version['sha']==target and 'Metal Renderer: Apple M4'in version['renderer']
 mem=get('memory/rounds.json')
 assert len(mem)==get('memory/result.json')['rounds']==72 and not get('memory/result.json')['faults']
 assert all(v['ready']and v['focus']and v['visible']and v['hardware']for v in mem)
 assert all(sum(x['view']==view for x in mem)==36 for view in ('shoulder','first'))
 counts=get('memory/counts.json')
 assert not any(v['world']or v['field']or not v['focus']or v['visibility']!='visible'for v in counts)
 clean=[e for e in counts if e['step']=='gc2'and e['i']>=4]
 assert clean[-1]['i']==72 and len({r['jsEventListeners'] for r in clean})==1
 detached=get('memory/detached.json')
 assert not any('world'in k for k in detached['groups'])
 request=[e for e in get('memory/network.json') if e[1]=='request' and '/bank-'in e[2]]
 ms=[r['firstFrame']for r in mem]
 env=get('memory/status.json')
 hosts['memory']=dict(headless=version['headless'],locked=sum(s['lock']for s in env),checks=len(env))
 memory=dict(rounds=72,first=ms[0],p50=statistics.median(ms[1:]),p95=q(ms[1:]),highest=max(ms[1:]),bank=len(request),detached=detached['total'],listeners=clean[-1]['jsEventListeners'],heap=[round(e['usedSize']/1048576,3)for e in clean],slow=[[i+1,v]for i,v in enumerate(ms)if v>=10000])
 prime=get('prime/prime.json')
 assert prime['pass']and not prime['errors']and prime['tree']==get('site.json')['tree']
 assert sorted((r['dpr'],r['low']) for r in prime['sessions'])==[(1,False),(1,True),(2,False),(2,True)]
 for r in prime['sessions']:
  assert r['focus']and r['visible']and r['post']==0 and len(r['rows'])==8 and r['factory']['after']==r['factory']['before']
  for c in r['rows']:
   assert c['before']==c['after']and c['deliberate']==c['fault']and len(c['calls'])==1 and c['calls'][0]['isolated']
   reading=c['calls'][0]['reading']
   assert reading['viewport']==reading['scissor']==[0,0,32,32] and reading['rawVP']==reading['rawClip']==[0,0,32*r['dpr'],32*r['dpr']]
   assert reading['clip']and reading['rawTest']and not reading['auto']and not reading['needs']
 return dict(rig=rig,mouse=mouse,field=field,memory=memory,warm=warm,host=hosts)
if __name__=='__main__':
 if '--build'in sys.argv:
  root=Path(sys.argv[sys.argv.index('--build')+1]).resolve()
  data=benchmark()
  assert not (root/'findings.json').exists()
  (root/'findings.json').write_text(json.dumps(data,ensure_ascii=False,indent=2)+'\n')
 else:
  data=benchmark()
  assert data==get('findings.json')
  expected={}
  for line in (root/'SHA256SUMS').read_text().splitlines():
   h,f=line.split('  ',1)
   assert f not in expected and not Path(f).is_absolute() and '..'not in Path(f).parts
   assert digest(f)==h,f
   expected[f]=h
  import runpy
  matched=get('matched/source.json')
  builds=get('builds.json')
  assert matched['head']==builds['head'] and matched['index']==builds['published']['index.html'][1]and matched['probe']==builds['published']['check.html'][1]
  assert matched['chrome']==get('machine.json')['chrome']
  runpy.run_path(str(root/'matched/verify_matched.py'),run_name='__main__')
  game=get('game/play-live/summary.json')
  tests=rows('game/play-live/cases.csv')
  assert game['head']==builds['head']and game['index']==matched['index']
  assert game['expected']==game['passed']==game['count']==len(tests)==18
  assert game['failure']==game['flaky']==game['skipped']==0
  assert all(row['status']=='passed'and int(row['retry'])==0 for row in tests)
  assert {r['file']for r in tests}=={'orientation.spec.js','gunplay.spec.js','pack-order.spec.js','patrol.spec.js','pointer-lock.spec.js'}
  shots=list((root/'game/play-live').glob('*.png'))
  assert len(shots)>=12
  assert all(game['screens'][f.name]==[f.stat().st_size,digest(f)]for f in shots)
  print('正式站交互',len(tests),'通过，入选截图',len(shots))
  runpy.run_path(str(root/'exit-study/verify_exit.py'),run_name='__main__')
  from method import pressure
  pressure.read(root)
  from method import encounters
  encounters.read(root)
  from method import arrival_checks
  arrival_checks.read(root)
  from method import window_checks
  window_checks.read(root)
  from method import callbacks
  callbacks.compare(root)
  from method import browser_intervals
  browser_intervals.save(root)
  from method import contact_times, fixed_schedule
  from method import paging_check
  paging_check.save(root,False)
  contacts,spikes=contact_times.check(root)
  scheduled=fixed_schedule.check(root)
  assert len(scheduled)==198
  print('浏览器长帧对齐',len(contacts),'更新间隔超过 25 ms',len(spikes),'试射排程',len(scheduled),'计划至绘制大于 100 ms',sum(x['plan_to_draw_ms']>100 for x in scheduled))
  grade=get('ratings.json')
  assert round(sum(e['score']for e in grade['items']),2)==grade['total']
  print('校验文件',len(expected),'独立评分',grade['total'])
 for what in ('rig','field'):
  a=data[what]
  print(what,'帧间隔数',a['frames'],'更新率',a['hz'],'P95',a['p95'],'最长',a['peak'],'超过 100 ms',len(a['late']),'单轮低于 60 或 P95 超过 25',len(a['misses']))
 print('首枪',data['rig']['first'],'鼠标',data['mouse']['peak'],'重复进场最长',data['memory']['highest'])
