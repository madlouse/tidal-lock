from pathlib import Path
import json,csv,sys,tempfile,subprocess,shutil
root=Path(__file__).resolve().parents[2]
def load(p):return json.loads(p.read_text())
def rows(p):return list(csv.DictReader(p.open(encoding='utf-8-sig')))
ref=load(root/'gates/spritefix.json')
with tempfile.TemporaryDirectory()as scratch:
 source=Path(scratch)/'test'
 for src in sorted((root/'bench/data').glob('fixCold?')):
  top=source/src.name
  top.mkdir(exist_ok=True,parents=True)
  phases=load(src/'monitor.json')
  phases['sessions']=[load(p)for p in sorted(src.glob('camera-*.json'))]
  (top/'phases.json').write_text(json.dumps(phases,ensure_ascii=False)+'\n')
  assert all(ref[f]==digest for t,f,digest in load(src/'resources.json'))
  for p in sorted(src.glob('*.json')):
   if p.name.startswith('camera-'):continue
   obj=load(p)
   if 'inputs'in obj:assert obj['base']==ref['index.html']
   shutil.copyfile(p,top/p.name)
 dest=Path(scratch)/'new'
 result=subprocess.run([sys.executable,root/'method/rig/stats.py',source,dest],check=True,text=True,capture_output=True)
 previous=root/'bench/stats'
 assert {p.name for p in previous.glob('*.csv')}=={p.name for p in dest.glob('*.csv')}
 for f in previous.glob('*.csv'):
  assert rows(dest/f.name)==rows(f),f.name
 r=rows(dest/'rounds.csv')
 assert len(r)==27 and all(float(x['hz'])>=60 and float(x['p95_ms'])<=25 for x in r)
 assert len(rows(dest/'camera.csv'))==27
 assert len([v for v in rows(dest/'input.csv')if v['action']=='fire'])==162
 assert all(v['action']in ['aim','swap'] for v in rows(dest/'gt100.csv'))
 print('Verified 27 runs, 162 fire actions, 27 camera transitions.',len(list(previous.glob('*.csv'))),'tables match.')
