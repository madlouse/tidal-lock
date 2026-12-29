import test from 'node:test'
import assert from 'node:assert/strict'
import { createGame, step, abandon, traceAim } from '../src/sim.js'
import { BOTS, CACHES, EXITS, STANDARD_POST } from '../src/map.js'
import { alertBanks, coordinate, clearLane, noticeRound } from '../src/squad.js'
import { takes } from './scenarios.js'
import { clear, patrolClear, patrolRoute, route, tuck } from '../src/routing.js'

test('TL-04: route from every post to every cache and exit clears solid cover', () => {
  for (const from of [...BOTS,STANDARD_POST]) for (const to of [...CACHES,...EXITS]) {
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

test('TL-04: a shot behind a guard requires a turn. A distant sound cannot supply sight',()=>{
  for(const d of [17,24,38]){
    const g=createGame(1,343)
    const b=g.bots[d===38?4:0]
    g.bots=[b]
    Object.assign(b,{x:0,z:32-d,yaw:0,_post:true})
    step(g,[{yaw:.31,fire:true}],1/60)
    assert.equal(b.target,null)
    assert.equal(b.lock,0)
    if(d<=23){
      assert.equal(b.intent,'search')
      assert.equal(g._reports[0].visual,false)
      step(g,[],.55)
      assert.equal(b.target,0)
      assert.equal(g._reports[0].visual,true)
    } else {
      step(g,[],.75)
      assert.equal(b.intent,'patrol')
      assert.equal(g._reports[0],null)
    }
  }
})

test('operators slide around both spawn cases while the centre lane stays open',()=>{
  for(const count of [1,2]){
    const game=createGame(count,6,{weapon:'sr',difficulty:'scout'})
    for(let i=1;i<=111;i++){
      const input=takes.corner.input(i/60)
      step(game,game.players.map(p=>({...input,yaw:input.yaw+p.id*Math.PI})),1/60)
      for(const p of game.players)
        assert.ok(patrolClear(p.x,p.z),'entered case at step '+i+' from bank '+p.id)
    }
    for(const p of game.players){
      assert.ok(Math.abs(p.x)>2.5 && Math.abs(p.z)<30.05)
    }
    const straight=createGame(count,13)
    step(straight,straight.players.map(()=>({search:true})),1.08)
    assert.equal(straight.opened.length,count)
    step(straight,straight.players.map(()=>({sprint:true,forward:1})),.78)
    for(const p of straight.players)assert.ok(Math.abs(p.x)<1e-7 && Math.abs(p.z)<26)
  }
})

test('radio requires sight and a second guard. A stale report cannot speak for a new recruit',()=>{
  const g=createGame(),p=g.players[0]
  g.time=11
  g.bots.length=2
  const [a,b]=g.bots
  Object.assign(a,{x:0,z:24})
  Object.assign(b,{x:0,z:-33})
  const signals=[]
  const report=(_,who,type,e)=>{if(who===-1)signals.push([type,e.target,e.call])}
  p._shotPending=true
  coordinate(g,()=>false,report)
  assert.deepEqual(signals,[])
  g.time+=.1
  coordinate(g,bot=>bot===a,report)
  assert.deepEqual(signals,[])
  g.time++
  b.z=16
  coordinate(g,()=>false,report)
  assert.deepEqual(signals,[])
  g.time++
  coordinate(g,bot=>bot===a,report)
  assert.deepEqual(signals,[['radio',0,2]])
  g.time+=1
  coordinate(g,()=>true,report)
  assert.equal(signals.length,1)
  g.time+=.5
  coordinate(g,()=>true,report)
  assert.deepEqual(signals.at(-1),['reply',0,2])
  g.time+=1
  coordinate(g,()=>true,report)
  assert.equal(signals.length,2)
  g.time+=8.1
  coordinate(g,bot=>bot===a,report)
  assert.deepEqual(signals.at(-1),['radio',0,3])
  b.hp=0
  g.time+=2
  coordinate(g,()=>true,report)
  assert.equal(signals.length,3)
  assert.equal(g._seed,1)
})

test('simultaneous radio reports address only their own player. Leaving also cancels pending speech',()=>{
  const g=createGame(2,42)
  step(g,[],10.1)
  const transmissions=Object.fromEntries(g.events.filter(e=>e.type==='radio').map(e=>[e.target,e]))
  assert.deepEqual(Object.keys(transmissions),['0','1'])
  abandon(g,0)
  step(g,[],1.64)
  const replies=g.events.filter(e=>e.type==='reply')
  assert.equal(replies.length,1)
  assert.equal(replies[0].target,1)
  assert.equal(replies[0].call,transmissions[1].call)
  assert.ok(replies[0].t>transmissions[1].t+1)
})

test('a pack seal sounds only on a successful search and never reports a player position',()=>{
  const g=createGame(),p=g.players[0]
  const watchers=()=>g.bots.filter(b=>b._watch)
  const sealed=()=>g.events.filter(e=>e.type==='loot' && e.caseId==null)
  step(g,[{search:true}],1.05)
  assert.ok(g.opened.includes(0))
  assert.equal(watchers().length,0)
  step(g)
  Object.assign(g.bots[0],{hp:0,x:1,z:32})
  step(g,[{search:true}],.95)
  assert.equal(p.near,'body')
  assert.ok(p.search>.9)
  step(g)
  assert.equal(p.search,0)
  assert.equal(sealed().length,0)
  assert.equal(watchers().length,0)
  const saved=p.bag
  p.bag=Array(6).fill(p.bag[0])
  step(g,[{search:true}],1.1)
  assert.equal(watchers().length,0)
  assert.equal(g.bots[0].looted,false)
  p.bag=saved
  step(g,[{search:true}],1.1)
  assert.equal(watchers().length,2)
  assert.equal(sealed().length,1)
  assert.equal(p.bag.length,2)
  assert.equal(g.bots[0].looted,true)
  assert.equal(g._reports[0],null)
  assert.deepEqual(watchers().map(b=>Math.sign(b._watch.z)).sort(),[-1,1])
  for(const b of watchers()){
    const post=b._watch
    assert.ok(patrolClear(post.x,post.z))
    assert.ok(EXITS.every(e=>Math.hypot(e.x-post.x,e.z-post.z)>3))
    assert.ok(patrolRoute(b,post).length)
    assert.equal(b.intent,'guard')
    assert.equal(b.target,null)
    assert.equal(b._assignment,null)
    assert.equal(b.moving,true)
  }
  step(g,[{search:true}],1.3)
  assert.equal(sealed().length,0)
  assert.equal(p.bag.length,2)
  assert.ok(!g.events.some(e=>e.type==='shot'||e.type==='radio'))
})

test('the alarm leaves ongoing pursuits alone, expires and yields to real sight on either bank',()=>{
  const g=createGame(2,23281)
  const [near,far]=g.bots
  near._assignment=0
  far.target=1
  alertBanks(g)
  assert.ok(!near._watch && !far._watch)
  const relief=g.bots.filter(b=>b._watch)
  assert.equal(relief.length,2)
  const [a,b]=relief
  for(const p of g.players)p._advanced=true
  const seen=[]
  const report=(...args)=>seen.push(args)
  g.time=2
  alertBanks(g)
  assert.deepEqual(g.bots.filter(x=>x._watch).map(x=>x.id),relief.map(x=>x.id))
  const prior={...b._watch}
  assert.equal(prior.until,14)
  const guest=g.players[1]
  Object.assign(guest,{x:a.x,z:a.z-2})
  coordinate(g,()=>false,report)
  assert.equal(a.target,null)
  assert.ok(a._watch)
  assert.equal(g._reports[1],null)
  coordinate(g,(who,p)=>who===a && p===guest,report)
  assert.equal(a.target,1)
  assert.equal(a._watch,null)
  assert.equal(a._assignment,1)
  assert.equal(b._assignment,null)
  assert.deepEqual(b._watch,prior)
  g.time=14.1
  coordinate(g,()=>false,report)
  assert.equal(b._watch,null)
  assert.equal(b._assignment,null)
  const hard=createGame(1,23281,{difficulty:'lockdown'})
  alertBanks(hard)
  assert.ok(!hard.bots.find(q=>q._post)._watch)
})

test('a held crate search cannot open an adjacent guard pack even when the meeting point changes',()=>{
  const g=createGame(),p=g.players[0],b=g.bots[0]
  Object.assign(b,{hp:0,x:2.43,z:32})
  const hold=(dt,more={})=>step(g,[{search:true,...more}],dt)
  hold(2.3)
  assert.equal(p.near,'body')
  assert.equal(p.releaseSearch,true)
  assert.equal(p.search,0)
  assert.equal(p.bag.length,1)
  assert.equal(b.looted,false)
  hold(.4,{right:-1})
  assert.equal(p.near,null)
  hold(.4,{right:1})
  hold(1.1)
  assert.equal(p.releaseSearch,true)
  assert.equal(b.looted,false)
  step(g)
  assert.equal(p.releaseSearch,false)
  hold(.98)
  assert.equal(b.looted,false)
  hold(.05)
  assert.equal(p.bag.length,2)
  assert.equal(b.looted,true)
  assert.ok(g.events.some(e=>e.type==='loot' && e.caseId==null))
})

test('a second operator picking up a contested crate cannot trigger a pack for the other player',()=>{
  const g=createGame(2),[a,b]=g.players
  Object.assign(b,{x:a.x,z:a.z})
  Object.assign(g.bots[0],{hp:0,x:2.43,z:32})
  const both=[{search:true},{search:true}]
  step(g,both,2.3)
  assert.equal(a.bag.length,1)
  assert.equal(b.bag.length,0)
  assert.ok(a.releaseSearch && b.releaseSearch)
  assert.equal(g.bots[0].looted,false)
  step(g,[both[0],{}])
  step(g,both,1.1)
  assert.equal(g.bots[0].looted,true)
  assert.equal(b.bag.length,1)
  assert.equal(a.bag.length,1)
})

function lane(i=0) {
  const g=createGame(1,12), p=g.players[0]
  const [rear,front]=g.bots=[g.bots[i],g.bots[1]]
  g.time=21
  Object.assign(p,{z:23,_advanced:true})
  Object.assign(rear,{z:i===2?4:0,x:0,yaw:Math.PI,brace:1,_fireAt:0,target:0,_assignment:0})
  Object.assign(front,{z:14,x:0,yaw:Math.PI,brace:1,_fireAt:100,target:0,_assignment:0})
  return {g,p,rear,front}
}

test('J16: all three guards lower the weapon, step out of a blocked lane and reacquire',()=>{
  for(const i of [0,2,4]){
    const {g,p,rear,front}=lane(i)
    const rounds=rear._rounds
    assert.equal(traceAim(g,rear,Math.PI,-.017).target,front.id)
    step(g,[{}],1/30)
    assert.equal(rear.holdFire,true)
    assert.equal(rear._rounds,rounds)
    assert.equal(rear.lock,0)
    assert.ok(!g.events.some(e=>e.type==='shot'))
    let glint=false
    for(let frame=0;frame<100 && rear._rounds===rounds;frame++){
      step(g,[{}],1/30)
      if(rear.lock>.6)glint=true
      if(rear.holdFire)assert.equal(rear._rounds,rounds)
      assert.ok(patrolClear(rear.x,rear.z))
      assert.equal(front.hp,100)
    }
    assert.equal(rear.holdFire,false)
    assert.ok(Math.abs(rear.x)>1)
    assert.equal(rear._rounds,rounds-1)
    assert.equal(glint,i===4)
    assert.equal(g.events.find(e=>e.type==='shot' && e.who===rear.id)?.target,p.id)
  }
})

test('J16: a frozen bearing or a lost target cannot fire through the squad',()=>{
  const {g,p,rear,front}=lane(4)
  rear.lock=.995
  rear._aim={x:p.x,z:p.z,rise:0}
  p.x=1.5
  const current=Math.atan2(p.x-rear.x,rear.z-p.z)
  assert.equal(traceAim(g,rear,current,-.017).target,p.id)
  step(g,[{}],1/30)
  assert.equal(rear.lock,0)
  assert.equal(rear.cycle,0)
  assert.equal(rear.holdFire,true)
  assert.equal(rear._rounds,5)
  assert.equal(front.hp,100)
  assert.ok(!g.events.some(e=>e.type==='shot'))
  Object.assign(p,{x:6,z:29})
  step(g,[{}],1/30)
  assert.equal(rear.target,null)
  assert.equal(rear._shift,null)
  assert.equal(rear.holdFire,false)
})

test('J16: no route cancels a burst, dead or more distant teammates do not block',()=>{
  const {g,p,rear,front}=lane()
  Object.assign(rear,{_burst:1,_follow:true})
  clearLane(g,rear,p,front,()=>false)
  assert.ok(!rear._shift && !rear._follow && !rear._burst)
  assert.ok(rear._fireAt>g.time && rear._fireAt<g.time+.5)
  for(const state of [{hp:0},{hp:100,z:27},{z:14,x:1}]){
    Object.assign(front,state)
    assert.equal(traceAim(g,rear,Math.PI,-.017).target,p.id)
  }
})

test('J16: an incoming round from beyond earshot gives a bearing, never an instant lock',()=>{
  for(const i of [0,2,4]){
    const g=createGame(1,343), b=g.bots[i]
    g.bots=[b]
    const z=i===4?-6:6
    Object.assign(b,{x:i===2?0:.82,z,yaw:0,_post:i===4})
    step(g,[{fire:true}],1/30)
    assert.equal(b.hp<100,i===2)
    assert.equal(b.target,null)
    assert.equal(b.intent,'search')
    assert.ok(!g._reports[0])
    assert.ok(Math.abs(b._sound.point.z-z-(i===4?0:5))<.01)
    step(g,[{}],.7)
    assert.equal(b.target,0)
    assert.equal(b._sound,null)
    assert.equal(b.lock,0)
    if(i===4)assert.equal(b.z,z)
  }
})

test('J16: an interrupted or high shot stays quiet and a blind search expires at its original bearing',()=>{
  const g=createGame(1,343), p=g.players[0], b=g.bots[0]
  g.bots=[b]
  Object.assign(b,{x:.82,z:6,yaw:0,_post:false})
  const round={who:0,fromX:0,fromY:1.55,fromZ:p.z,x:0,y:1.45,z:10}
  for(const change of [{},{z:0,y:5},{z:0,x:-4}]){
    noticeRound(g,p,{...round,...change})
    assert.ok(!b._sound)
  }
  step(g,[{fire:true}],1/30)
  const point={...b._sound.point}
  Object.assign(p,{x:7,z:30})
  step(g,[{}],2)
  assert.deepEqual(b._sound.point,point)
  assert.ok(b.z>9 && !g._reports[0])
  step(g,[{}],1.6)
  assert.equal(b._sound,null)
  assert.equal(b.target,null)
  assert.equal(p.hp,100)
  assert.ok(!g._reports[0])
})

test('solo standard opens the post before its first shot and the wall breaks its lock',()=>{
  const game=createGame(1,23281),[p]=game.players,b=game.bots[4]
  const aim=()=>traceAim(game,p,Math.atan2(b.x-p.x,p.z-b.z),0).target
  assert.deepEqual({x:b.x,z:b.z},STANDARD_POST)
  assert.notEqual(aim(),b.id)
  step(game,[{search:true}],68/60)
  for(let i=0;i<300 && !b.lock;i++)step(game,[{forward:1,sprint:true}])
  assert.ok(b.lock>0 && p.hp>37 && p.z>0)
  assert.equal(aim(),b.id)
  assert.ok(game.events.some(e=>e.who===b.id && e.type==='glint'))
  step(game,[{right:1}],.36)
  assert.equal(b.lock,0)
  assert.notEqual(aim(),b.id)
  assert.equal(game.events.some(e=>e.who===b.id && e.type==='shot'),false)
  assert.equal(p.rounds,0)
  for(const other of [createGame(1,23281,{difficulty:'scout'}),createGame(2,23281)]){
    const {x,z}=other.bots[4]
    assert.deepEqual({x,z},BOTS[4])
  }
})
