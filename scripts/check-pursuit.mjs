// Sensitivity check, not a player win-rate estimate. The two journeys share
// seeds. No actor positions, timers or ammunition are overridden.
import assert from 'node:assert/strict'
import { createGame, step } from '../src/sim.js'

const runs=[]
for(let index=1;index<=100;index++) {
  const seed=index*23281
  const raid=createGame(1,seed)
  step(raid,[{search:true}],1.07)
  step(raid,[{fire:true}],.28)
  step(raid,[{sprint:true,forward:1}],6.83)
  step(raid,[{forward:1}],2.69)
  step(raid,[],3.18)
  const [p]=raid.players
  const sentry=createGame(1,seed)
  step(sentry,[],10.25)
  const orders=sentry.bots.filter(b=>b._assignment===0)
  step(sentry,[],6.75)
  const active=sentry.bots.filter(b=>b.target===0)
  const wings=active.some(b=>b.x>4) && active.some(b=>b.x< -4)
  const nearest=Math.min(...active.map(b=>Math.hypot(b.x,b.z-32)))
  step(sentry,[],43)
  runs.push({escaped:p.status==='escaped',hp:p.hp,responders:orders.length,observers:active.length,
    bothSides:wings,nearest,stationarySeconds:sentry.time})
}
console.log('100 seeds × J1 and stationary contact, observer positions sampled at t=17s')
for(const key of Object.keys(runs[0])){
  const row=runs.map(x=>Number(x[key])).sort((a,b)=>a-b)
  const mean=row.reduce((s,v)=>s+v,0)/row.length
  console.log(key.padEnd(18),'min',row[0].toFixed(2),'mean',mean.toFixed(2),
    'median',((row[49]+row[50])/2).toFixed(2),'max',row.at(-1).toFixed(2))
}
assert.ok(runs.every(r=>r.responders>=2 && r.nearest<9),'opening squad must pursue')
assert.ok(runs.some(r=>r.bothSides),'opening contact must admit a pincer')
assert.ok(runs.some(r=>r.escaped),'opening lane must remain winnable')
