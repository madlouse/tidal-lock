import test from 'node:test'
import assert from 'node:assert/strict'
import { createGame, step, visible } from '../src/sim.js'
import { patrolClear, patrolRoute } from '../src/routing.js'

const pair = game => game.bots.slice(2,4)
const outside = b => Math.abs(b.x)>36
const kit = game => game.bots.map(({id,role,hp,weapon})=>({id,role,hp,weapon}))

test('solo patrols vary between the stacks and the pier without exposing a spawn or changing loot',()=>{
  for(const difficulty of ['standard','lockdown']){
    const seen=new Set(),startsOnPier=new Set()
    for(let i=1;i<=100;i++){
      const seed=23281*i
      const g=createGame(1,seed,{difficulty,patrol:true}),p=g.players[0]
      const scout=createGame(1,seed,{difficulty:'scout',patrol:true})
      const room=createGame(2,seed,{patrol:true})
      const fixed=createGame(1,seed,{difficulty})
      assert.deepEqual(kit(g),kit(fixed))
      assert.ok([...pair(scout),...pair(room)].every(b=>!outside(b)))
      assert.ok(fixed.bots.every(b=>!b._sweep))
      assert.deepEqual(pair(g),pair(createGame(1,seed,{difficulty,patrol:true})))
      const [a,b]=pair(g)
      assert.deepEqual([a.x,a.z],[-b.x,-b.z])
      seen.add(outside(a)?'pier':'stacks')
      for(const guard of [a,b]){
        assert.ok(patrolClear(guard.x,guard.z))
        assert.ok(!visible(p,guard))
        assert.ok(g.bots.every(other=>guard===other || Math.hypot(other.x-guard.x,other.z-guard.z)>1.5))
        const goal=guard._sweep.goal
        assert.ok(patrolClear(goal.x,goal.z))
        assert.ok(patrolRoute(guard,goal).length)
      }
      if(!outside(a))continue
      startsOnPier.add(a.x)
      const starts=[a,b].map(x=>[x.x,x.z])
      for(let k=0;k<68;k++)for(const game of [g,fixed])step(game,[{search:true}])
      assert.equal(p.bag.length,1)
      assert.deepEqual(p.bag,fixed.players[0].bag)
      assert.deepEqual([a,b].map(x=>[x.x,x.z]),starts)
      assert.ok([a,b].every(x=>x.target==null && !x.lock))
    }
    assert.deepEqual(seen,new Set(['stacks','pier']))
    assert.equal(startsOnPier.size,4)
  }
})

test('a passing raider has a visible approach and a wind-up on each shore at both simulation rates',()=>{
  // Cover the four starts on the shore, both approaches and both rates.
  // Follow the rail without aiming or providing the AI a target.
  for(const hz of [30,60])for(const side of [-1,1])for(const n of [1,2,9,32]){
    const seed=23281*n
    const g=createGame(1,seed,{difficulty:'lockdown',patrol:true}),p=g.players[0]
    const guard=pair(g).find(b=>Math.sign(b.x)===side)
    assert.ok(outside(guard))
    let seen,shot
    for(let i=0;i<15*hz && p.hp && shot==null;i++){
      const input=g.time<1.15?{search:true}:
        p.z<35 && p.x===0?{forward:-1,sprint:true}:
        Math.abs(p.x)<45 && p.z>34?{right:side,sprint:true}:{forward:1,sprint:true}
      const {x,z}=guard,seq=g._seq
      step(g,[input],1/hz)
      assert.ok(Math.hypot(guard.x-x,guard.z-z)*hz<=4.50001,'guard exceeded pursuit speed')
      if(guard.target===0 && seen==null){
        assert.ok(visible(guard,p),'first sight was blocked')
        seen=g.time
      }
      if(g.events.some(e=>e.id>seq && e.type==='shot' && e.who===guard.id))shot=g.time
    }
    assert.ok(seen>0 && shot>seen+.5,'no opportunity to respond to the raider')
  }
})
