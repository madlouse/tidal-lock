import {b,p,fixed,save,log,args,goto,$,wait} from './common-relay.mjs'
import assert from 'node:assert/strict'
try{
 await p.addInitScript(()=>{
   if(!location.pathname.endsWith('/check.html')||self!==top)return
   const capture=window.qaCamera={sessions:[],loaf:[],visibility:[]}
   let world,prev,run
   const now=()=>Math.round(performance.now()*10)/10
   const q=n=>typeof n==='number'?+n.toFixed(5):null
   if(PerformanceObserver.supportedEntryTypes.includes('long-animation-frame')){
    new PerformanceObserver(list=>{for(let v of list.getEntries())capture.loaf.push([v.startTime,v.duration,v.blockingDuration,v.scripts.map(x=>[x.invoker,x.duration,x.sourceFunctionName,x.sourceCharPosition])])}).observe({type:'long-animation-frame'})
   }
   addEventListener('blur',()=>capture.visibility.push([now(),'blur']))
   addEventListener('visibilitychange',()=>capture.visibility.push([now(),document.visibilityState]))
   function checkWorld(){
    let w=document.getElementById('world')
    if(w&&w!==world){
     world=w;prev=null
     run={requested:w.dataset.requested,events:[],frames:[]}
     capture.sessions.push(run)
    }
    return w
   }
   function frame(){
    requestAnimationFrame(frame)
    const w=checkWorld()
    if(!w||!w.framing||w.framing===prev)return
    const t=now(),f=prev=w.framing
    if(!run.requested)run.requested=w.dataset.requested
    run.frames.push([t,w.dataset.camera,f.side,q(f.offhand),q(f.fov),q(f.throughGlass),q(f.eyeGuard?.fade),q(f.clip[12]),w.dataset.held,w.dataset.shot,w.dataset.weapon,document.getElementById('cameraLabel')?.textContent])
   }
   function record(e){
    const k=e.type==='keydown'?e.code:e.button===2?'ADS':null
    if(!['KeyV','KeyX','Digit2','Digit3','Space','ADS'].includes(k))return
    if(checkWorld())run.events.push([now(),k,world.dataset.held])
   }
   addEventListener('keydown',record,true)
   addEventListener('mousedown',record,true)
   requestAnimationFrame(frame)
 })
 if(args[0]==='lobby'){
  args.shift()
  await goto();await wait(600)
  const t=Date.now()
  await $('go').click();await $('hp').waitFor({timeout:240000});await $('world').waitFor()
  const ms=Date.now()-t;log('first',ms);await wait(700);save('entry',{ms,dataset:await p.evaluate(()=>({...document.getElementById('world').dataset,focus:document.hasFocus(),visible:!document.hidden}))})
 }
 const qualities=args.length?args:['auto','high','low']
 await fixed(qualities)
 const outputs=await p.evaluate(()=>window.qaCamera)
 save('phases',outputs)
 log('visibility changes',outputs.visibility,'long animation frames',outputs.loaf.length)
 const runs=outputs.sessions.filter(s=>s.events.length)
 log('run sizes',runs.map(s=>[s.requested,s.events.length,s.frames.length]))
 assert.equal(runs.length,qualities.length)
 for(const x of runs)assert.equal(x.events.map(e=>e[1]).join(' '),'Space ADS Space Digit2 Space KeyV KeyX Space Digit3 ADS Space KeyV ADS Space')
}finally{await b.close()}
