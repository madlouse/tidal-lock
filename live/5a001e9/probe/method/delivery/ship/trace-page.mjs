// Only the test browser. Keep timestamped durations and process roles, never URLs, page text or raw trace arguments.
import {readFileSync,writeFileSync} from 'node:fs'
export async function startTrace(cdp,page){
 await cdp.send('Tracing.start',{categories:'devtools.timeline,blink.user_timing,v8,toplevel,cc,gpu',transferMode:'ReturnAsStream',streamCompression:'gzip'})
 await page.evaluate(()=>performance.mark('tl31-start'))
}
export async function stopTrace(cdp,page,source){
 const offset=await page.evaluate(()=>{
  const mark=performance.mark('tl31-finish')
  return mark.startTime-readings.start
 })
 const done=new Promise(resolve=>cdp.once('Tracing.tracingComplete',resolve))
 await cdp.send('Tracing.end')
 const {stream,dataLossOccurred}=await done
 const chunks=[]
 let ended=false
 while(!ended){
  const {data,base64Encoded,eof}=await cdp.send('IO.read',{handle:stream,size:8388608})
  chunks.push(Buffer.from(data,base64Encoded?'base64':'utf8'))
  ended=eof
 }
 await cdp.send('IO.close',{handle:stream})
 const {gunzipSync}=await import('node:zlib')
 const bytes=Buffer.concat(chunks)
 const {traceEvents:events}=JSON.parse(gunzipSync(bytes))
 const mark=events.find(e=>e.name==='tl31-finish'&&e.cat?.includes('user_timing'))
 if(!mark)throw Error('no trace clock reference')
 const base=mark.ts-offset*1000
 const labels=new Map(events.filter(e=>e.name==='thread_name').map(e=>[e.pid+'/'+e.tid,e.args.name]))
 const data=JSON.parse(readFileSync(source+'.json','utf8')),end=data.gaps.at(-1)[0]
 const gapWindows=data.gaps.filter(([at,v])=>v>=35).map(([at,v])=>[at-v-20,at+20])
 const out={schema:['at_ms','duration_ms','thread_cpu_ms','thread','event'],loss:!!dataLossOccurred,bytes:bytes.length,events:events.length,anchor_ms:offset,lastScene_ms:end,record:[]}
 const r=v=>Math.round(v*100)/100
 for(const e of events){
  if(e.ph!=='X'||!e.dur)continue
  const t=(e.ts-base)/1000,dt=e.dur/1000
  if(t+dt<-1500 || t>offset)continue
  const thread=e.pid===mark.pid&&e.tid===mark.tid?'page':labels.get(e.pid+'/'+e.tid)
  if(!thread || (thread!=='page' && !/Gpu|Compositor|Viz|CrBrowserMain/i.test(thread)))continue
  let near=gapWindows.some(([l,u])=>t<=u&&t+dt>=l)
  if(dt<(near?(thread==='page'?.4:2):(thread==='page'?10:25)))continue
  out.record.push([r(t),r(dt),e.tdur!=null?r(e.tdur/1000):null,thread,e.name])
 }
 out.record.sort((a,b)=>a[0]-b[0])
 writeFileSync(source+'-timing.txt',JSON.stringify(out,null,0))
 return {loss:out.loss,count:out.record.length,bytes:bytes.length}
}
