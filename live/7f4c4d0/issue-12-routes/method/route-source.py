"""Two routes from #12. Only create standalone QA clients outside the release."""
from pathlib import Path
import os,sys,subprocess
src=Path('exit-study/method')
timing=Path('matched/method')
dst=Path('extra12/method')
dst.mkdir(exist_ok=True,parents=True)
def put(file,text):
 f=dst/file
 if f.exists():assert f.read_text()==text,f
 else:f.write_text(text)
 if file.endswith('.mjs'):subprocess.run(['node','--check',str(f)],check=True)
def replace(code,before,after):
 assert code.count(before)==1,before
 return code.replace(before,after)
for filename in ('counters.c','probe.mjs','common.mjs','observer.mjs','paging.mjs','markers.mjs'):
 put(filename,(src/filename).read_text())
put('lean-timing.mjs',(timing/'lean-timing.mjs').read_text())
t=(timing/'timing.mjs').read_text()
t=replace(t, 'const selected=[]',"""const selected=[],taskStats={},threadRoles=new Map()
 const clockRange=(time,duration,role,task,cpu)=>{
   if(task!=='ThreadControllerImpl::RunTask'||time<0||time+duration>end)return
   const a=(taskStats[role]??={tasks:0,cpu:0,wall:0,peak:0,cpuCount:0})
   a.tasks++
   if(cpu!=null){a.cpuCount++;a.cpu+=cpu}
   a.wall+=duration
   a.peak=Math.max(a.peak,duration)
 }""")
t=replace(t, 'const close=windows',"""if(!threadRoles.has(key))threadRoles.set(key,threadRoles.size)
  clockRange(at,dur,name,e.name,e.tdur==null?null:e.tdur/1000)
  const close=windows""")
t=replace(t,'const floor=close?(page?.35:2):(page?10:25)','const floor=close?(page?.25:1):(page?8:16)')
t=replace(t,'name,e.name])','name,e.name,threadRoles.get(key)])')
t=replace(t,"'role','name'],record:selected","'role','name','threadSlot'],taskStats,record:selected")
put('timing.mjs',t)
t=(src/'exit.mjs').read_text()
def mod(before,after):
 global t
 t=replace(t,before,after)
mod('// Matched scout runs. Standard data recorder, no screenshots during battle.',"""// Compare an ordinary first-box route and a left-shoulder extraction route in matched Chrome profiles.
import * as detailed from './timing.mjs'
import * as basic from './lean-timing.mjs'
const offset=Number(args[0]),pilot=args[1]==='pilot'
const steps=pilot?4:36
let session
const stamp=async name=>p.evaluate(id=>{
 const a=performance.now()
 const e=performance.mark(id)
 const epoch=Date.now()
 return {mark:[e.name,e.startTime],before:a,epoch,after:performance.now(),origin:performance.timeOrigin}
},name)""")
mod('async function one(number,mode,style,view,cutoff,prior){', 'async function one(number,mode,style,view,cutoff,prior,full){')
mod(" const entry=await launch(mode,view,'ar',false,number)", """ const trace=full?detailed:basic
 await trace.captureStart(session)
 const first=await stamp('tl-check-start-'+number)
 const entry=await launch(mode,view,'ar',false,number)""")
mod(" const data=await p.evaluate(()=>({...readings,report:document.getElementById('modal').innerText,heap:performance.memory?.usedJSHeapSize}))", """ const end=await stamp('tl-check-end-'+number)
 const snap=await trace.captureEnd(session)
 const data=await p.evaluate(()=>{
  const rec={...readings,report:document.getElementById('modal').innerText,heap:performance.memory?.usedJSHeapSize}
  const a=rec.start,z=a+rec.gaps.at(-1)[0]
  rec.tasks={workerReady:sampleTasks.workerReady}
  for(const name of ['rt','worker','raf','loaf','tasks','focus']){
   rec.tasks[name]=sampleTasks[name].filter(row=>row[0]>=a&&row[0]-(name==='focus'?0:row[1])<=z)
  }
  return rec
 })
 data.anchors=[first,end]
 const markers=[first,end].map(({mark})=>[mark[0],mark[1]-data.start])
 const reduced=trace.reduceTrace(snap,{markers,gaps:data.gaps})
 save(id+'-clocks',reduced)
 assert(!reduced.loss)
 assert(data.tasks.workerReady)
 assert(!data.tasks.focus.length,'visibility or focus transition')""")
mod("if(number===1||number===12)","if(number===1||number===steps)")
mod("data.meta={mode,style,view,swap,number,cutoff}","data.meta={mode,style,view,swap,number,cutoff,full}")
mod(" assert.equal(data.hidden,0)", """ log('timing',number,full?'full':'marks',reduced.events,reduced.skew,reduced.span?.drawSwap?.peak??'-',reduced.span?.gpuSwap?.peak??'-')
 assert.equal(data.hidden,0)
 assert.equal(data.dataset.software,'false')
 assert.deepEqual(data.buffer,[1600,900])
 assert.equal(data.dataset.requested,'auto')
 assert.equal(data.dataset.camera,view==='third'?'shoulder':'first')
 assert(data.inputs.some(e=>e.key==='KeyE'&&e.action==='keydown'&&e.trusted))
 assert(data.inputs.some(e=>e.key==='Space'&&e.action==='keydown'&&e.trusted))""")
mod(' await goto()',""" await p.addInitScript(detailed.passiveTimers)
 await goto()""")
i=t.index(' const offset=Number(args')
j=t.index(' if(finish){await finish();finish=null}',i)
t=t[:i]+""" session=await p.context().newCDPSession(p)
 assert(headless&&[0,1,2,3].includes(offset)&&process.env.PAGING==='1')
 assert(expected===process.env.INDEX_SHA&&process.env.REVISION==='7f4c4d019ccdf286de06aed36f82035ad7f9aa95')
 const script=[]
 let active=0
 // Two routes in each pair. Rotate the first position, as well as control vs traced runs.
 for(let pair=0;pair<steps/2;pair++){
  for(let slot=0;slot<2;slot++){
   const street=(pair+slot+offset)%2===1
   const full=pilot?pair===0:(pair+(street?1:0)+Math.floor(offset/2))%3!==0
   script.push({mode:street?'scout':'lockdown',view:street?'third':'first',style:'clear',cutoff:13,full})
  }
 }
 for(const mode of ['scout','lockdown'])for(const full of [true,false]){
   assert.equal(script.filter(v=>v.full===full&&v.mode===mode).length,pilot?1:(full?12:6))
 }
 save('design',{profile:offset,steps:script,pilot,sha:expected,head:process.env.REVISION})
 for(const [j,item] of script.entries()){
  if(j%4===0)assert(hardware())
  active+=await one(j+1,item.mode,item.style,item.view,item.cutoff,active,item.full)
 }
 await session.detach()
"""+t[j:]
put('route.mjs',t)
print('Verified source for independent route profiling')
