import {p,b,m,k,goto,wait,shot,save,log,$,args,dir} from './common.mjs'
import {probe} from './probe.mjs'
import {execFileSync} from 'node:child_process'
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
async function lane(shoot){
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
  if(!await result())await key('q')
}

import {readFileSync,existsSync} from 'node:fs'
import assert from 'node:assert/strict'
const expected='a9078df8caa7b0a3a72f17283235947cf13b79bd53ec8b697374ce26663fcc90'
const anchors=[]
const t0=Date.now()
const locked=()=>/"CGSSessionScreenIsLocked"=(Yes|true)/.test(execFileSync('/usr/sbin/ioreg',['-n','Root','-d1'],{encoding:'utf8',maxBuffer:8000000}))
const hardware=()=>{
 const therm=execFileSync('/usr/bin/pmset',['-g','therm'],{encoding:'utf8'})
 const lock=locked()
 anchors.push({when:new Date().toISOString(),lock,therm:therm.trim()})
 save('status',anchors)
 return lock && !/Thermal_Level\s*=\s*[1-9]|CPU_Speed_Limit\s*=\s*[0-9][0-9]?\b/.test(therm)
}
import {passiveTimers,captureStart,captureEnd,reduceTrace} from './timing.mjs'
const r=x=>Math.round(x*1000)/1000
const c=await p.context().newCDPSession(p)
// Read counters in the lobby, never inside the trace or active interval. The two
// deliberately collected samples are diagnostics and are excluded from normal use.
const gauges=[]
async function lobbyCounters(round,collect=false){
 const stage={round,collect}
 try{
  if(collect){
   await c.send('HeapProfiler.collectGarbage')
   await wait(190)
  }
  stage.heap=await c.send('Runtime.getHeapUsage')
  stage.counts=await c.send('Memory.getDOMCounters')
  stage.live=await p.evaluate(()=>({world:document.querySelectorAll('#world').length,host:document.querySelectorAll('canvas').length,entries:document.querySelectorAll('.receipt').length,diagnostic:[sampleTasks.raf.length,sampleTasks.loaf.length,sampleTasks.tasks.length,performance.getEntriesByType('mark').length]}))
 }catch(e){stage.unavailable=String(e).slice(0,155)}
 gauges.push(stage)
 save('gauges',gauges)
}
const delays=[]
let tick=performance.now()
const timer=setInterval(()=>{
 const now=performance.now()
 if(now-tick>=35)delays.push([performance.timeOrigin+now,now-tick])
 tick=now
},10)
async function one(n,view){
 const id='encounter-'+String(n).padStart(3,'0')
 assert(!existsSync(dir+'/'+id+'.json'))
 await captureStart(c)
 const entry=await launch('lockdown',view)
 const init=await p.evaluate(label=>{
  const mark=performance.mark(label)
  return {marker:[label,mark.startTime-readings.start],visible:!document.hidden,focus:document.hasFocus(),side:world.framing?.side,camera:world.dataset.camera}
 },id+'-start')
 await lane(true)
 await $('back').waitFor({timeout:46000})
 await wait(130)
 const run=await p.evaluate(label=>{
  const mark=performance.mark(label)
  const relative=readings.start,end=readings.gaps.at(-1)[0]
  const detail={workerReady:!!sampleTasks.workerReady}
  for(const series of ['rt','worker','raf','loaf','tasks']){
   detail[series]=sampleTasks[series].filter(([at,d])=>at>=relative&&at-d<=relative+end).map(([at,d,...rest])=>[+(at-relative).toFixed(2),+d.toFixed(2),...rest])
  }
  detail.focus=sampleTasks.focus.filter(([t])=>t>=relative&&t<=relative+end).map(([t,...v])=>[+(t-relative).toFixed(2),...v])
  return {...readings,detail,origin:performance.timeOrigin,lastMarker:[label,mark.startTime-relative],visible:!document.hidden,focus:document.hasFocus(),heap:performance.memory?.usedJSHeapSize,report:document.getElementById('modal').innerText}
 },id+'-end')
 run.init=init
 run.markers=[init.marker,run.lastMarker]
 run.meta={view,entry,n,id,mode:'lockdown',style:'clear',swap:false}
 const final=run.gaps.at(-1)[0],start=run.origin+run.start
 run.detail.node=delays.filter(([t,d])=>t>=start&&t-d<=start+final).map(([t,d])=>[r(t-start),r(d)])
 save(id,run)
 const tr=reduceTrace(await captureEnd(c),run)
 save(id+'-signals',tr)
 const ds=run.gaps.map(x=>x[1]).sort((a,b)=>a-b)
 const top=ds.at(-1)
 const shotAcks=run.inputs.filter(x=>x.receipt!=null).map(x=>x.receipt)
 log('sample',n,view,init.side,r(1000*ds.length/final),ds[Math.ceil(ds.length*.95)-1],top,tr.span.macLink.peak,tr.span.drawSwap.peak,tr.span.gpuSwap.peak,Math.max(...shotAcks),tr.skew)
 if(top>50||n<=2||tr.span.gpuSwap.peak>100)await shot(id+'-end')
 assert(!run.hidden&&run.focus&&run.visible&&init.focus&&init.visible&&!run.detail.focus.length)
 assert(run.detail.workerReady,'no independent timer')
 assert.equal(init.camera,view==='third'?'shoulder':'first')
 assert.equal(init.side,1)
 assert.equal(run.dataset.software,'false')
 assert.equal(run.dataset.requested,'auto')
 assert(!run.inputs.some(x=>x.key==='KeyX'))
 await $('back').click()
 await $('go').waitFor()
 await wait(150)
 return final
}
try{
 const n=Number(args[0]||72)
 assert(n%4===0 && n>=4)
 assert(!existsSync(dir+'/encounter-001.json'))
 assert(hardware(),'requires an idle locked test host')
 await p.addInitScript(probe)
 await p.addInitScript(passiveTimers)
 await goto()
 await p.waitForFunction(()=>window.sampleTasks?.workerReady,undefined,{timeout:5000})
 await wait(325)
 assert.ok(readFileSync(dir+'/log.txt','utf8').split('\n').some(l=>l.includes('asset https://tidal-lock.vercel.app/ 200 ')&&l.endsWith(expected)),'release changed')
 await lobbyCounters(0)
 let ms=0
 for(let i=0;i<n;i++){
  if(i&&i%4===0)assert(hardware(),'test host changed')
  ms+=await one(i+1,['third','first','first','third'][i%4])
  await lobbyCounters(i+1)
  if(i+1===4||i+1===n)await lobbyCounters(i+1,true)
 }
 hardware()
 const errors=(await p.pageErrors()).map(x=>x.message)
 save('result',{active_ms:r(ms),rounds:n,elapsed_ms:Date.now()-t0,errors})
 log('complete',n,r(ms),errors.length)
 assert.deepEqual(errors,[])
}catch(e){
 log('FAIL',String(e),e.stack)
 await shot('failure').catch(()=>{})
 process.exitCode=1
}finally{
 clearInterval(timer)
 await b.close()
}
