import test from 'node:test'
import assert from 'node:assert/strict'
import { createGame, step, abandon } from '../src/sim.js'
import { packOffer, exchangeSlot } from '../src/cargo.js'
import { CACHES, EXITS } from '../src/map.js'
import { record } from '../src/profile.js'

function quiet(count=1){
  const g=createGame(count,729)
  g.bots=[]
  return g
}
const cargo=(name,value)=>({name,value,rarity:'rare'})
function fill(player,items){
  player.bag=items
  player.value=items.reduce((sum,item)=>sum+item.value,0)
}
function full(p,value){
  fill(p,Array.from({length:6},(_,i)=>cargo('箱件'+i,value)))
}

test('J14: a full bag needs an explicit slot. Offers survive interruption but expire on settlement',()=>{
  for(const hz of [30,60]){
    const g=quiet(),p=g.players[0]
    full(p,35)
    const offer=packOffer(p,0)
    for(const bad of [null,{}, {slot:-1,version:0},{slot:6,version:0},{slot:2.4,version:0},
      {slot:'2',version:0},{slot:1,version:1},{slot:1,version:'0'}]){
      assert.equal(exchangeSlot(p,bad),null)
      step(g,[{search:true,offer:bad}],1.2)
      assert.deepEqual(g.opened,[])
    }
    for(let i=0;i<hz-1;i++)step(g,[{search:true,offer}],1/hz)
    assert.ok(p.search>.95)
    assert.equal(p.bag[0].value,35)
    const other=packOffer(p,3)
    step(g,[{search:true,offer:other}],1/hz)
    assert.ok(p.search<=1/hz)
    step(g,[{offer:other}],1/hz)
    assert.equal(p.search,0)
    assert.equal(p.value,210)
    step(g,[{search:true,offer:other}],1)
    assert.deepEqual(g.opened,[0])
    assert.equal(p.bag.length,6)
    assert.equal(p.bag[0].value,35)
    assert.ok(p.bag[3].value>=380)
    assert.equal(p.value,175+p.bag[3].value)
    assert.equal(g.events.find(e=>e.type==='loot').previous.name,'箱件3')
    assert.equal(p.exchange,null)
    Object.assign(p,{...CACHES[1],z:-32})
    step(g,[{search:true,offer:other}],1.1)
    assert.deepEqual(g.opened,[0])
    assert.equal(p.search,0)
  }
})

test('J14: a cheap find cannot reduce cargo value. The spent source still supplies ammo or medicine exactly once',()=>{
  const g=quiet(),p=g.players[0]
  full(p,12600)
  const before=structuredClone(p.bag)
  step(g,[{offer:packOffer(p,5),search:true}],1.4)
  assert.deepEqual(p.bag,before)
  assert.equal(p.value,75600)
  const events=g.events.filter(e=>e.type==='loot')
  assert.equal(events.length,1)
  assert.equal(events[0].kept,true)
  assert.ok(events[0].ammo>0 || events[0].meds===1)
  assert.deepEqual(g.opened,[0])
})

function clash(){
  const g=quiet(2),[a,b]=g.players
  g.time=9
  a.z=2
  b.z=0
  fill(b,[cargo('罗盘',1480),cargo('样本',12600)])
  b.hp=1
  step(g,[{fire:true}],1/30)
  assert.equal(b.status,'dead')
  assert.equal(b.unclaimed,2)
  return g
}

test('J14: a fallen opponent leaves the original cargo, dearest first. Fresh hold per item, no seal or infinite rolls',()=>{
  const g=clash(),[a,b]=g.players,old=structuredClone(b.bag),seed=g._seed
  assert.equal(a.near,null)
  step(g,[{}],.9)
  assert.equal(a.near,'rival')
  assert.equal(a.rivalItems,2)
  step(g,[{search:true}],.62)
  assert.ok(a.bend>0)
  step(g,[{}],.1)
  assert.equal(b.unclaimed,2)
  step(g,[{search:true}],1.14)
  assert.equal(a.releaseSearch,true)
  assert.equal(a.rivalItems,1)
  assert.equal(a.value,12600)
  const first=g.events.find(e=>e.rival)
  assert.ok(first && !first.ammo && !first.meds)
  step(g,[{search:true}],1.2)
  assert.equal(a.bag.length,1)
  step(g,[{}])
  step(g,[{search:true}],1.1)
  assert.equal(a.near,null)
  assert.equal(a.value,14080)
  assert.deepEqual(a.bag,old.toReversed())
  assert.deepEqual(b.bag,old)
  assert.equal(b.value,14080)
  assert.equal(b.unclaimed,0)
  assert.equal(g._seed,seed)
  const profile={stock:[],history:[],wins:0,matches:0,kills:0}
  record(profile,b,true,g.time)
  assert.deepEqual(profile.stock,[])
  a.z=-36
  step(g,[{}],3)
  record(profile,a,true,g.time)
  assert.equal(profile.wins,1)
  assert.deepEqual(profile.stock,old.toReversed().map(it=>({...it,count:1})))
})

test('J14: a full rival recovery never upgrades a new slot without a second choice',()=>{
  const g=clash(),[a,b]=g.players
  full(a,1480)
  const offer=packOffer(a,5)
  step(g,[{}],.9)
  step(g,[{search:true,offer}],1.05)
  assert.equal(a.bag[5].value,12600)
  assert.equal(b.unclaimed,1)
  step(g,[{}])
  step(g,[{search:true,offer}],1.05)
  assert.equal(b.unclaimed,1)
  step(g,[{}])
  step(g,[{search:true,offer:packOffer(a,4)}],1.05)
  assert.equal(b.unclaimed,0)
  assert.equal(a.bag[4].name,'箱件4')
})

test('J14: an abandoned, extracted or timed-out operator and an empty body offer no cargo',()=>{
  for(const outcome of ['abandoned','escaped','timeout','dead']){
    const g=quiet(2),[a,b]=g.players
    g.time=9
    a.z=34
    b.z=36
    if(outcome!=='dead')fill(b,[cargo('罗盘',1480)])
    if(outcome==='abandoned')abandon(g,1)
    if(outcome==='escaped')step(g,[{}],3)
    if(outcome==='timeout'){b.z=0;step(g,[{}],171)}
    if(outcome==='dead'){b.hp=1;step(g,[{yaw:Math.PI,fire:true}])}
    assert.equal(b.status,outcome)
    assert.equal(b.extractLeft,undefined)
    assert.ok(!b.unclaimed)
    step(g,[{search:true}],2.2)
    assert.equal(a.bag.length,0)
  }
})

test('J18: only the last uninterrupted hold with cargo counts at timeout',()=>{
  for(const scenario of ['empty','left','abandoned','returned','lastTick']){
    const g=quiet(),[p]=g.players
    if(scenario!=='empty')fill(p,[cargo('罗盘',1480)])
    Object.assign(p,EXITS[0])
    g.time=177
    // At 30 Hz the hard deadline wins before the 90th step.
    for(let i=0;i<90;i++){
      if(i===60){
        if(scenario==='abandoned')abandon(g,0)
        if(scenario==='left'||scenario==='returned')p.x=3.1
      }
      if(i===75 && scenario==='returned')p.x=0
      step(g,[],1/30)
    }
    assert.equal(p.status,scenario==='abandoned'?'abandoned':'timeout')
    assert.equal(p.extract,0)
    if(scenario==='returned')assert.ok(Math.abs(p.extractLeft-(3-14/30))<1e-6)
    else if(scenario==='lastTick')assert.ok(Math.abs(p.extractLeft-1/30)<1e-6)
    else assert.equal(p.extractLeft,undefined)
  }
})

test('J18: a fatal shot beats the exit timer without changing cargo or saving progress',()=>{
  for(const hz of [30,60]){
    const g=quiet(2),[a,b]=g.players
    g.time=9
    fill(a,[cargo('罗盘',1480)])
    Object.assign(a,EXITS[0])
    a.hp=1
    b.z=a.z+3
    const shot=[{},{yaw:0,fire:true}]
    const interrupted=structuredClone(g)
    step(interrupted,[],1)
    step(interrupted,shot,1/hz)
    const victim=interrupted.players[0]
    assert.equal(victim.status,'dead')
    assert.ok(Math.abs(victim.extractLeft-(2-1/hz))<1e-6)
    const ledger={stock:[],history:[],wins:0,matches:0,kills:0}
    record(ledger,victim,true,interrupted.time)
    assert.deepEqual(ledger.stock,[])
    assert.equal(ledger.history[0].extractLeft,undefined)
    for(let i=1;i<3*hz;i++)step(g,[],1/hz)
    const escape=structuredClone(g)
    step(escape,[],1/hz)
    assert.equal(escape.players[0].status,'escaped')
    assert.equal(escape.players[0].extractLeft,undefined)
    step(g,shot,1/hz)
    assert.equal(a.status,'dead')
    assert.equal(a.extract,0)
    assert.equal(a.unclaimed,1)
    assert.equal(b.extractLeft,undefined)
    step(g,[],1)
    assert.equal(b.status,'alive')
    assert.ok(Math.abs(a.extractLeft)<1e-6)
  }
})
