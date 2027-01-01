import test from 'node:test'
import assert from 'node:assert/strict'
import { createGame,step } from '../src/sim.js'
import { caseContact } from '../src/cases.js'
import { CACHES,EXITS } from '../src/map.js'
import { nextBearing,routeGuide,returnGuide,SEALS,SEAL_VALUE,approach } from '../src/manifest.js'
import { patrolClear,patrolDirect,patrolRoute } from '../src/routing.js'
import { coordinate,inspectSeal } from '../src/squad.js'
import { packOffer } from '../src/cargo.js'
import { record } from '../src/profile.js'

const both=()=>createGame(2,853)
const start=(p,id,side=1)=>Object.assign(p,{x:CACHES[id].x+1.7*side,z:CACHES[id].z})

test('J15: personal bearings respect both spawns and actual walking clearance, skip claimed targets and return to the exit',()=>{
  const g=both()
  for(const player of g.players){
    const first=nextBearing(player.id,null,[])
    const second=nextBearing(player.id,first,[])
    assert.equal(first,5-player.id)
    assert.equal(second,4+player.id)
    assert.equal(nextBearing(player.id,second,[]),null)
    assert.equal(nextBearing(player.id,null,[first]),second)
    const guide=routeGuide()
    for(const id of [first,second]){
      g.opened=[]
      const reading=guide(g,player,id)
      assert.equal(reading.id,id)
      assert.deepEqual(reading.route.at(-1),CACHES[id])
      const face=reading.route.at(-2)
      assert.ok(Math.hypot(face.x-CACHES[id].x,face.z-CACHES[id].z)<2.5)
      let from=player
      for(const dest of reading.route.slice(0,-1)){
        const dx=dest.x-from.x,dz=dest.z-from.z
        const n=Math.ceil(Math.hypot(dx,dz)/.05)
        for(let j=1;j<=n;j++)assert.ok(patrolClear(from.x+dx*j/n,from.z+dz*j/n))
        from=dest
      }
      assert.ok(patrolRoute(face,EXITS[player.id]).length)
      g.opened=[id]
      assert.equal(guide(g,player,id),null)
    }
    assert.equal(nextBearing(player.id,null,[4,5]),null)
    g.range={}
    assert.equal(guide(g,player,5),null)
    delete g.range
  }
})

test('J15: each hinge carries a solid pilot seal, including the opposite bank',()=>{
  for(const {id} of SEALS){
    const p=CACHES[id]
    const hit=caseContact(createGame(),p,1.21,0,-1,0,1)
    assert.equal(hit.caseId,id)
    assert.ok(hit.lid)
    assert.ok(Math.abs(hit.distance-(1.21-.61-.266))<1e-6)
    assert.equal(hit.ny,1)
  }
})

test('J15: a guard pack or ordinary case cannot silently start the seal. Partial searches, interruptions and racing the same lock',()=>{
  const g=both(),[a,b]=g.players
  g.bots=[]
  step(g,[{search:true}],.25)
  start(a,5)
  step(g,[{search:true}],1.25)
  assert.equal(a.seal,5)
  assert.equal(a.releaseSearch,true)
  assert.equal(a.value,0)
  step(g,[{}])
  step(g,[{search:true}],.86)
  assert.ok(a.search>.8)
  step(g,[{}],.54)
  assert.equal(g.openedAt[5],null)
  assert.equal(g.opened.length,0)
  assert.ok(!g.events.some(e=>e.type==='loot'))
  start(b,5,-1)
  step(g,[{search:true},{search:true}],1.1)
  assert.deepEqual(g.opened,[5])
  assert.equal(g.events.filter(e=>e.type==='loot').length,1)
  assert.deepEqual(a.bag,[{name:'引航密钥',rarity:'epic',value:6800}])
  assert.equal(b.value,0)
  assert.equal(b.seal,null)
  assert.equal(a.seal,null)
  Object.assign(a,EXITS[0])
  step(g,[{}],3.05)
  const profile={stock:[],history:[],wins:0,matches:0,kills:0}
  record(profile,a,true,g.time)
  assert.equal(profile.stock[0].value,SEAL_VALUE)
  assert.equal(profile.stock[0].count,1)
  assert.equal(profile.wins,1)
})

test('J15: a new selection is required after each sealed exchange, even if the offer was better',()=>{
  const g=both(),[a]=g.players
  g.bots=[]
  start(a,4)
  a.bag=Array.from({length:6},(_,i)=>({name:'stock'+i,value:i?200:9000}))
  a.value=10000
  step(g,[{search:true}],1.1)
  assert.equal(g.opened.length,0)
  step(g,[{search:true,offer:packOffer(a,0)}],1.1)
  assert.equal(a.value,10000)
  const pickup=g.events.find(e=>e.type==='loot')
  assert.equal(pickup.item.name,'潮汐底图')
  assert.ok(pickup.kept)
  assert.equal(a.exchange,null)
  step(g,[{}])
  start(a,5)
  step(g,[{search:true,offer:packOffer(a,1)}],1.1)
  assert.equal(a.value,16600)
  assert.equal(a.bag[1].name,'引航密钥')
})

test('J15: responders investigate opposite sides for 12 seconds, never pulling a pursuer or revealing the carrier',()=>{
  for(const {id} of SEALS){
    const g=both(),[a]=g.players
    const busy=g.bots[0],down=g.bots[1]
    Object.assign(busy,{target:0,_assignment:0})
    down.hp=0
    inspectSeal(g,id)
    assert.ok(!busy._watch&&!down._watch)
    const responders=g.bots.filter(b=>b._watch)
    assert.equal(responders.length,2)
    const posts=responders.map(b=>({...b._watch}))
    assert.ok(posts[0].x!==posts[1].x)
    for(const b of responders){
      assert.ok(b._watch.seal===id && patrolClear(b._watch.x,b._watch.z))
      assert.ok(patrolRoute(b,b._watch).length)
      assert.equal(b.target,null)
    }
    a.x=39
    g.time=11.99
    coordinate(g,()=>false,()=>{})
    assert.deepEqual(responders.map(b=>b._watch),posts)
    assert.deepEqual(g._reports,[null,null])
    g.time=12
    coordinate(g,()=>false,()=>{})
    assert.ok(responders.every(b=>!b._watch))
  }
})

test('J15: both banks are reachable with six pursuers and two reserve guards',()=>{
  const g=both()
  const run=(dt,input)=>step(g,[{yaw:0,...input},{yaw:Math.PI,...input}],dt)
  run(2.27,{right:1,sprint:true})
  run(3.03,{forward:1,sprint:true})
  for(const p of g.players){
    assert.equal(p.seal,5-p.id)
    assert.equal(approach(p,p.seal).length,1)
  }
  const pursuing=g.bots.filter(b=>b._assignment!=null)
  const reserve=g.bots.filter(b=>b._assignment==null)
  assert.equal(pursuing.length,6)
  assert.equal(reserve.length,2)
  const orders=pursuing.map(b=>b._assignment)
  run(1.13,{search:true})
  assert.equal(g.players[0].value,SEAL_VALUE)
  assert.equal(g.players[1].value,SEAL_VALUE)
  assert.deepEqual(g.opened,[5,4])
  // Neither pursuit should be discarded to investigate the lock.
  // Only the previously idle guards may respond to a seal.
  assert.deepEqual(pursuing.map(b=>b._assignment),orders)
  assert.ok(pursuing.every(b=>!b._watch))
  assert.ok(reserve.every(b=>g.opened.includes(b._watch?.seal) && b._assignment==null))
})

test('J15: a solo search actually brings free guards to the lock once, only on completion',()=>{
  const g=createGame(1,900)
  step(g,[{sprint:true,right:1}],2.29)
  step(g,[{sprint:true,forward:1}],3.08)
  step(g,[{search:true}],.95)
  assert.ok(g.bots.every(b=>!b._watch))
  step(g,[{search:true}],.18)
  const responders=g.bots.filter(b=>b._watch?.seal===5)
  assert.equal(responders.length,2)
  assert.ok(responders.every(b=>b.intent==='guard' && b.target==null && b.moving))
})

test('J15: following only the live turn arrow from each spawn gets within actual search range on both banks',()=>{
  for(const index of [0,1])for(const {id} of SEALS){
    const guide=routeGuide(),g=both(),p=g.players[index]
    g.bots=[]
    const frame=[{},{}]
    while(p.seal!==id && g.time<12){
      const {point}=guide(g,p,id)
      frame[index]={sprint:true,forward:1,yaw:Math.atan2(point.x-p.x,p.z-point.z)}
      step(g,frame,1/30)
    }
    assert.equal(p.seal,id)
    frame[index]={search:true}
    step(g,frame,1.1)
    assert.equal(p.value,SEAL_VALUE)
    assert.equal(guide(g,p,id),null)
    const home=returnGuide()
    while(!p.inExit && g.time<28){
      const point=home(g,p,true)?.point||EXITS[index]
      frame[index]={sprint:true,forward:1,yaw:Math.atan2(point.x-p.x,p.z-point.z)}
      step(g,frame,1/30)
    }
    assert.ok(p.inExit)
    assert.equal(home(g,p,true),null)
    step(g,[],3.01)
    assert.equal(p.status,'escaped')
  }
})

test('outer pickups: a runner can follow every green turn from either side of the lid',()=>{
  // Isolate geometry. A real crossing with six guards belongs in check-shore-routes.
  for(const id of [10,11])for(const dt of [1/30,.1,.2]){
    for(const [dx,dz] of [[0,1.6],[0,-1.6],[-1.29,0],[1.29,0],[1.73,1.73],[-.94,2.26],[-.725,1.25574]]){
      const g=createGame(1,23281,{patrol:true}),[p]=g.players
      const home=returnGuide(true),goal=EXITS[0]
      g.bots=[]
      Object.assign(p,{x:CACHES[id].x+dx,z:CACHES[id].z+dz})
      step(g,[{search:true}],1.1)
      assert.deepEqual(g.opened,[id])
      const labels=new Set()
      while(!p.inExit && g.time<16){
        const guide=home(g,p,true)
        assert.ok(guide?.shore,`${id} abandoned at ${p.x},${p.z} dt=${dt}`)
        assert.deepEqual(guide.route.at(-1),goal)
        if(guide.via)labels.add(guide.via)
        let from=p
        for(const point of guide.route){
          assert.ok(patrolClear(point.x,point.z) && patrolDirect(from,point))
          from=point
        }
        const {x,z}=guide.point
        step(g,[{sprint:true,forward:1,yaw:Math.atan2(x-p.x,p.z-z)}],dt)
      }
      assert.ok(p.inExit)
      assert.deepEqual([...labels],id===10?['穿箱巷']:['绕短墙','切内侧','沿黄箱'])
      assert.equal(home(g,p,true),null)
    }
  }
})

test('J20: eight-way movement clears both stacks and the short walls without analog steering',()=>{
  // Keep looking in one direction. Read the arrow every tick, change
  // keys less often. A distant arrow alone can send a runner into a corner.
  for(const [id,dx,dz,frames,yaw,threshold=.36] of [
    [10,0,1.55,5,0],[11,1.29,0,3,0],[11,-1.29,0,6,0],[10,0,-1.6,3,-.22],
    // One decision every quarter second, choosing the nearest of eight headings.
    [10,0,1.55,15,0,Math.sin(Math.PI/8)],[11,-.94,2.26,15,0,Math.sin(Math.PI/8)]
  ]){
    const g=createGame(1,23281,{patrol:true}),[p]=g.players,home=returnGuide(true)
    g.bots=[]
    Object.assign(p,{x:CACHES[id].x+dx,z:CACHES[id].z+dz})
    for(let i=0;i<66;i++)step(g,[{search:true,yaw}])
    const key=v=>Math.abs(v)>threshold?Math.sign(v):0
    let input
    for(let tick=0;tick<14*60 && !p.inExit;tick++){
      const guide=home(g,p,true)
      assert.ok(guide?.shore,`lost line at ${p.x},${p.z}`)
      assert.ok(patrolDirect(p,guide.point))
      if(tick%frames===0){
        const a=Math.atan2(guide.point.x-p.x,p.z-guide.point.z)-yaw
        input={sprint:true,yaw,right:key(Math.sin(a)),forward:key(Math.cos(a))}
      }
      step(g,[input])
    }
    assert.ok(p.inExit,`case ${id}, stuck at ${p.x},${p.z}`)
  }
})

test('J20: a cancelled search leaves navigation alone, keeping the better cargo still opens the route',()=>{
  const g=createGame(1,23281,{patrol:true}),[p]=g.players,home=returnGuide(true)
  g.bots=[]
  start(p,10)
  p.bag=Array.from({length:6},(_,i)=>({name:'stock'+i,value:i?200:SEAL_VALUE}))
  p.value=SEAL_VALUE+1000
  const offer=packOffer(p,0)
  step(g,[{search:true,offer}],.65)
  step(g,[{offer}])
  assert.ok(!home(g,p,true)?.shore)
  step(g,[{search:true,offer}],1.1)
  assert.ok(g.events.some(e=>e.type==='loot' && e.kept))
  assert.equal(p.value,SEAL_VALUE+1000)
  assert.ok(home(g,p,true)?.shore)
})

test('J20: clear the shoulder only when blocked, keep the bearing on a normal approach',()=>{
  const g=createGame(1,23281,{patrol:true}),[p]=g.players
  g.bots=[]
  Object.assign(p,{x:-43,z:8.55})
  step(g,[{search:true}],1.1)
  const home=returnGuide(true)
  home(g,p,true)
  Object.assign(p,{x:-43.8,z:8.43,sprint:true,moving:true})
  assert.ok(home(g,p,true).point.z<p.z)
  Object.assign(p,{x:-44.85,z:-.02,moving:false})
  const side=home(g,p,true)
  assert.equal(side.point.z,p.z)
  assert.ok(side.point.x<p.x && patrolDirect(p,side.point) && patrolDirect(side.point,side.route[1]))
})

test('outer pickups: opt in on a fresh solo patrol pickup, never steer back from a fork or a purple pin',()=>{
  for(const id of [10,11]){
    const g=createGame(1,7,{patrol:true,difficulty:'lockdown'}),[p]=g.players
    start(p,id)
    p.bag.push({value:380})
    const home=returnGuide(true)
    assert.ok(!home(g,p,true)?.shore)
    g.opened.push(id)
    const arrow=home(g,p,true)
    assert.ok(arrow.shore)
    assert.ok(!returnGuide(false)(g,p,true)?.shore)
    assert.ok(!returnGuide(true)({...g,difficulty:'scout'},p,true)?.shore)
    assert.ok(!returnGuide(true)({...g,players:[p,p]},p,true)?.shore)
    assert.equal(returnGuide(true)({...g,range:{}},p,true),null)
    const pin=returnGuide(true)
    assert.equal(pin(g,p,false),null)
    assert.ok(!pin(g,p,true)?.shore)
    // Ignore the seed, current guard positions and lock state.
    assert.deepEqual(returnGuide(true)({...g,bots:[]},p,true),arrow)
    Object.assign(p,{x:Math.sign(p.x)*46,z:-14})
    assert.ok(!home(g,p,true)?.shore)
    start(p,id)
    assert.ok(!home(g,p,true)?.shore)
  }
})

test('J15: holding search in empty space cannot opt into a radio alarm on approach',()=>{
  const g=both(),[p]=g.players
  g.bots=[]
  Object.assign(p,{x:18,z:9.15})
  step(g,[{search:true}],.14)
  assert.equal(p.near,null)
  step(g,[{forward:1,search:true}],.25)
  step(g,[{search:true}],1.3)
  assert.equal(p.seal,5)
  assert.equal(p.releaseSearch,true)
  assert.equal(p.value,0)
  assert.equal(g.opened.length,0)
  step(g,[{}])
  step(g,[{search:true}],1.1)
  assert.equal(p.value,6800)
})

test('J15: pressing forward and search together outside the radius never arms a seal',()=>{
  for(const dt of [1/30,1/60,1/120]){
    const g=both(),[p]=g.players
    g.bots=[]
    Object.assign(p,{x:18,z:8.5+dt*3})
    step(g,[{forward:1,search:true}],dt)
    assert.ok(p.z<8.5)
    assert.equal(p.seal,5)
    assert.equal(p.releaseSearch,true)
    step(g,[{search:true}],1.05)
    assert.equal(p.value,0)
    assert.equal(p.search,0)
    assert.deepEqual(g.opened,[])
    step(g)
    step(g,[{search:true}],1.05)
    assert.equal(p.value,6800)
  }
})

test('J16: the SR-5 bolt cannot conceal a scan or alarm on a seal or a guard pack',()=>{
  for(const source of ['body','cache']){
    const g=createGame(1,56,{weapon:'sr'}),p=g.players[0],b=g.bots[0]
    start(p,5)
    g.bots=[]
    if(source==='body'){
      g.bots=[b]
      Object.assign(b,{hp:0,x:p.x+1,z:p.z})
    }
    step(g,[{fire:true}],1/30)
    const held=[{search:true}]
    step(g,held,1.025)
    assert.equal(p.near,source)
    assert.ok(p.cycle>0)
    assert.equal(p.search,0)
    assert.equal(p.bag.length,0)
    assert.ok(!b.looted && !g.opened.length)
    step(g,held,.58)
    assert.equal(p.cycle,0)
    assert.ok(p.search>.46 && p.search<.55)
    step(g,[],.1)
    assert.ok(!b.looted && !g.opened.length)
    step(g,held,.96)
    assert.equal(p.bag.length,0)
    step(g,held,.06)
    assert.equal(p.bag.length,1)
    assert.equal(g.opened.includes(5),source==='cache')
    assert.equal(b.looted,source==='body')
  }
})
