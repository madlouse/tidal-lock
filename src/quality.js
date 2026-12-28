// Some browsers accept failIfMajorPerformanceCaveat even on a CPU renderer.
// Only look at the local WebGL adapter to choose a preset. Never send or save it.
function cpuRenderer(gl) {
  const info=gl.getExtension('WEBGL_debug_renderer_info')
  if(!info)return false
  return /swiftshader|llvmpipe|softpipe|software rasterizer|microsoft basic render/i
    .test(gl.getParameter(info.UNMASKED_RENDERER_WEBGL))
}

export function graphics(mode) {
  let canvas=document.createElement('canvas')
  let high=mode!=='low' && canvas.getContext('webgl2',{
    antialias:true,powerPreference:'high-performance',failIfMajorPerformanceCaveat:mode!=='high'
  })
  if(high && cpuRenderer(high)){
    // Antialiasing is locked at context creation. Drop the unused probe before
    // loading any assets and ask for a single-sample buffer on a CPU, even if the
    // player explicitly selects the higher detail meshes.
    high.getExtension('WEBGL_lose_context')?.loseContext()
    canvas=document.createElement('canvas')
    high=null
  }
  const context=high||canvas.getContext('webgl2',{antialias:false})
  if(!context)throw new Error('WebGL 2 unavailable')
  const low=mode!=='high' && !high
  canvas.dataset.quality=low?'low':'high'
  return {canvas,context,low,software:cpuRenderer(context)}
}

// Some browsers report a generic GPU even on an unaccelerated display.
// Before allocating the level, time a small, repeatable patch of lit
// geometry in the detached WebGL context. Never read pixels or retain
// an identifier. An unsupported probe keeps the normal WebGL path.
async function capacity(gl) {
  const p=gl.createProgram()
  if(!p)return 'normal'
  let sync
  try{
    const add=(stage,source)=>{
      const shader=gl.createShader(stage)
      gl.shaderSource(shader,'#version 300 es\n'+source)
      gl.compileShader(shader)
      gl.attachShader(p,shader)
      gl.deleteShader(shader)
    }
    add(gl.VERTEX_SHADER,`
      out vec3 light;
      const vec2 offsets[6]=vec2[](vec2(0),vec2(1,0),vec2(0,1),vec2(1,0),vec2(1),vec2(0,1));
      void main(){
        int n=gl_VertexID/6;
        vec2 uv=(vec2(n%96,n/96)+offsets[gl_VertexID%6])/vec2(96.,64.);
        vec3 l=vec3(uv,float(gl_InstanceID)+1.);
        light=normalize(vec3(sin(l.x*l.z),cos(l.y*l.z),l.z));
        gl_Position=vec4(uv*2.-1.,light.x,1.);
      }`)
    add(gl.FRAGMENT_SHADER,`
      precision highp float;
      in vec3 light;
      out vec4 colour;
      void main(){
        vec3 n=normalize(light);
        float sun=max(.0,dot(n,vec3(.2,.4,.85)));
        colour=vec4(n*(.3+.47*sun)+vec3(.5,.4,.2)*pow(sun,32.),1.);
      }`)
    gl.linkProgram(p)
    if(!gl.getProgramParameter(p,gl.LINK_STATUS))return 'normal'
    gl.useProgram(p)
    async function time(layers){
      const start=performance.now()
      gl.drawArraysInstanced(gl.TRIANGLES,0,96*64*6,layers)
      sync=gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE,0)
      gl.flush()
      if(!sync)throw Error('No WebGL fence')
      let state
      do{
        await new Promise(resolve=>setTimeout(resolve,3))
        state=gl.clientWaitSync(sync,0,0)
      }while(state===gl.TIMEOUT_EXPIRED && !document.hidden && performance.now()-start<500)
      gl.deleteSync(sync)
      sync=null
      if(state===gl.WAIT_FAILED || gl.isContextLost() || document.hidden)throw Error('Probe unavailable')
      return performance.now()-start
    }
    // The first draw includes shader compilation. Ignore it. A fast
    // sample rules out both fallbacks without taking the second sample.
    const aa=!!gl.getContextAttributes()?.antialias
    // Without MSAA the default 300x150 buffer can complete on a CPU in
    // under 30 ms even when a normal low-detail scene takes over 300 ms.
    // Sample the low tier's actual landscape area before deciding. A
    // 640x360 draw with eight layers is 98,304 triangles, still less than
    // half the geometry of the opening frame at that tier.
    if(!aa){
      gl.canvas.width=640
      gl.canvas.height=360
      gl.viewport(0,0,640,360)
    }
    const layers=aa?6:8
    await time(1)
    const first=await time(layers)
    if(first<24)return 'normal'
    const second=await time(layers)
    return workload(first,second,aa)
  }catch{
    return 'normal'
  }finally{
    if(sync)gl.deleteSync(sync)
    gl.useProgram(null)
    gl.deleteProgram(p)
    gl.clear(gl.COLOR_BUFFER_BIT)
  }
}

// Measured time includes event-loop scheduling. Prefer the faster of
// the two warm draws to avoid dropping detail after a single long task.
export function workload(a,b,aa) {
  const best=Math.min(a,b)
  if(best>=(aa?75:38))return 'compat'
  return best>=24?'light':'normal'
}

export async function chooseGraphics(mode){
  const preset=graphics(mode)
  if(preset.software || document.hidden || mode==='high')return preset
  let level=await capacity(preset.context)
  if(level==='normal' || document.hidden)return preset
  let result=preset
  if(!preset.low){
    preset.context.getExtension('WEBGL_lose_context')?.loseContext()
    result=graphics('low')
    // A marginal multisample result alone cannot predict the cost of
    // single-sample WebGL. Check the actual replacement before loading
    // the port. One fast warm draw still keeps native geometry.
    if(level==='light' && !result.software && !document.hidden)
      level=await capacity(result.context)
  }
  // A slow draw alone cannot tell us which GPU is installed. Mark the
  // fallback separately from a browser-reported software adapter.
  result.compat=level==='compat' && !result.software
  return result
}

// Only an explicit high preset spends extra pixels on high-density
// hardware displays. Keep the same area budget for tall and square windows.
export function sceneScale(w,h,dpr,{low,software,fine},limit){
  const side=Math.max(w,h)
  if(!fine || low || software)return Math.min(dpr,1.5,(low?640:software?768:1600)/side)
  return Math.min(dpr,2,Math.min(2560,limit)/side,Math.sqrt((2560*1440)/(w*h)))
}

// When rendering on the CPU, do not queue another frame behind a slow one.
// WebGL's non-blocking fence leaves the UI, input and server clock independent.
export function frameGate(gl,paced) {
  let pending=null
  function dispose(){
    if(pending)gl.deleteSync(pending)
    pending=null
  }
  return {
    ready(frame){
      if(!pending)return true
      const status=gl.clientWaitSync(pending,0,0)
      if(status===gl.TIMEOUT_EXPIRED)return false
      // A failed wait may release the queue, but cannot certify a draw.
      if(frame?.shot && (status===gl.CONDITION_SATISFIED || status===gl.ALREADY_SIGNALED))
        frame.confirmed=true
      dispose()
      return true
    },
    submitted(){
      if(!paced)return
      pending=gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE,0)
      gl.flush()
    },
    dispose
  }
}

// Only the automatic full-detail preset can trade scene pixels for
// frame time. The regular and scoped cameras keep their CSS aspect,
// lens, actor LODs and sight marks. Never resize a hot muzzle or sight.
export function adaptiveScale({auto,low,software,fine}){
  if(!auto || fine || low || software)return null
  let sides=[]
  let width,height,native,step=0,desired=0,last=2
  let hold=0,period=0,count=0,slow=0,fast=0,over=0,clear=0,guard=0
  function reset(){
    period=count=slow=fast=over=clear=0
    desired=step
  }
  return (w,h,base,seconds,aiming,fired)=>{
    if(w!==width || h!==height || base!==native){
      width=w;height=h;native=base
      // A narrow native buffer is already within the smallest budget.
      const side=Math.max(w,h)*base
      sides=[side]
      for(const cap of [1280,1024])if(cap<=side*.92)sides.push(cap)
      last=sides.length-1
      step=guard=0
      hold=.65
      reset()
    }
    if(!last)return base
    // A severely overloaded visible frame may itself take over 800 ms.
    // Credit one sample per frame. Pauses pass zero from the game loop.
    const valid=seconds>0 && seconds<4
    if(valid)guard=fired ? .22 : Math.max(0,guard-seconds)
    if(!valid){
      reset()
      hold=Math.max(hold,.4)
    }else if(hold>0)hold-=seconds
    else{
      period+=seconds
      count++
      if(seconds>.037)slow++
      if(seconds<.022)fast++
      // Count frames, not lost milliseconds. A compile or a single
      // long browser task cannot produce a slow evaluation window.
      if(period>=.9 && count>=6){
        over=slow>=count*.56?over+1:0
        clear=fast>=count*.9?clear+1:0
        period=count=slow=fast=0
        desired=over>=2?Math.min(last,step+1):clear>=7?Math.max(0,step-1):step
      }
      if(desired!==step && !aiming && !guard){
        step=desired
        hold=1.1
        reset()
      }
    }
    return step?Math.min(base,sides[step]/Math.max(w,h)):base
  }
}
