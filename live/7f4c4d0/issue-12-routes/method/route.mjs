import {p,b,m,k,goto,wait,shot,save,log,$,args,dir} from './common.mjs'
import './observer.mjs'
// Compare an ordinary first-box route and a left-shoulder extraction route in matched Chrome profiles.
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
},name)
import {probe} from './probe.mjs'
import {execFileSync} from 'node:child_process'
const right={button:'right'},hold=async(key,ms)=>{await k.down(key);await wait(ms);await k.up(key)}
const aim=()=>m.down(right),release=()=>m.up(right),key=s=>k.press(s)
const result=async()=>await $('back').isVisible()
async function launch(mode='standard',view='first',weapon='ar',trial=false,roundIndex=0){
  await $('deployPlan').click()
  for(const id of [mode,weapon,view])await p.locator('#kitForm input[value="'+id+'"]').check()
  if(!trial)await $('ready').click()
  await m.move(900,490)
  const start=Date.now()
  await $(trial?'tryGun':'go').click()
  // Allow the same network wait at every entry. Entries >55 s must still be reported.
  await $('ammo').waitFor({timeout:240000})
  await p.waitForFunction(()=>window.readings&&world.framing&&readings.start>performance.now()-2000)
  await m.move(900,490)
  return Date.now()-start
}
async function lane(shoot,cutoff){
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
  let dist=async d=>p.waitForFunction(d=>{let v=document.getElementById('distance');return !v||Number(v.textContent.match(/(\d+) m/)?.[1])<=d||Boolean(document.getElementById('back'))},d,{timeout:15000})
  try{await dist(cutoff)}catch{}
  await k.up('Shift')
  try{await dist(2)}catch{}
  await k.up('w')
  if(!await result())await key('q')
}
import {readFileSync,existsSync} from 'node:fs'
import assert from 'node:assert/strict'
const expected=process.env.INDEX_SHA
import {headless} from './common.mjs'
const anchors=[]
const t0=Date.now()
const locked=()=>/"CGSSessionScreenIsLocked"=(Yes|true)/.test(execFileSync('/usr/sbin/ioreg',['-n','Root','-d1'],{encoding:'utf8',maxBuffer:8000000}))
const hardware=()=>{
 const therm=execFileSync('/usr/bin/pmset',['-g','therm'],{encoding:'utf8'})
 const lock=locked()
 anchors.push({when:new Date().toISOString(),lock,headless,therm:therm.trim()})
 save('status',anchors)
 return (headless||lock) && !/Thermal_Level\s*=\s*[1-9]|CPU_Speed_Limit\s*=\s*[0-9][0-9]?\b/.test(therm)
}
async function one(number,mode,style,view,cutoff,prior,full){
 const id='round-'+String(number).padStart(3,'0')
 const balance=await $('balance').innerText()
 const trace=full?detailed:basic
 await trace.captureStart(session)
 const first=await stamp('tl-check-start-'+number)
 const entry=await launch(mode,view,'ar',false,number)
 const init=await p.evaluate(()=>{
   const canvas=document.getElementById('world')
   const gl=canvas.getContext('webgl2')
   if(!gl||gl.isContextLost())throw Error('no live WebGL2')
   const ctx=window.roundAudit={canvas,gl,lost:0}
   canvas.addEventListener('webglcontextlost',()=>ctx.lost++)
   return {view:canvas.dataset.camera,focus:document.hasFocus(),visible:!document.hidden,side:canvas.framing?.side}
 })
 const swap=view==='third' && init.side!==-1
 if(swap)await k.press('x')
 await lane(style==='clear',cutoff)
 await $('back').waitFor({timeout:47000})
 const end=await stamp('tl-check-end-'+number)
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
 assert(!data.tasks.focus.length,'visibility or focus transition')
 data.balanceBefore=balance
 data.debrief=await p.evaluate(()=>({
 caption:document.getElementById('modalTitle').innerText,
 manifest:document.querySelector('.manifest')?.innerText,
 loss:document.querySelector('.loss')?.innerText,
 value:document.querySelector('.stats span:last-child b')?.innerText,
 again:document.getElementById('again')?.innerText,
 itemCount:document.querySelectorAll('.breakdown .entry').length}))
 if(/还差|最后一刻/.test(data.report))await shot(id+'-margin')
 const ms=data.gaps.at(-1)[0]
 if(number===1||number===steps)await shot(number===1?'first-result':'last-result')
 await $('back').click()
 await $('go').waitFor()
 await wait(190)
 const exit=await p.evaluate(()=>{
   const {gl,canvas,lost}=roundAudit
   const status={lost,contextLost:gl.isContextLost(),connected:canvas.isConnected,canvases:document.querySelectorAll('#world').length,heap:performance.memory?.usedJSHeapSize,focus:document.hasFocus(),visible:!document.hidden}
   delete window.roundAudit
   return status
 })
 data.entry=entry
 data.meta={mode,style,view,swap,number,cutoff,full}
 data.init=init
 data.exit=exit
 data.balanceAfter=await $('balance').innerText()
 data.cumulative_ms=Math.round(prior+ms)
 save(id,data)
 const sorted=data.gaps.map(x=>x[1]).sort((a,b)=>a-b)
 const keyQ=data.inputs.find(i=>i.action==='keydown'&&i.key==='KeyQ')
 log('round',id,mode,style,view,swap,Math.round(ms),Math.round((prior+ms)/1000),entry,Number((1000*sorted.length/ms).toFixed(2)),sorted[Math.ceil(.95*sorted.length)-1],sorted.at(-1),keyQ?.at??'-',exit.lost,exit.heap)
 log('timing',number,full?'full':'marks',reduced.events,reduced.skew,reduced.span?.drawSwap?.peak??'-',reduced.span?.gpuSwap?.peak??'-')
 assert.equal(data.hidden,0)
 assert.equal(data.dataset.software,'false')
 assert.deepEqual(data.buffer,[1600,900])
 assert.equal(data.dataset.requested,'auto')
 assert.equal(data.dataset.camera,view==='third'?'shoulder':'first')
 assert(data.inputs.some(e=>e.key==='KeyE'&&e.action==='keydown'&&e.trusted))
 assert(data.inputs.some(e=>e.key==='Space'&&e.action==='keydown'&&e.trusted))
 assert(init.focus&&init.visible&&exit.focus&&exit.visible)
 assert(exit.lost===1&&exit.contextLost&&!exit.connected&&exit.canvases===0,'context returned incorrectly')
 return ms
}
let finish
try{
 assert(!existsSync(dir+'/round-001.json'))
 assert(hardware(),'requires thermal checks and a locked screen for headed work')
 await p.addInitScript({content:'if(location.pathname==="/" && self===top) ('+probe.toString()+')();'})
 await p.addInitScript(detailed.passiveTimers)
 await goto()
 await wait(350)
 assert.ok(readFileSync(dir+'/log.txt','utf8').split('\n').some(l=>l.includes('asset https://tidal-lock.vercel.app/ 200 ')&&l.endsWith(expected)),'release changed')
 if(process.env.PAGING==='1'){
  const {track}=await import('./paging.mjs')
  finish=await track(b,p,dir,save)
 }
 session=await p.context().newCDPSession(p)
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
 if(finish){await finish();finish=null}
 assert(hardware())
 const err=(await p.pageErrors()).map(e=>e.message)
 save('result',{active_ms:Math.round(active),rounds:script.length,elapsed_ms:Date.now()-t0,errors:err})
 log('summary',script.length,active,err)
 assert.deepEqual(err,[])
}catch(e){
 log('FAIL',String(e))
 await shot('end').catch(()=>{})
 process.exitCode=1
}finally{try{if(finish)await finish()}finally{await b.close()}}
