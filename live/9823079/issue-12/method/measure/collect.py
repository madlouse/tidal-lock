"""Collect audit tables and just the scoped outputs, outside both project worktrees."""
from pathlib import Path
import json,csv,re,collections,statistics,math,hashlib,shutil,sys
p=Path('proof')
def get(f):return json.loads(Path(f).read_text())
def save(f,obj):
 f=p/f;f.parent.mkdir(exist_ok=True,parents=True);f.write_text(json.dumps(obj,ensure_ascii=False,indent=2)+'\n')
def rows(f):return list(csv.DictReader(open(f,encoding='utf-8-sig')))
def sha(f):return hashlib.sha256(Path(f).read_bytes()).hexdigest()
def keep(f,out):
 dst=p/out;dst.parent.mkdir(parents=True,exist_ok=True)
 if not dst.exists():shutil.copyfile(f,dst)
 assert sha(f)==sha(dst)
def q(a,t=.95):return sorted(a)[math.ceil(t*len(a))-1]
def stats(a):return dict(n=len(a),min=min(a),p50=statistics.median(a),p95=q(a),max=max(a))
def scsv(name,lines):
 out=p/name;out.parent.mkdir(exist_ok=True,parents=True)
 with out.open('w',encoding='utf-8-sig')as f:
  w=csv.DictWriter(f,fieldnames=list(lines[0]));w.writeheader();w.writerows(lines)
