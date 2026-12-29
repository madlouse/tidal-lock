import assert from 'node:assert/strict'
import test from 'node:test'
import { takes } from './scenarios.js'
import { createGame, step } from '../src/sim.js'
import { weapon } from '../src/weapons.js'
import { burstTiming, dispatch, gearCues, spatialCue, sniperWarning, reflections } from '../src/dispatch.js'
import { EXITS } from '../src/map.js'

test('TL-05: one delayed frame preserves a burst without delaying unrelated fire',()=>{
  const shot=(who,t)=>({type:'shot',who,t})
  const a=shot(0,1),b=shot(0,1+1/15),c=shot(3,1),d=shot(3,1.1)
  const other={type:'radio',who:0,t:1.04}
  const timing=burstTiming()
  const time=timing([a,c,other,b,d],1.1)
  assert.equal(time.size,2)
  assert.ok(!time.has(a) && !time.has(c) && !time.has(other))
  assert.ok(Math.abs(time.get(b)-1/15)<1e-9)
  assert.ok(Math.abs(time.get(d)-.1)<1e-9)
  for(const list of [[],[a],[a,other],[a,c],[a,shot(0,1)],[a,shot(0,undefined)]])
    assert.equal(burstTiming()(list,1),undefined)
  const backlog=Array.from({length:12},(_,i)=>shot(1,10+i/15))
  const late=timing(backlog,11)
  assert.equal(late.size,11)
  assert.ok(Math.abs(late.get(backlog.at(-1))-.11)<1e-9)
  for(let i=1;i<backlog.length;i++)
    assert.ok(late.get(backlog[i])>(late.get(backlog[i-1])||0))
})

test('TL-05: a low frame rate preserves every round of a sustained burst',()=>{
  for(const fps of [5,8,12,15,24,30,60]){
    const s=takes.lag,g=createGame(1,s.seed,s),p=g.players[0]
    let tick=0,id=0,bursts=0
    const times=[],timing=burstTiming()
    for(let frame=0;frame<Math.round(fps*s.seconds);frame++){
      while(tick<Math.round(frame*60/fps))step(g,[s.input(++tick/60)])
      const batch=g.events.filter(e=>e.id>id)
      if(batch.length)id=batch.at(-1).id
      const offsets=timing(batch,g.time)
      if(offsets)bursts++
      for(const e of batch)if(e.type==='shot' && e.who===0)
        times.push(g.time+(offsets?.get(e)||0))
    }
    assert.equal(times.length,28)
    assert.equal(p.mag,8)
    if(fps<15)assert.ok(bursts>0)
    for(let i=1;i<times.length;i++)assert.ok(times[i]-times[i-1]>.043)
  }
})

test('J9: simultaneous overwatch gives both directions, earliest shot first, without exposing the other player',()=>{
  const g=createGame(1,23281,{difficulty:'lockdown'}),p=g.players[0]
  // Force two genuinely clear lines for the tie, independent of the
  // patrol crossing the forward marksman's lane on this seed.
  const [a,b]=g.bots=g.bots.slice(4)
  g.time=21
  Object.assign(a,{x:1,z:-8,yaw:Math.PI,brace:1,_fireAt:0,target:0,_assignment:0})
  Object.assign(b,{x:24,z:29,yaw:-Math.PI/2,brace:1,_fireAt:0,target:0,_assignment:0})
  step(g,[],.25)
  assert.ok(a.lock>0 && b.lock===a.lock)
  const observers=g.bots.map(b=>b.id)
  const warn=(yaw=0)=>sniperWarning(p,g.bots,yaw)
  assert.deepEqual(warn(),{text:'前方、右侧狙击 · 隐蔽',progress:a.lock})
  assert.equal(warn(Math.PI).text,'身后、左侧狙击 · 隐蔽')
  b.lock=.91
  assert.deepEqual(warn(),{text:'右侧、前方狙击 · 隐蔽',progress:.91})
  assert.deepEqual(g.bots.map(b=>b.id),observers)
  b.target=1
  assert.deepEqual(warn(),{text:'前方狙击 · 横移避让',progress:a.lock})
  Object.assign(b,{target:0,x:-a.x,z:a.z})
  assert.deepEqual(warn(),{text:'前方两名狙击手 · 隐蔽',progress:.91})
  a.hp=0
  assert.equal(warn().text,'前方狙击 · 横移避让')
  b.target=null
  assert.equal(warn(),undefined)
})

test('TL-07: the same contact gives directional audio and a muted text cue',()=>{
  const g=createGame(1),p=g.players[0],hud=dispatch()
  const left={x:-3,z:p.z},right={x:12,z:p.z}
  assert.equal(spatialCue(p,left,0,14).pan,-1)
  assert.equal(spatialCue(p,left,Math.PI,14).pan,1)
  assert.equal(spatialCue(p,{x:0,z:p.z+4},0,14).side,'身后')
  assert.equal(spatialCue(p,{x:0,z:p.z+14},0,14),null)
  const a=hud(g,0,0,[right,left])
  assert.equal(a.footHint,'左侧脚步')
  assert.equal(a.step.pan,-1)
  g.time=.05
  assert.equal(hud(g,0,0,[right]).step,null)
  g.time=.4
  assert.equal(hud(g,0,0,[right]).footHint,'右侧脚步')
  g.time=1
  assert.equal(hud(g,0,0,[]).footHint,'')
})

test('TL-06/07: departure prompts require loot, respect the assigned shore and reset on redeploy',()=>{
  const g=createGame(2),comms=dispatch(),p=g.players[1]
  const report=()=>comms(g,1,Math.PI,[]).line
  assert.equal(report(),'')
  Object.assign(p,{z:EXITS[1].z-15})
  assert.equal(report(),'')
  p.bag.push({value:380})
  p.z=EXITS[0].z+8
  assert.equal(report(),'')
  p.z=EXITS[1].z-15
  assert.match(report(),/三秒/)
  assert.equal(report(),'')
  g.left=29.9
  assert.match(report(),/半分钟/)
  assert.equal(report(),'')
  const fresh=createGame(),boot=dispatch()
  assert.match(boot(fresh,0,0,[]).line,/涨潮/)
  assert.equal(boot(fresh,0,0,[]).line,'')
})

test('heel sounds use displacement. A blocked player, stale state and the local step cannot create enemy alerts',()=>{
  const game=createGame(1),p=game.players[0],close=dispatch()
  const draw=()=>close(game,0,0,[])
  p.moving=true
  draw()
  p.z-=1.16
  const a=draw()
  assert.ok(a.boot.force>0 && a.boot.pan<0)
  assert.equal(a.footHint,'')
  for(let i=0;i<12;i++)assert.equal(draw().boot,null)
  p.z-=1.1
  assert.ok(draw().boot.pan>0)
  p.z-=8
  assert.equal(draw().boot,null)
  p.moving=false
  p.z-=1.2
  assert.equal(draw().boot,null)
  p.status='dead'
  p.moving=true
  p.z-=1.5
  assert.equal(draw().boot,null)
})

test('gun reflections come from the nearby stack, swap ears on a turn and vanish on the open quay',()=>{
  const event={fromX:-4,fromZ:21}
  const direct=reflections(event,0),back=reflections(event,Math.PI)
  assert.equal(direct.length,2)
  assert.equal(direct[0].pan,-1)
  assert.equal(direct[0].distance,.5)
  assert.equal(back[1].pan,1)
  assert.equal(back[1].distance,.5)
  assert.deepEqual(reflections({},0),[])
  assert.deepEqual(reflections({fromX:0,fromZ:41.5},0),[])
})

test('nearby actions follow the listener, stop on cancellation and do not replay after a time jump',()=>{
  const g=createGame(),p=g.players[0],b=g.bots[0],gear=gearCues()
  const record=[],step=(t,yaw=0)=>{
    g.time=t
    gear(g,0,p,yaw,(...event)=>record.push(event))
  }
  Object.assign(b,{x:p.x-4,z:p.z,hp:100})
  step(0)
  const duration=weapon(b.weapon).reload
  b.reload=.95*duration
  step(.05*duration)
  assert.equal(record[0][1],-1)
  step(.05*duration)
  b.reload=.717*duration
  step(.283*duration,Math.PI)
  assert.ok(record[1][1]>.99)
  b.reload=.28*duration
  step(.72*duration)
  assert.deepEqual(record.map(e=>e[0]),['draw','release','seat'])
  b.reload=0
  step(2)
  b.reload=.04*duration
  step(4)
  b.hp=0;b.fellAt=4
  step(4.1)
  step(4.47)
  step(4.47)
  assert.deepEqual(record.map(e=>e[0]),['draw','release','seat','rustle'])
  step(4.70)
  assert.equal(record.length,4)
  step(4.71)
  step(4.71)
  assert.deepEqual(record.map(e=>e[0]),['draw','release','seat','rustle','land'])
  b.fellAt=null;b.hp=100;b.reload=0
  step(5)
  b.reload=.75*duration
  step(5.5)
  b.reload=0
  step(6.5)
  b.z=p.z-15;b.reload=.29*duration
  step(7)
  assert.equal(record.length,5)
  b.hp=0;b.fellAt=7;b.z=p.z+2
  step(8)
  assert.equal(record.length,5)
})

test('J16: the moving patrol interrupts only its own firing lane in a full six-guard opening',()=>{
  const g=createGame(1,23281,{difficulty:'lockdown'}),p=g.players[0]
  step(g,[],15.25)
  const [a,b]=g.bots.slice(4)
  assert.equal(a.lock,0)
  assert.ok(b.lock>0)
  assert.equal(sniperWarning(p,g.bots,0).text,'右侧狙击 · 横移避让')
  step(g,[],.4)
  assert.ok(b.lock>a.lock && a.lock>0)
  assert.deepEqual(sniperWarning(p,g.bots,0),{text:'右侧、前方狙击 · 隐蔽',progress:b.lock})
})
