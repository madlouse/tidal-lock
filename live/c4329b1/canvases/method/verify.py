"""Offline consistency check using only the Python standard library."""
from pathlib import Path
import csv,json,hashlib
root=Path(__file__).resolve().parent.parent
def read(path):return json.loads((root/path).read_text())
for path,hexdigest in read('sha256.json').items():assert hashlib.sha256((root/path).read_bytes()).hexdigest()==hexdigest,path
cases={}
for tag,n in [('exits',72),('simple',12),('before',8)]:
 def get(k):return read('data/'+tag+'/'+k+'.json')
 r=get('rounds')
 assert len(r)==n and [x['i']for x in r]==list(range(1,n+1))
 assert all(x['ready']and x['hardware']and x['visible']and x['focus']for x in r)
 assert get('version')['sha']=='a9078df8caa7b0a3a72f17283235947cf13b79bd53ec8b697374ce26663fcc90'
 assert get('version')['version']=='159.0.8154.113'
 assert not get('result')['faults']and get('result')['rounds']==n
 assert all(x['lock']for x in get('status'))
 v=get('counts')
 assert all(not x['world']and not x['field']and x['lobby']and x['focus']and x['visibility']=='visible'for x in v)
 assert [x['i']for x in v if x['step']=='initial']==list(range(n+1))
 gc=[x for x in v if x['step']=='gc2'and x['i']]
 assert [x['i']for x in gc]==sorted({4,n,*range(12,n+1,12)})
 assert all(i['nodes']-gc[0]['nodes']==i['i']-4 and i['connected']==153 and i['jsEventListeners']==43 for i in gc)
 print(tag,len(r),'rounds, nodes after collection',[(i['i'],i['nodes'])for i in gc])
 cases[tag]=gc
 if tag!='exits':
  d=get('detached')
  assert d['total']==n==d['groups']['CANVAS#world']['roots']
  print(tag,'retained game canvases',d['total'])
g=read('data/before/paths.json')
assert len(g)==8
assert len(set(a['path'][3][2]for a in g))==len(g)
assert all(x['type']=='canvas' and x['detached']and x['path'][0][-1]=='rd' and x['path'][1][-1]=='_listeners' and x['path'][2][-1]=='dispose' and x['path'][-1][0]=='WebGL2RenderingContext' for x in g)
print('8 distinct disposal entries with a path to an old WebGL context and canvas')
