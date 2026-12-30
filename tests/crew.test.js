import test from 'node:test'
import assert from 'node:assert/strict'
import {createGame,abandon,visible} from '../src/sim.js'
import {patrolClear,patrolRoute} from '../src/routing.js'
import {coordinate} from '../src/squad.js'

test('duo adds a mirrored mobile pair, seats and patrols survive a disconnect',()=>{
  assert.equal(createGame(1).bots.length,6)
  for(let seed=1;seed<=100;seed++){
    const g=createGame(2,seed,{patrol:true})
    assert.deepEqual(g.bots.map(b=>b.id),[2,3,4,5,6,7,8,9])
    const [a,b]=g.bots.slice(6)
    assert.deepEqual([a.x,a.z],[-b.x,-b.z])
    for(const r of [a,b]){
      assert.equal(r.role,'raider')
      assert.equal(r.hp,100)
      assert.ok(patrolClear(r.x,r.z))
      assert.ok(patrolRoute(r,r._sweep.goal).length)
      assert.ok(g.players.every(p=>!visible(p,r)))
      assert.ok(g.bots.every(o=>o===r || Math.hypot(o.x-r.x,o.z-r.z)>1.5))
    }
    abandon(g,0)
    assert.equal(g.bots.length,8)
  }
})
test('an unseen wing at 41 m participates in a duo radio call but never receives a free firing lock',()=>{
  for(const count of [1,2]){
    const g=createGame(count)
    const [p]=g.players
    Object.assign(p,{_advanced:true,x:0,z:0})
    const [caller,wing]=g.bots=g.bots.slice(0,2)
    Object.assign(caller,{x:0,z:8,yaw:0})
    Object.assign(wing,{x:41,z:0})
    coordinate(g,(a,b)=>a===caller && b===p,()=>{})
    assert.equal(caller.target,0)
    assert.equal(wing._assignment,count===2?0:null)
    assert.equal(wing.target,null)
    assert.equal(wing.lock,0)
  }
})
