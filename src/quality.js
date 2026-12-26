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

// When rendering on the CPU, do not queue another frame behind a slow one.
// WebGL's non-blocking fence leaves the UI, input and server clock independent.
export function frameGate(gl,paced) {
  let pending=null
  function dispose(){
    if(pending)gl.deleteSync(pending)
    pending=null
  }
  return {
    ready(){
      if(!pending)return true
      if(gl.clientWaitSync(pending,0,0)===gl.TIMEOUT_EXPIRED)return false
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
