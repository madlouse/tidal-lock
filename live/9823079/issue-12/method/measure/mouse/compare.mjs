import {entryObserver}from'./deploy-observer.mjs'
// Regular first shots from production on three fresh profiles. No CDP tracing or forced GC.
import {chromium} from 'playwright'
import {probe} from './probe.mjs'
import {createHash} from 'node:crypto'
import {execFileSync} from 'node:child_process'
import fs from 'node:fs'
import assert from 'node:assert/strict'
const [tag,sha,check]=process.argv.slice(2)
assert(/^live[ABC]$/.test(tag))
const dir='prod/'+tag, root='https://tidal-lock.vercel.app/'
assert(!fs.existsSync(dir))
fs.mkdirSync(dir,{recursive:true})
const save=(key,value)=>fs.writeFileSync(dir+'/'+key+'.json',JSON.stringify(value)+'\n')
const headless=process.env.HEADED!=='1'
const host=[],errors=[],seen=[]
function idle(){
 const lock=/"CGSSessionScreenIsLocked"=(Yes|true)/.test(execFileSync('/usr/sbin/ioreg',['-n','Root','-d1'],{encoding:'utf8',maxBuffer:8e6}))
 const thermal=execFileSync('/usr/bin/pmset',['-g','therm'],{encoding:'utf8'}).trim()
 host.push({at:new Date().toISOString(),lock,headless,thermal})
 save('status',host)
 assert((headless||lock)&&!/Thermal_Level\s*=\s*[1-9]|CPU_Speed_Limit\s*=\s*[0-9][0-9]?\b/.test(thermal))
}
idle()
const b=await chromium.launch({channel:'chrome',headless,args:['--mute-audio','--window-size=1920,1080','--window-position=0,0']})
const p=await b.newPage({viewport:{width:1920,height:1080},deviceScaleFactor:1})
const m=p.mouse,k=p.keyboard,$=id=>p.locator('#'+id),wait=ms=>p.waitForTimeout(ms)
const focus=()=>p.evaluate(()=>document.hasFocus()&&document.visibilityState==='visible')
p.setDefaultTimeout(20000)
p.on('pageerror',e=>errors.push(e.message))
p.on('crash',()=>errors.push('crash'))
p.on('response',r=>{if(r.status()>=400)errors.push(String(r.status())+' '+new URL(r.url()).pathname)})
async function goto(path,expected){
 const doc=await p.goto(root+path,{waitUntil:'domcontentloaded',timeout:90000})
 assert(doc.status()===200);assert.equal(doc.url(),root+path)
 assert.equal(createHash('sha256').update(await doc.body()).digest('hex'),expected)
 seen.push([path||'index.html',expected])
 await $(path?'testAuto':'go').waitFor({timeout:60000})
 assert(await focus())
}
async function one(n){
 idle()
 await $('deployPlan').click()
 for(const v of ['standard','ar','first'])await p.locator('#kitForm input[value="'+v+'"]').check()
 await $('ready').click()
 const t=Date.now()
 await $('go').click()
 await $('hp').waitFor({timeout:n===1?240000:20000})
 await $('world').waitFor()
 const entered=Date.now()-t
 await m.move(880,490)
 await wait(1150)
 await m.click(880,490,{delay:35})
 await wait(720)
 await k.press('v')
 await wait(585)
 const shoulder=await p.evaluate(()=>({name:world.dataset.camera,side:world.framing.side,offhand:world.framing.offhand}))
 await k.press('x')
 await wait(620)
 const row=await p.evaluate(()=>({...readings,diagnostics:window.mouseCheck,final:{focus:document.hasFocus(),visible:!document.hidden,camera:world.dataset.camera,side:world.framing.side,offhand:world.framing.offhand,lock:document.pointerLockElement===world}}))
 row.entry=entered
 row.order=n;row.shoulder=shoulder
 save('shot-'+n,row)
 const first=row.inputs.find(i=>i.key==='mouse0'&&i.action==='mousedown')
 assert(first?.trusted&&first.receipt!=null)
 assert(row.dataset.camera==='first'&&row.dataset.software==='false'&&row.dataset.held==='ar')
 assert.equal(row.hidden,0)
 assert(row.final.focus&&row.final.visible)
 assert(shoulder.name==='shoulder'&&Math.abs(shoulder.side)===1)
 assert(row.final.camera==='shoulder'&&row.final.side===-shoulder.side)
 assert(row.final.side===-1?row.final.offhand>=.99:row.final.offhand<=.01)
 if(n===4)await p.screenshot({path:dir+'/shoulder.jpg',quality:92})
 await k.press('Escape');await $('abandon').click();await $('confirmLeave').click()
 await $('back').click()
 await $('go').waitFor();await wait(200)
 assert.equal(await $('world').count(),0)
 console.log(tag,n,entered,first.queue,first.receipt,Math.max(...row.gaps.map(x=>x[1])))
}
async function warm(){
 await goto('check.html',check)
 for(const quality of ['auto','high','low']){
  idle()
  await $('testQuality').selectOption(quality)
  await $('testAuto').click()
  await $('saveSample').waitFor({timeout:60000})
  assert(await focus())
  const dl=p.waitForEvent('download')
  await $('saveSample').click()
  const f=dir+'/warm-'+quality+'.json'
  await (await dl).saveAs(f)
  const v=JSON.parse(fs.readFileSync(f))
  assert(v.complete&&!v.resized&&!v.interrupted&&!v.resumed&&!v.software&&v.base===sha)
  console.log('warm',tag,quality,v.summary.p95,Math.max(...v.gaps.map(z=>z[1])))
  if(quality==='low')await p.screenshot({path:dir+'/warm-low.jpg',quality:92})
 }
}
try{
 const {gpu}=await (await b.newBrowserCDPSession()).send('SystemInfo.getInfo')
 assert(gpu.auxAttributes.glRenderer.includes('Apple M4'))
 await p.addInitScript({content:'if(location.pathname==="/" && self===top) ('+probe.toString()+')();'})
 await p.addInitScript(()=>{
  if(self!==top)return
  const state=window.mouseCheck={changes:[],locks:[],long:[]}
  for(const name of ['blur','visibilitychange','resize'])addEventListener(name,()=>state.changes.push([performance.now(),name]))
  for(const name of ['pointerlockchange','pointerlockerror'])document.addEventListener(name,()=>state.locks.push([performance.now(),name,!!document.pointerLockElement]))
  if(PerformanceObserver.supportedEntryTypes.includes('long-animation-frame')){
   new PerformanceObserver(records=>{for(const rec of records.getEntries())state.long.push([rec.startTime,rec.duration,rec.blockingDuration])}).observe({type:'long-animation-frame',buffered:true})
  }
 })
 await p.addInitScript(entryObserver)
 await goto('',sha)
 for(let n=1;n<=4;n++)await one(n)
 const timings=await p.evaluate(()=>window.qaEntry)
 save('timings',timings)
 assert(timings.length===4&&timings.every(t=>t.trusted&&t.first>0&&t.shown>0&&t.second>=t.first&&t.focus&&t.visible&&t.completeFocus))
 if(tag.endsWith('C'))await warm()
 idle()
 save('final',{tag,renderer:gpu.auxAttributes.glRenderer,headless,browser:b.version(),seen,errors,diagnostics:await p.evaluate(()=>mouseCheck)})
 assert.deepEqual(errors,[])
} catch(e){
 save('failure',{reason:e.message,errors})
 await p.screenshot({path:dir+'/failed.jpg',quality:88}).catch(()=>{})
 throw e
} finally {await b.close()}
