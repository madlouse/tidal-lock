"""Recompute the compressed browser QA samples, without contacting the game or GitHub."""
from pathlib import Path
import tempfile,subprocess,sys,shutil,hashlib
root=Path(__file__).resolve().parent.parent
manifest=root/'SHA256SUMS'
if manifest.exists():
 for row in manifest.read_text().splitlines():
  digest,key=row.split('  ',1)
  assert (root/key).is_file() and hashlib.sha256((root/key).read_bytes()).hexdigest()==digest,key
with tempfile.TemporaryDirectory() as tmp:
 loc=Path(tmp)
 shutil.copytree(root/'measure',loc/'measure')
 (loc/'proof').mkdir()
 for n in ('aggregate.py','windows.py','timeplot.py','check-data.py'):
  subprocess.run([sys.executable,'measure/'+n],cwd=loc,check=True)
 results=0
 for p in sorted((root/'proof').iterdir()):
  if p.suffix not in ('.svg','.csv'):continue
  computed=(loc/'proof'/p.name)
  assert computed.is_file(),p.name
  if p.suffix=='.csv':
   import csv
   a=list(csv.DictReader(p.open(encoding='utf-8-sig')))
   b=list(csv.DictReader(computed.open(encoding='utf-8-sig')))
   assert len(a)==len(b),(p.name,len(a),len(b))
   for i,(r,t) in enumerate(zip(a,b)):
    assert list(r)==list(t)
    for k,v in r.items():
     if t[k]!=v:
      assert k=='drift' and abs(float(t[k])-float(v))<=.001001,(p.name,i,k,t[k],v)
  else:assert p.read_bytes()==computed.read_bytes(),p.name
  results+=1
 assert results>10
 print('Recomputed',results,'tables and figures from local records.')
