// Reproduce the opening choice in J12 using only the settled sight's
// identification, then carry the same inputs through to extraction.
// This is a paired timing comparison. It does not estimate human win rates.
import assert from 'node:assert/strict'
import { PerspectiveCamera } from 'three'
import { createGame,step } from '../src/sim.js'
import { combatCamera } from '../src/camera.js'
import { aimAmount } from '../src/weapons.js'

// J12's four offsets at default mouse sensitivity, starting at x = 640.
// Stop at each post in turn. Never read the selected post from the seed.
// Keep the observation and button intervals fixed at 30 Hz while varying
// the number of simulation updates between them.
const hz=Number(process.argv[3]||30)
assert.ok(hz===30 || hz===60,'choose a 30 or 60 Hz simulation')
const bearings=[124,107,-107,-124].map(x=>x*.245*100*.000023)

function attempt(seed,searchFirst,interval) {
  const game=createGame(1,seed,{difficulty:'lockdown',weapon:'sr'})
  const p=game.players[0],dt=1/hz
  const compose=combatCamera(new PerspectiveCamera(70,16/9,.025,480))
  let ads=0,shot=null,down=false,call=null
  const distance=b=>Math.hypot(b.x-p.x,b.z-p.z)

  function hold(input,n) {
    for(let i=0;i<n*(hz/30) && p.status==='alive';i++) {
      step(game,[input],dt)
      if(call==null)call=game.events.find(e=>e.type==='radio')?.t??null
    }
  }
  const search=()=>{
    hold({yaw:0,search:true},32)
    if(p.status==='alive')assert.equal(p.bag.length,1)
  }
  if(searchFirst)search()
  hold({ads:true,yaw:0},14)
  for(const yaw of bearings){
    const start=p.yaw
    // The first third of the interval is spent moving the sight.
    for(let i=1;i<=interval;i++){
      hold({ads:true,yaw:start+(yaw-start)*Math.min(1,3*i/interval)},1)
      ads=aimAmount(p,ads,1/30)
    }
    if(p.status!=='alive')break
    const view=compose(game,0,{yaw:p.yaw,pitch:p.pitch},ads,dt)
    if(!view.scoped || view.identified==null)continue
    const label=game.bots.find(b=>b.id===view.identified && b.hp>0)?.role
    if(label!=='marksman')continue
    hold({ads:true,yaw,fire:true},1)
    assert.equal(p.rounds,1)
    shot=game.time
    down=p.kills===1
    break
  }
  hold({weapon:'ar',yaw:0},14)
  if(!searchFirst)search()
  hold({yaw:0,fire:true},14)
  // Observations at departure only. Neither the call nor enemy distance
  // influences the controller. A reply may never come if support is lost.
  const alive=game.bots.filter(b=>b.hp>0)
  const closest=Math.min(...alive.map(distance))
  const lead=call==null?null:game.time-call
  const intact=p.hp===100
  // Repeat the fixed central push regardless of the opening hit result.
  hold({forward:1,sprint:true},188)
  hold({forward:1,right:1,sprint:true},13)
  hold({forward:1,right:-1,sprint:true},15)
  hold({forward:1},81)
  let right=1
  // Let the round end, including the last three seconds inside the circle.
  while(p.status==='alive' && game.left>0){
    if(p.x*right>1.35)right*=-1
    hold({right,heal:p.hp<80,forward:Math.max(-1,Math.min(1,p.z+36))},3)
  }
  assert.notEqual(p.status,'alive')
  const escape=p.status==='escaped'
  if(escape)assert.ok(p.bag.length && p.hp>0)
  return {shot,down,intact,escape,lead,closest,timeout:p.status==='timeout'}
}

const n=Number(process.argv[2]||128)
assert.ok(Number.isSafeInteger(n) && n>0)
for(const interval of [3,6,10,15]){
  const rows=Array.from({length:n},(_,i)=>{
    const seed=(i+1)*23281
    return {seed,search:attempt(seed,true,interval),scope:attempt(seed,false,interval)}
  })
  const count=f=>rows.filter(f).length
  const report={n,hz,intervalMs:Math.round(1000*interval/30)}
  for(const key of ['search','scope']){
    const mean=field=>{
      const values=rows.map(r=>r[key][field]).filter(Number.isFinite)
      if(!values.length)return null
      return Number((values.reduce((a,b)=>a+b,0)/values.length).toFixed(3))
    }
    report[key]={seen:count(r=>r[key].shot!=null),firstShot:mean('shot'),
      calls:count(r=>r[key].lead!=null),secondsAfterCall:mean('lead'),nearestMetres:mean('closest')}
    for(const flag of ['down','intact','escape','timeout'])report[key][flag]=count(r=>r[key][flag])
  }
  report.onlySearch=count(r=>r.search.escape && !r.scope.escape)
  report.onlyScope=count(r=>r.scope.escape && !r.search.escape)
  report.both=count(r=>r.scope.escape && r.search.escape)
  if(process.argv.includes('--details'))report.rows=rows
  console.log(JSON.stringify(report))
}
