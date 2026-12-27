import test from 'node:test'
import assert from 'node:assert/strict'
import { milestones,stages } from '../src/loading.js'
import { loadWindow } from '../server/rooms.js'

test('TL-07: a worker restart does not duplicate completed stages or reset the watchdog',()=>{
  const seen=[]
  const post=milestones((stage,n)=>seen.push([stage,n]))
  assert.ok(post('decode'))
  assert.ok(post('port'))
  for(const stage of [null,'decode','port','other',true])assert.equal(post(stage),false)
  for(const stage of ['actors','frame','present'])assert.ok(post(stage))
  assert.deepEqual(seen,stages.map((stage,i)=>[stage,i+1]))
})

test('TL-08: genuine progress renews only this player’s startup window',()=>{
  const host=loadWindow(0,1000),guest=loadWindow(0,1000)
  guest.advance('decode',10000)
  guest.advance('port',24000)
  assert.ok(host.expired(21000))
  assert.ok(!guest.expired(43999))
  for(const stage of [0,[],null,'decode','port','unknown'])guest.advance(stage,42000)
  assert.ok(guest.expired(44000))
  guest.advance('actors',44001)
  assert.ok(guest.expired(44002))
})

test('TL-08: preserve the complete raid clock after a slow start or a late join',()=>{
  for(const [joined,last] of [[0,60000],[40000,100000],[70000,110000],[90000,110000]]){
    const clock=loadWindow(0,joined)
    for(const [i,name] of stages.entries())clock.advance(name,joined+10000*(i+1))
    assert.ok(!clock.expired(last-1))
    assert.ok(clock.expired(last))
    assert.ok(last+180000+10000<=300000)
  }
})

test('TL-08: page stalled during first-frame setup may resume within the server grace period',async t=>{
  // The WebSocket and its timeout callbacks run on the same JS thread.
  // Reproduce a timer task running before queued snapshots after a stall.
  t.mock.timers.enable({apis:['setTimeout']})
  const {connect}=await import('../src/network.js')
  const old=Object.getOwnPropertyDescriptors(globalThis)
  let socket,started=0
  class Channel {
    constructor(){this.readyState=1;socket=this}
    send(){}
    close(){this.readyState=3;this.onclose()}
    deliver(type,time){this.onmessage({data:JSON.stringify({type,index:0,game:{time}})})}
  }
  for(const [name,value] of Object.entries({
    location:{protocol:'http:',host:'localhost'},WebSocket:Channel
  })){
    Object.defineProperty(globalThis,name,{configurable:true,value})
    t.after(()=>{
      if(old[name])Object.defineProperty(globalThis,name,old[name])
      else delete globalThis[name]
    })
  }
  const room=connect('123456',{start:()=>started++,failure:assert.fail})
  socket.onopen()
  socket.deliver('start',0)
  room.preparing('port')
  t.mock.timers.tick(11900)
  assert.equal(room.lost,false)
  socket.deliver('state',0)
  room.preparing('frame')
  t.mock.timers.tick(19800)
  assert.equal(room.lost,false)
  socket.deliver('state',.0333)
  assert.equal(started,1)
  assert.equal(room.state.time,.0333)
  t.mock.timers.tick(9999)
  assert.equal(room.lost,false)
  t.mock.timers.tick(1)
  assert.equal(room.lost,true)
  assert.equal(socket.readyState,3)
  const stalled=connect('123456',{start:()=>started++,failure:assert.fail})
  socket.deliver('start',0)
  t.mock.timers.tick(23000)
  assert.equal(stalled.lost,true)
  assert.equal(socket.readyState,3)
})
