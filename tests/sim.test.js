import test from 'node:test'
import assert from 'node:assert/strict'
import { createGame, step, abandon } from '../src/sim.js'
import { CACHES, EXITS, BOUNDS } from '../src/map.js'
import { angleAt, releaseAt, caseContact } from '../src/cases.js'
import { patrolClear } from '../src/routing.js'

function besideCase(p,index){
  const {x,z}=CACHES[index]
  Object.assign(p,{x,z:z-1.45*Math.sign(z)})
  assert.ok(patrolClear(p.x,p.z))
}

function close(actual, expected) {
  assert.ok(Math.abs(actual - expected) < 1e-6, expected + ' expected, got ' + actual)
}

// Isolate rules that should never depend on the outcome of a firefight.
function quiet(count = 1) {
  const game = createGame(count, 729)
  game.bots = []
  return game
}

test('J1: fresh match → search → guard down → run → extract, 30 and 60 Hz', () => {
  for (const rate of [30, 60]) {
    for (const seed of [1, 275, 31415, 928271]) {
      const game = createGame(1, seed)
      const player = game.players[0]
      const play = (seconds, input) => {
        for (let i=0; i<seconds*rate; i++) step(game, [input], 1/rate)
      }
      assert.equal(game.bots.length, 6)
      assert.equal(player.near, 'cache')
      play(1, {search:true})
      assert.equal(player.bag.length, 1)
      assert.ok(player.value > 0)
      assert.equal(player.value, player.bag[0].value)
      play(.2, {fire:true})
      assert.equal(player.kills, 1)
      play(.2, {yaw:-.0414})
      play(.2, {fire:true,yaw:-.0414})
      assert.equal(player.kills, 2)
      play(8.5, {forward:1, sprint:true,yaw:0})
      assert.ok(player.inExit)
      assert.equal(player.status, 'alive')
      play(3, {})
      assert.equal(player.status, 'escaped')
      assert.equal(player.extract, 1)
      assert.ok(player.hp > 0)
      const terminal = structuredClone(game)
      abandon(game, 0)
      play(1, {fire:true})
      assert.deepEqual(game, terminal)
    }
  }
})

test('J2: releasing, moving away or switching sources cancels the search', () => {
  const g = quiet(), p = g.players[0]
  const search = seconds => step(g, [{search:true}], seconds)
  search(.75)
  close(p.search, .75)
  step(g)
  assert.equal(p.search, 0)
  search(.5)
  step(g, [{search:true, right:1}], 1)
  assert.equal(p.near, null)
  assert.equal(p.search, 0)
  besideCase(p,0)
  search(.6)
  besideCase(p,1)
  search(.6)
  assert.deepEqual(g.opened, [])
  close(p.search, .6)
  search(2)
  assert.deepEqual(g.opened, [1])
  assert.equal(p.bag.length, 1)
  assert.equal(p.near, null)
})

test('J2: six items fill the bag without consuming a seventh source', () => {
  const g = quiet(), p = g.players[0]
  for (const cache of CACHES.slice(0,7)) {
    step(g,[{}]) // release before opening a sealed box
    Object.assign(p, cache)
    step(g, [{search:true}], 1)
  }
  assert.equal(p.bag.length, 6)
  assert.equal(p.value, p.bag.reduce((sum,x) => sum+x.value, 0))
  assert.deepEqual(g.opened, [0,1,2,3,4,5])
  assert.equal(p.near, 'cache')
  assert.equal(p.search, 0)
})

test('J2: only the assigned exit with loot counts, leaving resets progress', () => {
  const g = quiet(), p = g.players[0]
  Object.assign(p, EXITS[0])
  step(g, [], 4)
  assert.ok(p.inExit)
  assert.equal(p.extract, 0)
  besideCase(p,0)
  step(g, [{search:true}], 1)
  Object.assign(p, EXITS[1])
  step(g, [], 4)
  assert.equal(p.inExit, false)
  assert.equal(p.extract, 0)
  Object.assign(p, EXITS[0])
  step(g, [], 2.8)
  close(p.extract, 2.8/3)
  p.x = 3.01
  step(g)
  assert.equal(p.extract, 0)
  p.x = 3
  step(g, [], 2.99)
  assert.equal(p.status, 'alive')
  step(g, [], .01)
  assert.equal(p.status, 'escaped')
})

test('J3: aimed shots resolve nearest target, head bonus and searchable remains', () => {
  const g = createGame(), p = g.players[0]
  step(g, [{fire:true, pitch:-.03}], .1)
  assert.equal(g.bots[0].hp, 66)
  assert.equal(g.bots[1].hp, 100)
  const body = g.events.find(e => e.type === 'shot')
  assert.equal(body.target, 2)
  assert.ok(!body.head)
  assert.equal(body.damage, 34)
  step(g, [{fire:true, pitch:0}], .1)
  const shot = g.events.at(-1)
  assert.equal(shot.damage, 68)
  assert.ok(shot.head && shot.kill)
  assert.equal(p.kills, 1)
  step(g, [{forward:1}], 3.4)
  assert.equal(p.near, 'body')
  step(g, [{search:true}], 2)
  assert.ok(g.bots[0].looted)
  assert.equal(p.bag.length, 1)
  assert.equal(p.near, null)
})

test('J3: 10 Hz, finite ammo, manual reload, partial reserve, healing lockout', () => {
  const g = quiet(), p = g.players[0]
  step(g, [{fire:true}], 1)
  assert.equal(p.mag, 20)
  step(g, [{fire:true}], 2.1)
  assert.equal(p.mag, 0)
  assert.equal(p.reserve, 90)
  step(g, [{reload:true, fire:true}], 1.5)
  assert.equal(p.mag, 0)
  close(p.reload, .1)
  step(g, [], .1)
  assert.equal(p.mag, 30)
  assert.equal(p.reserve, 60)
  p.mag = 12
  p.reserve = 5
  step(g, [{reload:true}], 1.6)
  assert.equal(p.mag, 17)
  assert.equal(p.reserve, 0)
  step(g, [{heal:true}], .1)
  assert.equal(p.heal, 0)
  p.hp = 43
  step(g, [{heal:true, fire:true}], 2)
  assert.equal(p.mag, 17)
  assert.equal(p.hp, 93)
  assert.equal(p.meds, 1)
  step(g, [{heal:true}], 2)
  assert.equal(p.hp, 100)
  assert.equal(p.meds, 0)
  p.hp = 5
  step(g, [{heal:true}], 2)
  assert.equal(p.hp, 5)
})

test('J3: keep the rifle down across held treatment without spending a kit early',()=>{
  for(const hz of [30,60,120]){
    const g=quiet(),p=g.players[0]
    p.hp=1
    for(let i=1;i<=4*hz;i++){
      step(g,[{heal:true,fire:true}],1/hz)
      assert.equal(p.hp,i<2*hz?1:i<4*hz?51:100)
      assert.equal(p.meds,2-Math.floor(i/(2*hz)))
      if(i>=hz && i<=3*hz)assert.equal(p.healPose,1)
      assert.equal(p.mag,30)
    }
    assert.equal(p.healPose,0)
  }
  const g=quiet(),p=g.players[0]
  p.hp=5
  step(g,[{heal:true}],1.62)
  step(g,[],.38)
  assert.equal(p.healPose,0)
  assert.equal(p.meds,1)
  step(g,[{fire:true}])
  assert.equal(p.mag,29)
})

test('J3: a queued switch or the last kit ends the treatment pose without a stray round',()=>{
  for(const queue of [false,true]){
    const g=quiet(),p=g.players[0]
    p.hp=1
    p.meds=queue?2:1
    step(g,[{heal:true}],1.75)
    assert.equal(p.healPose,1)
    step(g,[{heal:true,weapon:queue?'sr':undefined,fire:true}],.25)
    assert.deepEqual([p.hp,p.meds,p.heal,p.healPose,p.mag],[51,queue?1:0,0,0,30])
    assert.equal(p.swap,0)
    step(g,[{heal:true,fire:true}])
    assert.equal(p.heal,0)
    if(queue){
      assert.equal(p.next,'sr')
      assert.ok(p.swap>0)
      assert.equal(p.mag,30)
      assert.ok(!g.events.some(e=>e.type==='shot'))
    }else assert.equal(p.mag,29)
  }
})

test('J3: sight, projectiles and movement respect the same solid cover', () => {
  const g = createGame(), p = g.players[0]
  g.bots.length = 1
  const guard = g.bots[0]
  Object.assign(p, {x:6,z:28})
  Object.assign(guard, {x:6,z:11})
  step(g, [{fire:true,forward:1}], 1)
  assert.equal(guard.hp, 100)
  assert.equal(guard.target, null)
  assert.ok(p.z >= 25.36 - 1e-6 && p.z < 25.6)
  const first = g.events.find(e => e.type === 'shot')
  assert.equal(first.target, null)
  close(first.z, 25)
  Object.assign(p, {x:0,z:14})
  Object.assign(guard, {x:0,z:11})
  step(g)
  assert.equal(guard.target, 0)
  assert.equal(g.events.at(-1).type, 'alert')
  Object.assign(p, {x:6,z:28})
  Object.assign(guard, {x:6,z:11})
  step(g, [], 2)
  assert.equal(guard.target, null)
  assert.equal(p.hp, 100)
})

test('J3: stationary player gets a grace period, warning, damage and a single death', () => {
  const g = createGame(), p = g.players[0]
  step(g, [{search:true}], 1)
  step(g, [], 9.1)
  assert.ok(g.events.some(e => e.type === 'alert' && e.target === 0))
  step(g, [], 4.8)
  assert.equal(p.hp, 100)
  step(g, [], 90)
  assert.equal(p.status, 'dead')
  assert.equal(p.hp, 0)
  assert.equal(p.bag.length, 1) // recap only
  assert.equal(g.events.filter(e => e.type === 'end').length, 1)
})

test('J3: timeout wins at the hard deadline even with loot in hand', () => {
  const g = quiet(), p = g.players[0]
  step(g, [{search:true}], 1)
  step(g, [], 176)
  Object.assign(p, EXITS[0])
  step(g, [], 3)
  assert.equal(g.left, 0)
  assert.equal(p.status, 'timeout')
  assert.equal(p.extract, 0)
})

test('J4: two players cannot claim the same cache, remaining player can extract', () => {
  const g = quiet(2), [a,b] = g.players
  besideCase(b,0)
  step(g, [{search:true}, {search:true}], 1)
  assert.equal(a.bag.length, 1)
  assert.equal(b.bag.length, 0)
  assert.equal(b.near, null)
  assert.deepEqual(g.opened, [0])
  abandon(g, 0)
  abandon(g, 0)
  assert.equal(a.status, 'abandoned')
  assert.equal(g.events.filter(e => e.type === 'end').length, 1)
  besideCase(b,1)
  step(g, [{}, {search:true}], 1)
  step(g, [{}, {forward:1,sprint:true}], 8.25)
  step(g, [], 3)
  assert.equal(b.status, 'escaped')
  assert.equal(a.status, 'abandoned')
})

test('J3: a fatal hit during treatment interrupts just the active dressing',()=>{
  for(const complete of [false,true]){
    const g=quiet(2),b=g.players[1]
    step(g,[],5)
    b.hp=5
    step(g,[{},{heal:true}],complete?2:1.85)
    assert.equal(b.meds,complete?1:2)
    assert.equal(b.hp,complete?55:5)
    step(g,[{fire:true}],.3)
    assert.equal(b.status,'dead')
    assert.equal(!!b.defeatedBy.interruptedHeal,!complete)
    assert.equal(b.meds,complete?1:2)
    assert.equal(b.heal,0)
    assert.equal(b.healPose,0)
    assert.equal(g.players[0].kills,1)
  }
})

test('J4: PvP damage and one-time kill accounting, dead player cannot act', () => {
  const g = quiet(2), [a,b] = g.players
  step(g, [], 5)
  step(g, [{fire:true}], .2)
  assert.equal(b.status, 'dead')
  assert.equal(a.kills, 1)
  const frozen = structuredClone(b)
  step(g, [{fire:true}, {fire:true,forward:1,heal:true}], 1)
  assert.deepEqual(b, frozen)
  assert.equal(a.kills, 1)
  assert.equal(a.hp, 100)
})

test('J4: five-second PvP grace protects both clients while AI targets are live', () => {
  const g = createGame(2)
  step(g, [{fire:true}, {fire:true}], .8)
  assert.equal(g.bots[0].hp, 0)
  assert.equal(g.bots[1].hp, 0)
  assert.ok(g.players.every(p => p.hp === 100))
  step(g, [], 4)
  step(g, [{fire:true}, {fire:true}], .1)
  assert.ok(g.players.every(p => p.hp === 100))
  step(g, [], .1)
  step(g, [{fire:true}, {fire:true}], .1)
  assert.ok(g.players.every(p => p.hp === 32))
})

test('J4: moving across the lane evades a stale aim, correcting the aim scores a hit', () => {
  const g = quiet(2), [a,b] = g.players
  step(g, [], 5)
  const strafe = {right:1}
  step(g, [{}, strafe], .5)
  step(g, [{fire:true}, strafe], .1)
  assert.equal(b.hp, 100)
  assert.equal(g.events.at(-1).target, null)
  const yaw = Math.atan2(b.x-a.x, a.z-b.z)
  step(g, [{fire:true, yaw}, strafe], .1)
  assert.equal(b.hp, 32)
  assert.equal(g.events.at(-1).target, 1)
  assert.ok(b.moving)
})

test('Movement is normalized, respects facing, ADS and boundaries', () => {
  const g = quiet(), p = g.players[0]
  step(g, [{right:1, forward:1}], .2)
  close(Math.hypot(p.x,p.z-32),1)
  const x = p.x
  step(g, [{forward:1, yaw:Math.PI/2, ads:true, sprint:true}], 1)
  close(p.x-x, 3)
  assert.ok(!p.sprint && p.ads)
  Object.assign(p,{x:0,z:32})
  step(g, [{yaw:Math.PI,forward:1, sprint:true}], 2)
  assert.ok(p.z <= BOUNDS-.36 && p.z > BOUNDS-.7)
  step(g, [{forward:NaN, yaw:Infinity, pitch:NaN}], 1)
  assert.ok([p.x,p.z,p.yaw,p.pitch].every(Number.isFinite))
})

test('Seeded replays match, events have increasing IDs and expire', () => {
  const replay = () => {
    const game = createGame(2, 57)
    step(game, [{search:true},{search:true}], 1)
    step(game, [{fire:true},{fire:true}], .15)
    return game
  }
  const g = replay()
  assert.deepEqual(g, replay())
  const ids = g.events.map(e => e.id)
  assert.deepEqual(ids, ids.map((_,i) => i+1))
  step(g, [], 1.1)
  // Responding guards can acquire sight while the first shots age out.
  // No entry from the initial sequence may survive its one-second lifetime.
  assert.ok(g.events.every(e=>e.id>ids.at(-1) && e.t>=g.time-1))
  step(g, [{reload:true}])
  assert.ok(g.events.at(-1).id > ids.at(-1))
})

test('case clears its clasps before pickup, reverses on release and grants no partial reward',()=>{
  for(const hz of [24,30,60,120]){
    const g=quiet(),p=g.players[0]
    const hold={search:true}
    const {x,z}=CACHES[0]
    const lid=()=>caseContact(g,{x,z:z-2},1.3,0,0,1,3)
    const angle=()=>angleAt(g.time,g.openedAt[0])
    step(g,[hold],.57)
    assert.equal(g.openedAt[0],null)
    step(g,[hold],.078)
    assert.ok(releaseAt(g.time,g.openedAt[0])<-.45)
    assert.ok(!angle() && !lid())
    step(g,[hold],.235)
    assert.ok(angle()<-1.6 && lid()?.lid)
    assert.ok(!p.value && !g.opened.length)
    let last=angle()
    for(let i=0;i<=hz*.46;i++){
      step(g,[],1/hz)
      assert.ok(angle()>=last && angle()-last<.54)
      last=angle()
    }
    assert.equal(g.openedAt[0],null)
    assert.equal(lid(),null)
    assert.ok(!p.value && !p.bag.length && !g.opened.length)
    for(let i=1;i<=hz;i++){
      step(g,[hold],1/hz)
      assert.equal(p.bag.length,Number(i===hz))
    }
    close(angle(),-1.86)
    assert.ok(lid().lid)
    assert.equal(g.events.filter(e=>e.type==='unlock').length,1)
    assert.equal(g.events.filter(e=>e.type==='loot').length,1)
  }
})

test('two searches share the physical lid but progress belongs to each hand',()=>{
  const g=quiet(2),[a,b]=g.players
  besideCase(b,0)
  const hold={search:true}
  step(g,[hold],.21)
  step(g,[hold,hold],.698)
  const leading=angleAt(g.time,g.openedAt[0])
  assert.ok(leading<-1.6)
  step(g,[{},hold],.05)
  const returning=angleAt(g.time,g.openedAt[0])
  assert.ok(returning>leading && returning<0)
  assert.ok(!a.value && !b.value && !g.opened.length)
  step(g,[{},hold],.252)
  assert.equal(a.bag.length,0)
  assert.equal(b.bag.length,1)
  assert.deepEqual(g.opened,[0])
  assert.equal(g.events.filter(e=>e.type==='unlock').length,1)
  close(angleAt(g.time,g.openedAt[0]),-1.86)
})
