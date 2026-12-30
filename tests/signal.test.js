import test from 'node:test'
import assert from 'node:assert/strict'
import {createGame,step,abandon,visible} from '../src/sim.js'
import {alertBanks,coordinate,inspectSeal,RELAY_TIME} from '../src/squad.js'
import {patrolClear} from '../src/routing.js'

// One caller, two wings and one free reserve. Isolate whom the caller
// actually sees from what is already on the team's radio.
function contact(){
  const g=createGame(1,42)
  const [p]=g.players
  const [wing,caller,other,reserve]=g.bots=g.bots.slice(0,4)
  Object.assign(p,{x:0,z:1,_advanced:true})
  for(const [b,x,z] of [[caller,0,-8],[wing,2,12],[other,-2,13],[reserve,0,-20]]){
    Object.assign(b,{x,z,yaw:z<0?Math.PI:0})
    assert.ok(patrolClear(x,z))
  }
  const events=[]
  const at=(time,...eyes)=>{
    g.time=time
    coordinate(g,(b,target)=>target===p && eyes.includes(b),
      (_,who,type,data)=>events.push({who,type,...data}))
  }
  const relays=()=>events.filter(e=>e.type==='relay')
  return {g,p,wing,caller,reserve,at,events,relays}
}

test('one extra investigation per contact, without a fourth live order or a firing lock',()=>{
  const {g,p,caller,reserve,at,events,relays}=contact()
  at(0,caller)
  assert.equal(caller.callProgress,0)
  assert.equal(g.bots.filter(b=>b._assignment===0).length,3)
  at(RELAY_TIME/2,caller)
  assert.ok(Math.abs(caller.callProgress-.5)<.001)
  p.z=2
  at(RELAY_TIME,caller)
  assert.deepEqual(relays(),[{who:-1,type:'relay',target:0}])
  assert.equal(caller.callProgress,null)
  const post={...reserve._watch}
  assert.deepEqual([post.x,post.z],[p.x,p.z])
  p.z=4
  at(3,caller)
  assert.equal(g._reports[0].z,4)
  assert.deepEqual(reserve._watch,post)
  assert.equal(reserve.target,null)
  assert.equal(reserve._assignment,null)
  assert.equal(reserve.lock,0)
  at(7,caller)
  at(post.until-.01,caller)
  assert.deepEqual(reserve._watch,post)
  at(post.until,caller)
  assert.equal(reserve._watch,null)
  assert.equal(relays().length,1)
  assert.equal(events.filter(e=>e.type==='radio').length,1)
  assert.equal(events.filter(e=>e.type==='reply').length,1)
})

test('a wing keeping sight cannot finish an interrupted call, even when the operator reacquires',()=>{
  const {caller,wing,at,relays}=contact()
  at(0,caller)
  at(1.5,wing)
  assert.equal(caller.callProgress,null)
  at(1.6,caller,wing)
  assert.equal(caller.callProgress,0)
  at(3.18,caller,wing)
  assert.equal(relays().length,0)
  at(3.21,caller,wing)
  assert.equal(relays().length,1)
})

test('a second operator has to start over when taking the same report',()=>{
  const {caller,wing,at,relays}=contact()
  wing.role='signal'
  at(0,caller)
  at(1,caller,wing)
  assert.ok(caller.callProgress>0)
  assert.equal(wing.callProgress,undefined)
  at(1.5,wing)
  assert.equal(wing.callProgress,0)
  assert.equal(caller.callProgress,null)
  at(RELAY_TIME,wing)
  assert.equal(relays().length,0)
  at(1.5+RELAY_TIME,wing)
  assert.equal(relays().length,1)
})

test('an interrupted link cannot spend a dead, busy, distant or posted reserve',()=>{
  for(const cancel of [
    ({caller})=>{caller.hp=0}, ({g})=>abandon(g,0),
    ({reserve})=>{reserve.hp=0}, ({reserve})=>{reserve._post=true},
    ({reserve})=>{reserve._sound={until:4}},
    ({reserve})=>{reserve._watch={seal:4,until:10}},
    ({reserve})=>{reserve.z=45},
  ]){
    const fixture=contact()
    const {at,caller,relays,reserve}=fixture
    at(0,caller)
    assert.equal(caller.callProgress,0)
    cancel(fixture)
    at(1.55,caller)
    at(2,caller)
    assert.equal(relays().length,0)
    assert.equal(reserve._watch?.relay,undefined)
    if(caller.hp)assert.equal(caller.callProgress,null)
  }
})

test('hearing alone, a lone caller or the original patrol do not advertise an extra dispatch',()=>{
  for(const mode of ['noise','lone','patrol']){
    const {g,p,at,caller,wing,relays}=contact()
    if(mode==='lone')g.bots=[caller]
    for(const t of [0,1,2]){
      if(mode==='noise'){p._shotPending=true;at(t)}
      else at(t,mode==='lone'?caller:wing)
      assert.equal(caller.callProgress,undefined)
    }
    assert.equal(relays().length,0)
  }
})

test('a seal, direct sight or target exit ends a stale investigation',()=>{
  for(const reason of ['seal','sight','exit']){
    const {g,caller,reserve,at}=contact()
    at(0,caller)
    at(RELAY_TIME,caller)
    assert.equal(reserve._watch.relay,0)
    if(reason==='seal'){
      inspectSeal(g,5)
      assert.equal(reserve._watch.seal,5)
    }else{
      if(reason==='exit')abandon(g,0)
      at(2,reserve)
      assert.equal(reserve.target,reason==='exit'?null:0)
      assert.equal(reserve._watch,null)
    }
  }
})

test('a fresh bank alarm replaces the investigation and clears its old path',()=>{
  const {g,caller,reserve,at}=contact()
  at(0,caller)
  at(RELAY_TIME,caller)
  assert.equal(reserve._watch.relay,0)
  reserve._path=[{x:0,z:-8}]
  alertBanks(g)
  assert.equal(reserve._watch.relay,undefined)
  assert.ok(reserve._watch.z<-25)
  assert.equal(reserve._path,null)
})

test('the same sprint sends a patrol or breaks line of sight at the container corner',()=>{
  for(const escape of [false,true]){
    const g=createGame(1,42),[p]=g.players,caller=g.bots[1]
    const run=input=>step(g,[{forward:1,sprint:true,...input}],1/30)
    while(g.time<5 && caller.callProgress==null)run()
    assert.equal(caller.callProgress,0)
    const start=g.time
    while(g.time-start<.9)run({right:escape?1:0})
    assert.equal(visible(caller,p),!escape)
    assert.equal(caller.callProgress==null,escape)
    while(g.time-start<RELAY_TIME+.15)run({right:escape?1:0})
    const reports=g.events.filter(e=>e.type==='relay')
    assert.equal(reports.length,escape?0:1)
    if(escape){
      // The same diagonal emerges from behind the stack. A new call
      // starts at zero even though the wing kept reporting the player.
      assert.equal(caller.target,0)
      assert.ok(caller.callProgress>=0 && caller.callProgress<.1)
      continue
    }
    assert.ok(Math.abs(reports[0].t-start-RELAY_TIME)<1e-6)
    const guard=g.bots.find(b=>b._watch?.relay===0)
    assert.ok(guard.moving && guard.intent==='guard')
    assert.equal(guard.target,null)
    assert.ok(!g.events.some(e=>e.type==='shot' && e.who===guard.id))
  }
})

test('patrol and fixed duo rooms send mirrored, independent reports',()=>{
  for(const patrol of [true,false]){
    const g=createGame(2,23281,{patrol})
    const sprint=g.players.map(p=>({forward:1,sprint:true,yaw:p.yaw}))
    step(g,sprint,1)
    assert.ok(g.bots.slice(0,2).every((b,id)=>b.role==='signal' && b.target===id && b.callProgress>0))
    step(g,sprint,1.4)
    const sent=g.events.filter(e=>e.type==='relay')
    assert.deepEqual(sent.map(e=>e.target),[0,1])
    assert.equal(sent[0].t,sent[1].t)
    assert.deepEqual(g.bots.filter(b=>b._watch).map(b=>b._watch.relay).sort(),[0,1])
  }
})
