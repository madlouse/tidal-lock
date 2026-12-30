import assert from 'node:assert/strict'
import fs from 'node:fs'
import * as b from './src/sim.js'
import {EXITS} from './src/map.js'
const round=t=>Math.round(t*1e3)/1e3
function run(sim,seed,delay,route){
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
 for(const [range,dx,dy] of [[route[0],0,44],[route[1],route[4],40],[route[2],-route[4],40],[route[3],0,32],[2,0,32]]){
  const d=Math.hypot(dx,dy),gain=Math.min(1,(d-4)/32)
  const input={forward:gain*dy/d,right:gain*dx/d,sprint:gain>.93,heal:range===2}
  while(p.status==='alive' && g.time<17 && Math.round(Math.hypot(p.x-e.x,p.z-e.z))>range)tick(1,input)
  tick(interval(0,delay),input)
 }
 tick(1,{heal:true});tick(270)
 return {delay,seed,route,down,status:p.status,at:round(g.time),hp:p.hp,entryHp,enter,healAt,healHp,by:p.defeatedBy?.role||'',sent,callFrames,hit}
}


const n=Number(process.argv[2]||200),offset=Number(process.argv[3]||0)
const routes=JSON.parse(process.argv[4]||'[[18,13,8,4,14],[18,13,8,6,-14]]')
let all=[]
for(const route of routes)for(const delay of [2,6,9]){
 const rows=[]
 for(let j=1;j<=n;j++){
  const seed=Math.imul(2654435761,offset+j)>>>0
  const r=run(b,seed,delay,route)
  rows.push(r)
 }
 all.push(...rows)
 const compare=rows.filter(x=>x.down===2)
 const dead=compare.filter(r=>r.status!=='escaped')
 console.log(JSON.stringify({route,delay,n,down:compare.length,missed:dead.length,worstHP:Math.min(...compare.map(x=>x.hp)),example:dead.slice(0,4).map(x=>x.seed),alive:dead.filter(x=>x.status==='alive').length}))
}
fs.writeFileSync('log/jitter-'+offset+'.json',JSON.stringify(all))
