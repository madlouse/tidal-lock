import {p,dir} from './common.mjs'
import {appendFileSync} from 'node:fs'
const file=dir+'/observer.ndjson'
p.on('console',ev=>{
 const s=ev.text()
 if(!s.startsWith('TL_OBS:'))return
 const row=JSON.parse(s.slice(7));appendFileSync(file,JSON.stringify(row)+'\n')
})
await p.addInitScript(()=>{
 if(location.pathname!=='/'||self!==top||location.hostname!=='tidal-lock.vercel.app')return
 const origin=performance.timeOrigin
 const emit=(type,info={})=>console.debug('TL_OBS:'+JSON.stringify({type,origin,t:performance.now(),visible:document.visibilityState,focus:document.hasFocus(),...info}))
 for(const kind of ['focus','blur','pageshow','pagehide','visibilitychange'])addEventListener(kind,()=>emit(kind))
 for(const type of ['longtask','long-animation-frame']){
  if(!PerformanceObserver.supportedEntryTypes.includes(type))continue
  new PerformanceObserver(list=>{
   for(const e of list.getEntries())emit(type,{start:e.startTime,duration:e.duration,blocking:e.blockingDuration,render:e.renderStart,style:e.styleAndLayoutStart,scripts:e.scripts?.map(a=>[a.startTime,a.duration,a.forcedStyleAndLayoutDuration,a.invokerType])})
  }).observe({type,buffered:true})
 }
 const keys=['Space','KeyX','KeyV','Digit2','Digit3','KeyQ']
 addEventListener('keydown',e=>{
  if(e.repeat||!keys.includes(e.code))return
  const at=performance.now(),code=e.code,start=window.readings?.start
  setTimeout(()=>emit('input',{at,code,start}),265)
 },{capture:true,passive:true})
 addEventListener('mousedown',e=>{
  if(e.target?.id!=='world'||![0,2].includes(e.button))return
  const at=performance.now(),code=e.button===0?'mouse0':'ADS',start=window.readings?.start
  setTimeout(()=>emit('input',{at,code,start}),265)
 },{capture:true,passive:true})
 addEventListener('click',e=>{
  if(!['go','testAuto','tryGun'].includes(e.target?.id))return
  emit('begin',{id:e.target.id})
 },{capture:true,passive:true})
})
