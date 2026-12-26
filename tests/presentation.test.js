import test from 'node:test'
import assert from 'node:assert/strict'
import { createGame, step } from '../src/sim.js'
import { magazineReadout, presentation } from '../src/presentation.js'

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
