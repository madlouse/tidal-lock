from pathlib import Path
import csv,json,hashlib
here=Path(__file__).resolve().parent
def load(s):return json.loads((here/s).read_text())
def tags(name):return {p.parent.name:json.loads(p.read_text())for p in(here/name).glob('*/log.json')}
def check():
 m=load('manifest.json')
 r=load('results.json')
 g=load('checks.json')
 assert g['head_sha']==r['head']and g['passed']and not g['scope_expanded']and all(v['exit_code']==0 for v in g['checks'])
 assert r['commands']==len([v for v in g['checks']if v['kind']=='command'])
 assert r['unit']>=300 and r['e2e']>=54 and r['recovery']>=3
 a,b=tags('quick'),tags('safe')
 assert len(a)==14 and len(b)==13
 serial=tags('serial')
 assert len(serial)==3
 for name,d in serial.items():
  assert d['index']==m['index.html'][1]and d['passed']and not d['errors']and d['engine']=='webkit'
  e=[x for x in d['events'] if x['key']=='effect']
  assert len(e)==2 and 'at' not in e[0] and e[1]['status']==200
 for kind,d in {**a,**b}.items():
  assert d['index']==m['index.html'][1]and d['passed']and not d['errors']
  assert all(e['visible']and e['focus']for e in d['checks'])
  assert not any('Multiple instances of Three' in warning for warning in d['warnings'])
  checks={e['label']:e for e in d['checks']}
  one=checks['restart' if kind in a else 'arrived']
  assert one['worlds']==1 and one['canvases']==['radar','scope','world']
  if kind in a:
   events=[e for e in d['events']if e['key']==kind.split('-')[0]]
   assert len(events)==2 and 'at'not in events[0]and events[1]['status']==200
   if kind.startswith(('game-','render-')):assert not any(e.get('retry')for e in d['events'])
   continue
  if 'slow' in checks:
   assert checks['slow']['ms']<10000 and checks['preparing']['step']==checks['slow']['step']
   assert {'retryDeploy','cancelDeploy'}<={i['id']for i in checks['slow']['buttons']if i['exposed']}
  if 'timeout' in kind:
   assert 24900<=checks['expired']['ms']<29600 and '超时'in checks['expired']['dialog']
  if 'late' in checks:
   old=next(e for e in d['events']if e.get('delay')==35000)
   assert checks['late']['t']>=old['t']+35000 and checks['late']['worlds']==1 and checks['late']['open']
  if 'empty'in checks:assert d['cancelMs']<1000 and not checks['empty']['worlds'] and checks['empty']['balance']=='0'
  assert checks['ledger']['balance']=='0'and checks['ledger']['worlds']==0
 x=load('cycle/cancellations/log.json')
 assert x['passed'] and x['index']==m['index.html'][1]and len(x['runs'])==12
 assert x['detached']['total']==x['last']['total']==0
 assert all(v['cancel']<1000 and v['jsEventListeners']==x['final']['jsEventListeners'] for v in x['runs'])
 d=load('pair/log.json')
 assert len(d['clients'])==2 and d['release']-d['hold']>=9500
 for t in d['clients']:
  assert t['sha']==m['index.html'][1]
  assert [v for _,v in t['stages']]==['decode','port','actors','frame','present']
  assert all(time==0 and left==180 for at,time,left in t['states']if at<d['release'])
  assert t['states'][-1][1]>0
 for line in(here/'SHA256SUMS').read_text().splitlines():
  digest,path=line.split('  ',1)
  assert hashlib.sha256((here/path).read_bytes()).hexdigest()==digest
 print('PASS',r['head'],len(a),len(b),len(x['runs']),r['hold'],r['freeze'])
if __name__=='__main__':check()
