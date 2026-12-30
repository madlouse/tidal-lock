"""Replay the retained-references and rendering comparisons without a running game."""
import csv,hashlib,json,sys,tempfile,subprocess
from pathlib import Path
root=Path(__file__).resolve().parent.parent
def get(f):return json.loads((root/f).read_text())
def rows(f):return list(csv.DictReader((root/f).open(encoding='utf-8-sig')))
def sha(path):return hashlib.sha256(path.read_bytes()).hexdigest()
for name,digest in get('checksums.json').items():
 assert sha(root/name)==digest,name
builds=[get('gates/'+key+'.json')for key in ['integrated','spritefix']]
assert all(len(v)==59 for v in builds)
r=get('gates/local.json')
for v in r['commands']:assert v['status']==v['expected']
assert r['commands'][0]['expected']==1 and all(a['status']==0 for a in r['commands'][1:])
assert '# pass 283'in next(a['summary']for a in r['commands']if a['id']=='step8')
if (root/'gates/orca.json').exists():
 o=get('gates/orca.json')
 assert o['issue_number']==40 and o['passed'] and not o['scope_expanded']and all(v['exit_code']==0 for v in o['checks'])
 assert sorted(o['changed_files'])==sorted(['src/actors.js','src/kit/effects.js','artwork/rig/SHA256SUMS','tests/actors.test.js'])
print('Release files and candidate test status verified')
for tag,count in [('oldEight',8),('fixEight',8),('fixTwelve',12),('oldLong',72),('fixLong',72)]:
 def data(f):return get('control/'+tag+'/'+f+'.json')
 before=tag.startswith('old')
 assert data('version')['sha']==builds[0 if before else 1]['index.html']
 assert data('result')['rounds']==count and not data('result')['faults']
 assert all(x['lock']for x in data('status'))
 assert len(data('rounds'))==count
 assert all(x['hardware']and x['focus']and x['ready']and x['visible']for x in data('rounds'))
 assert all(x['world']==0 and x['field']==0 and x['lobby']for x in data('counts'))
 filtered=[x for x in data('counts')if x['step']=='gc2'and x['i']]
 for x in filtered:
  assert x['connected']==153 and x['jsEventListeners']==43
 assert filtered[-1]['i']==count and filtered[0]['i']==4
 if not before:assert len(set(x['nodes'] for x in filtered))==1
 expected=count if before else 0
 assert data('detached')['total']==expected
 assert data('detached')['groups'].get('CANVAS#world',{}).get('roots',0)==expected
 if count==72:
  assert data('version')['mode']=='plan'
  assert all(r['view']==['shoulder','first','first','shoulder'][(r['i']-1)%4]for r in data('rounds'))
 if count==8:
  h=data('heap-summary')
  assert h['webgl2_native']==len(h['detached_paths'])==(8 if before else 0)
  for path in h['detached_paths']:
   assert path[1][-1]=='_listeners' and path[2][-1]=='dispose' and path[-1][0]=='WebGL2RenderingContext'
 print(tag,'cycles',count,'nodes',filtered[0]['nodes'],filtered[-1]['nodes'],'detached',data('detached')['total'])
assert get('visual/integrated-markers.json')==get('visual/spritefix-markers.json')
for series in ['paired','oldControl']:
 prefix='visual/'+series+'/'
 raw=get(prefix+'frames.json')
 paired=get(prefix+'compare.json')
 px=rows(prefix+'pixel.csv')
 assert len(raw)==186 and len(px)==len(paired)==93
 for p,c in zip(px,paired):
  left,right=[next(v for v in raw if v['kind']==kind and all(v[i]==c[i]for i in ('n','quality','take'))) for kind in ('base','fix')]
  assert c['screen']==(left['screen']==right['screen'])==(p['same_screen']=='True')==(int(p['changed'])==0)
  assert c['canvas']==(left['canvas']==right['canvas'])
  assert int(p['maximum'])<=2
 print(series,'93 pairs, pixels differing',sum(int(t['changed'])for t in px),'out of',93*1280*720)
if (root/'visual/depth.json').is_file():
 depths=get('visual/depth.json')
 pairs=lambda k:[(v['name'],v['quality'],v['n'],v['signals'])for v in depths if v['k']==k]
 assert pairs('base')==pairs('fix')
 for kind in ['Muzzle flash','Drift','scope']:
  assert any(item['label']==kind and item['passed']and item['opacity']>0 for *_,signals in pairs('fix') for item in signals)
 print('GPU depth comparisons',len(pairs('fix')))
subprocess.run([sys.executable,root/'method/rig/replay.py'],check=True)
for folder,script in [('traced','rig/paired-stats.py'),('active','active/compute.py'),('mouse','mouse/stats.py')]:
 if not (root/folder/'stats').is_dir():continue
 with tempfile.TemporaryDirectory()as scratch:
  out=Path(scratch)
  p=subprocess.run([sys.executable,root/'method'/script,root/folder/'data',out],capture_output=True,text=True)
  assert p.returncode==0,p.stderr[-400:]
  files={f.name for f in (root/folder/'stats').glob('*.csv')}
  assert files=={f.name for f in out.glob('*.csv')}
  for key in files:
   assert rows(out/key)==rows(folder+'/stats/'+key),key
  print(folder,len(files),'tables match')
for name,n in [('chrome40',52),('wk40',12)]:
 txt=(root/'gates'/(name+'.txt')).read_text()
 assert txt.count('✓')==n and f'{n} passed'in txt and '✘'not in txt
if (root/'gates/orca.json').exists():
 o=get('gates/orca.json')
 assert o['branch']=='orca/I40' and o['repo']=='madlouse/tidal-lock'
 assert len(o['checks'])==17 and sum(c['kind']=='command'for c in o['checks'])==9
 print('Orca Kit',o['head_sha'],len(o['checks']),'checks passed')
if (root/'traced/stats').is_dir():
 trace=rows('traced/stats/runs.csv')
 assert len(trace)==18
 for name in ['baseA','fixA','fixB','baseB','baseC','fixC']:
  assert [int(row['trial'])for row in trace if row['browser']==name]==[1,2,3]
  assert not get(f'traced/data/{name}/errors.json')
  for n in (1,2,3):
   probe=get(f'traced/data/{name}/auto-{n}.json')
   assert probe['complete']is True and probe['range']is True and probe['auto']is True
   assert probe['software']is False and probe['compat']is False
   # The field probe only adds these flags when the corresponding event occurs.
   assert all(probe.get(k,False)is False for k in ('interrupted','resized','resumed'))
 assert all(float(z['p95_ms'])<=25 and float(z['hz'])>=60 for z in trace)
 print('Traced samples',len(trace),'scene updates >100 ms',sum(int(z['over100']) for z in trace))
if (root/'active/stats').is_dir():
 assert all(builds[1][f]==value for t,f,value in get('active/data/resources.json'))
 raw=get('active/data/result.json')
 assert raw['active_ms']>=raw['goal_ms']==1800000 and raw['errors']==[]
 assert 'Apple M4'in get('active/data/gpu.json')['renderer']
 assert all(x['lock']for x in get('active/data/status.json'))
 seq=rows('active/stats/rounds.csv')
 assert len(seq)==raw['rounds'] and sum(int(r['swap'])for r in seq)>0
 assert all(float(r['hz'])>=60 and float(r['p95_ms'])<=25 for r in seq)
 assert all(r['cleanup']==r['visible_and_focused']=='1' and r['fire_input']==r['fire_ack']for r in seq)
 assert len({(r['mode'],r['style'],r['actual'])for r in seq})==12
 assert [c['step']for c in get('active/data/after.json')]==['end','gc190','idle','gc2']
 detached=get('active/data/detached.json')
 assert 'CANVAS#world' not in detached['groups']
 print('Endurance',len(seq),'rounds',sum(int(r['fire_input'])for r in seq),'shots triggered',sum(int(r['over100'])for r in seq),'scene updates >100 ms. Detached roots',detached)

if (root/'active/scenes').is_dir():
 assert sha(root/'active/data/release-069.json')=='ead3426d133201fad7295c3eba66ba6bbddaa707b16b5ec7d8c7c1fcf14e8c64'
 with tempfile.TemporaryDirectory()as tmp:
  dest=Path(tmp)
  subprocess.run([sys.executable,root/'method/active/states.py',root/'active/data',dest],capture_output=True,text=True,check=True)
  for key in ('states','coverage'):
   assert rows(dest/(key+'.csv'))==rows(root/'active/scenes'/(key+'.csv'))
 print('Reference incident and matching HUD states checked')
if (root/'mouse/stats').is_dir():
 regular=rows('mouse/stats/ordinary.csv')
 warm=rows('mouse/stats/warm.csv')
 assert len(regular)==24 and len(warm)==6
 assert all(float(t['hz'])>=60 and float(t['p95_ms'])<=25 for t in regular+warm)
 print('Repeated mouse first shots',len(regular),'warm trials',len(warm))
if (root/'host/stats').is_dir():
 with tempfile.TemporaryDirectory()as tmp:
  scratch=Path(tmp)
  subprocess.run([sys.executable,root/'method/active/pressure-stats.py',root/'active/data',scratch],capture_output=True,text=True,check=True)
  assert {f.name for f in (root/'host/stats').glob('*.csv')}=={f.name for f in scratch.glob('*.csv')}
  for f in scratch.glob('*.csv'):assert rows(f)==rows(root/'host/stats'/f.name),f.name
  print('Aggregate host counters and scene window alignment verified')
with tempfile.TemporaryDirectory()as tmp:
 scratch=Path(tmp)
 subprocess.run([sys.executable,root/'method/plots.py',scratch],check=True)
 for name in ['control/recovery.svg','traced/timing.svg']:
  assert sha(root/name)==sha(scratch/name)
print('Two charts recomputed')
import collections
late=[]
for a in rows('bench/stats/gt100.csv'):
 stream=get('bench/data/'+a['profile']+'/'+a['file'])
 t=float(a['at']);end=t+float(a['ack_ms'])
 intervals=[d for s,d in stream['gaps']if s>t and s-d<end]
 assert intervals
 late.append(max(intervals))
assert len(late)==135 and max(late)==16.1
assert collections.Counter(row['action']for row in rows('bench/stats/gt100.csv'))=={'aim':81,'swap':54}
if (root/'traced/stats/over100.csv').is_file():
 delayed=rows('traced/stats/over100.csv')
 assert collections.Counter(row['action']for row in delayed)=={'aim':54,'swap':36}
 assert max(float(row['peak_scene_ms']) for row in delayed)==28
if (root/'mouse/stats/over100.csv').is_file():
 delayed=rows('mouse/stats/over100.csv')
 assert collections.Counter(row['action']for row in delayed)=={'aim':18,'swap':12}
 assert max(float(row['peak_until_ack']) for row in delayed)==11.7
 assert not any(row['lock_at_end']=='True' for row in rows('mouse/stats/ordinary.csv'))
print('Long action receipts reviewed independently of scene update gaps')
if (root/'handles/checks.json').is_file():
 target='DIV planActions finalActions count=2'
 for path in ['handles','handles/boolean']:
  if not (root/path/'checks.json').is_file():continue
  checked=get(path+'/checks.json')
  handle_runs=get(path+'/refs.json')
  record=get(path+'/result.json')
  assert record['rounds']==len(handle_runs)==12 and record['expected']==builds[1]['index.html']
  assert not record['errors']and all(z['lock']for z in get(path+'/status.json'))
  assert 'Apple M4'in get(path+'/gpu.json')['renderer']
  runs=rows(path+'/ordinary.csv')
  assert len(runs)==12
  assert any(v['q']=='False'for v in runs)
  for r,info in zip(runs,handle_runs):
   assert int(r['number'])==info['number']and r['q']==str(info['usedQ'])
   assert len(info['labels'])==int(r['returned_elements'])
   for v in info['labels']:
    assert v['id']=='back'and v['tag']=='BUTTON'and v['parent']=='planActions finalActions' and v['siblings']==['again','back']
  if path=='handles':
   assert all(bool(v['labels'])!=v['usedQ'] for v in handle_runs)
   assert [z['stage']for z in checked]==['lobby','retained','partial','released']
   assert [z['held']for z in checked]==[0,3,2,0]
  else:
   assert not any(z['labels']for z in handle_runs)
   assert [z['stage']for z in checked]==['lobby','boolean']
   assert all(z['held']==0 for z in checked)
  for z in checked:
   assert z['groups'].get(target,{}).get('roots',0)==z['held']==z['detached']
  print('Test harness control',path,'detached roots',[z['detached']for z in checked])
 assert sum(r['pressed_Q']=='0' for r in rows('active/stats/rounds.csv'))==67
 assert get('active/data/detached.json')['groups']['DIV']['roots']==67
print('All listed evidence verified')
