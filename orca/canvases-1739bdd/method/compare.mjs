// Standalone local-profile cleanup check. No injected listeners, scene sampler or tracing.
import { chromium } from 'playwright'
import {paths} from './graph.mjs'
import {classify}from './kinds.mjs'
import fs from 'node:fs'
import assert from 'node:assert/strict'
import {execFileSync} from 'node:child_process'
import {createHash} from 'node:crypto'
const [tag='exits',count='72',mode='plan']=process.argv.slice(2)
const n=Number(count)
assert(n>=4&&n%4===0&&['plan','plain','walk'].includes(mode))
assert(/^[a-z]+$/i.test(tag))
const [port,expected,inspect='nodes']=process.argv.slice(5)
assert(['4291','4292','4293','4294'].includes(port))
assert(['heap','nodes','counters'].includes(inspect))
const url='http://127.0.0.1:'+port+'/'
const dst='local/'+tag
assert(!fs.existsSync(dst))
fs.mkdirSync(dst,{recursive:true})
const save=(s,d)=>fs.writeFileSync(dst+'/'+s+'.json',JSON.stringify(d,null,2))
const samples=[],runs=[],anchors=[],faults=[]
const stamp=()=>new Date().toISOString()
function host(){
 const lock=/"CGSSessionScreenIsLocked"=(Yes|true)/.test(execFileSync('/usr/sbin/ioreg',['-n','Root','-d1'],{encoding:'utf8',maxBuffer:8e6}))
 const thermal=execFileSync('/usr/bin/pmset',['-g','therm'],{encoding:'utf8'}).trim()
 anchors.push({time:stamp(),lock,thermal})
 save('status',anchors)
 assert(lock && !/Thermal_Level\s*=\s*[1-9]|CPU_Speed_Limit\s*=\s*[0-9][0-9]?\b/.test(thermal))
}
host()
const b=await chromium.launch({channel:'chrome',headless:false,args:['--mute-audio','--window-size=1920,1080','--window-position=0,0']})
const p=await b.newPage({viewport:{width:1920,height:1080},deviceScaleFactor:1})
const c=await p.context().newCDPSession(p)
const $=id=>p.locator('#'+id)
const wait=ms=>p.waitForTimeout(ms)
const click=id=>$(id).click()
const snapshot=async(i,step)=>{
 const a=await c.send('Memory.getDOMCounters')
 const h=await c.send('Runtime.getHeapUsage')
 const record=await p.evaluate(()=>({world:document.querySelectorAll('#world').length,host:document.querySelectorAll('canvas').length,field:document.getElementById('field').childElementCount,connected:document.querySelectorAll('*').length,lobby:!document.getElementById('home').hidden,visibility:document.visibilityState,focus:document.hasFocus()}))
 const x={i,step,time:stamp(),...a,...h,...record}
 samples.push(x)
 save('counts',samples)
 assert(!record.world&&!record.field&&record.lobby&&record.visibility==='visible'&&record.focus)
 if(step!=='initial')console.log(i,step,x.nodes,x.jsEventListeners,x.connected,x.documents,(x.usedSize/1048576).toFixed(3),(x.backingStorageSize/1048576).toFixed(3))
}
const audit=async i=>{
 await snapshot(i,'initial')
 if(i!==0&&i!==4&&i%12!==0&&i!==n)return
 await c.send('HeapProfiler.collectGarbage')
 await wait(190)
 await snapshot(i,'gc190')
 await wait(3650)
 await snapshot(i,'idle')
 await c.send('HeapProfiler.collectGarbage')
 await wait(190)
 await snapshot(i,'gc2')
 host()
}
p.on('pageerror',e=>faults.push(e.message))
p.on('response',r=>{if(r.status()>=400)faults.push([r.status(),new URL(r.url()).pathname])})
p.on('crash',()=>faults.push('crash'))
p.setDefaultTimeout(20000)
try{
 const bc=await b.newBrowserCDPSession()
 const {gpu}=await bc.send('SystemInfo.getInfo')
 const t=stamp()
 const response=await p.goto(url,{waitUntil:'domcontentloaded'})
 const sha=createHash('sha256').update(await response.body()).digest('hex')
 const build={time:t,sha,url,inspect,version:b.version(),renderer:gpu.auxAttributes.glRenderer,webgl:gpu.featureStatus.webgl,mode,n}
 save('version',build)
 assert.equal(response.status(),200)
 assert.equal(sha,expected)
 assert(build.renderer.includes('Apple M4'))
 await $('go').waitFor()
 await wait(500)
 await audit(0)
 for(let i=1;i<=n;i++){
  if(i%4===1)host()
  const view=['third','first','first','third'][(i-1)%4]
  if(mode!=='plain'){
   await click('deployPlan')
   for(const v of ['lockdown','ar',view])await p.locator('#kitForm input[value="'+v+'"]').check()
   await click('ready')
  }
  const t1=Date.now()
  await click('go')
  await $('ammo').waitFor()
  await $('modal').waitFor({state:'hidden'})
  await wait(310)
  const observed=await p.evaluate(()=>{const v=document.getElementById('world');return {ready:!!v.framing,view:v.dataset.camera,hardware:v.dataset.software==='false',buffer:[v.width,v.height],visible:!document.hidden,focus:document.hasFocus()}})
  assert(observed.ready&&observed.hardware&&observed.focus&&observed.visible)
  if(mode!=='plain')assert.equal(observed.view,view==='third'?'shoulder':'first')
  const entry=Date.now()-t1
  if(mode==='walk'){
   await p.keyboard.down('w')
   await p.keyboard.down('Shift')
   await $('back').waitFor({timeout:32000})
   await p.keyboard.up('Shift')
   await p.keyboard.up('w')
  }else{
   await p.keyboard.press('Escape')
   await click('abandon')
   await click('confirmLeave')
   await $('back').waitFor()
   assert.equal((await $('modalTitle').innerText()).trim(),'放弃行动')
  }
  if(i===1||i===n)await p.screenshot({path:dst+'/exit-'+i+'.jpg',quality:90})
  await click('back')
  await $('go').waitFor()
  await wait(150)
  runs.push({i,start:new Date(t1).toISOString(),entry_incl_wait:entry,...observed})
  save('rounds',runs)
  await audit(i)
 }
 await p.screenshot({path:dst+'/lobby.jpg',quality:90})
 if(inspect==='heap')await paths(c,save)
 if(inspect!=='counters')await classify(c,save)
 assert.deepEqual(faults,[])
 assert.equal(runs.length,n)
 save('result',{rounds:n,mode,begin:t,end:stamp(),faults})
 console.log('OK',mode,n,samples.length)
}catch(e){
 console.error('failed',e.message,e.stack)
 save('failure',{time:stamp(),faults,error:String(e).slice(0,140)})
 process.exitCode=1
}finally{await b.close()}
