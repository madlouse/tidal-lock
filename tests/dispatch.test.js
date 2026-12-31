import assert from 'node:assert/strict'
import test from 'node:test'
import { takes } from './scenarios.js'
import { createGame, step, visible } from '../src/sim.js'
import { RELAY_TIME } from '../src/squad.js'
import { weapon } from '../src/weapons.js'
import { burstTiming, dispatch, gearCues, spatialCue, sniperReadout, contactReadout, breakReadout, reflections } from '../src/dispatch.js'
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
  const read=sniperReadout()
  const warn=(yaw=0)=>read(p,g.bots,yaw,g.time).alarm
  assert.deepEqual(warn(),{text:'前方、右侧狙击 · 找掩体',progress:a.lock})
  assert.equal(warn(Math.PI).text,'身后、左侧狙击 · 找掩体')
  b.lock=.91
  assert.deepEqual(warn(),{text:'右侧、前方狙击 · 找掩体',progress:.91})
  assert.deepEqual(g.bots.map(b=>b.id),observers)
  b.target=1
  assert.deepEqual(warn(),{text:'前方狙击 · 找掩体',progress:a.lock})
  Object.assign(b,{target:0,x:-a.x,z:a.z})
  assert.deepEqual(warn(),{text:'前方两名狙击手 · 找掩体',progress:.91})
  a.hp=0
  assert.equal(warn().text,'前方狙击 · 找掩体')
  b.target=null
  assert.equal(warn(),undefined)
})

test('a one-frame crossing leaves a faded sector, never a delayed lock or an order to switch tactics',()=>{
  const g=createGame(1,28*23281,{difficulty:'lockdown'}),p=g.players[0]
  const read=sniperReadout()
  let dual=0,lost
  for(let i=0;i<300;i++){
    step(g,[i<68?{search:true}:{forward:1,sprint:true}])
    const {alarm,history,opacity}=read(p,g.bots,0,g.time)
    const active=g.bots.filter(b=>b.hp && b.target===0 && b.lock)
    assert.equal(alarm?.progress||0,Math.max(0,...active.map(b=>b.lock)))
    if(alarm)assert.ok(alarm.text.endsWith(' · 找掩体'))
    if(active.length===2){
      dual++
      assert.equal(alarm.text,'前方、右侧狙击 · 找掩体')
      lost=i+1
    }
    if(i>=lost && i<lost+24){
      assert.equal(history,'瞄准中断 · 右侧')
      assert.ok(opacity>0 && opacity<=1)
      if(i===lost+21)assert.ok(Math.abs(opacity-.5)<1e-6)
    }
    if(i===lost+24)assert.equal(history,'')
  }
  assert.equal(dual,1)
})

test('a hit or a miss completes the warning, only breaking sight leaves an interrupted bearing',()=>{
  for(const action of ['hit','miss','cover']){
    const g=createGame(1,9,{difficulty:'lockdown'}),p=g.players[0],b=g.bots[4]
    g.bots=[b]
    Object.assign(b,{x:0,z:-6,yaw:Math.PI,_post:true})
    p._advanced=true
    const read=sniperReadout()
    for(let i=0;i<150 && b.lock<.81;i++)step(g)
    assert.ok(b.lock>=.81)
    assert.equal(read(p,g.bots,0,g.time).alarm.progress,b.lock)
    if(action==='cover')Object.assign(p,{x:-6,z:29})
    for(let i=0;i<30 && b.lock;i++)step(g,[{right:action==='miss'?1:0}])
    const shots=g.events.filter(e=>e.type==='shot' && e.who===b.id)
    assert.equal(shots.length,action==='cover'?0:1)
    assert.equal(p.hp,action==='hit'?63:100)
    const result=read(p,g.bots,0,g.time,shots)
    assert.equal(result.alarm,undefined)
    assert.equal(result.history,action==='cover'?'瞄准中断 · 前方':'',action)
    assert.equal(read(p,g.bots,0,g.time+.4).history,'')
  }
})

test('a shot clears only its own warning, even across skipped frames or a missing shooter',()=>{
  for(const eventAvailable of [true,false]){
    const g=createGame(),p=g.players[0],read=sniperReadout()
    const [a,b]=g.bots.slice(4)
    Object.assign(a,{x:0,z:20,target:0,lock:.97})
    Object.assign(b,{x:12,z:p.z,target:0,lock:.42})
    read(p,[a,b],0,1)
    Object.assign(a,{lock:0,cycle:1})
    const bots=eventAvailable?[b]:[a,b]
    const events=eventAvailable?[{type:'shot',who:a.id}]:[]
    const next=read(p,bots,0,1.1,events)
    assert.deepEqual(next.alarm,{text:'右侧狙击 · 找掩体',progress:.42})
    assert.equal(next.history,'')
    b.lock=0
    assert.equal(read(p,bots,0,1.2,[{type:'shot',who:a.id}]).history,'瞄准中断 · 右侧')
  }
})

test('only lost lines leave history, including on reacquisition, camera turns or overlapping bearings',()=>{
  const g=createGame(),p=g.players[0],read=sniperReadout()
  const [a,b]=g.bots.slice(4)
  const sample=(t,yaw=0)=>read(p,[a,b],yaw,t)
  for(const b of g.bots.slice(4))Object.assign(b,{x:0,z:20,lock:.5,target:0})
  sample(1)
  assert.equal(sample(1.1,Math.PI).history,'')
  b.target=1
  assert.equal(sample(1.2,Math.PI).history,'')
  a.lock=0
  const lost=sample(1.3)
  assert.equal(lost.alarm,undefined)
  assert.equal(lost.history,'瞄准中断 · 身后')
  Object.assign(a,{x:-12,z:p.z})
  assert.equal(sample(1.4).history,lost.history)
  a.lock=.02
  const back=sample(1.5)
  assert.equal(back.history,'')
  assert.deepEqual(back.alarm,{text:'左侧狙击 · 找掩体',progress:.02})
  assert.equal(sniperReadout()(p,[],0,1.51).history,'')
})

test('J19: the sniper owns the first meter without consuming an overlapping call',()=>{
  // A standard fixed-post sprint is independent of the roaming patrol layout.
  const game=createGame(1,42,{difficulty:'standard',patrol:false})
  const sniper=sniperReadout(),p=game.players[0]
  let shared=0,alone=0,sent=false
  for(let n=1;n<=540;n++){
    step(game,[n<=68?{search:true}:{forward:1,sprint:true}])
    const threats=game.bots.filter(b=>b.hp && b.target===p.id)
    const {alarm}=sniper(p,game.bots,p.yaw,game.time,game.events)
    const caller=threats.find(b=>b.callProgress!=null)
    sent=game.events.some(e=>e.type==='relay' && e.target===p.id)
    const view=contactReadout(threats,{alarm,sent})
    if(alarm){
      assert.equal(view.primary,alarm.text)
      assert.equal(view.meter,alarm.progress)
    }
    if(caller){
      assert.equal(view.call,caller.callProgress)
      assert.equal(alarm?view.secondary:view.primary,'通信兵呼援 · 进掩体打断')
      if(alarm)shared++
      else{
        assert.equal(view.meter,caller.callProgress)
        alone++
      }
    }else assert.equal(view.call,null)
    if(sent){
      assert.equal(alarm?view.secondary:view.primary,'增援已出发 · 转移位置')
      break
    }
  }
  assert.ok(sent && shared && alone,'the route must reach both kinds of contact and dispatch')
})

test('J19: responding to the text can break a call, but the safe route changes with deployment',()=>{
  // This 300 ms read is a scripted input threshold, not a human reaction
  // estimate. Only the visible message can trigger a turn. Use the caller
  // state separately to score sight and dispatch at the original deadline.
  for(const hz of [30,60])for(const patrol of [false,true]){
    for(const turn of ['straight','aheadRight','backLeft']){
      const game=createGame(1,patrol?1909042:42,{difficulty:'standard',patrol})
      const p=game.players[0],caller=game.bots.find(b=>b.role==='signal')
      const sniper=sniperReadout()
      let read=0,respond=false,start,deadline=false,sent=false
      for(let n=1;n<=10*hz && p.status==='alive';n++){
        const move=respond && turn!=='straight'?(turn==='aheadRight'?1:-1):0
        step(game,[n<=68*hz/60?{search:true}:{sprint:true,forward:move||1,right:move}],1/hz)
        const threats=game.bots.filter(b=>b.hp && b.target===p.id)
        const {alarm}=sniper(p,game.bots,p.yaw,game.time,game.events)
        sent=game.events.some(e=>e.type==='relay' && e.target===p.id)
        const view=contactReadout(threats,{alarm,sent})
        read=[view.primary,view.secondary].some(line=>line.includes('通信兵呼援'))?read+1:0
        if(read>=.3*hz)respond=true
        if(caller.callProgress!=null)start??=n
        if(start!=null && n-start>=Math.round(RELAY_TIME*hz))deadline=true
        if(sent || deadline)break
      }
      const detail=JSON.stringify({hz,patrol,turn})
      const cover=turn===(patrol?'backLeft':'aheadRight')
      assert.ok(respond && deadline && p.status==='alive',detail)
      assert.equal(sent,!cover,detail)
      if(cover){
        assert.equal(caller.callProgress,null,detail)
        assert.equal(visible(caller,p),false,detail)
      }
    }
  }
})

test('J19: retain a zero start, clear an interrupted call and never time a seal or a past report',()=>{
  const alarm={text:'左侧狙击 · 找掩体',progress:.83}
  const read=(callProgress,extra={})=>contactReadout([{callProgress}],{alarm,...extra})
  const start=read(0)
  assert.equal(start.meter,.83)
  assert.equal(start.call,0)
  assert.match(start.secondary,/进掩体打断/)
  assert.equal(read(null).secondary,'')
  assert.equal(read(null,{sent:true}).secondary,'增援已出发 · 转移位置')
  const seal=read(.68,{seal:'东箱报警',alarm:null})
  assert.equal(seal.primary,'东箱报警')
  assert.equal(seal.meter,null)
  assert.equal(seal.call,.68)
  assert.match(seal.secondary,/呼援/)
  assert.equal(read(null,{alarm:null,sent:true}).meter,null)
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

test('a break needs sustained pressure, a full second clear and a new contact to rearm',()=>{
  const read=breakReadout()
  assert.equal(read(1,false,true),false)
  read(2,true,true)
  read(2.1,false,true)
  assert.equal(read(3.5,false,true),false)
  read(4,true,true)
  read(4.4,false,true)
  assert.equal(read(5.39,false,true),false)
  assert.equal(read(5.4,false,true),true)
  assert.equal(read(5.4,false,true),true)
  assert.equal(read(5.6,true,true),false)
  read(6.1,false,true)
  assert.equal(read(7.2,false,true),true)
  assert.equal(read(7.21,false,false),false)
  assert.equal(read(7.4,false,true),false)
  read(8,true,true)
  read(9,false,true)
  assert.equal(read(11.5,false,true),false)
  read(12,true,true)
  read(13,false,true,true)
  assert.equal(read(14,false,true),true)
  assert.equal(read(14.1,false,true,true),false)
  assert.equal(read(14.2,false,true),false)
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
  assert.equal(sniperReadout()(p,g.bots,0,g.time).alarm.text,'右侧狙击 · 找掩体')
  step(g,[],.4)
  assert.ok(b.lock>a.lock && a.lock>0)
  assert.deepEqual(sniperReadout()(p,g.bots,0,g.time).alarm,{text:'右侧、前方狙击 · 找掩体',progress:b.lock})
})
