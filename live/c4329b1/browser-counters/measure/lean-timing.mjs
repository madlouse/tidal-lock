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
 await c.send('Tracing.start',{categories:'blink.user_timing',transferMode:'ReturnAsStream',streamCompression:'gzip'})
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
 return {loss:capture.loss,bytes:capture.length,events:events.length,skew,span:{},clockNames:{},clockTimes:{},record:[],mode:'marks-only'}
}
