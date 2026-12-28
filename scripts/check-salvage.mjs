// Fixed-input check of the choice to stop for a guard's pack.
// Compare outcomes per seed, not human success rates. Additional loot and
// patrols consume random draws, so this does not isolate aim or damage.
import assert from 'node:assert/strict'
import { createGame,step } from '../src/sim.js'
import { EXITS } from '../src/map.js'

const n=Number(process.argv[2]||64)
const hz=Number(process.argv[3]||30)
assert.ok(Number.isSafeInteger(n) && n>0)
assert.ok(hz===30 || hz===60,'choose a 30 or 60 Hz simulation')

function play(seed,collect,heal){
  const game=createGame(1,seed,{difficulty:'standard',weapon:'ar'})
  const p=game.players[0],exit=EXITS[p.id]
  const seals=new Set()
  let responders=0
  // Only controls below affect play. The observations in hold() check
  // whether a radio order ever becomes an aim or duplicates a sentry.
  function hold(ticks,input){
    for(let i=0;i<ticks*hz/30 && p.status==='alive';i++){
      step(game,[input],1/hz)
      for(const e of game.events)if(e.type==='loot' && e.caseId==null)seals.add(e.id)
      const banks=new Set()
      for(const b of game.bots){
        if(!b.hp || !b._watch)continue
        const bank=Math.sign(b._watch.z)
        assert.ok(!banks.has(bank))
        banks.add(bank)
        assert.equal(b.target,null)
        assert.equal(b._assignment,null)
        assert.equal(b.intent,'guard')
        assert.ok(b._watch.until>game.time)
      }
      responders=Math.max(responders,banks.size)
    }
  }

  hold(32,{search:true})
  assert.equal(p.bag.length,1)
  const first=p.value
  // Two measured pairs and a deliberate turn between them. The rear
  // sentry is now visible to the left. Recenter before leaving cover.
  hold(6,{fire:true})
  hold(6,{yaw:-.0414})
  hold(6,{fire:true,yaw:-.0414})
  hold(6,{yaw:0})
  assert.equal(p.kills,2)
  let wait=0
  // Always face the original heading. Read the rounded HUD distance,
  // the search prompt and the health bar at the same 30 Hz in every run.
  while(p.status==='alive' && game.left>0){
    const metres=Math.round(Math.hypot(p.x-exit.x,p.z-exit.z))
    if(metres<=2){
      hold(1,{heal:heal && p.hp<100})
      continue
    }
    const run={forward:1,sprint:metres>12}
    if(collect && p.near && metres<58 && !wait){
      hold(6,run)
      hold(32,{search:true})
      wait=15
    }else{
      if(wait)wait--
      hold(1,run)
    }
  }
  assert.notEqual(p.status,'alive')
  assert.equal(seals.size,game.bots.filter(b=>b.looted).length)
  assert.equal(p.bag.length,game.opened.length+seals.size)
  if(!collect)assert.equal(seals.size+responders,0)
  const escaped=p.status==='escaped'
  if(escaped)assert.ok(p.bag.length && p.hp>0)
  return {first,hp:p.hp,escaped,items:p.bag.length,seals:seals.size,responders,
    carriedOut:escaped?p.value:0,status:p.status}
}

const plans=['first','firstHeal','all','allHeal']
const rows=Array.from({length:n},(_,i)=>{
  const seed=(i+1)*23281
  const row={seed,first:play(seed,false,false),firstHeal:play(seed,false,true),
    all:play(seed,true,false),allHeal:play(seed,true,true)}
  assert.equal(new Set(plans.map(k=>row[k].first)).size,1)
  return row
})

const result={n,hz}
for(const plan of plans){
  const games=rows.map(row=>row[plan])
  const hp=games.map(g=>g.hp).sort((a,b)=>a-b)
  const count=f=>games.filter(f).length
  result[plan]={
    escaped:count(g=>g.escaped),
    fourItems:count(g=>g.items===4),
    bothPacks:count(g=>g.seals===2),
    reinforcements:count(g=>g.responders>0),
    medianHp:(hp[Math.floor(n/2)]+hp[Math.floor((n-1)/2)])/2,
    meanValue:Math.round(games.reduce((sum,g)=>sum+g.carriedOut,0)/n)
  }
}
if(process.argv.includes('--details'))result.rows=rows
console.log(JSON.stringify(result))
