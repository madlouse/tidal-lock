from collect import p,get,scsv,q,save,sha
from pathlib import Path
import sys,csv,collections,re
import json,datetime
index=get(p/'builds.json')['published']['index.html'][1]
def check_play():
 table=[];observed=[]
 for path in sorted((p/'play').glob('*/log.json')):
  log=get(path);tag=path.parent.name
  assert log['entrySha']==log['index']==index and log['revision']==Path('shipping/sha').read_text().strip()
  assert log['tag']==tag and log['url']=='https://tidal-lock.vercel.app/'
  assert log['initial']['ok']and 'Apple M4'in log['renderer']
  if log.get('problem'):
   print('unresolved',tag,log['problem'][:145])
   continue
  assert log['final']['ok']and not log['errors']
  v=get(path.parent/'play.json')
  assert v['dataset']['requested']=='auto'and v['dataset']['software']=='false'
  assert v['visible']and v['focus']and not v['hidden']
  assert '命中 0 / 0 发'in log['report'] and '命中 0 / 0 发'in log['receipt']
  assert log['won']==('撤离成功'in log['report'])
  second=log.get('second',{});circle=log.get('circle',{})
  loaded=int(second['value'].replace(',',''))if second else 0
  if second:
   assert second['bag']==2
   assert ('带出' if log['won']else'损失')+' 2 件 · '+second['value']in log['receipt']
  assert log['balance']==log['badgeValue']==(loaded if log['won']else 0)
  frames=[d for _,d in v['gaps']]
  peak=max(frames)
  start_ms=datetime.datetime.fromisoformat(v["date"].replace("Z","+00:00")).timestamp()*1e3
  for at,d in v['gaps']:
   if d>25:
    pictures=[name for name,t,how in log['saved']if name not in ('finish','ledger','warehouse')and t-start_ms<at and t-start_ms+how>at-d]
    observed.append(dict(tag=tag,start=round(at-d,3),stop=at,gap=d,concurrent_images_by_utc='|'.join(pictures)))
  info=dict(tag=tag,return_route=log.get('returnPath','compass'),bank=log['bank'],mode=log['mode'],device=log['device'],width=log['width'],height=log['height'],dpr=log['dpr'],touch=log['touch'],view_after_search=log['perspective'],quality=v['dataset']['quality'],buffer='x'.join(map(str,v['buffer'])),enter=log['entry'],two_cases=bool(second),hp_before_return=second.get('hp'),value=loaded,first_break=next((s['t']for s in v['travel']if '已断视线'in s['past']),None),aid_early=log.get('aid',{}).get('t'),ring_hp=circle.get('hp'),ring_ms=circle.get('t'),alive=log['won'],deposited=log['balance'],elapsed_ms=v['gaps'][-1][0],frames=len(frames),p95_ms=q(frames),peak_ms=peak,gt100=sum(d>100 for d in frames),screenshots=len(log['saved']))
  table.append(info)
  print(tag,info['two_cases'],info['alive'],info['deposited'],info['first_break'],info['aid_early'],peak,info['gt100'])
 if table:scsv('play/overview.csv',table)
 if observed:scsv('play/intervals.csv',observed)
 if 'partial'not in sys.argv:assert set(a['tag']for a in table)>={'live01','live02','live03','live04','rail01','rail02'}
check_play()
