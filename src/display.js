import { presentation, reloadPhase } from './presentation.js'
import { graphics } from './quality.js'
import { encodedModels, forgetModels } from './models.js'
import RenderWorker from './render-worker.js?worker'

function presented(canvas,frame) {
  if(frame.shot)canvas.dataset.shot=frame.shot
  if(canvas.dataset.weapon!==frame.weapon)canvas.dataset.weapon=frame.weapon
  if(canvas.dataset.motion!==frame.motion)canvas.dataset.motion=frame.motion
  return frame.steps
}

function packet(state,index,view,ads,elapsed,shots) {
  const {players,bots,opened,time}=state
  return {state:{players,bots,opened,time},index,yaw:view.yaw,pitch:view.pitch,ads,shots,elapsed,
    w:innerWidth,h:innerHeight,dpr:devicePixelRatio}
}

// A software WebGL call can take longer than a normal input heartbeat. Keep
// network input on the page and allow only one submitted frame per worker.
function offscreen(options,first,lost) {
  return new Promise((resolve,reject)=>{
    const canvas=document.createElement('canvas')
    const surface=canvas.transferControlToOffscreen()
    const worker=new RenderWorker()
    canvas.dataset.quality=options.low?'low':'high'
    canvas.dataset.thread='worker'
    let ready=false,started=false,closed=false,timer
    let steps=[],pendingReload=0
    const fail=error=>{
      if(closed)return
      clearTimeout(timer)
      worker.terminate()
      if(started)lost()
      else reject(error)
    }
    worker.onerror=event=>{
      event.preventDefault()
      fail(new Error(event.message||'Rendering worker unavailable'))
    }
    worker.onmessageerror=()=>fail(new Error('Invalid rendering message'))
    const display={
      canvas,
      ready:()=>ready,
      reloadPhase:()=>reloadPhase(canvas.dataset.weapon,pendingReload),
      draw(frame){
        pendingReload=frame.state.players[frame.index].reload
        ready=false
        worker.postMessage({frame})
      },
      footfalls(){
        const result=steps
        steps=[]
        return result
      },
      dispose(){
        closed=true
        worker.postMessage({close:true})
        timer=setTimeout(()=>worker.terminate(),2000)
      }
    }
    worker.onmessage=({data})=>{
      if(data.closed){
        clearTimeout(timer)
        worker.terminate()
        return
      }
      if(closed)return
      if(data.error)return fail(new Error(data.error))
      clearTimeout(timer)
      pendingReload=0
      steps=presented(canvas,data)
      ready=started=true
      resolve(display)
    }
    timer=setTimeout(()=>fail(new Error('Worker startup timeout')),25000)
    worker.postMessage({...options,canvas:surface,frame:first},[surface])
  })
}

export async function startDisplay(mode,state,index,lost){
  const {canvas,context,low,software}=graphics(mode)
  const release=()=>context.getExtension('WEBGL_lose_context')?.loseContext()
  const first=packet(state,index,state.players[index],0,0,[])
  try {
    const options={low,software,buffers:await encodedModels(low)}
    if(software && typeof Worker!=='undefined' && canvas.transferControlToOffscreen){
      try {
        const worker=await offscreen(options,first,lost)
        release()
        return worker
      } catch(error) {
        // Some engines expose OffscreenCanvas but only support 2D in workers.
        console.warn('Using on-page WebGL:',error.message)
      }
    }
    const {createView}=await import('./render.js')
    const view=await createView(canvas,context,options)
    let steps=presented(canvas,view.draw(first))
    canvas.dataset.thread='page'
    canvas.addEventListener('webglcontextlost',e=>{
      e.preventDefault()
      lost()
    },{once:true})
    return {
      canvas,ready:view.ready,dispose:view.dispose,reloadPhase:()=>reloadPhase(canvas.dataset.weapon),
      draw(frame){steps=presented(canvas,view.draw(frame))},
      footfalls(){const result=steps;steps=[];return result}
    }
  } catch(error) {
    release()
    forgetModels()
    throw error
  }
}

// Store short visual events until a frame can actually display them. The
// local crosshair and room messages use their own cursor and never wait.
export function submitter(display,index){
  let previous=performance.now()
  const poses=presentation(index)
  return (state,view,ads,events,now)=>{
    poses.observe(state.players[index],events)
    if(!display.ready())return
    const elapsed=Math.max(0,(now-previous)*.001)
    const dt=Math.min(.35,elapsed)
    previous=now
    const {players,shots}=poses.consume(state,elapsed)
    // If a single frame already takes longer than raising the gun,
    // finish the zoom on this frame. Avoid two expensive re-projections
    // for the same stationary view just a fraction of a degree apart.
    const zoom=elapsed>.16?Number(players[index].ads):ads
    const frame=packet(state,index,view,zoom,dt,shots)
    frame.state.players=players
    display.draw(frame)
  }
}
