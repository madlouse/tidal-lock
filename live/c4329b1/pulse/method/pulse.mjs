// Independent confirmation at the compositor. Keep no raw browser trace or process identifiers.
import {p,b,goto,$,shot,wait,dir,log,save,args} from './common-relay.mjs'
import {readFileSync} from 'node:fs'
import {gunzipSync} from 'node:zlib'
import {strict as assert} from 'node:assert'
const c=await p.context().newCDPSession(p)
const levels=['auto','high','low']
const n=Number(args[0]||3)
const selected=new Map([
  ['ExternalBeginFrameSourceMac::OnDisplayLinkCallback','macLink'],
  ['Display::DrawAndSwap','drawSwap'],
  ['SkiaOutputSurfaceImplOnGpu::SwapBuffers','gpuSwap'],
  ['WaitForPresentation','waitForPresentation']
])
const r=x=>Math.round(x*1000)/1000
async function begin(){
 await c.send('Tracing.start',{categories:'devtools.timeline,blink.user_timing,gpu,viz,disabled-by-default-devtools.timeline.frame',transferMode:'ReturnAsStream',streamCompression:'gzip'})
 await p.evaluate(()=>{
  window.auditPulse.count=0
  window.auditPulse.state=[[performance.now(),document.visibilityState,document.hasFocus()]]
 })
}
async function finish(){
 const promise=new Promise(resolve=>c.once('Tracing.tracingComplete',resolve))
 await c.send('Tracing.end')
 const {stream,dataLossOccurred}=await promise
 const list=[]
 for(;;){
  const {data,base64Encoded,eof}=await c.send('IO.read',{handle:stream,size:8388608})
  list.push(Buffer.from(data,base64Encoded?'base64':'utf8'))
  if(eof)break
 }
 await c.send('IO.close',{handle:stream})
 return {compressed:Buffer.concat(list),loss:!!dataLossOccurred}
}
function extract(name,{compressed,loss},state){
 const data=JSON.parse(readFileSync(dir+'/'+name+'.json','utf-8'))
 const inputs=data.inputs.filter(x=>x.kind==='fire')
 const {traceEvents:events}=JSON.parse(gunzipSync(compressed))
 const mark=events.filter(e=>e.name?.startsWith('tl-audit-fire-') && e.cat?.includes('user_timing')).sort((a,b)=>a.ts-b.ts)
 const anchors=mark.map((e,i)=>e.ts/1000-inputs[i].at)
 assert.equal(anchors.length,6)
 const base=anchors.toSorted((a,b)=>a-b)[2], span=r(Math.max(...anchors)-Math.min(...anchors))
 const times={},threads={},phases={},loose=[]
 for(const id of selected.values()){
  times[id]=[]
  threads[id]=new Set()
  phases[id]=new Set()
 }
 for(const e of events){
  const at=(e.ts/1000)-base
  if(at<0 || at>data.activeMs)continue
  const label=selected.get(e.name)
  if(label){
   times[label].push(r(at))
   threads[label].add(e.pid+'-'+e.tid)
   phases[label].add(e.ph)
  }
  if(e.ph==='X' && e.dur>=25000 && (e.pid===mark[0].pid && e.tid===mark[0].tid)){
   loose.push([r(at),r(e.dur/1000),e.tdur==null?null:r(e.tdur/1000),e.name])
  }
 }
 const out={name,loss,bytes:compressed.length,events:events.length,initialState:state.state[0].slice(1),otherStates:state.state.slice(1).map(row=>row.slice(1)),anchorSpread_ms:span,markers:mark.map(e=>r(e.ts/1000-base)),active_ms:data.activeMs,names:Object.fromEntries([...selected].map(([event,id])=>[id,event])),threads:{},phases:{},times,main25:loose}
 for(const id of Object.keys(times)){
  times[id].sort((a,b)=>a-b)
  out.threads[id]=threads[id].size
  out.phases[id]=[...phases[id]]
 }
 save(name+'-clock',out)
 log('pulse',name,data.summary.sceneHz,data.summary.p95,span,loss,state.state.map(e=>e.slice(1)),Object.fromEntries(Object.entries(times).map(([k,t])=>[k,t.length])),out.threads,out.phases,'page25',loose.length)
 assert(!loss && data.complete && !data.resized && !data.interrupted && !data.software && data.thread==='page')
 assert.equal(data.base,'a9078df8caa7b0a3a72f17283235947cf13b79bd53ec8b697374ce26663fcc90')
 assert(span<=5,'alignment spread '+span)
 assert(inputs.every(t=>t.drawn!=null&&t.receipt!=null))
 for(const id of ['macLink','drawSwap','gpuSwap'])assert(times[id].length>60&&out.threads[id]===1,id+' missing or mixed')
}
try{
 await goto();await wait(500);await $('go').click();await $('hp').waitFor();await $('world').waitFor();await wait(700)
 await p.addInitScript(()=>{
   const a=window.auditPulse={count:0,state:[]}
   addEventListener('keydown',e=>{if(!e.isTrusted&&!e.repeat&&e.code==='Space')performance.mark('tl-audit-fire-'+(++a.count))},true)
   for(const name of ['visibilitychange','focus','blur','resize'])addEventListener(name,()=>a.state.push([performance.now(),document.visibilityState,document.hasFocus(),name]))
 })
 await goto('check.html')
 for (const quality of levels)for(let i=0;i<n;i++){
  const name=quality+'-'+(i+1)
  await $('testQuality').selectOption(quality)
  await begin()
  await $('testAuto').click()
  await $('saveSample').waitFor({timeout:60000})
  const trace=await finish()
  const state=await p.evaluate(()=>window.auditPulse)
  const dl=p.waitForEvent('download')
  await $('saveSample').click()
  await (await dl).saveAs(dir+'/'+name+'.json')
  if(i===0)await shot(name)
  extract(name,trace,state)
 }
}catch(e){log('FAIL',String(e),e.stack);await shot('failed').catch(()=>{});process.exitCode=1}
finally{await b.close()}
