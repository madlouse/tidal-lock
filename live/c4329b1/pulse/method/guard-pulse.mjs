// Independent confirmation at the compositor. Keep no raw browser trace or process identifiers.
import {p,b,goto,$,wait,log,save,k,args} from './common-relay.mjs'
import {probe} from './probe.mjs'
import {gunzipSync} from 'node:zlib'
import {strict as assert} from 'node:assert'
const c=await p.context().newCDPSession(p)
const levels=['auto','high','low']
const variants=args.length?args:levels
const selected=new Map([
  ['ExternalBeginFrameSourceMac::OnDisplayLinkCallback','macLink'],
  ['Display::DrawAndSwap','drawSwap'],
  ['SkiaOutputSurfaceImplOnGpu::SwapBuffers','gpuSwap'],
  ['WaitForPresentation','waitForPresentation']
])
const r=x=>Math.round(x*1000)/1000
async function begin(){
 await c.send('Tracing.start',{categories:'devtools.timeline,blink.user_timing,gpu,viz,disabled-by-default-devtools.timeline.frame',transferMode:'ReturnAsStream',streamCompression:'gzip'})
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
function merge(run,snap,trace){
 const events=JSON.parse(gunzipSync(trace.compressed)).traceEvents
 const anchors=[]
 for(const [id,at] of snap.marks){
  const marks=events.filter(e=>e.name===id&&e.cat?.includes('user_timing'))
  assert.equal(marks.length,1,id)
  anchors.push(marks[0].ts/1000-at)
 }
 const epoch=anchors.toSorted((a,b)=>a-b)[Math.floor(anchors.length/2)]
 const spread=r(Math.max(...anchors)-Math.min(...anchors))
 const output={run,loss:trace.loss,anchorSpread_ms:spread,events:events.length,traceBytes:trace.compressed.length,...snap,times:{},threads:{}}
 const end=snap.scene.at(-1)[0]
 for(const [name,id] of selected){
  const data=events.filter(e=>e.name===name && e.ts/1000>=epoch && e.ts/1000<=epoch+end)
  output.threads[id]=new Set(data.map(e=>e.pid+'-'+e.tid)).size
  output.times[id]=data.map(e=>r(e.ts/1000-epoch)).sort((a,b)=>a-b)
 }
 save(run,output)
 assert(!trace.loss && spread<=5,'trace loss or uncertain alignment')
 for(const key of ['macLink','gpuSwap','drawSwap'])assert(output.threads[key]===1 && output.times[key].length>60)
 assert.equal(snap.hidden,0)
 const gpu=output.times.gpuSwap
 log('raid',run,'state',snap.state,'marks',snap.marks,'combined',snap.dual,'scene',r(snap.scene.length*1000/end),'gpu',r((gpu.length-1)*1000/(gpu.at(-1)-gpu[0])),'spread',spread)
}
async function run(q,view,cover){
 const id=[q,view,cover?'cover':'rush'].join('-')
 await goto()
 await $('settings').click();await $(q).check();await $('done').click()
 await $('deployPlan').click()
 for(const key of ['ar','standard',view])await p.locator('#kitForm input[value="'+key+'"]').check()
 await $('patrol').uncheck()
 await $('ready').click()
 await begin()
 await $('go').click()
 await p.waitForFunction(()=>window.readings&&document.getElementById('world')?.framing,undefined,{timeout:30000})
 await p.evaluate(()=>{
  const a=window.measured={state:[],marks:[],dual:0,cue:null,endCall:null,sent:null,turn:null}
  const mark=label=>{
   const id='tl-relay-'+label
   const t=performance.mark(id).startTime-readings.start
   a.marks.push([id,t])
   return t
  }
  const state=()=>a.state.push([performance.now()-readings.start,document.visibilityState,document.hasFocus()])
  state()
  for(const name of ['visibilitychange','blur','focus','resize'])addEventListener(name,state)
  mark('begin')
  addEventListener('keydown',ev=>{if(!ev.repeat&&ev.code==='KeyD'&&a.turn==null)a.turn=mark('cover')},{capture:true,passive:true})
  const e=name=>document.getElementById(name)
  const tick=()=>{
   const alarm=e('contact')
   if(!alarm||e('modal')?.open||a.stop)return
   const line=alarm.hidden?'':e('liveContact').textContent+e('relayContact').textContent
   const call=alarm.classList.contains('relay')&&line.includes('通信兵呼援')
   if(call&&a.cue==null)a.cue=mark('warning')
   if(!call&&a.cue!=null&&a.endCall==null)a.endCall=mark('off')
   if(line.includes('增援已出发')&&a.sent==null)a.sent=mark('dispatched')
   if(call&&alarm.classList.contains('sniper'))a.dual++
   requestAnimationFrame(tick)
  }
  a.finish=()=>{mark('end');a.stop=true}
  tick()
 })
 await k.down('e');await wait(1133);await k.up('e')
 assert.equal(await $('bagCount').innerText(),'1')
 await k.down('Shift');await k.down('w')
 if(cover){
  await p.waitForFunction(()=>measured.cue!=null&&performance.now()-readings.start-measured.cue>=300||performance.now()-readings.start>=8000)
  if(await p.evaluate(()=>measured.cue!=null))await k.down('d')
 }
 await p.waitForFunction(()=>measured.cue!=null&&performance.now()-readings.start-measured.cue>=2140||performance.now()-readings.start>=9800||document.getElementById('back')!=null)
 const snap=await p.evaluate(()=>{
  const a=measured
  a.finish()
  const {gaps,buffer,hidden,sizes}=readings
  const w=document.getElementById('world')
  return {state:a.state,marks:a.marks,dual:a.dual,cue:a.cue,endCall:a.endCall,sent:a.sent,turn:a.turn,hidden,scene:gaps,buffer,sizes,requested:w?.dataset.requested,view:w?.dataset.camera,remaining:document.getElementById('hp')?.textContent,interrupted:document.getElementById('modal')?.open}
 })
 const trace=await finish()
 for(const key of ['d','w','Shift'])await k.up(key)
 merge(id,snap,trace)
}
try{
 await p.addInitScript(probe)
 for(const q of variants)for(const view of ['first','third'])for(const cover of [false,true])await run(q,view,cover)
 assert.equal((await p.pageErrors()).length,0)
}finally{await b.close()}
