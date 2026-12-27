import assert from 'node:assert/strict'
import test from 'node:test'
import { createGame, EYE, helmetProfile, step, traceAim } from '../src/sim.js'
import { takes } from './scenarios.js'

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
