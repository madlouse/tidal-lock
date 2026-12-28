import test from 'node:test'
import assert from 'node:assert/strict'
import { graphics, frameGate, sceneScale, chooseGraphics, workload, adaptiveScale } from '../src/quality.js'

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
  return {gl:context,requests,abandoned:()=>abandoned}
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

test('TL-05: high density rendering must be opt-in, capped per side and by area',()=>{
  const scale=(w,h,options={},dpr=2,limit=8192)=>sceneScale(w,h,dpr,options,limit)
  const fine={fine:true}
  assert.equal(scale(1280,720),1.25)
  assert.equal(scale(1280,720,fine),2)
  assert.equal(scale(1280,720,fine,1),1)
  assert.equal(scale(1280,720,fine,2,2048),1.6)
  assert.equal(scale(1920,1920,fine),1)
  assert.equal(scale(3840,2160,fine),2/3)
  assert.equal(scale(2160,3840,fine),2/3)
  assert.equal(scale(1440,2560,{fine:true,software:true}),.3)
  assert.equal(scale(1440,2560,{fine:true,low:true}),.25)
  for(const w of [320,844,1280,1440,2160,3440]){
    for(const h of [320,960,1536,1800,2160,3840]){
      const d=scale(w,h,fine,3)
      assert.ok(d<=2 && Math.floor(Math.max(w,h)*d)<=2560)
      assert.ok(Math.floor(w*d)*Math.floor(h*d)<=2560*1440)
    }
  }
})

test('TL-05: the faster warm submission sets the fallback, independent of the adapter name',()=>{
  for(const aa of [true,false]){
    assert.equal(workload(14,160,aa),'normal')
    assert.equal(workload(300,7,aa),'normal')
    assert.equal(workload(26,26,aa),'light')
    assert.equal(workload(125,195,aa),'compat')
  }
  assert.equal(workload(65,81,true),'light')
  assert.equal(workload(65,81,false),'compat')
})

test('TL-05: expensive generic WebGL retains the requested setting and releases probe resources',async t=>{
  const mock=adapter(t,'Generic GPU')
  const gl=mock.gl
  let layers=[],duration=[],now=0,fences=0,programs=0,fail=false
  const viewports=[]
  t.mock.method(performance,'now',()=>now)
  Object.assign(gl,{
    TIMEOUT_EXPIRED:1,WAIT_FAILED:2,TRIANGLES:4,
    canvas:{},viewport(...rect){viewports.push(rect)},
    createProgram(){programs++;return {}},deleteProgram(){programs--},
    createShader(){return {}},shaderSource(){},compileShader(){},attachShader(){},deleteShader(){},
    linkProgram(){},getProgramParameter(){return true},useProgram(){},
    drawArraysInstanced(mode,start,count,n){layers.push(n);now+=duration.shift()},
    fenceSync(){fences++;return {}},flush(){},deleteSync(){fences--},
    clientWaitSync(_,flags,ns){assert.equal(ns,0);return fail?2:0},
    isContextLost(){return false},clear(){},getContextAttributes(){return mock.requests.at(-1)}
  })
  duration=[134,4]
  const fast=await chooseGraphics('auto')
  assert.ok(!fast.low && !fast.software && !fast.compat)
  assert.deepEqual(layers,[1,6])
  layers=[]
  duration=[1,230,85]
  const slow=await chooseGraphics('auto')
  assert.ok(slow.low && !slow.software && slow.compat)
  assert.equal(slow.canvas.dataset.quality,'low')
  assert.deepEqual(layers,[1,6,6])
  assert.equal(mock.abandoned(),1)
  layers=[]
  for(const [times,compat] of [[[160,7],false],[[160,96,32],false],[[160,56,42],true]]){
    duration=[140,110,68,...times]
    const marginal=await chooseGraphics('auto')
    assert.deepEqual(layers,[1,6,6,1,8,...(times.length===3?[8]:[])])
    assert.ok(marginal.low && !marginal.software)
    assert.equal(marginal.compat,compat)
    assert.equal(duration.length,0)
    assert.equal(programs,0)
    assert.equal(fences,0)
    layers=[]
  }
  assert.equal(viewports.length,3)
  assert.deepEqual(gl.canvas,{width:640,height:360})
  assert.ok(viewports.every(([x,y,w,h])=>!x && !y && w===640 && h===360))
  duration=[147,60,44]
  const low=await chooseGraphics('low')
  assert.ok(low.low && !low.software && low.compat)
  assert.deepEqual(layers,[1,8,8])
  layers=[]
  const requested=await chooseGraphics('high')
  assert.ok(!requested.low && !requested.software && !requested.compat)
  assert.deepEqual(layers,[])
  document.hidden=true
  await chooseGraphics('auto')
  assert.deepEqual(layers,[])
  document.hidden=false
  fail=true
  duration=[2]
  const unsupported=await chooseGraphics('auto')
  assert.ok(!unsupported.low && !unsupported.compat)
  assert.equal(programs,0)
  assert.equal(fences,0)
  assert.equal(mock.abandoned(),4)
})

// A clip is evaluated in wall time. We deliberately feed both irregular
// and fixed cadences to distinguish a slow run from a single long compile.
function frames(width=1600,height=900,dpr=1){
  const adapt=adaptiveScale({auto:true}),base=sceneScale(width,height,dpr,{})
  return (n,dt,held=false,shot=false)=>{
    let pixels
    for(let j=0;j<n;j++)pixels=adapt(width,height,base,dt,held,shot)*Math.max(width,height)
    return Math.round(pixels)
  }
}

test('TL-07: sustained load affects only full-detail automatic scene pixels',()=>{
  for(const mode of [{},{fine:true},{auto:true,software:true},{auto:true,low:true},{auto:true,fine:true}]){
    assert.equal(adaptiveScale(mode),null)
  }
  const play=frames()
  assert.equal(play(210,1/30),1600)
  assert.equal(play(1,.62),1600)
  assert.equal(play(43,.02),1600)
  assert.equal(play(14,.1),1600)
  assert.equal(play(12,.1),1280)
  assert.equal(play(9,.1),1280)
  assert.equal(play(24,.1),1024)
  assert.equal(play(100,.06),1024)
  assert.equal(play(360,1/60),1024)
  assert.equal(play(112,1/60),1280)
  assert.equal(play(250,1/60),1280)
  assert.equal(play(265,1/60),1600)
  // A source narrower than the floor or only a few pixels above a
  // budget should never pay for a resize that barely saves anything.
  for(const [w,h,dpr,last] of [[568,320,2,852],[1180,820,2,1024],[844,390,2,1024],
    [1280,720,1,1024],[1290,720,1,1024],[1005,1045,1,1045],[900,1600,1,1024]]){
    assert.equal(frames(w,h,dpr)(240,.045),last)
  }
})

test('TL-07: pause, rotation, ADS and live shots do not trigger a resize',()=>{
  const play=frames()
  for(let i=0;i<12;i++){
    assert.equal(play(19,.06),1600)
    assert.equal(play(1,i%2?0:12),1600)
  }
  assert.equal(play(100,.06,true),1600)
  assert.equal(play(48,.06,false,true),1600)
  assert.equal(play(3,.06),1600)
  assert.equal(play(1,.06),1280)
  assert.equal(play(74,.06,true),1280)
  assert.equal(play(1,0),1280)
  assert.equal(play(10,.06),1280)
  const heavy=frames()
  assert.equal(heavy(11,1.23),1600)
  assert.equal(heavy(2,1.23),1280)
  assert.equal(heavy(22,.85),1024)
  const measure=adaptiveScale({auto:true})
  for(let i=0;i<110;i++)measure(1600,900,1,.06,false,false)
  assert.equal(measure(1600,900,1,.06),.64)
  assert.equal(measure(900,1600,1,.06),1)
  assert.equal(measure(768,1024,1.5,.06),1.5)
  for(let i=0;i<110;i++)measure(768,1024,1.5,.06)
  assert.equal(measure(768,1024,1.5,.06),1)
  assert.equal(measure(768,1024,1.25,.06),1.25)
})
