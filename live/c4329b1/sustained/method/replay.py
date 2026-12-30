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
 acts=rows(out/'segments.csv')
 runs=rows(out/'rounds.csv')
 for col in ['over25','over50','over100']:
  assert sum(int(r[col])for r in acts)==sum(int(r[col])for r in runs)
 assert sum(int(r['count'])for r in acts)==sum(int(r['intervals'])for r in runs)
 print('verified',len(runs),'runs,',len(expected),'tables')
