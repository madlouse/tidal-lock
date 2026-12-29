import assert from 'node:assert/strict'
import test from 'node:test'
import { createGame, EYE, eyeAt, helmetProfile, step, traceAim } from '../src/sim.js'
import { takes } from './scenarios.js'
import { BOTS } from '../src/map.js'

function lane(){
  const game=createGame(1)
  const [p]=game.players,[b]=game.bots
  Object.assign(p,{x:0,z:12})
  Object.assign(b,{x:0,z:0,yaw:Math.PI})
  game.bots=[b]
  return {game,p,b}
}

test('a shot can skim the curved helmet even inside its bounding box',()=>{
  const {game,p,b}=lane()
  const shape=helmetProfile(b),z=p.z-shape.z
  const half=(shape.top-shape.bottom)*.5
  const through=(right,up)=>{
    const x=shape.x+right*shape.radius
    return traceAim(game,p,Math.atan2(x,z),Math.atan2(shape.top-half+up*half-EYE,Math.hypot(x,z)))
  }
  const centre=through(0,0)
  assert.equal(centre.target,b.id)
  assert.ok(centre.head)
  for(const sign of [-1,1]){
    assert.equal(through(sign*.9,.9).target,null)
    assert.equal(through(sign*.75,.46).target,b.id)
    assert.equal(through(sign*1.1,0).target,null)
    assert.equal(through(0,sign*.9).target,b.id)
  }
  assert.equal(through(0,1.1).target,null)
  assert.equal(through(0,-1.25).head,false)
  assert.equal(through(0,-1.25).target,b.id)
})

test('the server eases a guard into the cheek weld and out on reload',()=>{
  const blends=[]
  for(const hz of [30,60]){
    const {game,b}=lane()
    step(game,[{}],1/hz)
    assert.equal(b.target,0)
    assert.ok(b.brace>0 && b.brace<.5)
    for(let i=1;i<hz/2;i++)step(game,[{}],1/hz)
    assert.ok(b.brace>.99)
    b.reload=1.6
    step(game,[{}],.1)
    assert.ok(b.brace>.5 && b.brace<.7)
    const {x,z,top}=helmetProfile(b)
    blends.push([b.brace,x,z,top])
  }
  for(let i=0;i<4;i++)assert.ok(Math.abs(blends[0][i]-blends[1][i])<1e-6)
})

test('two pairs after searching the first case leave both packs available',()=>{
  const s=takes.salvage,game=createGame(1,s.seed,s)
  const [p]=game.players
  for(let i=1;i<=112;i++)step(game,[s.input(i/60)])
  assert.deepEqual([p.rounds,p.hits,p.kills],[4,4,2])
  assert.equal(game.bots.filter(b=>b.hp===0 && !b.looted).length,2)
  for(let i=113;i<=s.seconds*60;i++)step(game,[s.input(i/60)])
  assert.equal(p.status,'escaped')
  assert.equal(p.bag.length,4)
  assert.ok(p.value>0 && p.hp>0)
})

test('a solo operator sees both posts and needs a deliberate second bearing',()=>{
  for(const difficulty of ['scout','standard','lockdown']){
    const game=createGame(1,313,{difficulty,weapon:'ar'})
    const p=game.players[0],[front,far]=game.bots
    const yaw=Math.atan2(far.x-p.x,p.z-far.z)
    assert.ok(yaw<-.04)
    assert.equal(traceAim(game,p,0,0).target,front.id)
    assert.equal(traceAim(game,p,yaw,0).target,far.id)
    const before=far.hp
    for(let i=0;i<36;i++)step(game,[{fire:true}])
    assert.equal(p.kills,1)
    assert.equal(far.hp,before)
  }
  const room=createGame(2,313)
  for(const p of room.players)assert.equal(traceAim(room,p,p.yaw,0).target,room.bots[p.id].id)
})

test('the advancing raider straightens under the raised stock at arm’s reach',()=>{
  const s=takes.salvage,game=createGame(1,s.seed,s),p=game.players[0]
  // Replay the original patrol for this recorded mesh sample. The solo
  // intercept now changes who answers the radio and where raider 5 ends up.
  // The four-pickup run above uses the current standard deployment.
  Object.assign(game.bots[4],BOTS[4],{_post:false})
  // Centre of the actual helmet, 78 mm above its pivot, read from the
  // transformed mesh at 24 Hz. A shot 13 cm above it still goes clear.
  for(let i=1;i<=880;i++)step(game,[s.input(i/60)])
  assert.ok(Math.hypot(game.bots[3].x-p.x,game.bots[3].z-p.z)<1.6)
  const x=.885978-p.x,z=p.z+34.002571
  const hit=y=>traceAim(game,p,Math.atan2(x,z),Math.atan2(y-EYE,Math.hypot(x,z)))
  assert.equal(hit(1.645015).target,5)
  assert.ok(hit(1.645015).head)
  assert.equal(hit(1.775015).target,null)
  const moving=game.bots.find(a=>a.id===5)
  const open=helmetProfile(moving,0),close=helmetProfile(moving,1)
  assert.equal(close.radius,open.radius)
  assert.ok(Math.abs((close.top-close.bottom)-(open.top-open.bottom))<1e-6)
})

test('a second player can aim at the lowered visor from either side, but not the space above it',()=>{
  for(const id of [0,1])for(const side of [-1,1]){
    const game=createGame(2)
    game.time=6
    const p=game.players[id],a=game.players[1-id],b=game.bots[0]
    Object.assign(p,{x:0,z:0,yaw:side*Math.PI*.5})
    Object.assign(a,{x:0,z:8,yaw:0})
    Object.assign(b,{x:side*1.82,z:0,hp:0,fellAt:1})
    game.bots=[b]
    const inputs=[{},{}]
    inputs[id]={search:true}
    step(game,inputs,.45)
    const low=eyeAt(p,game)
    assert.ok(low>1.13 && low<1.2)
    assert.equal(traceAim(game,a,0,0).target,null)
    // Sample the cheek on the rendered pack pose, including its far edge.
    for(const x of [.32,.456]){
      const vis=traceAim(game,a,Math.atan2(side*x,8),Math.atan2(1.212-EYE,8))
      assert.ok(vis.head && vis.target===id)
    }
    const hip=traceAim(game,a,0,Math.atan2(.864-EYE,8))
    assert.equal(hip.target,id)
    assert.ok(!hip.head)
    step(game,[],1/60)
    const lifting=eyeAt(p,game)
    assert.ok(lifting>low && lifting<low+.06)
    step(game,inputs,1/60)
    // Progress restarts, but an incomplete return cannot jump to standing.
    assert.ok(p.search<.02 && eyeAt(p,game)<lifting+.06)
    step(game,[],.32)
    assert.equal(eyeAt(p,game),EYE)
    assert.equal(traceAim(game,a,0,0).target,id)
  }
})

test('a shot interrupting a pack search leaves from the displayed eye, including a turn or swap',()=>{
  const game=createGame()
  const [p]=game.players,[b]=game.bots
  Object.assign(p,{x:0,z:0})
  Object.assign(b,{x:0,z:-1.8,hp:0,fellAt:0})
  game.bots=[b]
  step(game,[{search:true}],.45)
  const y=eyeAt(p,game)
  assert.ok(y<1.21)
  step(game,[{fire:true,yaw:1.31}])
  const e=game.events.find(v=>v.type==='shot')
  assert.equal(e.fromY,y)
  assert.ok(!p.search && p.bend>0 && p.bodyYaw>0 && p.bodyYaw<1.31)
  step(game,[{weapon:'sr'}],.25)
  assert.equal(eyeAt(p,game),EYE)
})
