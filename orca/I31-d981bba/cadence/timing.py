"""Use two clean worktrees. Keep source files untouched. Run from a separate output folder."""
import csv, hashlib, json, subprocess, sys
from pathlib import Path
roots=[Path(a).resolve() for a in sys.argv[1:]]
assert len(roots)==2
commits=['5a001e9558325f91237f9537ce74bec7a8d70a05','d981bba613b43df6c2a0f3f82db0e2e706ac24bd']
for p,rev in zip(roots,commits):
 def git(*args):return subprocess.check_output(['git','-C',str(p),*args],text=True).strip()
 assert git('rev-parse','HEAD')==rev and not git('status','--porcelain','--untracked-files=no')
 assert "setInterval(()=>simulate(),net?33:16)" in (p/'src/game.js').read_text()
source=(roots[1]/'scripts/check-shore-routes.mjs').read_text()
print('reference script sha256',hashlib.sha256(source.encode()).hexdigest(),flush=True)
core,sep,_=source.partition('for(const hz of [60,30])')
assert sep and core.count("walk('z',35.7)")==1
core=core.replace("walk('z',35.7)","if(idleTicks)play(idleTicks/hz,{})\n  walk('z',35.7)")
loop="""
let idleTicks
for(idleTicks of [0,32,96,192,375])for(const side of [1,-1])for(let n=1;n<=100;n++)for(const inside of [false,true]){
  const seed=23281*n, hz=62.5, difficulty='lockdown'
  const bank=side===1?'east':'west',route=inside?'inside':'rail'
  let row={seed,difficulty,hz,bank,route}
  try{row=raid(seed,difficulty,hz,side,inside)}
  catch(e){row.error=String(e).slice(0,185)}
  console.log(JSON.stringify({wait_ms:16*idleTicks,...row}))
}
"""
def table(name,rows,keys=None):
 with open(name+'.csv','w',newline='')as f:
  w=csv.DictWriter(f,fieldnames=keys or list(rows[0]))
  w.writeheader();w.writerows(rows)
for root,which in zip(roots,['base','pr32']):
 # Node resolves relative imports for stdin from its working directory.
 snippet=core.replace("'../src/sim.js'","'./src/sim.js'")+loop
 proc=subprocess.run(['node','--input-type=module'],input=snippet,cwd=root,check=True,text=True,stdout=subprocess.PIPE)
 rows=[json.loads(s)for s in proc.stdout.splitlines()]
 keys='wait_ms seed difficulty hz bank route result first items hp seconds sight hit banked shoreX shoreSight shoreShot error'.split()
 table(which,rows,keys)
 assert len(rows)==2000
 print(which,len(rows),'unresolved inputs',sum('error'in r for r in rows),flush=True)
for name in ['base','pr32']:
 with open(name+'.csv')as f:
  rows=list(csv.DictReader(f))
 assert len(rows)==len({(r['seed'],r['route'],r['bank'],r['wait_ms'])for r in rows})==2000
