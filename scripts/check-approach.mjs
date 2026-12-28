// Reproduce the open-lane touch run with the normal collision, enemy AI,
// damage and treatment rules. This measures specific control sequences, not
// the odds for human players. The browser test separately drives real contacts.
import assert from 'node:assert/strict'
import {createGame,step} from '../src/sim.js'
import {EXITS} from '../src/map.js'

const count=Number(process.argv[2]||512)
const hz=Number(process.argv[3]||60)
assert.ok(Number.isSafeInteger(count) && count>0)
assert.ok(hz===30 || hz===60,'choose 30 or 60 Hz')
const routes=[
  {name:'ease at 15 m',slow:15,walk:.6875},
  {name:'ease at 7 m',slow:7,walk:.875},
  {name:'swerve + treat',slow:8,walk:.875,turn:true}
]

function play(i,route){
  const seed=(i+1)*23281>>>0
  const g=createGame(1,seed,{difficulty:'standard',weapon:'ar'})
  const p=g.players[0],exit=EXITS[0]
  function hold(input,frames=1){
    for(let j=0;j<frames && p.status==='alive';j++)step(g,[{yaw:0,...input}],1/hz)
  }

  // Same playing time and sights before the run for each route.
  hold({search:true},Math.ceil(1.07*hz))
  hold({},Math.round(hz*(.34+(i%4)*.07)))
  hold({fire:true},Math.floor(hz*.2))
  hold({yaw:-.0414,ads:true},Math.floor(hz*.37))
  hold({fire:true,yaw:-.0414,ads:true},Math.floor(hz*.2))
  hold({},Math.round(hz*(.28+(i%8)*.025)))
  assert.equal(p.bag.length,1)
  assert.equal(p.kills,2)

  let near=Infinity,entry,stop,dressed=false
  const diagonal=Math.hypot(14,40)
  while(g.time<26 && p.status==='alive'){
    // Only reduce the distance once a threshold is met, as in the HUD test.
    near=Math.min(near,Math.round(Math.hypot(p.x-exit.x,p.z-exit.z)))
    if(near<=2)stop??=g.time
    const sprint=near>route.slow
    const sign=route.turn && sprint && near<=18 ? (near>13 ? 1 : -1) : 0
    const right=sign*14/diagonal
    const forward=sign ? 40/diagonal : sprint ? 1 : stop ? 0 : route.walk
    const tap=stop && !dressed && g.time-stop>=.078
    if(tap)dressed=true
    hold({sprint,forward,right,heal:!!tap || !!(route.turn && near<=4 && !stop)})
    if(p.inExit)entry??=g.time
  }
  assert.ok(['escaped','dead'].includes(p.status),'approach stalled on seed '+seed)
  if(p.status==='escaped'){
    assert.equal(p.extract,1)
    assert.ok(Number.isFinite(entry))
  }
  return {seed,escaped:p.status==='escaped',entry,meds:2-p.meds}
}

const runs=routes.map(route=>Array.from({length:count},(_,i)=>play(i,route)))
console.table(routes.map(({name},i)=>{
  const attempts=runs[i]
  const times=attempts.map(r=>r.entry).filter(Number.isFinite).sort((a,b)=>a-b)
  const escaped=attempts.filter(r=>r.escaped).length
  const lost=attempts.filter(r=>!r.escaped).map(r=>r.seed)
  return {route:name,hz,count,entered:times.length,medianEntry:times[Math.floor(times.length/2)]?.toFixed(2),
    treated:attempts.filter(r=>r.meds>0).length,escaped,failed:lost.length,firstLoss:lost[0]??'—'}
}))
for(let i=1;i<routes.length;i++){
  const changes=runs[i].map((r,j)=>Number(r.escaped)-Number(runs[0][j].escaped))
  console.log(routes[i].name,'vs. early easing, gained',changes.filter(x=>x===1).length,
    'lost',changes.filter(x=>x===-1).length)
}
