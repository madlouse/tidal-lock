import assert from 'node:assert/strict'
import fs from 'node:fs'
import * as a from '../candidate/src/sim.js'
import * as b from './integrated/src/sim.js'
import {EXITS} from './integrated/src/map.js'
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
 tick(68,{search:true});tick(9,{fire:true});tick(20,{yaw:-.04186,ads:true});tick(9,{yaw:-.04186,ads:true,fire:true});tick(4,{yaw:0})
 const down=p.kills
 for(const [range,dx,dy] of [[route[0],0,44],[route[1],route[4],40],[route[2],-route[4],40],[route[3],0,32],[2,0,32]]){
  const d=Math.hypot(dx,dy),gain=Math.min(1,(d-4)/32)
  const input={forward:gain*dy/d,right:gain*dx/d,sprint:gain>.93,heal:range===2}
  while(p.status==='alive' && g.time<17 && Math.round(Math.hypot(p.x-e.x,p.z-e.z))>range)tick(1,input)
  tick(delay,input)
 }
 tick(1,{heal:true});tick(270)
 return {down,status:p.status,at:round(g.time),hp:p.hp,entryHp,enter,healAt,healHp,by:p.defeatedBy?.role||'',sent,callFrames,hit}
}

const fresh=process.argv.includes('--fresh')
const names=JSON.parse(process.argv[2]||'[]')
const list=names.length?names:[[18,13,8,4,14],[18,13,8,5,14],[18,13,8,6,14],[18,13,8,7,14],[18,13,8,6,-14],[18,13,8,4,-14],[18,13,8,6,20],[18,13,8,4,20],[18,13,8,6,-20],[18,13,8,4,-20],[20,14,8,5,14],[20,14,8,5,-14],[21,14,7,5,14],[19,14,9,6,14]]
const rows=[]
for(const route of list){
 const bydelay=[]
 for(const delay of fresh?[0,1,2,4,6,9]:[0,2]){
  const stat={delay,n:0,dead:0,lost:0,minHP:100}
  for(let i=fresh?121:1;i<=(fresh?220:40);i++){
   const seed=i*23281
   const t=run(b,seed,delay,route)
   stat.n++;if(t.status==='dead')stat.dead++;if(t.status!=='escaped')stat.lost++;stat.minHP=Math.min(stat.minHP,t.hp)
   assert.equal(t.down,2)
   rows.push({route,delay,seed,...t})
  }
  bydelay.push(stat)
 }
 console.log(route.join('/'),JSON.stringify(bydelay))
}
fs.writeFileSync('log/variants'+(fresh?'-fresh':'')+'.json',JSON.stringify(rows))
