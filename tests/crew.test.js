import test from 'node:test'
import assert from 'node:assert/strict'
import {createGame,abandon,visible} from '../src/sim.js'
import {patrolClear,patrolRoute} from '../src/routing.js'
import * as T from 'three'
import {effects} from '../src/kit/effects.js'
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

test('all eight guards and both players can fire in one room frame and reuse their own flashes',()=>{
  const g=createGame(2,123,{patrol:true}),world=new T.Group(),fx=effects(world)
  const actors=[...g.players,...g.bots],eye=new T.Vector3(0,1,1)
  const mounts=actors.map(({id})=>{
    const muzzle=new T.Object3D()
    world.add(muzzle)
    muzzle.position.set(id,1,0)
    return muzzle
  })
  const lit=()=>world.children.filter(s=>s.name==='Muzzle flash' && s.visible)
  for(const t of [0,1]){
    for(const {id,weapon} of actors){
      const muzzle=mounts[id]
      muzzle.position.z=-1-t
      fx.fire({who:id,weapon,id:1+id+10*t,t,x:0,y:1,z:-12,hit:'air'},muzzle,false,0)
      fx.follow(id,muzzle)
    }
    fx.update(1/30,eye)
    assert.deepEqual(lit().map(s=>s.position.toArray()),mounts.map(m=>m.position.toArray()))
    fx.update(.15,eye)
    assert.equal(lit().length,0)
  }
})
