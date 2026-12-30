import test from 'node:test'
import assert from 'node:assert/strict'
import { CACHES, BOUNDS, BLOCKS } from '../src/map.js'
import { createGame, step } from '../src/sim.js'
import { patrolClear, patrolRoute } from '../src/routing.js'
test('outer ring has two mirrored searchable caches and reachable shelter outside the old quay',()=>{
  assert.equal(BOUNDS,48)
  const outer=CACHES.filter(c=>Math.abs(c.x)>42)
  assert.equal(outer.length,2)
  for(const c of outer){
    assert.ok(outer.some(b=>b.x===-c.x && b.z===-c.z))
    const g=createGame(),p=g.players[0],side=Math.sign(c.x)
    const spot={x:c.x+side*1.55,z:c.z}
    assert.ok(patrolClear(spot.x,spot.z))
    assert.ok(patrolRoute(p,spot).length)
    assert.ok(BLOCKS.some(b=>b.x*side>=39 && Math.abs(b.z-c.z)<12))
    g.bots=[]
    Object.assign(p,spot)
    for(let tick=0;tick<85;tick++)step(g,[{search:true}],1/60)
    assert.ok(g.opened.includes(CACHES.indexOf(c)))
    assert.equal(p.bag.length,1)
  }
})
