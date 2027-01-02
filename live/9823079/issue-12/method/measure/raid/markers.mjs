import {gunzipSync} from 'node:zlib'
import assert from 'node:assert/strict'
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
