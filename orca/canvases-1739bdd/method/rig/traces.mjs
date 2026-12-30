// A dedicated profile, one lobby startup and three repetitions of the same automatic range.
import { chromium } from 'playwright'
import { captureStart,captureEnd,reduceTrace,passiveTimers } from './timing.mjs'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import {createHash} from 'node:crypto'
import {execFileSync} from 'node:child_process'
const [tag,port,expected]=process.argv.slice(2)
assert(['4291','4292'].includes(port))
assert(/^[a-zA-Z0-9]+$/.test(tag))
const dir='traced/'+tag
assert(!fs.existsSync(dir))
fs.mkdirSync(dir,{recursive:true})
const save=(name,data)=>fs.writeFileSync(dir+'/'+name+'.json',JSON.stringify(data,null,2)+'\n')
const r=x=>Math.round(x*1000)/1000
const status=[],errors=[]
function host(){
 const lock=/"CGSSessionScreenIsLocked"=(Yes|true)/.test(execFileSync('/usr/sbin/ioreg',['-n','Root','-d1'],{encoding:'utf8',maxBuffer:8e6}))
 const therm=execFileSync('/usr/bin/pmset',['-g','therm'],{encoding:'utf8'}).trim()
 status.push({time:new Date().toISOString(),lock,therm})
 save('status',status)
 assert(lock&&!/Thermal_Level\s*=\s*[1-9]|CPU_Speed_Limit\s*=\s*[0-9][0-9]?\b/.test(therm))
}
host()
const b=await chromium.launch({channel:'chrome',headless:false,args:['--mute-audio','--window-size=1920,1080','--window-position=0,0']})
const p=await b.newPage({viewport:{width:1920,height:1080},deviceScaleFactor:1})
p.on('pageerror',e=>errors.push(String(e)))
p.on('crash',()=>errors.push('crash'))
const c=await p.context().newCDPSession(p)
const $=s=>p.locator('#'+s),goto=name=>p.goto('http://127.0.0.1:'+port+'/'+name,{waitUntil:'domcontentloaded'})
const rolling=[]
let tick=performance.now()
const timer=setInterval(()=>{
 const now=performance.now()
 if(now-tick>=35)rolling.push([performance.timeOrigin+now,now-tick])
 tick=now
},10)
try{
 const root=await goto('')
 assert.equal(createHash('sha256').update(await root.body()).digest('hex'),expected)
 const {gpu}=await (await b.newBrowserCDPSession()).send('SystemInfo.getInfo')
 assert(gpu.auxAttributes.glRenderer.includes('Apple M4'))
 await $('go').waitFor();await p.waitForTimeout(600)
 const t=Date.now()
 await $('go').click();await $('hp').waitFor();await $('world').waitFor()
 save('entry',{expected,ms:Date.now()-t,chrome:b.version(),renderer:gpu.auxAttributes.glRenderer})
 await p.waitForTimeout(700)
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
 await goto('check.html')
 await $('testAuto').waitFor()
 await p.waitForFunction(()=>sampleTasks?.workerReady)
 for(let n=1;n<=3;n++){
  host()
  await $('testQuality').selectOption('auto')
  const a=await p.evaluate(()=>{eventsOfInterest.length=0;return [performance.timeOrigin,document.hasFocus(),document.visibilityState]})
  assert(a[1]&&a[2]==='visible')
  await captureStart(c)
  await $('testAuto').click()
  await $('saveSample').waitFor({timeout:60000})
  const capture=await captureEnd(c)
  const detail=await p.evaluate(()=>({marks:eventsOfInterest,others:sampleTasks,focus:document.hasFocus(),visible:!document.hidden}))
  const dl=p.waitForEvent('download')
  await $('saveSample').click()
  const filename=dir+'/auto-'+n+'.json'
  await (await dl).saveAs(filename)
  const f=JSON.parse(fs.readFileSync(filename))
  assert.equal(f.base,expected)
  assert(!f.software&&f.complete&&!f.interrupted&&!f.resized)
  assert(detail.focus&&detail.visible)
  const events=detail.marks.filter(z=>z.label)
  const fire=f.inputs.filter(e=>e.kind==='fire')
  assert(events.length===6&&fire.length===6)
  const deltas=events.map((e,i)=>e.t-fire[i].at)
  const sorted=[...deltas].sort((a,b)=>a-b)
  const center=(sorted[2]+sorted[3])/2
  const span=r(sorted.at(-1)-sorted[0])
  const absStart=center+a[0],end=f.gaps.at(-1)[0]
  const tr=reduceTrace(capture,{gaps:f.gaps,markers:[0,5].map(i=>[events[i].label,events[i].t-center])})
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
  console.log(tag,n,f.summary.sceneHz,f.summary.p95,longest,tr.span.gpuSwap.peak,span)
  if(n===3||longest>50)await p.screenshot({path:dir+'/result-'+n+'.jpg',quality:91})
  assert(!series.focus.length&&span<5&&detail.others.workerReady)
 }
 host()
 save('errors',errors);assert.deepEqual(errors,[])
}finally{
 clearInterval(timer)
 await b.close()
}
