from pathlib import Path
import json,hashlib,csv,math,statistics as stats
here=Path(__file__).resolve().parent
def load(f):return json.loads((here/f).read_text())
def data(f):return list(csv.DictReader((here/f).open(encoding='utf-8-sig')))
def group(name):
 return {f.parent.name:json.loads(f.read_text())for f in(here/name).glob('*/log.json')}
def timings(v):return [i['ms']for i in v['raids']]
def q(a,p=.95):return sorted(a)[math.ceil(len(a)*p)-1]
def evaluate():
 r=load('results.json')
 g=load('checks.json')
 assert r['head']==g['head_sha']and g['passed']and not g['scope_expanded']and all(c['exit_code']==0 for c in g['checks'])
 assert g['parent']==r['base']and g['tree']==r['tree']
 assert r['issue']==48 and r['unit']>=311 and r['e2e']>=58 and r['recovery']>=7
 assert len(load('manifest.json'))==r['files']==62
 assert load('burst/manifest.json')==load('manifest.json')
 assert load('before/cold-burst/manifest.json')==load('before/manifest.json')
 assert load('before/reference.json')['head']==r['base']
 probe=load('model-paths.json')
 assert probe['pass']and [len(x['requests'])for x in probe['steps']]==[6,4,2,1,0,0,6,4,6,6]
 assert len(probe['hashes'])==6 and set(probe['hashes'].values())=={h for k,(size,h) in load('manifest.json').items()if k.endswith('.glb')}
 return samples(r['head'])
def samples(label):
 m=load('manifest.json')
 a,b=group('sky'),group('worker')
 assert len(a)==17 and len(b)==9
 delta=[]
 cut=[]
 total=0
 for tag,d in {**a,**b}.items():
  assert d['passed']and d['index']==m['index.html'][1]and not d['errors']
  assert all(e['visible']and e['focus']for e in d['checks'])
  assert all(e['worlds']==0 for e in d['checks']if e['label'].startswith(('returned-','after-late')))
  assert all(v['thread']==('worker' if d['worker']else'page')for v in d['raids'])
  total+=len(d['raids'])
  events=[e for e in d['events']if e['key']=='bank']
  good=tag.startswith(('normal-','warm-'))
  assert len(events)==(1 if good or tag.startswith('closed-') else 2)
  if tag.startswith('warm-'):
   ref=(b if d['worker']else a)[tag.replace('warm-','normal-')]
   assert len(timings(ref))==len(timings(d))==4
   extra=[v-w for v,w in zip(timings(d)[1:],timings(ref)[1:])]
   assert max(extra)<=1000
   delta.extend(extra)
  if tag.startswith('late-'):
   old=events[0]
   assert old['delay']==13000 and old['aborted']-old['t']<=1000
   cut.append(old['aborted']-old['t'])
   assert d['checks'][-1]['t']>=old['t']+13000
   if not d['worker']:
    row=d['final']['requests'][0]
    assert row['abort']-row['start']<=1000
  if d['worker']:assert d['workers']==d['workerEnds']
  else:
   fin=d['final']
   ids=[e['index']for e in fin['entries']]
   assert sorted(e['id']for e in fin['closes'])==ids
   if good:assert len(ids)==4 and [e['id']for e in fin['uploads']]==ids
   if tag.startswith('slowdecode-'):
    assert [e['id'] for e in fin['uploads']]==[2,3]
    assert next(x['t']for x in fin['closes']if x['id']==1)>=fin['entries'][0]['end']
   if not good and not tag.startswith('drop-'):
    assert not d['raids'][0]['active']['uploads']and d['raids'][1]['active']['uploads']
 assert total==92 and len(delta)==21
 pixels=data('pixels.csv')
 assert len(pixels)==34 and all(float(i['cloudsMeanAbs'])==0 for i in pixels if i['case']in ('paired','restored'))
 assert all(float(i['cloudsMeanAbs'])>0 for i in pixels if i['case']=='fallback')
 workerControl=timings(b['normal-auto-worker'])[0]
 restart=[]
 for folder in ('safe','isolated'):
  trial=load(folder+'/worker-quick-desktop-worker/log.json')
  assert trial['passed']and trial['index']==m['index.html'][1]and trial['workers']==trial['workerEnds']
  assert trial['cancelMs']<1000
  a1,a2=[e for e in trial['events']if e['key']=='worker']
  assert not a1['retry']and a2['retry']and a1['path']==a2['path']
  assert a1['delay']==35000 and a2['at']<a1['at']and a2['status']==200
  assert trial['arrivedMs']-workerControl<=1000
  restart.append(trial['arrivedMs'])
  assert all(z['worlds']==1 and z['thread']=='worker' for z in trial['checks'] if z['label']in('late','arrived'))
 f=load('offline-worker/log.json')
 assert f['passed'] and f['renderers']==len(f['raids'])==3 and f['audio']==1 and f['workers']==f['ends']==4
 assert not f['urls'] and not f['errors'] and all(i['thread']=='worker' for i in f['raids'])
 v=load('memory/version.json')
 assert v['sha']==m['index.html'][1] and 'Apple M4'in v['renderer']
 stages=load('memory/counts.json')
 assert not any(s['world']or s['field'] or not s['focus'] or s['visibility']!='visible'for s in stages)
 runs=load('memory/rounds.json')
 assert len(runs)==load('memory/result.json')['rounds']==72
 assert all(x['ready']and x['visible']and x['focus']and x['hardware']for x in runs)
 assert all(sum(x['view']==view for x in runs)==36 for view in ('shoulder','first'))
 assert not load('memory/result.json')['faults']
 assert not any('world'in name for name in load('memory/detached.json')['groups'])
 clean=[x for x in stages if x['step']=='gc2' and x['i']>=4]
 assert clean[-1]['i']==72 and len(set(x['jsEventListeners']for x in clean))==1
 assert len([e for e in load('memory/network.json') if '/bank-'in e[2]and e[1]=='request'])==1
 reports=[load('rig/'+quality+'-'+str(i)+'.json')for i,quality in enumerate(['auto']*3+['high']*3+['low']*3)]
 assert all(r['base']==m['index.html'][1]and r['complete']and r['thread']=='page'and not r['software']for r in reports)
 shots=[e for r in reports for e in r['inputs']if e['kind']=='fire']
 gaps=[g for r in reports for _,g in r['gaps']]
 assert len(shots)==54 and all(e['receipt']!=None and e['drawn']!=None for e in shots)
 summary=next(x for x in data('rig-stats/groups.csv')if x['group']=='all')
 hz=round(1000*len(gaps)/sum(r['activeMs']for r in reports),3)
 assert float(summary['hz'])==hz and float(summary['p95_ms'])==q(gaps)
 print('PASS',label,'sky',total,'max extra',max(delta),'cutoff',cut,'entries',len(runs),'listeners',clean[-1]['jsEventListeners'],'shots',len(shots),'hz/p95/max',hz,q(gaps),max(gaps))
 return dict(workerControl=workerControl,workerRetries=restart,total=total,peakExtra=max(delta),cuts=cut,entries=len(runs),listeners=clean[-1]['jsEventListeners'],shots=len(shots),hz=hz,p95=q(gaps),maxGap=max(gaps),ack=max(e['receipt']for e in shots),drawn=max(e['drawn']for e in shots),maxSwap=max(float(row['peakSwap_ms'])for row in data('rig-stats/camera.csv')))
if __name__=='__main__':
 import requests_check
 results=evaluate()
 r=load('results.json')
 assert all(r[k]==v for k,v in results.items())
 rows=requests_check.compare(here,here/'before')
 assert [{k:str(v) for k,v in x.items()} for x in rows]==data('bursts.csv')
 print('PASS bursts', [(x['case'],x['requests'],x['extra_ms'])for x in rows])
 import entrychecks
 entrychecks.check()
 for line in(here/'SHA256SUMS').read_text().splitlines():
  digest,path=line.split('  ',1)
  assert hashlib.sha256((here/path).read_bytes()).hexdigest()==digest
