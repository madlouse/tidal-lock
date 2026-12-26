import test from 'node:test'
import assert from 'node:assert/strict'
import { createGame, step, abandon } from '../src/sim.js'
import { BOTS, CACHES, EXITS } from '../src/map.js'
import { clear, patrolClear, patrolRoute, route, tuck } from '../src/routing.js'

test('TL-04: route from every post to every cache and exit clears solid cover', () => {
  for (const from of BOTS) for (const to of [...CACHES,...EXITS]) {
    const path=route(from,to)
    assert.deepEqual(path.at(-1),to)
    let a=from
    for (const b of path) {
      const n=Math.ceil(20*Math.hypot(b.x-a.x,b.z-a.z))
      for (let i=1;i<=n;i++) {
        assert.ok(clear(a.x+(b.x-a.x)*i/n,a.z+(b.z-a.z)*i/n))
      }
      a=b
    }
  }
  assert.ok(route({x:6,z:28},{x:6,z:11}).length>1)
})

test('TL-04: a sentry recruits both wings, closes distance and takes two sight lines', () => {
  const g=createGame(1,42)
  step(g,[],10.1)
  const squad=g.bots.filter(b=>b._assignment===0)
  assert.deepEqual(squad.map(b=>b.intent).sort(),['left','push','right'])
  assert.equal(g.events.filter(e=>e.type==='radio').length,1)
  const primary=squad.find(b=>b.intent==='push')
  const positions=squad.map(b=>[b.x,b.z])
  for (let i=0;i<80;i++) {
    step(g,[],.1)
    for (const [index,b] of squad.entries()) {
      const [x,z]=positions[index]
      assert.ok(clear(b.x,b.z))
      assert.ok(Math.hypot(b.x-x,b.z-z)<=.451,'no teleport')
      positions[index]=[b.x,b.z]
    }
  }
  const p=g.players[0]
  assert.ok(Math.hypot(primary.x-p.x, primary.z-p.z)<8)
  assert.ok(squad.some(b=>b.x<-5 && b.target===0))
  assert.ok(squad.some(b=>b.x>5 && b.target===0))
  assert.ok(p.hp>0 && p.hp<100)
})

test('TL-04: behind cover a gunshot starts an investigation, never blind fire or live tracking', () => {
  const g=createGame(1,423)
  g.bots.length=1
  const bot=g.bots[0], p=g.players[0]
  Object.assign(p,{x:6,z:28})
  Object.assign(bot,{x:6,z:11})
  step(g,[{fire:true}],1/30)
  assert.equal(bot.intent,'search')
  assert.equal(bot.target,null)
  assert.deepEqual([g._reports[0].x,g._reports[0].z],[6,28])
  const twin=structuredClone(g)
  twin.players[0].x=9
  for (const match of [g,twin]) {
    step(match,[],1.2)
    assert.equal(match.bots[0].target,null)
    assert.equal(match.players[0].hp,100)
    assert.ok(!match.events.some(e=>e.who===bot.id && e.type==='shot'))
  }
  assert.deepEqual(g.bots,twin.bots,'silent movement behind a container must not affect the search')
  Object.assign(p,{x:-40,z:39})
  step(g,[],5)
  assert.equal(g._reports[0],null)
  assert.equal(bot.intent,'patrol')
})

test('TL-04: two opponents generate distinct reports and departure cancels the right one', () => {
  const g=createGame(2,42)
  step(g,[],10.2)
  for (const p of g.players) {
    assert.ok(g.bots.filter(b=>b._assignment===p.id).length>=2)
    assert.equal(g._reports[p.id].z,p.z)
  }
  abandon(g,0)
  step(g,[],.2)
  assert.equal(g._reports[0],null)
  assert.ok(g.bots.every(b=>b._assignment!==0 && b.target!==0))
  assert.ok(g.bots.some(b=>b.target===1))
})

test('TL-04: sight breaks behind a wall, a fresh sighting changes the order, the lead can fall', () => {
  const g=createGame(1,42)
  step(g,[],10.2)
  const [p]=g.players
  const lead=g.bots.find(b=>b.intent==='push')
  Object.assign(p,{x:14,z:18})
  step(g,[],.1)
  assert.equal(lead.target,null)
  assert.notEqual(g._reports[0].z,18)
  Object.assign(p,{x:0,z:27})
  step(g,[],.2)
  assert.equal(lead.target,0)
  assert.equal(g._reports[0].z,27)
  step(g,[{fire:true}],.2)
  assert.equal(lead.hp,0)
  step(g,[],1)
  assert.ok(g.bots.some(b=>b.hp && b._assignment===0 && b._side===0))
})

test('TL-04: a pair stops when sight is broken, reloading is visible and prevents shooting',()=>{
  const g=createGame(1,83)
  g.bots.length=1
  const [b]=g.bots, [p]=g.players
  p.z=27
  b._rounds=2
  for(let i=0;i<65 && !b._follow;i++)step(g,[],1/30)
  assert.equal(b._follow,true)
  assert.equal(b._rounds,1)
  const twin=structuredClone(g)
  Object.assign(twin.players[0],{x:12,z:19})
  step(twin,[],.31)
  assert.equal(twin.bots[0].target,null)
  assert.equal(twin.bots[0]._rounds,1)
  assert.equal(twin.bots[0]._follow,false)
  step(g,[],.2)
  assert.equal(b._rounds,0)
  assert.deepEqual(g.events.filter(e=>e.who===b.id).map(e=>e.type),['shot','shot','reload'])
  assert.ok(b.reload>1.5)
  const hp=p.hp
  step(g,[],1.47)
  assert.equal(p.hp,hp)
  assert.ok(b.reload>0)
  step(g,[],.18)
  assert.equal(b.reload,0)
  assert.equal(b._rounds,30)
  step(g,[],.5)
  assert.ok(b._rounds<30)
})

test('TL-04: two patrols meeting head-on slide around each other and living players',()=>{
  const game=createGame(1,7)
  const [a,b]=game.bots=game.bots.slice(2,4)
  for(const [i,bot] of [a,b].entries()) {
    const sign=i===0?1:-1
    Object.assign(bot,{x:-sign,z:34,yaw:sign*Math.PI/2,_patrolYaw:sign*Math.PI/2,_turnAt:6})
  }
  const [p]=game.players
  for(let frame=0;frame<60;frame++){
    step(game,[{forward:frame<12?-1:1}],1/30)
    for(const [u,v] of [[a,b],[p,a],[p,b]]) {
      assert.ok(Math.hypot(u.x-v.x,u.z-v.z)>=.72-1e-7,'body footprints overlap')
    }
  }
  assert.ok(a.x>b.x,'patrols should pass one another without getting stuck')
})

test('TL-04: the lead moves off its previous firing point between volleys',()=>{
  const g=createGame(1,42)
  const [b]=g.bots
  g.bots.length=1
  step(g,[],14.9)
  assert.equal(b.intent,'hold')
  const origin={x:b.x,z:b.z}
  const distinct=[]
  let wasMoving=b.moving
  for(let i=0;i<140;i++){
    const x=b.x,z=b.z
    step(g,[],1/30)
    assert.ok(Math.hypot(b.x-x,b.z-z)<=3.1/30+1e-6)
    if(wasMoving && !b.moving)distinct.push(b.x)
    wasMoving=b.moving
  }
  assert.ok(distinct.length>=2)
  assert.ok(Math.abs(distinct[0]-origin.x)>.7)
  assert.ok((distinct[0]-origin.x)*(distinct[1]-origin.x)<0)
})

test('TL-04: a guard near the corner breaks sight during a reload and reappears',()=>{
  const g=createGame(1,42)
  g.bots.length=1
  const [b]=g.bots,[p]=g.players
  Object.assign(b,{x:3.5,z:12,_rounds:2})
  p.z=20
  let hidden=false,returned=false,lastShot=0
  for(let i=0;i<210;i++){
    const reloading=b.reload>0
    step(g,[],1/30)
    assert.ok(clear(b.x,b.z))
    const shot=g.events.find(e=>e.id>lastShot && e.type==='shot')
    if(shot) {
      lastShot=shot.id
      assert.ok(!reloading && b.target===0)
    }
    if(b.intent==='cover' && b.target==null && b.reload)hidden=true
    if(hidden && b.target===0 && !b.reload && shot)returned=true
  }
  assert.ok(hidden && returned)
})

test('TL-04: a passing operator interrupts a pair and the guard turns, pursues and fires again',()=>{
  const game=createGame(2,92)
  const [b]=game.bots
  let last=0,closest=Infinity,tucked=0,refired=false
  for(let n=1;n<=132;n++){
    const drive=n<=111?{forward:1,sprint:true}:{}
    step(game,[drive,drive],1/30)
    const weight=tuck(b,game)
    const p=game.players[0]
    closest=Math.min(closest,Math.hypot(p.x-b.x,p.z-b.z))
    if(weight>.95)tucked++
    const shots=game.events.filter(e=>e.id>last && e.who===b.id && e.type==='shot')
    last=game._seq
    if(shots.length) {
      assert.ok(weight<=.06,'guard fired a raised weapon')
      if(tucked && b.moving && b.target===0 && Math.cos(b.yaw)>.9)refired=true
    }
  }
  assert.ok(closest<.8 && tucked>=10 && refired)
})

test('TL-04: bodies out of play do not suppress the guard or raise a weapon',()=>{
  const g=createGame(2)
  const [p,rival]=g.players
  Object.assign(rival,{x:p.x,z:p.z-1})
  assert.equal(tuck(p,g),1)
  rival.status='escaped'
  assert.equal(tuck(p,g),0)
  rival.status='dead'
  rival.hp=0
  assert.equal(tuck(rival,g),0)
  assert.equal(tuck(p,g),0)
})

test('TL-04: sentries route and slide around low cases without changing player sight or search',()=>{
  const g=createGame(1,1)
  const [box]=CACHES
  assert.ok(clear(box.x,box.z))
  assert.ok(!patrolClear(box.x,box.z))
  const start={x:box.x-2.5,z:box.z}
  const end={x:box.x+2.5,z:box.z}
  const path=patrolRoute(start,end)
  assert.ok(path.length>=2)
  assert.deepEqual(path.at(-1),end)
  let a=start
  for(const b of path) {
    for(let i=0;i<=80;i++)assert.ok(patrolClear(a.x+(b.x-a.x)*i/80,a.z+(b.z-a.z)*i/80))
    a=b
  }
  let closest=Infinity
  for(let n=1;n<=560;n++) {
    step(g,[{ads:n>=115 && n<192,fire:n===180||n===189,reload:n===372,forward:n>=200 && n<260?-1:0}],1/60)
    for(const b of g.bots)assert.ok(patrolClear(b.x,b.z),'guard entered case footprint at tick '+n)
    const wing=g.bots[2]
    closest=Math.min(closest,Math.hypot(wing.x-box.x,wing.z-box.z))
  }
  assert.equal(g.players[0].kills,1)
  assert.equal(g.bots[2].target,0)
  assert.ok(closest>1 && closest<1.5,'the flanker must still reach the cache')
})

test('TL-04: a stationary shooter remains visible to late arrivals after the report goes quiet',()=>{
  const g=createGame(1,1)
  const p=g.players[0]
  step(g,[],9.9)
  assert.ok(g.bots.every(b=>b.target==null))
  assert.equal(p.hp,100)
  const raid=createGame(1,1)
  for(let n=1;n<=560;n++){
    step(raid,[{ads:n>=115 && n<192,fire:n===180||n===189,reload:n===372}],1/60)
    if(n===189)assert.equal(raid.bots[2].target,null)
    if(n===300){
      assert.ok(raid.time-raid.players[0]._lastShot>.7)
      assert.equal(raid.bots[2].target,0)
    }
  }
  const stationary=raid.players[0]
  assert.equal(stationary._advanced,false)
  assert.equal(stationary.kills,1)
  assert.equal(stationary.near,'cache')
  assert.equal(raid.bots[2].target,0)
  assert.ok(stationary.hp<100)
})
