import {p,b,m,k,goto,wait,shot,save,log,$,args,dir} from './common.mjs'
import './observer.mjs'
import {classify}from './kinds.mjs'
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
  let dist=async d=>p.waitForFunction(d=>{let v=document.getElementById('distance');return !v||Number(v.textContent.match(/(\d+) m/)?.[1])<=d||Boolean(document.getElementById('back'))},d,{timeout:15000})
  try{await dist(13)}catch{}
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
async function one(number,mode,style,view,swap,prior,goal){
 const id='round-'+String(number).padStart(3,'0')
 const balance=await $('balance').innerText()
 const entry=await launch(mode,view,'ar',false,number)
 const init=await p.evaluate(()=>{
   const canvas=document.getElementById('world')
   const gl=canvas.getContext('webgl2')
   if(!gl||gl.isContextLost())throw Error('no live WebGL2')
   const ctx=window.roundAudit={canvas,gl,lost:0}
   canvas.addEventListener('webglcontextlost',()=>ctx.lost++)
   return {view:canvas.dataset.camera,focus:document.hasFocus(),visible:!document.hidden,side:canvas.framing?.side}
 })
 if(swap)await k.press('x')
 await lane(style==='clear')
 await $('back').waitFor({timeout:47000})
 const data=await p.evaluate(()=>({...readings,report:document.getElementById('modal').innerText,heap:performance.memory?.usedJSHeapSize}))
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
 if(number===1||prior+ms>=goal)await shot(number===1?'first-result':'last-result')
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
 data.meta={mode,style,view,swap,number}
 data.init=init
 data.exit=exit
 data.balanceAfter=await $('balance').innerText()
 data.cumulative_ms=Math.round(prior+ms)
 save(id,data)
 const sorted=data.gaps.map(x=>x[1]).sort((a,b)=>a-b)
 const keyQ=data.inputs.find(i=>i.action==='keydown'&&i.key==='KeyQ')
 log('round',id,mode,style,view,swap,Math.round(ms),Math.round((prior+ms)/1000),entry,Number((1000*sorted.length/ms).toFixed(2)),sorted[Math.ceil(.95*sorted.length)-1],sorted.at(-1),keyQ?.at??'-',exit.lost,exit.heap)
 assert.equal(data.hidden,0)
 assert(init.focus&&init.visible&&exit.focus&&exit.visible)
 assert(exit.lost===1&&exit.contextLost&&!exit.connected&&exit.canvases===0,'context returned incorrectly')
 return ms
}
let finish
try{
 assert(!existsSync(dir+'/round-001.json'))
 assert(hardware(),'requires thermal checks and a locked screen for headed work')
 await p.addInitScript({content:'if(location.pathname==="/" && self===top) ('+probe.toString()+')();'})
 await goto()
 await wait(350)
 assert.ok(readFileSync(dir+'/log.txt','utf8').split('\n').some(l=>l.includes('asset https://tidal-lock.vercel.app/ 200 ')&&l.endsWith(expected)),'release changed')
 if(process.env.PAGING==='1'){
  const {track}=await import('./paging.mjs')
  finish=await track(b,p,dir,save)
 }
 const seconds=Number(args[0]||1800),goal=seconds*1000
 let active=0,round=0
 const modes=['standard','lockdown','scout']
 while(active<goal) {
  const mode=modes[Math.floor(round/2)%3],style=round%2?'rush':'clear',view=Math.floor(round/6)%2?'third':'first'
  const swap=view==='third' && ((Math.floor(round/12)+round)%2===0)
  if(round>0 && round%5===0 && !hardware()){log('stopping: headed screen unlocked or thermal pressure');break}
  active+=await one(round+1,mode,style,view,swap,active,goal)
  ++round
 }
 if(finish)await finish()
 hardware()
 const err=(await p.pageErrors()).map(e=>e.message)
 save('result',{active_ms:Math.round(active),goal_ms:goal,rounds:round,elapsed_ms:Date.now()-t0,errors:err})
 log('summary',round,active,err)
 assert.deepEqual(err,[])
 assert(active>=goal)
 // No active collection or tracing during the timed batch.
 const c=await p.context().newCDPSession(p)
 const snapshots=[]
 for(const step of ['end','gc190','idle','gc2']){
  if(step==='idle')await wait(3650)
  if(step.startsWith('gc')){
   await c.send('HeapProfiler.collectGarbage')
   await wait(190)
  }
  snapshots.push({step,...await c.send('Memory.getDOMCounters'),...await c.send('Runtime.getHeapUsage')})
 }
 save('after',snapshots)
 await classify(c,save)
 if(process.env.CHECK_SHA){
  const {afterplay}=await import("../afterplay.mjs")
  await afterplay(hardware,expected)
 }
}catch(e){
 log('FAIL',String(e))
 await shot('end').catch(()=>{})
 process.exitCode=1
}finally{try{if(finish)await finish()}finally{await b.close()}}
