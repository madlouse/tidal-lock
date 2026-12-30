import {p,b,m,k,goto,wait,shot,save,log,$,fixed,args,dir} from '../../common.mjs'
import {probe} from '../../probe.mjs'
import {execFileSync} from 'node:child_process'
import {startTrace,stopTrace} from './trace-page.mjs'
const trace=await p.context().newCDPSession(p)
const right={button:'right'},hold=async(key,ms)=>{await k.down(key);await wait(ms);await k.up(key)}
const aim=()=>m.down(right),release=()=>m.up(right),key=s=>k.press(s)
const result=async()=>await $('back').isVisible()
async function launch(mode='standard',view='first',weapon='ar',trial=false){
  await $('deployPlan').click()
  for(const id of [mode,weapon,view])await p.locator('#kitForm input[value="'+id+'"]').check()
  if(!trial)await $('ready').click()
  await m.move(900,490)
  const start=Date.now()
  await $(trial?'tryGun':'go').click()
  await $('ammo').waitFor({timeout:55000})
  await p.waitForFunction(()=>window.readings&&world.framing&&readings.start>performance.now()-2000)
  await m.move(900,490)
  return Date.now()-start
}
async function finish(id,entry,meta){
  await $('back').waitFor({timeout:45000})
  let run=await p.evaluate(()=>({...readings,report:document.getElementById('modal').innerText,heap:performance.memory?.usedJSHeapSize,mark:window.qaEndKey,diag:qaExtract()}))
  run.entry=entry;run.meta=meta
  const start=run.start+run.diag.origin
  run.diag.node=nodeGaps.filter(a=>a[0]>=start).map(([t,v])=>[t-start,v])
  save(id,run)
  let arr=run.gaps.map(r=>r[1]).sort((a,b)=>a-b),ms=run.gaps.at(-1)?.[0]||0
  log(id,meta,entry,ms,Math.round(arr.length*10000/ms)/10,arr[Math.ceil(arr.length*.95)-1],arr.at(-1),run.report.slice(0,95),run.inputs.filter(x=>x.receipt).map(x=>x.receipt))
  if(Math.max(...arr)>50||meta.i<3)await shot(id)
  await $('back').click()
  return ms
}
const therm=()=>log('therm',execFileSync('/usr/bin/pmset',['-g','therm'],{encoding:'utf8'}))
async function lane(shoot,heal=true){
  await hold('e',1130)
  if(shoot){
    for(const n of [1,2]){
      if(n===2){await aim();await m.move(865,490,{steps:4});await wait(270)}
      await k.down('Space')
      try{await p.waitForFunction(n=>document.querySelector('#message').textContent.includes('× '+n)||document.querySelector('#message').textContent.includes('×'+n),n,{timeout:1400})}catch{}
      await k.up('Space')
      if(n===2){await m.move(900,490,{steps:4});await release()}
    }
  }
  await k.down('Shift');await k.down('w')
  let dist=async d=>p.waitForFunction(d=>{let v=document.getElementById('distance');return !v||Number(v.textContent.match(/(\d+) m/)?.[1])<=d||document.getElementById('back')},d,{timeout:15000})
  try{await dist(13)}catch{}
  await k.up('Shift')
  try{await dist(2)}catch{}
  await k.up('w')
  if(!await result()){
    await p.evaluate(()=>{window.qaEndKey=performance.now()-readings.start})
    if(heal)await key('q')
  }
}
function monitor(){
 const obs=window.qaLog={origin:performance.timeOrigin,main:[],raf:[],worker:[],loaf:[],tasks:[],page:[],shot:[]}
 window.qaDiag=[]
 const timer=()=>{
  let before=performance.now()
  setInterval(()=>{
   const now=performance.now(),gap=now-before
   if(gap>=40)postMessage([performance.timeOrigin+now,gap])
   before=now
  },10)
 }
 try{
  const w=new Worker(URL.createObjectURL(new Blob(['('+timer.toString()+')()'],{type:'application/javascript'})))
  w.onmessage=e=>obs.worker.push([e.data[0]-obs.origin,e.data[1]])
  w.onerror=()=>obs.page.push([performance.now(),'worker-failed'])
 }catch{obs.page.push([performance.now(),'worker-not-available'])}
 let t0=performance.now(),tp=performance.now(),prev=''
 setInterval(()=>{
  const t=performance.now()
  if(t-t0>=40)obs.main.push([t,t-t0])
  t0=t
 },10)
 const loop=()=>{
  requestAnimationFrame(loop)
  const now=performance.now()
  if(now-tp>=35)obs.raf.push([now,now-tp])
  tp=now
  const btn=document.getElementById('useAid')
  if(!btn||!window.readings||document.getElementById('field')?.hidden)return
  const on=document.getElementById('firstAid')?.hasAttribute('hidden')?'idle':'treat',ready=document.getElementById('world')?.dataset.weapon
  if(on+'|'+ready!==prev){
   prev=on+'|'+ready
   obs.shot.push([now,on,ready,document.getElementById('meds')?.textContent,document.getElementById('hp')?.textContent])
  }
 }
 requestAnimationFrame(loop)
 for(const evt of ['visibilitychange','blur','focus','resize','pagehide'])addEventListener(evt,()=>obs.page.push([performance.now(),evt,document.visibilityState]))
 if(PerformanceObserver.supportedEntryTypes.includes('long-animation-frame')){
  new PerformanceObserver(list=>{for(let e of list.getEntries()){
   const {startTime,duration,renderStart,styleAndLayoutStart,blockingDuration}=e
   obs.loaf.push({startTime,duration,renderStart,styleAndLayoutStart,blockingDuration,scripts:e.scripts.map(s=>[s.invoker,s.duration,s.executionStart,s.sourceURL?.split('/').at(-1).slice(0,56),s.sourceFunctionName,s.sourceCharPosition])})
  }}).observe({type:'long-animation-frame'})
 }
 if(PerformanceObserver.supportedEntryTypes.includes('longtask')){
  new PerformanceObserver(list=>{for(let e of list.getEntries())obs.tasks.push([e.startTime,e.duration,e.name])}).observe({type:'longtask'})
 }
 window.qaExtract=()=>{
  const start=readings.start
  const rt={origin:obs.origin,elapsed:performance.now()-start}
  for(const k of ['main','worker','raf','page','shot','tasks'])rt[k]=obs[k].filter(a=>a[0]>=start).map(([at,...a])=>[+(at-start).toFixed(2),...a])
  rt.loaf=obs.loaf.filter(e=>e.startTime+e.duration>=start)
  return rt
 }
}
const nodeGaps=[]
let prev=performance.now()
const poll=setInterval(()=>{
 const now=performance.now()
 if(now-prev>=40)nodeGaps.push([performance.timeOrigin+now,now-prev])
 prev=now
},10)
try{
 await p.addInitScript(probe);await p.addInitScript(monitor);await goto();await wait(300)
 therm()
 const count=Number(args[0]||36)
 for(let i=0;i<count;i++){
  const mode='scout',id='trial'+String(i+1).padStart(2,'0'),heal=[true,false,false,true][i%4]
  await p.evaluate(()=>{window.qaEndKey=null})
  await startTrace(trace,p)
  const t=await launch(mode)
  await lane(true,heal)
  await finish(id,t,{mode,style:'clear',heal,i:i+1})
  log('timing',id,await stopTrace(trace,p,dir+'/'+id))
  if((i+1)%10===0)therm()
 }
 therm()
}catch(e){log('FAIL',String(e),e.stack);await shot('failure').catch(()=>{});process.exitCode=1}
finally{clearInterval(poll);save('timer',nodeGaps);await b.close()}
