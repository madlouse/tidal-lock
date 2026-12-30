"""Offline consistency check for an exported Mac session. Rebuild all derived files in a scratch directory."""
from pathlib import Path
import subprocess,json,sys,csv,tempfile,hashlib
src=Path(__file__).resolve().parent.parent
def rows(path):return list(csv.DictReader(path.open(encoding='utf-8-sig')))
with tempfile.TemporaryDirectory()as scratch:
 out=Path(scratch)
 for file,sha in json.loads((src/'data/hashes.json').read_text()).items():
  assert hashlib.sha256((src/file).read_bytes()).hexdigest()==sha,file
 subprocess.run([sys.executable,str(src/'method/compute.py'),str(src/'data'),str(out)],check=True)
 expected={f.name for f in (src/'stats').glob('*.csv')}
 assert {f.name for f in out.glob('*.csv')}==expected
 for file in sorted(expected):
  a,b=[rows(d/file)for d in (src/'stats',out)]
  assert a==b,file
  print(file,len(a),'matches')
 acts=rows(out/'channels.csv')
 runs=rows(out/'runs.csv')
 assert len(acts)==4*len(runs)
 for metric in ['over100']:
  assert sum(int(r[metric])for r in acts if r['signal']=='scene')==sum(int(r[metric])for r in runs)
 print('verified',len(runs),'runs,',len(expected),'tables')
