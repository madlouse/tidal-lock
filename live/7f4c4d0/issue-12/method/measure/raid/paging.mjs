// A short page-only marker before the run identifies the dedicated renderer.
// During ordinary play the collector runs out of process. No full trace or PID log is stored.
import fs from 'node:fs'
import {spawn} from 'node:child_process'
import {once} from 'node:events'
import assert from 'node:assert/strict'
import {captureStart,captureEnd} from './markers.mjs'
export async function track(b,p,dir,save){
 const api=await b.newBrowserCDPSession()
 const q=await p.context().newCDPSession(p)
 const enumerate=async()=>(await api.send('SystemInfo.getProcessInfo')).processInfo
 const clocks=async()=>p.evaluate(()=>({origin:performance.timeOrigin,time:performance.now(),wall:Date.now(),focus:document.hasFocus(),visible:!document.hidden}))
 await captureStart(q)
 await p.evaluate(()=>performance.mark('qa-counter-origin'))
 const snap=await captureEnd(q)
 const event=snap.events.find(e=>e.cat?.includes('user_timing')&&e.name==='qa-counter-origin')
 assert(event?.pid>1)
 const info=await enumerate()
 const start=[info.find(r=>r.id===event.pid&&r.type==='renderer'),info.find(r=>r.type==='GPU'),info.find(r=>r.type==='browser')]
 assert(start.every(r=>r?.id>1))
 const fd=fs.openSync(dir+'/telemetry.csv','wx')
 const run=spawn('./sample',['250000',...start.map(r=>String(r.id))],{stdio:['ignore',fd,'inherit']})
 fs.closeSync(fd)
 const end=once(run,'exit')
 await p.waitForTimeout(290)
 assert.equal(run.exitCode,null)
 const before=await clocks()
 let close
 return async function finish(){
  if(close)return
  close=true
  try{
   const after=await clocks()
   const stop=await enumerate()
   const roles=start.map((r,i)=>{
    const match=stop.find(s=>s.id===r.id)
    return {slot:i,role:i===0?'page':r.type,exists:!!match,cdp_ms:match?Math.round((match.cpuTime-r.cpuTime)*1000):null}
   })
   save('roles',{before,after,roles})
   assert.equal(before.origin,after.origin)
   assert(roles.every(r=>r.exists))
   assert(before.visible&&after.visible&&before.focus&&after.focus)
  }finally{
   if(run.exitCode===null)run.kill('SIGTERM')
   const [rc]=await end
   assert.equal(rc,0)
   await api.detach();await q.detach()
  }
 }
}
