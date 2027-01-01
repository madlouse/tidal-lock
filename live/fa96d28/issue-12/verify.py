#!/usr/bin/env python3
"""潮汐禁区 fa96d28。标准库离线复算。验证归档和读数的一致性，保留失败记录。"""
from pathlib import Path
import json,gzip,csv,hashlib,math,re,collections
if not __debug__: raise SystemExit('请勿使用 -O 或 PYTHONOPTIMIZE')
root=Path(__file__).resolve().parent
def get(f):return json.loads((root/f).read_bytes())
def rows(f):return list(csv.DictReader((root/f).open(encoding='utf-8-sig')))
def digest(f):return hashlib.sha256((root/f).read_bytes()).hexdigest()
def q(a,p=.95):return sorted(a)[math.ceil(p*len(a))-1]
def money(n):return int(str(n).replace(',',''))
def check_dir():
 manifest=root/'SHA256SUMS'
 if not manifest.exists():raise SystemExit('缺少 SHA256SUMS')
 hashes={}
 for line in manifest.read_text().splitlines():
  expected,path=line.split('  ',1)
  assert path not in hashes and not Path(path).is_absolute()and '..'not in Path(path).parts
  assert digest(path)==expected,path
  hashes[path]=expected
 assert hashes
 print('校验文件',len(hashes))
def fixed(obj):
 assert obj['base']==target and obj['complete']and obj['requested']in ['auto','low','high']
 assert obj['range']and obj['auto']and not any(obj.get(x)for x in ['resized','interrupted','resumed','software','compat'])
 gaps=[v for t,v in obj['gaps']];assert obj['activeMs']==obj['gaps'][-1][0]
 fire=[x for x in obj['inputs']if x['kind']=='fire']
 assert len(fire)==6 and all(0<=x['hud']<=x['receipt']<=x['drawn']for x in fire)
 assert len(gaps)*1000/obj['activeMs']>=60 and q(gaps)<=25
 return gaps,fire
def summary(name,arr):
 groups=rows('rig/groups.csv')if name=='rig' else rows('signals/direct-groups.csv')
 match=next(c for c in groups if c['group']==('all'if name=='rig'else name))
 times=[g[1]for d in arr for g in d['gaps']];hz=1000*len(times)/sum(d['activeMs'] for d in arr)
 assert round(hz,3)==float(match['hz'])and q(times)==float(match['p95_ms'if name=='rig'else'p95'])
 assert max(times)==float(match['peak_ms'if name=='rig'else'peak'])
 print(name,len(arr),'轮',len(times),'个间隔',round(hz,3),'Hz P95',q(times),'ms  最大',max(times),'ms')
check_dir()
spec=get('delivery.json');current=spec['revision']
rating=get('ratings.json')
assert rating['commit']==current and len(rating['lines'])==5
assert [round(sum(x[k] for x in rating['lines']),2)for k in [1,2,3]]==[rating['score'],10,rating['previousScore']]==[8.85,10,8.90]
assert rating['confirmedNine']==False
for md in root.rglob('*.md'):
 for rel in re.findall(r'\]\(([^)]+)\)',md.read_text()):
  if rel.startswith(('https://','http://','#')):continue
  path=(md.parent/rel.split('#')[0]).resolve()
  assert root in path.parents and path.is_file(),(md,rel)
if (root/'report.html').exists():
 page=(root/'report.html').read_text()
 assert page.count('data:image/')>=7 and ('src="http' not in page) and page.count('@@')==0
print('评分及文档链接通过')
assert current=='fa96d28b2607d7ad1a456cc5c6cb34a0287c9bd5'
assert spec['id']=='dpl_v2MTmQSmvJNbCEKPfncz5kHg2ZDD'and [p['pr']for p in spec['branches']]==[38,39,41]
assert all(p['state']=='MERGED'and p['issueState']=='CLOSED'and p['passed']for p in spec['branches'])
manifest=get('builds.json')['published'];target=manifest['index.html'][1]
assert len(manifest)==59 and sum(t[0]for t in manifest.values())==9312906
assert target=='198ab94b451c9230429b7269db0f3b7c5b31b763c89ce7af6467f3f02b178c6e'
assert get('release/gates.json')['tests']=={'tests':294,'pass':294,'fail':0,'cancelled':0,'skipped':0,'todo':0}
scope=get('release/candidate/scope.json')
gatespec=get('release/gates.json')
assert [gatespec[k]for k in ('hud','backpacks','manifest','staged','src','commit','release')]==[9088,384,345,59,456,current,spec['id']]
assert scope['tree']==spec['tree'] and scope['artifacts']==59 and [qtr['passed']for qtr in scope['tests'][:7]]==[52,16,4,4,4,4,4]
assert [x for x in get('comparison/same-tree-local/field/raw/round-089.json')['gaps']if x[1]>100]==[[5944,110.7]]
for n in [10,11,12]:
 m={};room=None
 for l in (root/f'pair/release{n}.txt').read_text().splitlines():
  if l.startswith('MATCH '):
   _,sha,size,k=l.split(' ',3);assert k not in m;m[k]=[int(size),sha]
  if l.startswith('Room '):room=json.loads(l[5:])
 assert m==manifest and room['joined']==[0,1] and room['dropped'] and room['status']=='escaped' and room['kills']==2 and room['hp']>0 and room['value']==room['opened'][1]
for line in rows('rig/assets.csv')+rows('field/loaded-assets.csv'):
 assert manifest[line.get('asset',line.get('file'))][1]==line['sha256']
gates=rows('pair/attempts.csv')
initial=[r for r in gates if r['method']=='original'and r['site']=='public']
assert len(initial)==12 and [r['tag']for r in initial if r['result']=='OK']==['release10','release11','release12']
assert sum(int(r['files'])==59 for r in initial)==7
assert collections.Counter(r['result'] for r in initial)=={'45s deadline':3,'navigation':4,'OK':3,'assertion':1,'manual stop at 12/59':1}
print('原版公网校验',collections.Counter(r['result']for r in initial))
allruns=[];shots=[];slow=[];fps=[]
for ch in 'ABC':
 name='rig/source/fixCold'+ch+'/'
 assert all(x['lock']for x in get(name+'status.json'))and 'Apple M4'in get(name+'gpu.json')['renderer']
 e=get(name+'entry.json');assert e['dataset']['visible']and e['dataset']['focus']
 for j,preset in enumerate(['auto']*3+['high']*3+['low']*3):
  obj=get(name+f'{preset}-{j}.json');assert obj['requested']==preset
  gg,ff=fixed(obj);allruns.append(obj);shots+=ff;fps.append(ff[0])
  for event in obj['inputs']:
   if max(event['receipt'],event.get('drawn')or 0)>100:
    linger=event['receipt']
    overlap=[v for t,v in obj['gaps'] if t>=event['at'] and t-v<=event['at']+linger]
    assert max(overlap)<=100
    slow.append(event['kind'])
summary('rig',allruns)
assert len(shots)==162 and max(x['receipt']for x in shots)==23.4 and max(x['drawn']for x in shots)==33.3
assert len(fps)==27 and max(x['receipt']for x in fps)==10.5 and max(x['drawn']for x in fps)==27.2
assert collections.Counter(slow)=={'aim':81,'swap':54} and len(rows('rig/gt100.csv'))==135
assert len(rows('rig/all-actions.csv'))==351
print('试射开火',len(shots),'次，首枪绘制确认最慢 27.2 ms，动作时长超过 100 ms',collections.Counter(slow))
m=[]
for ch in 'ABC':
 name='mouse/source/live'+ch+'/'
 r=get(name+'final.json');assert not r['errors']and all(manifest[k][1]==h for k,h in r['seen'])
 for j in range(1,5):
  v=get(name+'shot-'+str(j)+'.json');k=next(i for i in v['inputs']if i['key']=='mouse0'and i['action']=='mousedown')
  assert k['trusted']and k['receipt']>=k['hud'] and not v['hidden']and v['final']['focus']and v['final']['visible']
  m.append(k)
assert len(m)==12 and max(x['receipt'] for x in m)==11.8
for p in ['auto','high','low']:fixed(get('mouse/source/liveC/warm-'+p+'.json'))
def games():
 src=root/'field/raw'
 if (src/'rounds.jsonl.gz').exists():
  with gzip.open(src/'rounds.jsonl.gz','rt',encoding='utf-8')as z:
   for row in z:yield json.loads(row)
 else:
  for f in sorted(src.glob('round-*.json')):yield get(f)
result=get('field/verification.json');G=[];alls=[];active=0;late=[];wallet=0;success=0
tracked=rows('field/rounds.csv');assert len(tracked)==147
for n,d in enumerate(games(),1):
 assert d['meta']['number']==n and d['dataset']['software']=='false'and not d['hidden'] and d['init']['focus']and d['init']['visible']
 e=d['exit'];assert e['focus']and e['visible']and e['lost']==1 and e['contextLost']and not e['connected']and e['canvases']==0
 gaps=d['gaps'];elapsed=gaps[-1][0];g=[dt for t,dt in gaps]
 assert len(g)*1000/elapsed>=60 and q(g)<=25
 active+=elapsed;assert abs(active-d['cumulative_ms'])<.51
 G.extend(g);late.extend((n,t,v)for t,v in gaps if v>25)
 shot=[i['receipt']for i in d['inputs'] if i['action']=='keydown'and i['key']=='Space']
 row=tracked[n-1]
 assert (int(row['round']),row['mode'],row['style'],row['requested'],int(row['entry_ms']))==(n,d['meta']['mode'],d['meta']['style'],d['meta']['view'],d['entry'])
 assert (int(row['intervals']),float(row['active_ms']),float(row['p95_ms']),float(row['peak_ms']))==(len(g),elapsed,q(g),max(g))
 assert (int(row['over25']),int(row['over100']),int(row['fire_input']),int(row['fire_ack']))==(sum(v>25 for v in g),sum(v>100 for v in g),len(shot),len(shot))
 assert int(row['escaped'])==(d['debrief']['caption']=='撤离成功') and row['cleanup']==row['visible_and_focused']=='1'
 assert int(row['swap'])==d['meta']['swap'] and row['actual']==d['init']['view']
 if shot:assert max(shot)==float(row['peak_ack_ms'])
 alls+=shot
 assert wallet==money(d['balanceBefore'])
 if d['debrief']['caption']=='撤离成功':
  success+=1;wallet+=money(d['debrief']['value'])
 assert wallet==money(d['balanceAfter'])
assert (n,len(G),success,wallet)==(147,216547,60,102390)
assert (n,len(G),success,wallet)==(result['rounds'],result['intervals'],result['results']['撤离成功'],result['balance'])
assert active>=1800000 and round(active,2)==result['active_ms']and round(1000*len(G)/active,4)==result['pooled_hz']
assert q(G)==result['p95']==10.1 and max(G)==result['max']==37.8
assert late==[(int(v['round']),float(v['end_ms']),float(v['interval_ms']))for v in rows('field/all-long-intervals.csv')]
assert len(alls)==148 and max(alls)==22 and not result['flags']
assert not get('field/raw/detached.json')['total'] and get('field/retention-gate.json')['passed']
for i in [1,2,3]:fixed(get(f'field/raw/afterplay-{i}.json'))
print('实战',n,'局',round(active/1000,3),'秒',len(G),'个间隔',result['pooled_hz'],'Hz。超过 25 ms',late)
for base in ['memory','memory-http1']:
 for name,count in [('publicEight',8),('publicTwelve',12),('publicLong',72)]:
  dst=base+'/'+name+'/'
  version=get(dst+'version.json');assert version['sha']==target and 'Apple M4'in version['renderer']
  r=get(dst+'rounds.json');assert len(r)==count and all(x['hardware']and x['ready']and x['focus']and x['visible']for x in r)
  gc=[x for x in get(dst+'counts.json') if x['i']>=4 and x['step']=='gc2']
  assert gc[0]['i']==4 and gc[-1]['i']==count and max(g['nodes']-gc[0]['nodes']for g in gc)<=5 and len(set(g['jsEventListeners']for g in gc))==1
  assert not get(dst+'detached.json')['total'] and not get(dst+'result.json')['faults']
  if count==8:
   audits=get(dst+'canvas-paths.json')['summaries'];assert len(audits)==2
   assert all(not [x for x in z['items']if x['detached']==2 and x['name'].startswith('<canvas')]for z in audits)
 print(base,'8 + 12 + 72 次退出后残留旧战场为零')
assert len(rows('load/entries.csv'))==184
lost=[v for v in rows('load/incomplete.csv')if '240000ms' in v['error']]
assert [v['trial'] for v in lost]==['publicEight-7','publicEight-8','publicLong-9']
assert all(v['model_requests']=='6' and v['models_finished']=='0' for v in lost)
assert [d['recorded_wait_ms']for d in rows('load/profiles.csv')]==['52099','240083','4550']
v=get('natural/publicCentered/run.json');assert v['passed']and len(v['cases'])==12 and v['entry']==target and not v['errors']
assert not get('natural/publicCentered/detached.json')['total']
prime=get('prime/new-main.json');assert prime['tree']==spec['tree']and prime['pass']and not prime['errors']
assert sorted((r['dpr'],r['low']) for r in prime['sessions'])==[(1,False),(1,True),(2,False),(2,True)]
for r in prime['sessions']:
 assert r['focus']and r['visible']and r['post']==0 and len(r['rows'])==8 and r['factory']['after']==r['factory']['before']
 for c in r['rows']:
  assert c['before']==c['after']and c['deliberate']==c['fault']and len(c['calls'])==1 and c['calls'][0]['isolated']
  raw=c['calls'][0]['reading']; assert raw['viewport']==raw['scissor']==[0,0,32,32] and raw['rawVP']==raw['rawClip']==[0,0,32*r['dpr'],32*r['dpr']]
  assert raw['clip']and raw['rawTest']and not raw['auto']and not raw['needs']
print('预热直接调用 32 次，真实工厂 4 次，正常和异常时均恢复渲染状态')
for name in ['window','headless']:
 d=get('pointer/'+name+'/observation.json')
 assert d['index']==target and d['pass']and not d['failures']
 steps={r['name']:r for r in d['steps']}
 assert steps['right']['side']==-steps['left']['side'] and steps['shot']['ammo']==steps['resumed']['ammo']==29
 assert steps['F']['locked']==(name=='headless')
sync=rows('signals/sync.csv')
assert len(sync)==45
invalid=[(r['profile'],int(r['run']))for r in sync if r['valid']=='False']
assert invalid==[('plainB',3),('plainC',1),('plainC',2),('plainC',3),('plainD',1)]
for name,prefix,keys in [('game','game','ABC'),('lite','lite','ABC'),('plain','plain','ABC'),('extra','plain','DEF'),('last','plain','GHI')]:
 samples=[]
 for key in keys:
  folder='signals/raw/'+prefix+key+'/'
  assert not get(folder+'errors.json')
  for k in [1,2,3]:
   a=get(folder+f'auto-{k}.json')
   if prefix!='plain':fixed(a)
   assert a['complete']and a['buffer']==[1600,900]
   samples.append(a)
 summary(name,samples)
ctrl=[r for r in rows('signals/supplement/summary.csv')if r['channel']=='scene']
assert len(ctrl)==3 and all(int(x['gt100'])==0 for x in ctrl)
assert len(rows('signals/supplement/shot.csv'))==108
print('保留时钟或首条采样范围不合格的对照',invalid)
for key in ['baseline','slow-game','slow-rig','retry-game','retry-rig','second-bank','error-bank']:
 d=get('load/loopback/'+key+'/log.json')
 assert d['revision']==target and d['home']and not d['errors']
 if key.startswith('slow'):
  waiting=[s for s in d['states']if s['stage']in ('at-30','escape')]
  assert len(waiting)==2 and all(x['ms']>=30000 and x['count']=='1 / 6'and not x['buttons']for x in waiting)
 if key=='second-bank':assert [r['ms']for r in d['trials']]==[1155,13631,627]
 if key=='error-bank':assert [r['ms']for r in d['trials']]==[1005,578,603]
e=[(int(x['iteration']),int(x['wall_ms']),int(x['bank_request_ms']))for x in rows('load/entries.csv')if x['config']=='default'and x['trial']=='publicLong'and int(x['iteration'])>1 and int(x['wall_ms'])>10000]
assert e==[(38,13062,12099),(42,15376,14410),(65,13335,12355)]
print('重复入局超过 10 秒，序号、总时长、天空请求时长',e)
check=rows('official/routes.csv')
assert len(check)==22
for k,expected in enumerate([1,2,3,4,4],1):
 suite='routes'+(str(k) if k>1 else '')
 runs=[x for x in check if x['suite']==suite]
 assert [(x['test'],x['size'])for x in runs]==[('J1','1280×720'),('J6','568×320'),('J6','844×390'),('J6','1180×820')]
 assert sum(x['passed']=='True'for x in runs)==expected
fail=[x for x in check if x['passed']=='False']
assert len(fail)==6 and all(x['timeout']=='12000ms' and x['locator']=="locator('#hp')" for x in fail)
assert collections.Counter(r['pending']for r in fail)=={'装载港区与装备':5,'解析装备模型与天光':1}
assert all(next(x for x in check if x['test']==tag)['passed']=='True'for tag in ['J2','J3'])
for file,val in [('pair-ui/result.txt',560),('pair-ui2/result.txt',380)]:
 info=(root/file).read_text()
 assert 'PASS J4/J10' in info and 'same loot value '+str(val) in info
print('进场原用例 14 / 20，双人界面 2 / 2')
play=rows('play/overview.csv')
assert len(play)==6 and sum(r['alive']=='True'for r in play)==5
for row in play:
 a=get('play/'+row['tag']+'/log.json')
 assert a['entrySha']==target and a['initial']['ok']and a['final']['ok']and not a['errors']
 assert '命中 0 / 0 发'in a['receipt'] and a['balance']==a['badgeValue']==int(row['deposited'])
extra=get('unconfirmed/rail01-reload1/log.json')
assert extra['won']and 'page.reload: Timeout 30000ms' in extra['problem']and not extra.get('receipt')
cases=rows('balance/outcomes.csv')
assert len(cases)==800
selected=[a for a in cases if a['hz']=='60']
assert len(selected)==400 and [sum(int(r[k])for r in selected)for k in ['rail','cover','early']]==[258,328,344]
print('原始记录及汇总一致。失败、超时、仪器限制均按原样记录。')
