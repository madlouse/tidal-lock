import {createGame as oldGame,step as oldStep} from './signal-only/src/sim.js'
import {createGame as newGame,step as newStep} from './specimen/src/sim.js'
import assert from 'node:assert/strict'
for (const [n,difficulty,patrol] of [[1,'scout',true],[1,'scout',false],[1,'standard',false],[1,'lockdown',false],[2,'standard',false],[2,'standard',true],[1,'standard',true],[1,'lockdown',true]]){
 const exact= n===2 || !patrol || difficulty==='scout'
 let outer=0
 for(let i=1;i<=100;i++)for(const seed of [i*23281,Math.imul(0x9e3779b1,i)>>>0]){
  const a=oldGame(n,seed,{difficulty,patrol}),b=newGame(n,seed,{difficulty,patrol})
  if(exact)assert.deepEqual(a,b)
  else{
    outer+=Math.abs(b.bots[2].x)>36?1:0
    const exceptPair=g=>({...g,bots:g.bots.filter((_,i)=>i!==2 && i!==3)})
    assert.deepEqual(exceptPair(a),exceptPair(b))
  }
  const ctrl=Array.from({length:n},()=>({search:true}))
  for(let k=0;k<70;k++){oldStep(a,ctrl);newStep(b,ctrl)}
  assert.deepEqual(a.players.map(p=>p.bag),b.players.map(p=>p.bag))
  assert.deepEqual(a._supply,b._supply)
  if(exact){
    for(let k=0;k<200;k++){
      const input=[{sprint:true,forward:1,fire:k>150},{forward:1}]
      oldStep(a,input);newStep(b,input)
    }
    assert.deepEqual(a,b)
  }
 }
 console.log(n,difficulty,patrol?'patrol':'fixed',exact?'200/200 equal at start and after 270 ticks':'200/200 equal outside mobile pair at start, shared first loot and supply stream, starts on shore '+outer)
}
