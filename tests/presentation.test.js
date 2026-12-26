import test from 'node:test'
import assert from 'node:assert/strict'
import { createGame, step } from '../src/sim.js'
import { presentation } from '../src/presentation.js'

function testReload(rate,samples){
  const game=createGame(1)
  const buffer=presentation(0)
  const p=game.players[0]
  step(game,[{fire:true}],1/30)
  step(game,[],.3)
  const log=[]
  let seq=game._seq
  for(let n=0;n<rate*2.25;n++){
    step(game,[{reload:n===0}],1/rate)
    const events=game.events.filter(e=>e.id>seq)
    seq=game._seq
    buffer.observe(p,events)
    if(samples(n/rate)){
      const before=p.reload
      const {players}=buffer.consume(game)
      const shown=players[0].reload
      if(shown>=.64 && shown<=1.01)log.push(shown)
      assert.equal(p.reload,before)
      if(rate===60)assert.equal(shown,before)
    }
  }
  assert.equal(p.mag,30)
  assert.equal(p.reserve,89)
  assert.equal(buffer.consume(game).players[0].reload,0)
  return log
}

test('TL-05: a delayed frame still shows one magazine withdrawal while a fast display follows every tick',()=>{
  assert.ok(testReload(60,()=>true).length>=20)
  assert.equal(testReload(30,t=>t<.2 || t>1.94).length,1)
})

test('TL-05: a later local shot supersedes a missed reload, distant shots do not cancel it',()=>{
  const game=createGame(2)
  for(const who of [0,1]) {
    const poses=presentation(1)
    poses.observe({...game.players[1],reload:.83},[{type:'reload',who:1}])
    poses.observe(game.players[1],[{type:'shot',who}])
    const frame=poses.consume(game)
    assert.equal(frame.players[1].reload,who===1?0:.83)
    assert.equal(frame.shots[0].who,who)
    assert.equal(game.players[1].reload,0)
    assert.equal(poses.consume(game).shots.length,0)
  }
})
