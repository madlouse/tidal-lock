// Request in the tap task. Browsers without a lock API (including some
// tablets) keep their native rotation, without blocking the game on a prompt.
export function landscape(screen,doc){
  const orientation=screen?.orientation
  let owned=false,pending=false,locked=false,active=false
  async function enter(){
    active=true
    if(pending || locked || typeof orientation?.lock!=='function')return
    pending=true
    try {
      if(!doc.fullscreenElement && doc.fullscreenEnabled && doc.documentElement.requestFullscreen){
        try{
          await doc.documentElement.requestFullscreen()
          owned=doc.fullscreenElement===doc.documentElement
        }catch{/* Installed apps can still allow a direction lock. */}
      }
      if(active){
        await orientation.lock('landscape')
        locked=true
      }
    }catch{/* The portrait controls and manual rotation remain available. */}
    finally{
      pending=false
      if(!active)leave()
    }
  }
  function leave(){
    active=false
    if(locked){
      locked=false
      try{orientation.unlock()}catch{/* The OS may have released the lock first. */}
    }
    if(owned && doc.fullscreenElement===doc.documentElement)doc.exitFullscreen().catch(()=>{})
    owned=false
  }
  doc.addEventListener('fullscreenchange',()=>{
    if(!doc.fullscreenElement){owned=false;locked=false}
  })
  return {enter,leave}
}
