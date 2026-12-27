import test from 'node:test'
import assert from 'node:assert/strict'
import { createGame, step, traceAim } from '../src/sim.js'
import { patrolClear } from '../src/routing.js'
import { roomMotion } from '../src/room-motion.js'
import { sightline } from '../src/weapons.js'

const view={yaw:0,pitch:0}
function scene(x,time=1){
  const s=createGame(2,32)
  s.bots=[]
  s.time=time
  Object.assign(s.players[0],{x,moving:true})
  return s
}

test('fast room frames share an observed stride, turn locally and finish at the received pose',()=>{
  for(const hz of [30,60,90,120,144]){
    const draw=roomMotion(0)
    const first=scene(0),second=scene(.28,1.0667)
    second.players[0].mag=27
    const original=structuredClone(second)
    draw(first,view,0,1/hz)
    const turned={yaw:.07,pitch:-.05}
    let last=0
    for(let i=1;i<=Math.ceil(.12*hz);i++){
      const shown=draw(second,turned,i*1000/hz,1/hz),p=shown.players[0]
      assert.ok(p.x>=last && p.x<=.28 && .28-p.x<=.200001)
      if(i===1)assert.ok(p.x>0 && p.x<.28)
      if(i*1000/hz>=55)assert.equal(p.x,.28)
      assert.equal(p.mag,27)
      assert.equal(p.yaw,turned.yaw)
      assert.equal(p.pitch,turned.pitch)
      assert.equal(shown.time,second.time)
      assert.equal(shown.events,second.events)
      last=p.x
    }
    assert.deepEqual(second,original)
  }
})

test('a regular 20 Hz lateral stride keeps moving between updates and stops without overshoot',()=>{
  for(const hz of [60,90,120,144]){
    const draw=roomMotion(0)
    let last=0,packet,received=-1
    for(let i=0;i<=hz+10;i++){
      const sequence=Math.min(20,Math.floor(i*20/hz))
      if(sequence!==received){
        received=sequence
        packet=scene(.1*sequence,1+sequence/20)
      }
      const p=draw(packet,{yaw:0,pitch:-.75},i*1000/hz,1/hz).players[0]
      assert.ok(p.x>=last && p.x<=packet.players[0].x)
      if(sequence>0 && i<=hz){
        assert.ok(p.x>last)
        assert.ok(p.x-last<.04)
      }
      last=p.x
    }
    assert.equal(last,2)
  }
})

test('a backlog after a network stall cannot add the previous stride to the correction',()=>{
  const draw=roomMotion(0)
  const before=scene(0),late=scene(.5333,1.0667),current=scene(2.6667,1.3333)
  for(const s of [before,late,current])s.players[0].sprint=true
  draw(before,view,0,1/60)
  draw(before,view,260,1/60)
  const a=draw(late,view,277,1/60).players[0]
  const b=draw(current,view,310,1/60).players[0]
  assert.equal(a.x,late.players[0].x)
  assert.equal(b.x-a.x,current.players[0].x-late.players[0].x)
})

test('no old step on a slow frame, reduced motion, death, stall, reset or change of target',()=>{
  for(const kind of ['slow','reduced','death','gap','reset','hit']){
    const draw=roomMotion(0)
    const a=scene(0),b=scene(.33,1.0667)
    if(kind==='death')Object.assign(b.players[0],{hp:0,status:'dead'})
    if(kind==='gap')b.time=1.233
    if(kind==='reset')b.time=.1
    if(kind==='hit'){
      // Last pose looks past the head. Current pose has a clear shot.
      for(const s of [a,b])s.bots=[{...createGame().bots[0],x:.47,z:18}]
      assert.equal(traceAim(a,a.players[0],0,0).target,null)
      assert.equal(traceAim(b,b.players[0],0,0).target,2)
    }
    draw(a,view,0,1/60)
    const p=draw(b,{...view,reduced:kind==='reduced'},16,kind==='slow'?.06:1/60)
    assert.equal(p.players[0].x,b.players[0].x,kind)
    assert.equal(draw(b,view,32,1/60).players[0].x,b.players[0].x,kind+' rewind')
  }
})

test('no interpolated pose inside the spawn case or another operator',()=>{
  const draw=roomMotion(0),a=scene(-.48),b=scene(-.28,1.0667)
  Object.assign(a.players[0],{x:-.66,z:31.08})
  Object.assign(b.players[0],{x:-.03,z:30.956})
  for(const s of [a,b])assert.ok(patrolClear(s.players[0].x,s.players[0].z))
  draw(a,view,0,.01)
  const result=draw(b,view,10,.01).players[0]
  assert.ok(patrolClear(result.x,result.z))
  assert.equal(result.x,b.players[0].x)
  const move=roomMotion(0),m=scene(-.36),n=scene(-.355,1.0333)
  Object.assign(m.players[1],{x:.36,z:32})
  Object.assign(n.players[0],{z:31.934})
  Object.assign(n.players[1],{x:.355,z:32.066})
  move(m,view,0,.01)
  const [one,two]=move(n,view,10,.01).players
  assert.ok(Math.hypot(one.x-two.x,one.z-two.z)>=.72)
})

test('both sides of a 30 Hz simulation retain their target, hit zone, cover and bounded sight error',()=>{
  const g=createGame(2,17),draw=[roomMotion(0),roomMotion(1)]
  const held=[{right:.8,forward:1},{right:-.8,forward:1,yaw:Math.PI}]
  let packet,moving=0,frames=0
  for(let i=0;i<390;i++){
    if(i%2===0)step(g,held,1/30)
    if(i%3===0)packet=structuredClone(g)
    for(const [j,p] of packet.players.entries()){
      if(!p.hp)continue
      const view={yaw:p.yaw+.33*Math.sin(i*.067),pitch:p.pitch+.06*Math.cos(i*.038)}
      const seen=draw[j](packet,view,i*1000/60,1/60)
      const me=seen.players[j]
      const {yaw,pitch}=sightline({...p,...view})
      const hit=traceAim(packet,p,yaw,pitch),cast=traceAim(seen,me,yaw,pitch)
      for(const k of ['target','head','caseId','lid','latch','hit','nx','ny','nz'])assert.equal(cast[k],hit[k])
      const d=Math.hypot(p.x-me.x,p.z-me.z)
      if(d>0)moving++
      const limit=(p.aiming || p.ads) ? .05 : .2
      assert.ok(d<=limit+1e-6)
      frames++
    }
    if(i===90)for(const player of held)Object.assign(player,{ads:true,right:-player.right})
    if(i===210)for(const player of held)Object.assign(player,{fire:true,forward:0})
    if(i===270)for(const player of held)Object.assign(player,{fire:false,ads:false,forward:-1})
  }
  assert.ok(moving>frames*.3)
})
