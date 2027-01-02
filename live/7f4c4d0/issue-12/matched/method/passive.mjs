import fs from 'node:fs'
import {spawn} from 'node:child_process'
import {once} from 'node:events'
import assert from 'node:assert/strict'
const r=x=>Math.round(x*1e3)/1e3
const roles=async api=>(await api.send('SystemInfo.getProcessInfo')).processInfo.filter(a=>/^(browser|gpu|renderer)$/i.test(a.type))
export async function monitor(api,p,dir,n){
 const pre=await roles(api)
 assert(pre.length>2&&pre.length<=15&&pre.every(r=>r.id>1))
 const preTime=await p.evaluate(()=>({stamp:Date.now(),epoch:performance.timeOrigin+performance.now(),focus:document.hasFocus()}))
 const fd=fs.openSync(dir+'/counts-'+n+'.csv','wx')
 const runner=spawn('./sample',['6000',...pre.map(r=>String(r.id))],{stdio:['ignore',fd,'inherit']})
 fs.closeSync(fd)
 const ended=once(runner,'exit')
 await p.waitForTimeout(240)
 assert(runner.exitCode==null)
 return {
  async abort(){
   if(runner.exitCode==null)runner.kill('SIGTERM')
   await ended
  },
  async end(){
   const postTime=await p.evaluate(()=>({stamp:Date.now(),epoch:performance.timeOrigin+performance.now(),focus:document.hasFocus()}))
   runner.kill('SIGTERM')
   const [rc]=await ended
   assert.equal(rc,0)
   const post=await roles(api)
   return {preTime,postTime,lookup:(trace,a)=>{
    const pid=trace.events.find(e=>e.cat?.includes('user_timing')&&e.name===a)?.pid
    const roles=pre.map((q,j)=>{
      const other=post.find(s=>s.id===q.id)
      return {slot:j,role:q.id===pid?'page':q.type,exists:!!other,cdpMs:other?r((other.cpuTime-q.cpuTime)*1000):null}
    })
    for(const role of ['browser','GPU','page'])assert.equal(roles.filter(q=>q.role===role&&q.exists).length,1,'process label '+role)
    return roles
   }}
  }
 }
}
export async function empty(p){
 // Browser-local control at the same presentation size, no game initialization or data.
 await p.route('http://127.0.0.1:4291/__comparison.html',r=>r.fulfill({status:200,contentType:'text/html',body:'<!doctype html><meta charset="utf-8"><title>同机对照 · 1600×900</title><link rel="icon" href="data:,"><body style="margin:0"><canvas width=1600 height=900 style="width:100vw;height:100vh;display:block" id=target></canvas>'}))
 await p.goto('http://127.0.0.1:4291/__comparison.html')
 await p.evaluate(()=>{
  const gl=document.getElementById('target').getContext('webgl2',{antialias:false})
  if(!gl)throw Error('no hardware context')
  window.canvasInfo={renderer:gl.getParameter(gl.getExtension('WEBGL_debug_renderer_info').UNMASKED_RENDERER_WEBGL),size:[gl.drawingBufferWidth,gl.drawingBufferHeight],view:[innerWidth,innerHeight]}
  window.drawControl=n=>new Promise((resolve,reject)=>{
   let initial=null,prior=0
   const gaps=[],markers=[]
   const mark=label=>{
     const e=performance.mark('tl-plain-'+n+'-'+label)
     markers.push([e.name,e.startTime])
   }
   function draw(){
     if(gl.isContextLost())return reject(Error('lost'))
     if(initial===null){mark('a');initial=prior=markers[0][1]}
     const t=performance.now(),elapsed=t-initial
     if(gaps.length||elapsed>1)gaps.push([Math.round(elapsed*100)/100,Math.round((t-prior)*100)/100])
     prior=t
     gl.disable(gl.SCISSOR_TEST)
     gl.clearColor(.045,.13,.17,1)
     gl.clear(gl.COLOR_BUFFER_BIT)
     gl.enable(gl.SCISSOR_TEST)
     gl.scissor(Math.round(1480*(.5+.48*Math.sin(elapsed*.004))),380,120,140)
     gl.clearColor(.92,.57,.29,1)
     gl.clear(gl.COLOR_BUFFER_BIT)
     if(elapsed<18310)requestAnimationFrame(draw)
     else {
       mark('b')
       resolve({center:initial,markers,buffer:canvasInfo.size,activeMs:elapsed,gaps,inputs:[],complete:true,kind:'control'})
     }
   }
   requestAnimationFrame(draw)
  })
 })
 const info=await p.evaluate(()=>canvasInfo)
 assert(info.renderer.includes('Apple M4'))
 assert.deepEqual(info.size,[1600,900])
 return info
}
