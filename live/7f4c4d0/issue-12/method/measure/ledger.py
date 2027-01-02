"""Check all live rounds against the end card, the gameplay log, the meter and observed asset bytes.
On a new run, inspect the outputs and any flags before distributing. No threshold changes here."""
import json,csv,re,statistics as stats,math,collections
from pathlib import Path
from datetime import datetime,timedelta
from collect import keep,rows,scsv,save,get,sha,p,q
source=Path('measure/raid/prod/ordinary30')
target=p/'field'
folder=target/'raw'
ledger=rows(p/'ordinary30-ledger.csv')
numbers=rows(target/'rounds.csv')
alarm=rows(target/'alerts.csv') if (target/'alerts.csv').exists()else[]
result=get(source/'result.json')
times=rows(target/'paging/over25.csv') if (target/'paging/over25.csv').exists()else[]
activity=rows(target/'paging/windows.csv')
slows={(int(row['round']),float(row['event_stop_ms'])):row for row in times}
alltrials=sorted(source.glob('round-*.json'))
assert len(alltrials)==len(ledger)==len(numbers)==result['rounds']
assert result['active_ms']>=1800000 and not result['errors']
assert get(source/'afterplay-health.json')==[]
gpu=get(source/'gpu.json')
assert 'Apple M4'in gpu['renderer'] and gpu['version']==get(p/'machine.json')['chrome'] and 'Metal Renderer' in gpu['renderer']
therm=get(source/'status.json')
assert all((t['lock']or t['headless']) and t['headless']==gpu['headless'] for t in therm)and len(therm)>=2+math.floor((len(alltrials)-1)/5)
reg=get(p/'builds.json')['published']
assets=[]
for line in (source/'log.txt').read_text().splitlines():
 if ' asset 'not in line:continue
 t,event,url,code,request,digest=line.split()
 assert request and len(digest)==64
 assert event=='asset'and code=='200' and url.startswith('https://tidal-lock.vercel.app/')
 file=url.removeprefix('https://tidal-lock.vercel.app/')or'index.html'
 assert digest==reg[file][1]
 assets.append(dict(when=t,file=file,bytes=reg[file][0],sha256=digest))
assert {i['file']for i in assets}>={'index.html','check.html'}
scsv('field/loaded-assets.csv',assets)
rawset=set()
for file in sorted(source.iterdir()):
 if file.name=='log.txt':
  rawset.add(file.name)
  continue
 if file.is_file() and file.suffix in {'.ndjson','.json','.jpg','.csv'}:
  keep(file,'field/raw/'+file.name)
  rawset.add(file.name)
assert len(set(f.name for f in source.iterdir()if f.is_file())-rawset)==0
score=[];breaks=[];hold=[];stat=[];ledger_events=[];pending=[];gt=[];shots=[];positions=[];durations=[];totals=[];blocks=collections.defaultdict(list)
program=0
for i,(file,m,r)in enumerate(zip(alltrials,ledger,numbers),1):
 d=get(file)
 assert d['meta']['number']==int(r['round'])==int(m['round'])==i
 assert d['hidden']==0 and d['init']['focus']and d['init']['visible']and d['exit']['focus']and d['exit']['visible']
 assert d['exit']['lost']==1 and d['exit']['contextLost'] and not d['exit']['connected']and not d['exit']['canvases']
 assert d['dataset']['software']=='false'and d['dataset']['requested']=='auto'
 assert d['dataset']['engine']=='three.js r180'
 assert d['dataset']['thread']=='page'
 assert all(e['trusted']for e in d['inputs'])
 actual=d['debrief']
 win=actual['caption']=='撤离成功'
 assert win==bool(int(r['escaped']))
 assert int(m['before'])==program
 if win:program+=int(m['cargo'])
 assert int(m['after'])==program
 assert actual['again']=='再来一局'
 if not win:assert '资产不变'in actual['manifest']
 if m['shown_s']!='':
  show=float(m['shown_s']);diff=abs(float(m['estimated_s'])-show)if m['estimated_s']else None
  hold.append(dict(round=i,mode=r['mode'],stage=r['style'],current=m['meter_pct'],estimate=m['estimated_s'],shown=show,delta=round(diff,4)if diff!=None else None,balance=program,ref='raw/'+file.stem+'-margin.jpg'))
  assert not win and (source/(file.stem+'-margin.jpg')).exists()
  if diff==None or diff>.15:pending.append([i,'margin',diff])
 elif not win and d.get('exitFrames'):pending.append([i,'exit then death'])
 start=datetime.fromisoformat(d['date'].replace('Z','+00:00'))
 gaps=d['gaps']
 act=[a for a in d['inputs']if a['action']in('keydown','mousedown')]
 duration=gaps[-1][0]
 totals.append(duration)
 assert abs(sum(totals)-d['cumulative_ms'])<.51
 values=[x[1]for x in gaps];durations.extend(values)
 assert len(gaps)==int(r['intervals'])and q(values)==float(r['p95_ms'])and max(values)==float(r['peak_ms'])
 blocks[(i-1)//10].append((duration,values,win,d['entry']))
 for end,v in gaps:
  if v<=25:continue
  lo=round(end-v,2);pre=[e for e in act if e['at']<=lo]
  inputs=[e['key']for e in act if lo<=e['at']<=end]
  row=slows[(i,end)]
  assert float(row['gap_ms'])==v
  same=[w for w in alarm if w['metric']=='scene'and int(w['round'])==i and float(w['stop_ms'])==end]
  assert len(same)==1
  breaks.append(dict(round=i,start_utc=(start+timedelta(milliseconds=lo)).isoformat(timespec='milliseconds'),start_ms=lo,stop_ms=end,duration=v,initial=int(lo==0),before_input=int(not pre and not inputs),previous=pre[-1]['key']if pre else '',lead=round(lo-pre[-1]['at'],2)if pre else None,during='|'.join(inputs),events=same[0]['overlapping_tasks'],pages=row['page_pageins'],gpu_pages=row['GPU_pageins'],page_cpu=row['page_cpu_ms'],ms_sample=row['duration_ms'],edge=int(row['edge'])))
 for sig in act:
  if sig['key']!='Space':continue
  near=[v for end,v in gaps if end>=sig['at']-18 and end-v<=sig['at']+500]
  shots.append(dict(round=i,mode=r['mode'],at=sig['at'],number=sum(1 for a in act if a['key']=='Space'and a['at']<=sig['at']),queue=sig['queue'],hud=sig.get('hud'),ack=sig.get('receipt'),peak=max(near,default=None)))
 if r['seen_left']=='1':positions.append(i)
 if r['swap']=='1'and r['swapped_visible']!='1':pending.append([i,'camera did not finish switch'])
 if not int(r['cleanup']):pending.append([i,'cleanup'])
assert len(breaks)==len(times)==sum(x>25 for x in durations)
assert sum(int(x['frames'])for x in activity)==len(durations)
assert sum(int(r['gt100'])for r in activity)==sum(x>100 for x in durations)
assert len(shots)==sum(int(x['fire_input'])for x in numbers)
assert abs(sum(totals)-result['active_ms'])<.51
for key,items in blocks.items():
 elapsed,sub,wins,entry=zip(*items)
 data=[v for r in sub for v in r]
 stat.append(dict(first=key*10+1,last=key*10+len(items),intervals=len(data),elapsed_s=round(sum(elapsed)/1000,3),wins=sum(wins),p95=q(data),peak=max(data),hz=round(1000*len(data)/sum(elapsed),3),median_entry=stats.median(entry),gt25=sum(a>25 for a in data),gt100=sum(a>100 for a in data)))
audit=get(source/'detached.json')
kept=audit['groups'].get('CANVAS#world',{}).get('roots',0)
if kept:pending.append(['end','retained CANVAS#world',kept])
settlement=dict(active_ms=round(sum(totals),2),rounds=len(totals),intervals=len(durations),pooled_hz=round(1000*len(durations)/sum(totals),4),p95=q(durations),max=max(durations),exceeds25=len(breaks),over100=sum(v>100 for v in durations),pre_input=sum(a['before_input']for a in breaks),first_interval=sum(a['initial']for a in breaks),results=dict(collections.Counter(q['caption']for q in ledger)),balance=program,cases=len(hold),largest_delta=max((x['delta']for x in hold if x['delta']!=None),default=None),markers=len(therm),new_assets=len(assets),sizes=dict(collections.Counter(r['buffer']for r in numbers)),resize=sum(int(x['resizes'])for x in numbers),action_inputs=len(shots),receipts=sum(s['ack']is not None for s in shots),seen_left=len(positions),swaps=sum(int(x['swap'])for x in numbers),detached=audit,flags=pending)
save('field/verification.json',settlement)
for filename,seq in [('timeline',breaks),('margins',hold),('groups-of-ten',stat),('triggers',shots)]:
 if seq:scsv('field/'+filename+'.csv',seq)
print('assets',len(assets),'raw',len(rawset),'detached',str(audit)[:211])
print('sessions',result['rounds'],'confirmed',len(hold),'peak error',settlement['largest_delta'],'funds',program)
print('shots',len(shots),'receipts',settlement['receipts'],'not paired',len(shots)-settlement['receipts'])
print('alerts',len(breaks),'first',settlement['first_interval'],'pre-input',settlement['pre_input'],'over100',settlement['over100'])
print('check',pending[:10])
save('field/retention-gate.json',dict(required=0,detached=kept,passed=not kept,method='two GC after all completed rounds'))
if kept:print('FAIL: old world canvases',kept)
