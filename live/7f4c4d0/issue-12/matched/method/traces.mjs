// A dedicated profile, one lobby startup and three automatic runs and a switch to high (round 4).
import { chromium } from 'playwright'
import { captureStart,captureEnd,reduceTrace,passiveTimers } from './timing.mjs'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import {createHash} from 'node:crypto'
import {execFileSync} from 'node:child_process'
import {monitor,empty} from './passive.mjs'
const [tag,port,expected,rep='4']=process.argv.slice(2)
const control=tag.startsWith('plain')
assert((control||tag.startsWith('game'))&&Number(rep)===4)
assert.equal(expected,process.env.INDEX_SHA)
assert(/^[0-9a-f]{64}$/.test(expected))
assert.equal(port,'prod')
assert(/^[a-zA-Z0-9]+$/.test(tag))
const dir='traced/'+tag
assert(!fs.existsSync(dir))
fs.mkdirSync(dir,{recursive:true})
const save=(name,data)=>fs.writeFileSync(dir+'/'+name+'.json',JSON.stringify(data,null,2)+'\n')
const r=x=>Math.round(x*1000)/1000
const status=[],errors=[],headless=true
function host(){
 const lock=/"CGSSessionScreenIsLocked"=(Yes|true)/.test(execFileSync('/usr/sbin/ioreg',['-n','Root','-d1'],{encoding:'utf8',maxBuffer:8e6}))
 const therm=execFileSync('/usr/bin/pmset',['-g','therm'],{encoding:'utf8'}).trim()
 status.push({time:new Date().toISOString(),lock,therm,headless})
 save('status',status)
 assert((headless||lock)&&!/Thermal_Level\s*=\s*[1-9]|CPU_Speed_Limit\s*=\s*[0-9][0-9]?\b/.test(therm))
}
host()
const b=await chromium.launch({channel:'chrome',headless,args:['--mute-audio','--window-size=1920,1080','--window-position=0,0']})
const p=await b.newPage({viewport:{width:1920,height:1080},deviceScaleFactor:1})
p.on('pageerror',e=>errors.push(String(e)))
p.on('crash',()=>errors.push('crash'))
const c=await p.context().newCDPSession(p)
const $=s=>p.locator('#'+s),goto=async name=>{
 const ref='https://tidal-lock.vercel.app/'+name
 const doc=await p.goto(ref,{waitUntil:'domcontentloaded',timeout:90000})
 assert.equal(doc.url(),ref);assert.equal(doc.status(),200)
 assert.equal(createHash('sha256').update(await doc.body()).digest('hex'),name?process.env.CHECK_SHA:expected)
 return doc
}
const api=await b.newBrowserCDPSession()
let stop
const rolling=[]
let tick=performance.now()
const timer=setInterval(()=>{
 const now=performance.now()
 if(now-tick>=35)rolling.push([performance.timeOrigin+now,now-tick])
 tick=now
},10)
try{
 if(!control){
 const root=await goto('')
 assert.equal(createHash('sha256').update(await root.body()).digest('hex'),expected)
 const {gpu}=await (await b.newBrowserCDPSession()).send('SystemInfo.getInfo')
 assert(gpu.auxAttributes.glRenderer.includes('Apple M4'))
 await $('go').waitFor();await p.waitForTimeout(600)
 const t=Date.now()
 await $('go').click();await $('hp').waitFor({timeout:240000});await $('world').waitFor()
 save('entry',{expected,ms:Date.now()-t,chrome:b.version(),renderer:gpu.auxAttributes.glRenderer})
 await p.waitForTimeout(700)
 }
 await p.addInitScript(passiveTimers)
 await p.addInitScript(()=>{
  window.eventsOfInterest=[]
  const act=e=>{
   if(e.repeat||e.isTrusted)return
   if(e.type==='keydown'&&e.code==='Space'){
    const n=eventsOfInterest.filter(i=>i.label).length+1
    const label='tl-diagnostic-'+n
    const mark=performance.mark(label)
    eventsOfInterest.push({t:mark.startTime,label,key:e.code})
   }else eventsOfInterest.push({t:performance.now(),key:e.code||'Mouse'+e.button,action:e.type})
  }
  for(const type of ['keydown','keyup','mousedown','mouseup'])addEventListener(type,act,true)
 })
 if(control){
  const info=await empty(p)
  save('entry',{expected:null,chrome:b.version(),...info})
  await p.waitForTimeout(700)
 }else{
 await goto('check.html')
 await $('testAuto').waitFor()
 }
 await p.waitForFunction(()=>sampleTasks?.workerReady)
 for(let n=1;n<=Number(rep);n++){
  host()
  const preset=n===4?'high':'auto'
  if(!control)await $('testQuality').selectOption(preset)
  else if(n===4)await p.evaluate(()=>{
    const c=document.getElementById('target')
    c.width=1920;c.height=1080
    const gl=c.getContext('webgl2')
    canvasInfo.size=[gl.drawingBufferWidth,gl.drawingBufferHeight]
  })
  const a=await p.evaluate(()=>{eventsOfInterest.length=0;return [performance.timeOrigin,document.hasFocus(),document.visibilityState]})
  assert(a[1]&&a[2]==='visible')
  stop=await monitor(api,p,dir,n)
  await captureStart(c)
  let f
  if(control)f=await p.evaluate(num=>drawControl(num),n)
  else{
    await $('testAuto').click()
    await $('saveSample').waitFor({timeout:60000})
  }
  // Retain extra sampler coverage after the observed trial. Time windows stay bounded by game markers.
  await p.waitForTimeout(160)
  const counters=await stop.end()
  stop=null
  const capture=await captureEnd(c)
  const detail=await p.evaluate(()=>({marks:eventsOfInterest,others:sampleTasks,focus:document.hasFocus(),visible:!document.hidden}))
  assert(detail.focus&&detail.visible)
  let center,span,markers
  if(control){
   save('auto-'+n,f)
   span=0
   center=f.center
   markers=f.markers.map(([key,t])=>[key,t-center])
  }else{
   const dl=p.waitForEvent('download')
   await $('saveSample').click()
   const filename=dir+'/auto-'+n+'.json'
   await (await dl).saveAs(filename)
   f=JSON.parse(fs.readFileSync(filename))
   assert.equal(f.base,expected)
   assert(!f.software&&f.complete&&!f.interrupted&&!f.resized)
   assert.equal(f.requested,preset)
   assert.deepEqual(f.buffer,n===4?[1920,1080]:[1600,900])
   const events=detail.marks.filter(z=>z.label)
   const fire=f.inputs.filter(e=>e.kind==='fire')
   assert(events.length===6&&fire.length===6)
   const deltas=events.map((e,i)=>e.t-fire[i].at)
   const sorted=[...deltas].sort((a,b)=>a-b)
   center=(sorted[2]+sorted[3])/2
   span=r(sorted.at(-1)-sorted[0])
   markers=[0,5].map(i=>[events[i].label,events[i].t-center])
  }
  assert.deepEqual(f.buffer,n===4?[1920,1080]:[1600,900])
  const absStart=center+a[0],end=f.gaps.at(-1)[0]
  const roles=counters.lookup(capture,markers[0][0])
  save('slots-'+n,{pre:counters.preTime,post:counters.postTime,roles,epoch:absStart})
  const tr=reduceTrace(capture,{gaps:f.gaps,markers})
  const series={}
  for(const k of ['raf','rt','worker','loaf','tasks']){
   series[k]=detail.others[k].filter(([at,d])=>at>center&&at-d<center+end).map(([t,d,...rest])=>[r(t-center),r(d),...rest])
  }
  series.focus=detail.others.focus.filter(([t])=>t>=center&&t<=center+end)
  series.node=rolling.filter(([t,d])=>t>absStart&&t-d<absStart+end).map(([t,d])=>[r(t-absStart),r(d)])
  const actions=detail.marks.map(i=>({...i,t:r(i.t-center)}))
  save('details-'+n,{span,worker:detail.others.workerReady,actions,series,begin:new Date(absStart).toISOString(),status:a.slice(1),end:[detail.focus,detail.visible]})
  save('times-'+n,tr)
  const longest=Math.max(...f.gaps.map(x=>x[1]))
  console.log(tag,n,r(f.gaps.length*1000/f.activeMs),longest,tr.span.gpuSwap?.peak??'no-swap-clock',span,series.focus.length)
  if(n===4||longest>50)await p.screenshot({path:dir+'/result-'+n+'.jpg',quality:91})
  assert(!series.focus.length&&span<5&&detail.others.workerReady)
 }
 host()
 save('errors',errors);assert.deepEqual(errors,[])
}finally{
 if(stop)await stop.abort()
 clearInterval(timer)
 await b.close()
}
