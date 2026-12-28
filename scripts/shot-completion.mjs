// Test-page only. Observe a fence immediately after the first submitted
// shot for this press. The time includes browser scheduling and polling.
// Poll without blocking input or forcing a framebuffer readback.
export function completionProbe(canvas,now){
  const pending=new Set()
  const release=row=>{
    if(!pending.delete(row))return
    clearTimeout(row.timer)
    row.gl.deleteSync(row.sync)
  }
  function sample(shot,item,start){
    if(canvas.dataset.thread==='worker'){
      // The worker already waits for this frame. The page cannot create
      // fences on the transferred canvas, or timestamp the worker clock.
      if(shot && String(canvas.confirmedShot)===shot)item.drawn=item.receipt
      return
    }
    const gl=canvas.getContext('webgl2')
    if(!gl || gl.isContextLost())return
    const sync=gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE,0)
    if(!sync)return
    const row={gl,sync}
    pending.add(row)
    function check(){
      if(!pending.has(row))return
      const status=gl.clientWaitSync(sync,0,0)
      const elapsed=now()-start
      if(elapsed<=3000 && !gl.isContextLost()){
        if(status===gl.TIMEOUT_EXPIRED){
          row.timer=setTimeout(check,3)
          return
        }
        if(status===gl.CONDITION_SATISFIED || status===gl.ALREADY_SIGNALED)
          item.drawn=Math.round(elapsed*10)/10
      }
      release(row)
    }
    gl.flush()
    row.timer=setTimeout(check,0)
  }
  return {sample,cancel(){for(const row of pending)release(row)}}
}

// A different drawing buffer on the same display is a quality change.
// Do not compare across browser zoom, rotation or a moved window.
export function recordSize(data,world,w,h,dpr) {
  if(data.resolution[0]!==w || data.resolution[1]!==h || data.dpr!==dpr)data.resized=true
  if(data.resized || !world.width || !world.height)return
  if(world.width===data.buffer[0] && world.height===data.buffer[1])return
  if(data.requested==='auto' && data.quality==='high' && data.thread==='page' &&
    !data.software && !data.compat){
    data.scales??=[[0,...data.buffer]]
    data.scales.push([Math.round(data.activeMs*10)/10,world.width,world.height])
  }
  data.buffer=[world.width,world.height]
}
