// Compare two decisions under the same opening fire, without modifying the
// world, guard behavior or player health. Times are simulation seconds.
import assert from 'node:assert/strict'
import {createGame,step} from '../src/sim.js'

const count=Number(process.argv[2]??320)
assert.ok(Number.isSafeInteger(count) && count>0 && count<=10000)
function run(i,right){
  const dt=[1/60,1/30,.016,.024,.018][i%5]
  const game=createGame(1,Math.imul(i,0xb7e15163)>>>0)
  const p=game.players[0]
  let hurt,pressed,restored
  const start=.75+i%13*.11
  const end=start+.215+i%7*.009
  const delay=(i*31%13)*.036
  let low=p.hp
  for(let t=0;t<16 && p.hp>0;t+=dt){
    const input={ads:t<end,fire:t>=start && t<end,pitch:t>=start-.25 && t<end+1.55?.31:0,
      reload:t>=end+.08 && t<end+.33}
    if(p.hp<100)hurt??=t
    if(hurt!=null && t>=hurt+delay && pressed==null){
      pressed=t
      input.heal=true
    }
    if(pressed!=null && t-pressed<2.1)input.right=right
    step(game,[input],dt)
    if(p.meds<2){
      restored=game.time
      break
    }
    low=Math.min(low,p.hp)
  }
  assert.ok(pressed!=null && p.kills===0 && p.mag===30)
  if(restored==null)assert.ok(p.status==='dead' && p.defeatedBy.interruptedHeal && p.meds===2)
  else assert.ok(p.meds===1 && restored-pressed>=2-1e-5)
  return {recovered:restored!=null,low}
}
const rows=[]
for(let i=1;i<=count;i++)rows.push([run(i,0),run(i,-1)])
const rates=column=>{
  const lots=rows.map(r=>r[column])
  const hp=lots.map(l=>l.low).sort((a,b)=>a-b)
  const n=lots.filter(l=>l.recovered).length
  return {total:count,completed:n,interrupted:count-n,min:hp[0],median:(hp[(count-1)>>1]+hp[count>>1])*.5}
}
const still=rates(0),moving=rates(1)
console.log({still,moving})
if(count>=320){
  assert.ok(still.interrupted>0 && moving.completed>still.completed)
  assert.ok(moving.median>still.median)
}
