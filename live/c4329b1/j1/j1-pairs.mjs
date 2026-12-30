import assert from 'node:assert/strict'
import fs from 'node:fs'
import * as a from './previous/src/sim.js'
import * as b from './current/src/sim.js'
import {EXITS} from './current/src/map.js'
const round=t=>Math.round(t*1e3)/1e3
function run(sim,seed,delay,early){
 const g=sim.createGame(1,seed,{difficulty:'standard',weapon:'ar',patrol:false}),p=g.players[0],e=EXITS[0]
 let sent=0,callFrames=0,healAt=null,enter=null,entryHp=null,healHp=null
 const hit=[],tick=(n,input={})=>{
  for(let t=0;t<n && p.status==='alive';t++){
   const hp=p.hp
   sim.step(g,[input],1/60)
   if(p.hp<hp)hit.push([round(g.time),p.hp])
   if(g.events.some(e=>e.type==='relay'))sent++
   if(g.bots.some(b=>b.callProgress!=null))callFrames++
   if(p.heal && healAt==null){healAt=round(g.time);healHp=p.hp}
   if(p.inExit && enter==null){enter=round(g.time);entryHp=p.hp}
  }
 }
 const interval=(lo,hi)=>{clock=(Math.imul(clock,1103515245)+12345)>>>0;return lo+Math.floor(clock/4294967296*(hi-lo+1))}
 let clock=(seed^154316)>>>0
 tick(interval(65,86),{search:true});tick(interval(0,17));tick(interval(9,12),{fire:true});tick(interval(19,32),{yaw:-.04186,ads:true});tick(interval(9,12),{yaw:-.04186,ads:true,fire:true});tick(interval(2,12),{yaw:0})
 const down=p.kills
 const advance=(target,run,meds=false)=>{
  const input={forward:1,sprint:run,heal:meds}
  while(p.status==='alive'&&g.time<18&&Math.round(Math.hypot(p.x-e.x,p.z-e.z))>target)tick(1,input)
  tick(interval(0,delay),input)
 }
 advance(15,true)
 if(early)advance(6,false)
 advance(2,false,early)
 const stopRange=round(Math.hypot(p.x-e.x,p.z-e.z))
 tick(1,{heal:true});tick(260)
 return {down,status:p.status,at:round(g.time),hp:p.hp,stopRange,enter,entryHp,healAt,healHp,by:p.defeatedBy?.role||'',sent,callFrames,hit}
}
const out=[]
for(const early of [false,true])for(const delay of [2,6,15,25]){
 const rows=[]
 for(let i=1;i<=Number(process.argv[2]||100);i++){
  const seed=Math.imul(2654435761,i+Number(process.argv[3]||700))>>>0
  const then=run(a,seed,delay,early),now=run(b,seed,delay,early)
  const sample={early,seed,delay,same:JSON.stringify(then)===JSON.stringify(now),...now}
  if(!sample.same)sample.previous=then
  rows.push(sample);out.push(sample)
 }
 console.log({early,delay,same:rows.filter(x=>x.same).length,down:rows.filter(x=>x.down===2).length,escaped:rows.filter(x=>x.status==='escaped').length,dead:rows.filter(x=>x.status==='dead').length,incomplete:rows.filter(x=>x.status==='alive').length,raider:rows.filter(x=>x.by==='raider' && x.enter!=null && x.healAt!=null).length,marksman:rows.filter(x=>x.by==='marksman').length,sent:rows.filter(x=>x.sent).length})
}
fs.writeFileSync('pairs.json',JSON.stringify(out))
assert.ok(out.every(x=>x.down===2))
