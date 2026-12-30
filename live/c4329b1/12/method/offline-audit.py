"""Offline check on the contents of this exact release's evidence folder."""
from pathlib import Path
from tempfile import TemporaryDirectory
import sys,shutil,subprocess,json,math,csv
here=Path(__file__).resolve().parent
source=here.parent
def rows(f):return list(csv.DictReader(f.open(encoding='utf-8-sig')))
def check(*cmd):
 r=subprocess.run([sys.executable,*cmd],capture_output=True,text=True)
 assert r.returncode==0,r.stderr
with TemporaryDirectory()as tmp:
 root=Path(tmp)
 for folder in ['cold1','cold2','cold3','soak','first1','first2','first3']:
  (root/folder).mkdir()
  for f in (source/folder).glob('*.json'):shutil.copyfile(f,root/folder/f.name)
 out=root/'summary'
 check(here/'followup/measure.py',root)
 check(here/'followup/windows.py',root)
 check(here/'raid-windows.py',root/'soak',out)
 for name in ['observer_tasks','heal']:shutil.copyfile(source/'summary'/(name+'.csv'),out/(name+'.csv'))
 check(here/'task-edges.py',out)
 counters=[]
 for name in ['fixed','raids','mouse','inputs','over100','transitions','contact-runs','contact-intervals','contact-over25','task-edges']:
  a=rows(out/(name+'.csv'));b=rows(source/'summary'/(name+'.csv'))
  assert a==b,name
  counters.append((name,len(a)))
 print(counters)
 actions=rows(out/'over100.csv')
 assert len(actions)==150 and all(a['metric'].startswith(('aim-','swap-'))for a in actions)
 scoped=rows(source/'summary'/'all-shots.csv')
 durations=rows(source/'summary'/'resources.csv')
 assert len(scoped)==234 and sum(i['file'].startswith('camera')for i in scoped)==54
 headers={i['sha256']for i in durations if i['file']=='index.html'}
 assert len(headers)==1
 fixed={}
 for i in scoped:
  if i['file']not in fixed:
   data=json.loads((source/i['file']).read_text())
   assert data['base']in headers and data['complete']and not data.get('software')
   fixed[i['file']]=[x for x in data['inputs']if x['kind']=='fire']
  assert len(fixed[i['file']])==6
  x=fixed[i['file']][int(i['index'])-1]
  assert float(i['at_ms'])==x['at'] and float(i['receipt_ms'])==x['receipt'] and float(i['drawn_ms'])==x['drawn']
 assert len(fixed)==39
 shots=[i for i in scoped if not i['file'].startswith('camera')]
 assert len(shots)==180
 for metric in ['receipt_ms','drawn_ms']:
  v=sorted(float(i[metric])for i in shots)
  print(metric,'P95',v[math.ceil(len(v)*.95)-1],'peak',max(v))
 for group in ['raids','fixed','mouse']:
  a=rows(out/(group+'.csv'))
  seq=[json.loads((root/r['file']).read_text())['gaps'] for r in a]
  all_gaps=sorted(t[1]for trials in seq for t in trials)
  assert all(float(r['hz'])>=60 and float(r['p95'])<=25 for r in a)
  duration=sum(s[-1][0]for s in seq)
  if group=='raids':assert duration>=600000
  print(group,len(a),'time',round(duration/1000,3),'hz',round(len(all_gaps)*1000/duration,2),'p95',all_gaps[math.ceil(len(all_gaps)*.95)-1],'max',max(all_gaps))
 print('OK')
