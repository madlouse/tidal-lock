import {p,b,m,k,goto,wait,shot,save,log,$,args,dir} from './common.mjs'
import './observer.mjs'
const kept=[],checks=[]
import {probe} from './probe.mjs'
import {execFileSync} from 'node:child_process'
const right={button:'right'},hold=async(key,ms)=>{await k.down(key);await wait(ms);await k.up(key)}
const aim=()=>m.down(right),release=()=>m.up(right),key=s=>k.press(s)
const result=async()=>await $('back').isVisible()
async function launch(mode='standard',view='first',weapon='ar',trial=false){
  await $('deployPlan').click()
  for(const id of [mode,weapon,view])await p.locator('#kitForm input[value="'+id+'"]').check()
  if(!trial)await $('ready').click()
  await m.move(900,490)
  const start=Date.now()
  await $(trial?'tryGun':'go').click()
  await $('ammo').waitFor({timeout:55000})
  await p.waitForFunction(()=>window.readings&&world.framing&&readings.start>performance.now()-2000)
  await m.move(900,490)
  return Date.now()-start
}
async function lane(shoot,number){
  const handles=[]
  await hold('e',1130)
  if(shoot){
    for(const n of [1,2]){
      if(n===2){await aim();await m.move(865,490,{steps:4});await wait(270)}
      await k.down('Space')
      try{await p.waitForFunction(n=>document.querySelector('#message').textContent.includes('× '+n)||document.querySelector('#message').textContent.includes('×'+n),n,{timeout:1400})}catch{}
      await k.up('Space')
      if(n===2){await m.move(900,490,{steps:4});await release()}
    }
  }
  await k.down('Shift');await k.down('w')
  let dist=async d=>p.waitForFunction(d=>{let v=document.getElementById('distance');return !v||Number(v.textContent.match(/(\d+) m/)?.[1])<=d||document.getElementById('back')},d,{timeout:15000})
  handles.push(await dist(13))
  await k.up('Shift')
  handles.push(await dist(2))
  await k.up('w')
  const usedQ=!await result()
  if(usedQ)await key('q')
  const elements=handles.filter(h=>h.asElement())
  for(const v of handles)if(!v.asElement())await v.dispose()
  kept.push({number,usedQ,elements})
}
import {readFileSync,existsSync} from 'node:fs'
import assert from 'node:assert/strict'
const expected=process.env.INDEX_SHA
const anchors=[]
const t0=Date.now()
const locked=()=>/"CGSSessionScreenIsLocked"=(Yes|true)/.test(execFileSync('/usr/sbin/ioreg',['-n','Root','-d1'],{encoding:'utf8',maxBuffer:8000000}))
const hardware=()=>{
 const therm=execFileSync('/usr/bin/pmset',['-g','therm'],{encoding:'utf8'})
 const lock=locked()
 anchors.push({when:new Date().toISOString(),lock,therm:therm.trim()})
 save('status',anchors)
 return lock && !/Thermal_Level\s*=\s*[1-9]|CPU_Speed_Limit\s*=\s*[0-9][0-9]?\b/.test(therm)
}
async function one(number,mode,style,view,swap,prior,goal){
 const id='round-'+String(number).padStart(3,'0')
 const entry=await launch(mode,view)
 const init=await p.evaluate(()=>{
   const canvas=document.getElementById('world')
   const gl=canvas.getContext('webgl2')
   if(!gl||gl.isContextLost())throw Error('no live WebGL2')
   const ctx=window.roundAudit={canvas,gl,lost:0}
   canvas.addEventListener('webglcontextlost',()=>ctx.lost++)
   return {view:canvas.dataset.camera,focus:document.hasFocus(),visible:!document.hidden,side:canvas.framing?.side}
 })
 if(swap)await k.press('x')
 await lane(style==='clear',number)
 await $('back').waitFor({timeout:47000})
 const data=await p.evaluate(()=>({...readings,report:document.getElementById('modal').innerText,heap:performance.memory?.usedJSHeapSize}))
 const ms=data.gaps.at(-1)[0]
 if(number===12)await shot(number===1?'first-result':'last-result')
 await $('back').click()
 await $('go').waitFor()
 await wait(190)
 const exit=await p.evaluate(()=>{
   const {gl,canvas,lost}=roundAudit
   const status={lost,contextLost:gl.isContextLost(),connected:canvas.isConnected,canvases:document.querySelectorAll('#world').length,heap:performance.memory?.usedJSHeapSize,focus:document.hasFocus(),visible:!document.hidden}
   delete window.roundAudit
   return status
 })
 data.entry=entry
 data.meta={mode,style,view,swap,number}
 data.init=init
 data.exit=exit
 data.cumulative_ms=Math.round(prior+ms)
 save(id,data)
 const sorted=data.gaps.map(x=>x[1]).sort((a,b)=>a-b)
 const keyQ=data.inputs.find(i=>i.action==='keydown'&&i.key==='KeyQ')
 log('round',id,mode,style,view,swap,Math.round(ms),Math.round((prior+ms)/1000),entry,Number((1000*sorted.length/ms).toFixed(2)),sorted[Math.ceil(.95*sorted.length)-1],sorted.at(-1),keyQ?.at??'-',exit.lost,exit.heap)
 assert.equal(data.hidden,0)
 assert(init.focus&&init.visible&&exit.focus&&exit.visible)
 assert(exit.lost===1&&exit.contextLost&&!exit.connected&&exit.canvases===0,'context returned incorrectly')
 return ms
}
async function measure(stage,held){
 const c=await p.context().newCDPSession(p)
 for(const ms of [500,350]){await c.send('HeapProfiler.collectGarbage');await wait(ms)}
 const totals=await c.send('Memory.getDOMCounters')
 await c.send('DOM.enable')
 await c.send('DOM.getDocument',{depth:0})
 const {detachedNodes}=await c.send('DOM.getDetachedDomNodes')
 const groups={}
 for(const {treeNode:t,retainedNodeIds:ids}of detachedNodes){
  const attrs=t.attributes||[],index=attrs.findIndex((k,n)=>k==='class'&&n%2===0)
  const className=index>=0?attrs[index+1]:''
  const signature=t.nodeName+' '+(/^[a-zA-Z0-9 _-]{0,80}$/.test(className)?className:'')+' count='+t.childNodeCount
  const g=groups[signature]??={roots:0,retained:0}
  g.roots++;g.retained+=ids.length
 }
 await c.send('DOM.disable')
 await c.detach()
 const point={stage,held,...totals,groups,detached:detachedNodes.length}
 checks.push(point);save('checks',checks)
 log('point',stage,held,point.nodes,point.jsEventListeners,point.detached,groups)
}
try{
 assert(hardware())
 await p.addInitScript(probe)
 await goto()
 await wait(350)
 assert(readFileSync(dir+'/log.txt','utf8').split('\n').some(l=>l.includes('asset http://127.0.0.1:4291/ 200 ')&&l.endsWith(expected)))
 await measure('lobby',0)
 const modes=['standard','lockdown','scout']
 let active=0
 for(let i=0;i<12;i++){
  if(i%3===0)assert(hardware())
  active+=await one(i+1,modes[Math.floor(i/2)%3],i%2?'rush':'clear',i>=6?'third':'first',i>=6&&i%2===0,active,Infinity)
 }
 const refs=[]
 for(const {number,usedQ,elements}of kept){
  const labels=[]
  for(const element of elements){
   labels.push(await element.evaluate(e=>({id:e.id,tag:e.tagName,parent:e.parentElement?.className,connected:e.isConnected,siblings:Array.from(e.parentElement?.children||[],n=>n.id)})))
  }
  refs.push({number,usedQ,labels})
 }
 save('refs',refs)
 const pending=kept.filter(({number})=>refs[number-1].labels.some(v=>!v.connected))
 await measure('retained',pending.length)
 const split=Math.floor(pending.length/2)
 for(const group of pending.slice(0,split))for(const el of group.elements)await el.dispose()
 await measure('partial',pending.length-split)
 for(const group of kept)if(!pending.slice(0,split).includes(group))for(const el of group.elements)await el.dispose()
 await measure('released',0)
 assert(hardware())
 const err=(await p.pageErrors()).map(e=>e.message)
 save('result',{rounds:kept.length,active_ms:active,errors:err,unreachable_buttons:pending.length,expected})
 assert.deepEqual(err,[])
}finally{await b.close()}
