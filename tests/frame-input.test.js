import test from 'node:test'
import assert from 'node:assert/strict'
import { roomInput, tickCount } from '../server/input.js'
import { createGame, step } from '../src/sim.js'

const p={yaw:.1,pitch:.2}

test('a fresh packet cannot walk or fire through the steps before it arrived',()=>{
  const controls=roomInput(),epoch=12345
  controls.receive(epoch-5,{yaw:0})
  controls.begin(epoch)
  controls.receive(epoch+452,{forward:1,yaw:0},true)
  const g=createGame(2,82)
  g.bots=[]
  const me=g.players[0]
  for(let n=1;n<=tickCount(1400);n++){
    step(g,[controls.take(n,me)],1/30)
    if(n<=13){
      assert.equal(me.z,32)
      assert.equal(me.rounds,0)
    }else assert.equal(me.rounds,1)
  }
  assert.ok(Math.abs(me.z-29)<1e-8)
})

test('late server wake-ups preserve direction changes, release times and a short tap',()=>{
  const events=[
    [9,{forward:1,yaw:.2}],[106,{right:-1,yaw:.4}],[211,{yaw:.32,fire:true,weapon:'sr'}],
    [219,{yaw:.35}],[271,{yaw:.46,fire:true}],[302,{yaw:.47}],[382,{yaw:.5,reload:true}],
    [390,{yaw:.49}],[461,{right:1,yaw:.1}]
  ]
  function run(wakes){
    const channel=roomInput(),out=[]
    channel.begin(0)
    let event=0
    for(const wake of wakes){
      while(event<events.length && events[event][0]<=wake)channel.receive(...events[event++])
      while(out.length<tickCount(wake))out.push(channel.take(out.length+1,p))
    }
    return out
  }
  const batch=run([500,1000,1500])
  assert.deepEqual(batch,run(Array.from({length:150},(_,i)=>(i+1)*10)))
  assert.deepEqual(batch[6],{yaw:.35,fire:true,weapon:'sr'})
  assert.equal(batch.filter(v=>v.reload).length,1)
  assert.deepEqual(batch.at(-1),p)
})

test('a pending tap expires during loading, a different key cannot renew it',()=>{
  const waiting=roomInput()
  waiting.receive(0,{yaw:0,heal:true},true)
  waiting.receive(950,{yaw:.5,weapon:'smg'})
  waiting.receive(960,{yaw:.6})
  waiting.begin(1000)
  assert.deepEqual(waiting.take(1,p),{yaw:.6,weapon:'smg'})
  assert.deepEqual(waiting.take(2,p),{yaw:.6})
  waiting.receive(1100,{yaw:.8},true)
  assert.deepEqual(waiting.take(3,p),{yaw:.6})
  assert.deepEqual(waiting.take(4,p),{yaw:.8,fire:true})
  assert.deepEqual(waiting.take(5,p),{yaw:.8})
})
