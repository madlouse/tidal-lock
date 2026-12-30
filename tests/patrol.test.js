import test from 'node:test'
import assert from 'node:assert/strict'
import {createGame,step,visible} from '../src/sim.js'
import {patrolClear,patrolRoute} from '../src/routing.js'

const raid=(seed,n=1)=>createGame(n,seed,{patrol:true})
test('one hundred repeatable, screened deployments with reachable goals and no random loot drift',()=>{
  const starts=new Set()
  for(let seed=1;seed<=100;seed++){
    const g=raid(seed),p=g.players[0],fixed=createGame(1,seed)
    assert.deepEqual(g.bots,raid(seed).bots)
    starts.add(g.bots[0].x+','+g.bots[0].z)
    for(const b of g.bots){
      assert.ok(patrolClear(b.x,b.z))
      assert.equal(visible(p,b),false,'uncovered guard '+b.id)
      if(b._sweep)assert.ok(patrolRoute(b,b._sweep.goal).length)
    }
    for(let i=0;i<65;i++)for(const game of [g,fixed])step(game,[{search:true}])
    assert.equal(p.bag.length,1)
    assert.deepEqual(p.bag,fixed.players[0].bag)
    assert.ok(g.bots.every(b=>b.target===null && !b.lock))
    const room=raid(seed,2)
    for(let i=2;i<6;i+=2){
      const a=room.bots[i],b=room.bots[i+1]
      assert.deepEqual([a.x,a.z],[-b.x,-b.z])
      assert.ok(room.players.every(p=>!visible(p,a) && !visible(p,b)))
    }
  }
  assert.equal(starts.size,4)
})
test('advancing encounters patrols at varying distances with no teleport or damage before contact',()=>{
  const distances=new Set()
  for(let seed=1;seed<=100;seed++){
    const g=raid(seed),p=g.players[0]
    let seen=false
    for(let i=0;i<300;i++){
      const before=g.bots.map(({x,z})=>({x,z}))
      step(g,[{forward:1,sprint:true}])
      g.bots.forEach((b,j)=>assert.ok(Math.hypot(b.x-before[j].x,b.z-before[j].z)<.13))
      if(g.bots.some(b=>b.target===0)){
        assert.equal(p.hp,100)
        assert.ok(p.z<28)
        distances.add(Math.round(32-p.z))
        seen=true
        break
      }
    }
    assert.ok(seen)
  }
  assert.ok(distances.size>=2)
})
