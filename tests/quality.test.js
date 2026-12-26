import test from 'node:test'
import assert from 'node:assert/strict'
import { graphics, frameGate } from '../src/quality.js'

function adapter(t,label) {
  const requests=[]
  let abandoned=0
  const old=globalThis.document
  t.after(()=>{if(old)globalThis.document=old;else delete globalThis.document})
  const context={
    getExtension(id){
      if(id==='WEBGL_debug_renderer_info')return {UNMASKED_RENDERER_WEBGL:1}
      if(id==='WEBGL_lose_context')return {loseContext(){abandoned++}}
    },
    getParameter(){return label}
  }
  globalThis.document={createElement(){
    return {dataset:{},getContext(type,settings){
      assert.equal(type,'webgl2')
      requests.push(settings)
      return context
    }}
  }}
  return {requests,abandoned:()=>abandoned}
}

test('TL-05: auto detects CPU adapters accepted by WebGL and preserves an explicit detail choice',t=>{
  const mock=adapter(t,'ANGLE (Google, Vulkan (SwiftShader Device))')
  assert.equal(graphics('auto').canvas.dataset.quality,'low')
  assert.equal(graphics('high').canvas.dataset.quality,'high')
  assert.equal(graphics('low').canvas.dataset.quality,'low')
  assert.deepEqual(mock.requests.map(r=>r.antialias),[true,false,true,false,false])
  assert.equal(mock.abandoned(),2)
})

test('TL-05: auto retains full detail and MSAA with a hardware adapter',t=>{
  const mock=adapter(t,'Dedicated GPU')
  const preset=graphics('auto')
  assert.ok(!preset.low && !preset.software)
  assert.equal(mock.abandoned(),0)
  assert.equal(mock.requests[0].antialias,true)
})

test('TL-07: pending work never blocks on a fence and is released on exit',()=>{
  let flushed=0,freed=0,done=false
  const gl={TIMEOUT_EXPIRED:0,SYNC_GPU_COMMANDS_COMPLETE:1,
    fenceSync:()=>({}),deleteSync(){freed++},flush(){flushed++},
    clientWaitSync(_,flags,ns){assert.equal(flags,0);assert.equal(ns,0);return done?1:0}}
  const queue=frameGate(gl,true)
  assert.equal(queue.ready(),true)
  queue.submitted()
  assert.equal(queue.ready(),false)
  done=true
  assert.equal(queue.ready(),true)
  assert.equal(freed,1)
  queue.submitted()
  queue.dispose()
  queue.dispose()
  assert.equal(freed,2)
  const hardware=frameGate(gl,false)
  hardware.submitted()
  assert.equal(hardware.ready(),true)
  assert.equal(flushed,2)
})
