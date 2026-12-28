import { test } from 'node:test'
import assert from 'node:assert/strict'
import { frameGate } from '../src/quality.js'
import { completionProbe, recordSize } from '../scripts/shot-completion.mjs'

function driver(){
  const alive=new Set()
  let status=0,flushes=0
  const gl={
    SYNC_GPU_COMMANDS_COMPLETE:9,TIMEOUT_EXPIRED:0,WAIT_FAILED:1,
    CONDITION_SATISFIED:2,ALREADY_SIGNALED:3,
    isContextLost:()=>false,
    flush(){flushes++},
    fenceSync(type,flags){
      assert.equal(type,9)
      assert.equal(flags,0)
      const sync={}
      alive.add(sync)
      return sync
    },
    clientWaitSync(sync,flags,time){
      assert.equal(flags,0)
      assert.equal(time,0)
      assert.ok(alive.has(sync))
      return status
    },
    deleteSync(sync){assert.ok(alive.delete(sync))}
  }
  return {gl,with(next){status=next},active:()=>alive.size,flushes:()=>flushes}
}

test('TL-07: offscreen receipts only confirm a successfully signalled shot',()=>{
  const d=driver(),gl=d.gl
  const world={dataset:{thread:'worker'},getContext(){assert.fail('transferred')}}
  const probe=completionProbe(world,()=>999)
  const gate=frameGate(gl,true)
  let serial=10
  for(const state of [gl.CONDITION_SATISFIED,gl.WAIT_FAILED,gl.ALREADY_SIGNALED]){
    const frame={shot:++serial},item={receipt:53}
    gate.submitted()
    d.with(gl.TIMEOUT_EXPIRED)
    assert.ok(!gate.ready(frame))
    assert.equal(frame.confirmed,undefined)
    d.with(state)
    assert.ok(gate.ready(frame))
    world.confirmedShot=frame.confirmed?serial:null
    probe.sample(String(serial),item,0)
    assert.equal(item.drawn,state===gl.WAIT_FAILED?undefined:item.receipt)
    const next={}
    probe.sample(String(serial+1),next,0)
    assert.equal(next.drawn,undefined)
    assert.equal(d.active(),0)
  }
  gl.fenceSync=()=>null
  gate.submitted()
  const lost={shot:++serial}
  assert.ok(gate.ready(lost))
  assert.equal(lost.confirmed,undefined)
})

test('TL-07: page shots are fenced individually without waiting on the rendering thread',t=>{
  t.mock.timers.enable({apis:['setTimeout']})
  const d=driver(),gl=d.gl
  const world={dataset:{thread:'page'},getContext(kind){assert.equal(kind,'webgl2');return gl}}
  let time=615
  const probe=completionProbe(world,()=>time)
  const first={receipt:15},second={receipt:5}
  probe.sample('1',first,600)
  t.mock.timers.tick(1)
  assert.equal(d.active(),1)
  assert.equal(first.drawn,undefined)
  time=718
  probe.sample('2',second,713)
  assert.equal(d.active(),2)
  assert.equal(d.flushes(),2)
  time=719.22
  d.with(gl.CONDITION_SATISFIED)
  t.mock.timers.tick(10)
  assert.deepEqual(first,{receipt:15,drawn:119.2})
  assert.deepEqual(second,{receipt:5,drawn:6.2})
  assert.equal(d.active(),0)
})

test('TL-07: failed, late, cancelled and lost completion signals never look like fast frames',t=>{
  t.mock.timers.enable({apis:['setTimeout']})
  const d=driver(),gl=d.gl
  const world={dataset:{thread:'page'},getContext(){return gl}}
  const probe=completionProbe(world,()=>4001)
  for(const reason of ['cancelled','late','failed','lost','null']){
    const item={receipt:68}
    d.with(reason==='failed'?gl.WAIT_FAILED:gl.ALREADY_SIGNALED)
    if(reason==='null')gl.fenceSync=()=>null
    probe.sample('1',item,reason==='late'?1000:3700)
    gl.isContextLost=()=>reason==='lost'
    if(reason==='cancelled'){probe.cancel();probe.cancel()}
    t.mock.timers.tick(30)
    assert.deepEqual(item,{receipt:68})
    assert.equal(d.active(),0)
    gl.isContextLost=()=>false
  }
})

test('TL-09: frame budget history excludes display changes and worker initialization',()=>{
  const begin=()=>({resolution:[1280,720],buffer:[1600,900],dpr:2,requested:'auto',quality:'high',
    thread:'page',activeMs:1245.456})
  const at=(data,width=1280,height=720,dpr=2)=>recordSize(data,{width,height},1280,720,dpr)
  const trial=begin()
  at(trial,0,0)
  at(trial)
  at(trial)
  trial.activeMs=4930
  at(trial,1024,576)
  trial.activeMs=13213.9
  at(trial)
  assert.deepEqual(trial.scales,[[0,1600,900],[1245.5,1280,720],[4930,1024,576],[13213.9,1280,720]])
  for(const patch of [{requested:'high'},{quality:'low'},{thread:'worker'},{software:true},{compat:true}]){
    const other={...begin(),...patch}
    at(other)
    assert.deepEqual(other.buffer,[1280,720])
    assert.equal(other.scales,undefined)
  }
  for(const [w,h,dpr] of [[720,1280,2],[1280,720,1.5],[1278,720,2]]){
    const changed=begin()
    recordSize(changed,{width:w,height:h},w,h,dpr)
    at(changed)
    assert.ok(changed.resized)
    assert.equal(changed.scales,undefined)
    assert.deepEqual(changed.buffer,[1600,900])
  }
})
