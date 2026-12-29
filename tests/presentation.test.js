import test from 'node:test'
import assert from 'node:assert/strict'
import { createGame, step } from '../src/sim.js'
import { aidReadout, sceneCadence, magazineReadout, presentation, reloadPhase } from '../src/presentation.js'

test('recent scene rate uses receipts, retains a long interval and clears between attempts',()=>{
  const meter=sceneCadence()
  assert.equal(meter.recent(),null)
  meter.frame(13000)
  meter.frame(13800)
  assert.equal(meter.recent(),null)
  meter.frame(14000)
  assert.deepEqual(meter.recent(),{seconds:1,rate:2,longest:800})
  for(let t=14040;t<=18960;t+=40)meter.frame(t)
  assert.equal(meter.recent().longest,200)
  meter.frame(19000)
  assert.deepEqual(meter.recent(),{seconds:5,rate:25,longest:40})
  meter.clear()
  meter.frame(45000)
  assert.equal(meter.recent(),null)
  meter.frame(53000)
  assert.deepEqual(meter.recent(),{seconds:8,rate:.125,longest:8000})
  for(let t=53004;t<=85000;t+=4)meter.frame(t)
  assert.deepEqual(meter.recent(),{seconds:5,rate:250,longest:4})
})

test('treatment hints require a new local press, clear on changes and never promise HP',()=>{
  const show=aidReadout(),p={hp:100,meds:2,heal:0}
  const check=(t,seq,reason,hint='')=>assert.deepEqual(show(p,t,seq),{reason,hint})
  check(0,undefined,'已满血')
  check(1,1,'已满血','已满血')
  check(2.24,1,'已满血','已满血')
  check(2.25,1,'已满血')
  check(3,2,'已满血','已满血')
  p.hp=17
  check(3.1,2,'')
  p.reload=.5
  check(3.2,2,'换弹中')
  check(3.3,3,'换弹中','换弹中')
  p.reload=0
  p.swap=.5
  check(3.4,3,'换枪中')
  check(3.5,4,'换枪中','换枪中')
  p.swap=0
  p.heal=1.8
  check(4,4,'治疗中')
  check(5,5,'治疗中')
  p.heal=0
  p.healPose=1
  check(5.8,5,'治疗中')
  p.healPose=0
  p.meds=0
  check(5.9,5,'无药包')
  check(6,6,'无药包','无药包')
  p.meds=1
  check(6.1,6,'')
  assert.equal(p.hp,17)
})

function testReload(period,offset=0){
  const game=createGame(1)
  const buffer=presentation(0)
  const p=game.players[0]
  step(game,[{fire:true}],1/30)
  step(game,[],.3)
  const log=[]
  let seq=game._seq,last=Infinity
  for(let n=0;n<135;n++){
    step(game,[{reload:n===0}],1/60)
    const events=game.events.filter(e=>e.id>seq)
    seq=game._seq
    buffer.observe(p,events)
    if(n%period===offset){
      const before=p.reload
      const {players}=buffer.consume(game,period/60)
      const shown=players[0].reload
      if(shown>=.64 && shown<=1.11)log.push(shown)
      assert.equal(p.reload,before)
      assert.ok(shown<=last,'reload should never rewind')
      last=shown
      if(period<=4 || !before)assert.equal(shown,before)
    }
  }
  assert.equal(p.mag,30)
  assert.equal(p.reserve,89)
  assert.equal(buffer.consume(game).players[0].reload,0)
  return log
}

test('TL-05: slow-frame pose sampling leaves the simulation clock and ammunition untouched',()=>{
  assert.ok(testReload(1).length>=20)
  for(const period of [4,8,16,21,24,30,36,43,48,56,65,72])for(let i=0;i<period;i++){
    assert.ok(testReload(period,i).length>=1,'missing withdrawal '+period+' / '+i)
  }
})

test('TL-05: a stall cannot replay an old withdrawal over a full magazine or another shot',()=>{
  const game=createGame(2)
  const poses=presentation(1)
  for(const who of [0,1]) {
    poses.observe({...game.players[1],reload:.83},[{type:'reload',who:1}])
    poses.observe(game.players[1],[{type:'shot',who}])
    const frame=poses.consume(game,2)
    assert.equal(frame.players[1].reload,0)
    assert.equal(frame.shots[0].who,who)
    assert.equal(game.players[1].reload,0)
    assert.equal(poses.consume(game).shots.length,0)
  }
})

test('TL-05: presentation never rewinds after a slow frame and resets on a second reload',()=>{
  const game=createGame(1)
  const poses=presentation(0)
  function sample(value,dt,events=[]) {
    game.players[0].reload=value
    poses.observe(game.players[0],events)
    return poses.consume(game,dt).players[0].reload
  }
  const withdrawn=sample(1.41,.5)
  assert.ok(withdrawn<=1.01)
  assert.ok(sample(1.39,.02)<=withdrawn)
  assert.ok(sample(.16,.11)<withdrawn)
  assert.equal(sample(0,.02),0)
  assert.equal(sample(1.58,.02,[{type:'reload',who:0}]),1.58)
})

test('TL-05: a marginal withdrawal followed by a long frame proceeds to insertion',()=>{
  const state=createGame(1)
  const poses=presentation(0)
  const p=state.players[0]
  p.reload=1.36
  poses.observe(p,[{type:'reload',who:0}])
  assert.ok(poses.consume(state,.32).players[0].reload<1.11)
  p.reload=.91
  poses.observe(p,[])
  assert.ok(poses.consume(state,.46).players[0].reload<.5)
  assert.equal(p.reload,.91)
})

test('TL-05: the last rendered magazine has a bounded handoff, including a partial refill',()=>{
  for(const start of [{mag:12,reserve:3},{mag:28,reserve:90},{mag:0,reserve:58}]){
    const now=magazineReadout()
    const before={...start,hp:55,reload:.2}
    const n=Math.min(30-before.mag,before.reserve)
    const after=Object.freeze({mag:start.mag+n,reserve:start.reserve-n,hp:55,reload:0})
    assert.deepEqual(now(before,2,true),{...start,seating:false})
    assert.deepEqual(now(after,2.21,true),{...start,seating:true})
    const live={mag:after.mag,reserve:after.reserve,seating:false}
    assert.deepEqual(now(after,2.28,false),live)
    assert.deepEqual(now(after,2.29,true),live)
    now(before,3,true)
    assert.deepEqual(now(after,3.66,true),live)
  }
})

test('TL-05: firing, sprint, ADS, healing, searching or entering the exit always wins',()=>{
  for(const changed of [{mag:29},{reserve:94},{ads:true},{sprint:true},{heal:2},{search:.1},{inExit:true},{hp:0}]){
    const now=magazineReadout()
    now({reload:.5,mag:28,reserve:90,hp:55},0,true)
    const after={reload:0,mag:30,reserve:88,hp:55,...changed}
    assert.deepEqual(now(after,.52,true),{mag:after.mag,reserve:after.reserve,seating:false})
    assert.equal(now({mag:30,reserve:88,hp:55},.53,true).seating,false)
  }
})

// Regression: on a software adapter the worker may still be drawing the
// detached magazine when the old 450 ms handoff expires. A later event
// must not show a full magazine before the hand has seated it.
test('TL-07: a late withdrawal keeps both counters together until insertion',()=>{
  assert.equal(reloadPhase('ready',.91),'pending')
  assert.equal(reloadPhase('magazine-out',0),'magazine-out')
  assert.equal(reloadPhase('magazine-out',.91),'pending')
  assert.equal(reloadPhase('loading',.91),'pending')
  assert.equal(reloadPhase('loading',0),'loading')
  assert.equal(reloadPhase('ready',0),false)
  assert.equal(reloadPhase('magazine-moving',0),'magazine-out')
  assert.equal(reloadPhase('magazine-out',.35),'magazine-out')
  assert.equal(reloadPhase('loading',.35),'loading')
  assert.equal(reloadPhase('loading',.55),'pending')
  for(const [mag,reserve] of [[27,90],[0,18]]) {
    const read=magazineReadout()
    const before=Object.freeze({mag,reserve,hp:86,reload:.32})
    const fill=Math.min(30-mag,reserve)
    const live=Object.freeze({mag:mag+fill,reserve:reserve-fill,hp:59,reload:0})
    const expected={mag,reserve,seating:true}
    assert.equal(read(before,10,'loading').seating,false)
    assert.deepEqual(read(live,10.43,'pending'),expected)
    assert.deepEqual(read(live,10.82,'pending'),expected)
    assert.deepEqual(read(live,10.91,'magazine-out'),expected)
    assert.deepEqual(read(live,11.12,'magazine-out'),expected)
    const full={mag:live.mag,reserve:live.reserve,seating:false}
    assert.deepEqual(read(live,11.13,'loading'),full)
    assert.deepEqual(read(live,11.14,false),full)
    assert.deepEqual(read(live,11.15,'magazine-out'),full)
  }
})

test('TL-07: a stalled reload frame cannot hold the HUD over a new action or forever',()=>{
  const late=magazineReadout()
  late({mag:27,reserve:90,hp:99,reload:.1},10,'pending')
  const loaded={mag:30,reserve:87,hp:65,reload:0}
  assert.equal(late(loaded,11.15,'pending').seating,true)
  assert.equal(late(loaded,11.24,'magazine-out').seating,true)
  assert.equal(late(loaded,12.80,'magazine-out').seating,true)
  assert.equal(late(loaded,12.85,'magazine-out').seating,false)
  for(const phase of ['magazine-out','pending']){
    for(const delta of [{mag:29},{reserve:99},{ads:true},{sprint:true},{heal:2},{search:.1},{inExit:true},{hp:0},{}]){
      const read=magazineReadout()
      read({mag:27,reserve:90,hp:99,reload:.15},10,phase)
      const full={mag:30,reserve:87,hp:82,reload:0}
      assert.equal(read(full,10.96,phase).seating,true)
      const acting={...full,...delta}
      const time=Object.keys(delta).length?11:11.76
      assert.deepEqual(read(acting,time,phase),{mag:acting.mag,reserve:acting.reserve,seating:false})
      assert.equal(read(full,time+.02,phase).seating,false)
    }
  }
})
