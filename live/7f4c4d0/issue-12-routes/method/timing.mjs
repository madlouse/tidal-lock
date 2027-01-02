// Per-encounter trace in the dedicated QA Chrome profile only. Do not write the full trace to disk.
// Use page-time marks at the first ready frame and settlement to calibrate tracing timestamps.
import {gunzipSync} from 'node:zlib'
import assert from 'node:assert/strict'
const r=x=>Math.round(x*1000)/1000
export function passiveTimers(){
 if (self!==top) return
 const track=window.sampleTasks={rt:[],worker:[],raf:[],loaf:[],tasks:[],focus:[]}
 function timer(){
  let previous=performance.now()
  setInterval(()=>{
   let now=performance.now()
   if(now-previous>=35)postMessage([performance.timeOrigin+now,now-previous])
   previous=now
  },10)
  postMessage(['active'])
 }
 const worker=new Worker(URL.createObjectURL(new Blob(['('+timer.toString()+')()'],{type:'application/javascript'})))
 worker.onmessage=({data})=>{
  if(data[0]==='active')track.workerReady=true
  else track.worker.push([data[0]-performance.timeOrigin,data[1]])
 }
 const note=k=>track.focus.push([performance.now(),document.visibilityState,document.hasFocus(),k])
 note('init')
 for(const k of ['focus','blur','pagehide','visibilitychange','resize'])addEventListener(k,()=>note(k))
 let wall=performance.now(),frame0=wall
 setInterval(()=>{
  const t=performance.now()
  if(t-wall>=35)track.rt.push([t,t-wall])
  wall=t
 },10)
 function loop(){
  const t=performance.now()
  if(t-frame0>=25)track.raf.push([t,t-frame0])
  frame0=t
  requestAnimationFrame(loop)
 }
 requestAnimationFrame(loop)
 for(const name of ['longtask','long-animation-frame']){
  if(!PerformanceObserver.supportedEntryTypes.includes(name))continue
  new PerformanceObserver(list=>{
   for(const e of list.getEntries()){
    const bucket=name==='longtask'?'tasks':'loaf'
    track[bucket].push([e.startTime+e.duration,e.duration,e.blockingDuration,e.scripts?.map(a=>[a.startTime-e.startTime,a.duration,a.forcedStyleAndLayoutDuration,a.invokerType])])
   }
  }).observe({type:name})
 }
}
export async function captureStart(c){
 await c.send('Tracing.start',{categories:'devtools.timeline,blink.user_timing,toplevel,v8,gpu,viz',transferMode:'ReturnAsStream',streamCompression:'gzip'})
}
export async function captureEnd(c){
 const done=new Promise(resolve=>c.once('Tracing.tracingComplete',resolve))
 await c.send('Tracing.end')
 const {stream,dataLossOccurred}=await done
 const bits=[]
 for(;;){
  const {data,eof,base64Encoded}=await c.send('IO.read',{handle:stream,size:8388608})
  bits.push(Buffer.from(data,base64Encoded?'base64':'utf8'))
  if(eof)break
 }
 await c.send('IO.close',{handle:stream})
 assert(!dataLossOccurred,'trace loss reported')
 const bytes=Buffer.concat(bits)
 const events=JSON.parse(gunzipSync(bytes)).traceEvents
 return {length:bytes.length,events,loss:!!dataLossOccurred}
}
export function reduceTrace(capture,run){
 const events=capture.events
 const [a,b]=run.markers.map(([id,stamp])=>{
  const ticks=events.filter(x=>x.name===id && x.cat?.includes('user_timing'))
  assert.equal(ticks.length,1,'missing or duplicate mark')
  return {id,tick:ticks[0],epoch:ticks[0].ts/1000-stamp}
 })
 const skew=r(Math.abs(a.epoch-b.epoch))
 assert(skew<4,'trace skew')
 const avg=(a.epoch+b.epoch)/2
 const end=run.gaps.at(-1)[0]
 const windows=run.gaps.filter(([t,d])=>d>=25).map(([t,d])=>[r(t-d-10),t+10])
 const perThread=new Map(events.filter(e=>e.name==='thread_name').map(e=>[e.pid+'/'+e.tid,e.args.name]))
 const ticks=new Map([
  ['ExternalBeginFrameSourceMac::OnDisplayLinkCallback','macLink'],
  ['Display::DrawAndSwap','drawSwap'],
  ['SkiaOutputSurfaceImplOnGpu::SwapBuffers','gpuSwap']
 ])
 const channels={},threads={},span={}
 for(const ch of ticks.values()){
  channels[ch]=[]
  threads[ch]=new Set()
 }
 const selected=[],taskStats={},threadRoles=new Map()
 const clockRange=(time,duration,role,task,cpu)=>{
   if(task!=='ThreadControllerImpl::RunTask'||time<0||time+duration>end)return
   const a=(taskStats[role]??={tasks:0,cpu:0,wall:0,peak:0,cpuCount:0})
   a.tasks++
   if(cpu!=null){a.cpuCount++;a.cpu+=cpu}
   a.wall+=duration
   a.peak=Math.max(a.peak,duration)
 }
 for(const e of events){
  const at=e.ts/1000-avg
  const dur=e.dur/1000
  const key=e.pid+'/'+e.tid
  const ch=ticks.get(e.name)
  if(ch && at>=0 && at<=end){
   channels[ch].push(r(at))
   threads[ch].add(key)
  }
  if(e.ph!=='X'||!dur||at>end||at+dur<0)continue
  const page=e.pid===a.tick.pid&&e.tid===a.tick.tid
  const name=page?'page':perThread.get(key)
  if(!name||(!page&&!/Gpu|Compositor|Viz|CrBrowserMain/i.test(name)))continue
  if(!threadRoles.has(key))threadRoles.set(key,threadRoles.size)
  clockRange(at,dur,name,e.name,e.tdur==null?null:e.tdur/1000)
  const close=windows.some(([start,stop])=>at<=stop&&at+dur>=start)
  const floor=close?(page?.25:1):(page?8:16)
  if(dur<floor)continue
  selected.push([r(at),r(dur),e.tdur==null?null:r(e.tdur/1000),name,e.name,threadRoles.get(key)])
 }
 for(const [ch,ts]of Object.entries(channels)){
  const clock=ts.sort((x,y)=>x-y)
  // A headless target may have no native macOS display-link events.
  // Keep every channel and flag a missing source. Never substitute a different clock.
  if(!clock.length){span[ch]={available:false,count:0};continue}
  assert(clock.length>100&&threads[ch].size===1,ch+' short or mixed')
  const gaps=clock.slice(1).map((t,i)=>[t,r(t-clock[i])])
  const ds=gaps.map(i=>i[1]).sort((x,y)=>x-y)
  assert(ds[0]>0,'non-monotone clock')
  span[ch]={threads:threads[ch].size,count:ds.length,first:clock[0],last:clock.at(-1),p95:ds[Math.ceil(.95*ds.length)-1],peak:ds.at(-1),slow:gaps.filter(([at,d])=>d>25)}
 }
 selected.sort((x,y)=>x[0]-y[0])
 return {loss:capture.loss,bytes:capture.length,events:events.length,skew,span,clockNames:Object.fromEntries(ticks),clockTimes:channels,schema:['start_ms','wall_ms','cpu_ms','role','name','threadSlot'],taskStats,record:selected}
}
