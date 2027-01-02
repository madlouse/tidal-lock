"""Independent check of actual model requests, both in CDP and at the controlled server."""
from pathlib import Path
import json,math,statistics,csv,sys
def load(p):return json.loads(Path(p).read_text())
def stages(d):
 result=[]
 marks=[r['t']for r in d['checks'] if r['label'].startswith('home-')]+[1e30]
 req=[r for r in d['net']if r['path'].endswith('.glb')]
 lo=-1
 for t in marks:
  result.append([x for x in req if lo<x['start']<=t])
  lo=t
 return result
def audit(d,started,after):
 assert d['passed']and not d['live']and d['headless']and 'Apple M4'in d['renderer']
 assert d['index']==started and not d['errors']
 assert all(v['focus']and v['visible']for v in d['checks'])
 assert not d['detached']['total'] and not d['last']['total']
 assert all(v['cancel']<1000 for v in d['runs'])
 assert len(d['runs'])==d['tries']
 waves=stages(d)
 assert len(waves)==d['tries']+1 and len(waves[0])==6
 completed=waves[-1]
 assert len(completed)==6 and len({x['path']for x in completed})==6
 assert all(x['start']>=d['click'] and x['status']==200 and x['end']>x['start']for x in completed)
 pending=[x for group in waves[:-1]for x in group]
 assert all(x['cancelled']and x['failure']=='net::ERR_ABORTED' for x in pending)
 assert len(pending)==d['totals']['aborted']
 server=[e for e in d['events']if e['path'].endswith('.glb')]
 assert len(server)==d['totals']['issued']==len(pending)+6
 assert sorted(s['path']for s in server)==sorted(s['path']for s in completed+pending)
 assert all(s['delay']==d['lag']for s in server)
 assert sum(bool(s.get('aborted'))for s in server)==len(pending)
 assert all(s['aborted']-s['t']<s['delay'] for s in server if s.get('aborted'))
 assert not d['totals']['oldAfterCancel']
 assert all(not x['worlds'] and x['balance']=='0' for x in d['checks'] if x['label'].startswith('home-'))
 assert len({v['jsEventListeners']for v in d['runs'][3:]})<=1
 spread=max(x['start']for x in completed)-min(x['start']for x in completed)
 if not after or not d['tries'] or d['rest']:
  assert spread<100,spread
 elif after:
  assert 0<spread<1000,spread
 return dict(requests=len(server),aborted=len(pending),completed=6,spread_ms=spread,reentry_ms=d['enterMs'],waves='/'.join(str(len(x))for x in waves))
CASES={'cold':(0,900,0,0,6),'once':(1,900,200,0,12),'fast':(12,900,0,0,30),'short':(6,900,250,0,21),'slow':(4,1500,510,0,18),'away':(2,900,150,5900,18),'slowcold':(0,1500,0,0,6)}
def compare(location,before):
 after=Path(location)/'burst'
 original=Path(before)/'cold-burst'
 orig_sha=load(original/'manifest.json')['index.html'][1]
 new_sha=load(after/'manifest.json')['index.html'][1]
 assert orig_sha!=new_sha
 rows=[]
 for label,params in CASES.items():
  n,ms,patience,rest,limit=params
  d=load(after/label/'log.json')
  assert (d['tries'],d['lag'],d['patience'],d['rest'])==params[:4]
  values=audit(d,new_sha,True)
  assert values['requests']<=limit,(label,values,limit)
  base='cold'if ms==900 else'slowcold'
  control=load(after/base/'log.json')['enterMs']
  assert d['enterMs']-control<=1000,(label,control,d['enterMs'])
  was={'requests':'','reentry_ms':'','aborted':''}
  if label!='slowcold':
   x=load(original/label/'log.json')
   assert (x['tries'],x['lag'],x['patience'],x['rest'])==params[:4]
   was=audit(x,orig_sha,False)
   assert was['requests']==6*(n+1)
  rows.append(dict(case=label,cancels=n,server_ms=ms,delay_before_cancel=patience,rest_ms=rest,limit=limit,before=was['requests'],before_aborted=was['aborted'],before_ms=was['reentry_ms'],**values,cold_ms=control,extra_ms=d['enterMs']-control))
 return rows
if __name__=='__main__':
 d=Path(sys.argv[1])
 rows=compare(d,sys.argv[2])
 with (d/'bursts.csv').open('w',encoding='utf-8-sig',newline='')as fp:
  w=csv.DictWriter(fp,fieldnames=list(rows[0]),lineterminator='\n');w.writeheader();w.writerows(rows)
 print('PASS',[(r['case'],r['requests'],r['extra_ms'])for r in rows])
