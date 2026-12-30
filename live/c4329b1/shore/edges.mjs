import {createGame,step} from './src/sim.js'
import assert from 'node:assert/strict'
const count=Number(process.argv[2]||100)
const hz=60
console.log('seed,level,route,result,hp,time,firstThreat,firstHit,attacker,items,banked,cargo,opened,failedLeg,relay,rounds')
for (const level of ['scout','standard','lockdown'])for(let i=1;i<=count;i++){
 const seed=23281*i
 let loot
 for(const route of ['west','east']){
 const g=createGame(1,seed,{difficulty:level,weapon:'ar',patrol:true}),p=g.players[0]
 let threat='',hit='',who='',fail='',v1=0,opened=false,relay=false
 function run(frames,ctrl={},until=()=>false){
  for(let n=0;n<frames&&p.status==='alive'&&!until();n++){
   step(g,[ctrl],1/hz);if(g.events.some(e=>e.type==="relay"&&e.target===0))relay=true
   const b=g.bots.find(b=>b.target===0)
   if(b&&threat===''){threat=g.time.toFixed(2);who=b.role}
   if(p.hp<100&&hit==='')hit=g.time.toFixed(2)
  }
 }
 function walk(axis,x){
  const dir=Math.sign(x-p[axis]),distance=Math.abs(x-p[axis])
  const close=()=>(x-p[axis])*dir<.065
  run(Math.ceil(distance*hz/8+hz*1.7),{[axis==='x'?'right':'forward']:axis==='x'?dir:-dir,sprint:true},close)
  if(p.status==='alive'&&!close()&&!fail)fail=axis+'_'+x
 }
 run(68,{search:true});v1=p.value
 assert.ok(p.bag.length===1)
 if(loot!=null)assert.equal(loot,v1)
 loot=v1
 const sign=route==='east'?1:-1
 walk('z',35.7);walk('x',sign*45.9);walk('z',sign===1?-5.45:8.55);walk('x',sign*43)
 run(70,{search:true});opened=p.bag.length===2
 if(p.status==='alive'&&!opened&&!fail)fail='collect'
 walk('x',sign*45.9);walk('z',-35.6);walk('x',0)
 run(1,{heal:true});run(240)
 console.log([seed,level,route,p.status,p.hp,g.time.toFixed(2),threat,hit,who,p.bag.length,p.status==='escaped'?p.value:0,p.value,+opened,fail,+relay,p.rounds].join(','))
 }
}
