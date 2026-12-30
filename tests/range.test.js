import test from 'node:test'
import assert from 'node:assert/strict'
import {createGame,step,traceAim} from '../src/sim.js'
import {setUpRange} from '../src/range.js'

function setup(weapon='sr'){
  const g=createGame(1,845,{weapon})
  setUpRange(g,{third:true})
  const [p]=g.players
  return {g,p,r:g.range,move:(input={},dt=1/60)=>step(g,[input],dt)}
}

test('range drill gives time to inspect. No loot, return fire, training flag in a room or invisible first shot',()=>{
  assert.throws(()=>setUpRange(createGame(2),{}),/solo only/)
  const {g,r,p,move}=setup()
  move({search:true},45)
  assert.equal(g.left,30)
  assert.equal(p.near,null)
  assert.equal(p.bag.length,0)
  assert.equal(g.events.length,0)
  assert.equal(p.hp,100)
  const lanes=g.bots.map(b=>{
    const dist=Math.hypot(b.x,b.z-32)
    const target=traceAim(g,p,Math.atan2(b.x,32-b.z),0)
    assert.equal(target.target,b.id)
    assert.equal(target.head,true)
    return [Math.round(dist),b.role]
  })
  assert.deepEqual(lanes,[[8,'raider'],[17,'sentry'],[38,'marksman']])
  move({weapon:'smg',fire:true},.15)
  assert.equal(r.started,null)
  move({},.35)
  move({pitch:1,fire:true})
  assert.ok(r.started>45)
  const near=g.bots[0].x
  move({forward:1,sprint:true,search:true},1.4)
  assert.notEqual(g.bots[0].x,near)
  assert.ok(p.z>=30 && !p.bag.length)
  move({right:1},4)
  assert.ok(p.x<=3)
  move({},25)
  assert.equal(p.status,'timeout')
  assert.equal(g.left,0)
  assert.equal(p.hp,100)
  assert.equal(r.stats.smg.rounds,1)
  assert.equal(r.stats.smg.hits,0)
})

test('a clean three-shot drill ends on the last contact. A restart restores the same targets',()=>{
  const {g,p,move,r}=setup()
  for(const yaw of [Math.atan2(-2.47,8),0,Math.atan2(2.28,38)]){
    move({yaw,ads:true},1.35)
    move({yaw,ads:true,fire:true})
  }
  const result=r.elapsed
  assert.ok(result>2.7 && result<2.74)
  assert.equal(p.hp,100)
  assert.deepEqual([p.rounds,p.hits,p.headshots,p.kills,p.mag],[3,3,3,3,2])
  assert.deepEqual(r.stats.sr,{rounds:3,hits:3,kills:3})
  move({fire:true,weapon:'smg'},1.5)
  assert.equal(p.status,'cleared')
  assert.equal(p.weapon,'sr')
  assert.equal(r.elapsed,result)
  assert.ok(g.bots.every(b=>b.hp===0 && b.looted))
  assert.ok(setup().g.bots.every(b=>b.hp===100))
})

test('per-weapon range totals account for every burst, single shot and miss',()=>{
  const {p,move,r}=setup('ar')
  move({fire:true},.25)
  move({weapon:'smg'},.45)
  move({fire:true,pitch:.7},.32)
  move({weapon:'sr',pitch:0,yaw:Math.atan2(2.28,38)},.45)
  move({ads:true},.39)
  move({fire:true,ads:true},1.5)
  assert.deepEqual(r.stats.ar,{rounds:3,hits:2,kills:1})
  assert.deepEqual(r.stats.smg,{rounds:5,hits:0,kills:0})
  assert.deepEqual(r.stats.sr,{rounds:1,hits:1,kills:1})
  assert.deepEqual([p.rounds,p.hits,p.kills],[9,3,2])
})

test('cover practice uses the live wall. A broken lock needs real occlusion, not just a hit or a turn',()=>{
  const g=createGame(1,23281,{weapon:'sr'}),[p]=g.players
  setUpRange(g,{cover:true,third:true})
  const [b]=g.bots,play=(input={},dt=1/60)=>step(g,[input],dt)
  const aim=()=>({yaw:Math.atan2(b.x-p.x,p.z-b.z),ads:true})
  const visible=()=>traceAim(g,p,aim().yaw,0).target===b.id
  play({yaw:Math.PI},3)
  assert.equal(visible(),true)
  assert.equal(b.lock,1)
  assert.equal(p.hp,100)
  assert.equal(g.range.cover.broken,false)
  assert.equal(g.events.some(e=>e.type==='shot'),false)
  play({yaw:0,right:1},.8)
  assert.equal(visible(),false)
  assert.equal(b.target,null)
  assert.equal(b.lock,0)
  assert.equal(g.range.cover.hidden,true)
  play(aim(),.5)
  play({...aim(),fire:true})
  assert.equal(p.hits,0)
  assert.equal(p.kills,0)
  play({yaw:0,right:-1},.6)
  assert.equal(visible(),true)
  assert.equal(b.target,0)
  assert.ok(b.lock>0)
  assert.ok(g.events.some(e=>e.type==='glint' && e.target===0))
  play(aim(),1.5)
  play({...aim(),fire:true})
  assert.equal(g.range.stats.sr.kills,1)
  assert.equal(g.range.cover.broken,true)
  play({},1)
  assert.equal(p.status,'cleared')
  assert.equal(g.range.plan.cover,true)
  const again=createGame(1,42,g.range.plan)
  setUpRange(again,g.range.plan)
  assert.equal(again.range.cover.broken,false)
  assert.equal(again.players[0].rounds,0)
  assert.equal(again.bots.length,1)
  assert.throws(()=>setUpRange(createGame(2),g.range.plan),/solo only/)
})

test('a direct kill is recorded but never credited with a break in line of sight',()=>{
  const g=createGame(1,42,{weapon:'sr'})
  setUpRange(g,{cover:true})
  const [b]=g.bots,[p]=g.players,yaw=Math.atan2(b.x,p.z-b.z)
  step(g,[{yaw,ads:true}],1)
  step(g,[{yaw,ads:true,fire:true}])
  step(g,[{right:1}],1)
  assert.equal(p.kills,1)
  assert.equal(p.status,'cleared')
  assert.equal(g.range.cover.broken,false)
})
