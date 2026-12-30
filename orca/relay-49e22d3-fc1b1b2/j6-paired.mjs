import assert from 'node:assert/strict'
import fs from 'node:fs'
import * as a from '../candidate/src/sim.js'
import * as b from './integrated/src/sim.js'
import {EXITS} from './integrated/src/map.js'
const round=t=>Math.round(t*1e3)/1e3
function run(sim,seed,delay){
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
 tick(68,{search:true});tick(9,{fire:true});tick(20,{yaw:-.04186,ads:true});tick(9,{yaw:-.04186,ads:true,fire:true});tick(4,{yaw:0})
 const down=p.kills
 for(const [range,dx,dy] of [[18,0,44],[13,14,40],[8,-14,40],[4,0,32],[2,0,32]]){
  const d=Math.hypot(dx,dy),gain=Math.min(1,(d-4)/32)
  const input={forward:gain*dy/d,right:gain*dx/d,sprint:gain>.93,heal:range===2}
  while(p.status==='alive' && g.time<17 && Math.round(Math.hypot(p.x-e.x,p.z-e.z))>range)tick(1,input)
  tick(delay,input)
 }
 tick(1,{heal:true});tick(270)
 return {down,status:p.status,at:round(g.time),hp:p.hp,entryHp,enter,healAt,healHp,by:p.defeatedBy?.role||'',sent,callFrames,hit}
}
let rows=[]
for(const delay of [0,1,2,4,6,9])for(let i=1;i<=40;i++){
 const seed=i*23281
 const old=run(a,seed,delay),current=run(b,seed,delay)
 rows.push({seed,delay,same:JSON.stringify(old)===JSON.stringify(current),...current})
 if(!rows.at(-1).same)rows.at(-1).old=old
}
fs.writeFileSync('log/j6-pairs.json',JSON.stringify(rows,null,1))
for(let delay of [...new Set(rows.map(t=>t.delay))]){
 const list=rows.filter(r=>r.delay===delay)
 console.log({delay,total:list.length,same:list.filter(r=>r.same).length,down2:list.filter(r=>r.down===2).length,escaped:list.filter(r=>r.status==='escaped').length,dead:list.filter(r=>r.status==='dead').length,inCircle:list.filter(r=>r.enter!=null).length,sent:list.filter(r=>r.sent).length})
}
console.log('in circle, death by marksman',rows.filter(r=>r.enter!=null&&r.by==='marksman').length)
assert.ok(rows.every(r=>r.down===2 && r.same && !r.sent))
