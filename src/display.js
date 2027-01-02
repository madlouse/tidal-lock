import { presentation, reloadPhase } from './presentation.js'
import { roomMotion } from './room-motion.js'
import { entryModule } from './loading.js'
import { chooseGraphics } from './quality.js'
import { encodedModels, forgetModels } from './models.js'
import RenderWorker from './render-worker.js?worker&url'

// Workers are per raid. Only the validated, immutable WebP bytes survive.
const weather={}

// Terminating a worker does not necessarily release its in-flight script
// request. Keep the working URL until a startup fails before the first reply.
let retryWorker=false
function openWorker(){
  // The standalone build supplies an inline constructor instead of a URL.
  if(typeof RenderWorker==='function')return new RenderWorker()
  const suffix=RenderWorker.includes('?')?'&retry':'?retry'
  return new Worker(retryWorker?RenderWorker+suffix:RenderWorker,
    import.meta.env.DEV?{type:'module'}:undefined)
}

function presented(canvas,frame) {
  if(frame.shot){
    canvas.confirmedShot=frame.confirmed?frame.shot:null
    canvas.dataset.shot=frame.shot
  }
  canvas.framing=frame.framing
  const mode=frame.framing.scoped?'scope':frame.framing.external?'shoulder':'first'
  if(canvas.dataset.camera!==mode)canvas.dataset.camera=mode
  if(canvas.dataset.held!==frame.held)canvas.dataset.held=frame.held
  if(canvas.dataset.weapon!==frame.weapon)canvas.dataset.weapon=frame.weapon
  if(canvas.dataset.motion!==frame.motion)canvas.dataset.motion=frame.motion
  return frame.steps
}

function packet(state,index,view,ads,elapsed,shots) {
  const {players,bots,opened,openedAt,time}=state
  return {state:{players,bots,opened,openedAt,time,range:!!state.range},index,yaw:view.yaw,pitch:view.pitch,third:view.third,side:view.side,turn:view.turn,
    fall:view.fall,reduced:view.reduced,ads,shots,elapsed,
    w:innerWidth,h:innerHeight,dpr:devicePixelRatio}
}

// A software WebGL call can take longer than a normal input heartbeat. Keep
// network input on the page and allow only one submitted frame per worker.
function offscreen(options,first,lost,progress,signal) {
  return new Promise((resolve,reject)=>{
    const canvas=document.createElement('canvas')
    const surface=canvas.transferControlToOffscreen()
    const worker=openWorker()
    canvas.dataset.quality=options.low?'low':'high'
    canvas.dataset.thread='worker'
    canvas.dataset.software=String(options.software && !options.compat)
    canvas.dataset.compat=String(options.compat)
    let ready=false,started=false,closed=false,replied=false,timer
    let steps=[],pendingReload=0,pendingId='ar'
    const fail=error=>{
      if(closed)return
      closed=true
      if(!replied)retryWorker=!retryWorker
      signal?.removeEventListener('abort',abort)
      clearTimeout(timer)
      worker.terminate()
      if(started)lost()
      else reject(error)
    }
    const abort=()=>fail(signal.reason)
    signal?.addEventListener('abort',abort,{once:true})
    worker.onerror=event=>{
      event.preventDefault()
      fail(new Error(event.message||'Rendering worker unavailable'))
    }
    worker.onmessageerror=()=>fail(new Error('Invalid rendering message'))
    // A long but advancing cold start must not build the entire port
    // twice. Keep the stall timeout for each stage, including readback.
    function watch(){
      clearTimeout(timer)
      timer=setTimeout(()=>fail(new Error('Worker startup timeout')),25000)
    }
    const display={
      canvas,
      ready:()=>ready,
      reloadPhase:()=>reloadPhase(canvas.dataset.weapon,pendingReload,pendingId),
      draw(frame){
        pendingId=frame.state.players[frame.index].weapon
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
      replied=true
      if(data.closed){
        clearTimeout(timer)
        worker.terminate()
        return
      }
      if(closed)return
      if(data.error)return fail(new Error(data.error))
      if('bank' in data){
        weather.bank=data.bank
        return
      }
      if(data.loading){
        if(!started && progress(data.loading))watch()
        return
      }
      clearTimeout(timer)
      pendingReload=0
      steps=presented(canvas,data)
      ready=true
      if(started)display.onPresent?.()
      else{
        started=true
        signal?.removeEventListener('abort',abort)
        resolve(display)
      }
    }
    watch()
    worker.postMessage({...options,canvas:surface,frame:first},[surface])
  })
}

const loadRender=entryModule(()=>import('./render.js'),()=>import('./render.js?retry'),'render')
export async function startDisplay(mode,state,index,lost,pose={},progress=()=>true,entry={}){
  const {signal}=entry
  const {canvas,context,low,software:cpu,compat=false}=await chooseGraphics(mode)
  const software=cpu||compat
  const release=()=>context.getExtension('WEBGL_lose_context')?.loseContext()
  const first=packet(state,index,{...state.players[index],...pose},0,0,[])
  try {
    signal?.throwIfAborted()
    signal?.addEventListener('abort',release,{once:true})
    const options={low,software,compat,auto:mode==='auto',fine:mode==='high',weather,buffers:await encodedModels(low,entry)}
    signal?.throwIfAborted()
    // Rooms credit completed model downloads as before. For solo play,
    // distinguish a pending renderer import from actual mesh decoding.
    if(entry.render)entry.render()
    else progress('decode')
    if(software && typeof Worker!=='undefined' && canvas.transferControlToOffscreen){
      try {
        const worker=await offscreen(options,first,lost,progress,signal)
        release()
        return worker
      } catch(error) {
        signal?.throwIfAborted()
        // Some engines expose OffscreenCanvas but only support 2D in workers.
        console.warn('Using on-page WebGL:',error.message)
      }
    }
    const {createView}=await loadRender(signal)
    signal?.throwIfAborted()
    const view=await createView(canvas,context,{...options,shade:software,signal},progress)
    if(signal?.aborted){
      view.dispose()
      throw signal.reason
    }
    progress('frame')
    let steps=presented(canvas,view.draw(first))
    progress('present')
    canvas.dataset.thread='page'
    canvas.dataset.software=String(cpu)
    canvas.dataset.compat=String(compat)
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
    if(!context.isContextLost())release()
    // A cancelled attempt may finish after a later one has populated the cache.
    if(!signal?.aborted)forgetModels()
    throw error
  } finally {
    signal?.removeEventListener('abort',release)
  }
}

// Store short visual events until a frame can actually display them. The
// local crosshair and room messages use their own cursor and never wait.
export function submitter(display,index,online=false){
  const interpolate=online && roomMotion(index)
  let previous=performance.now()
  const poses=presentation(index)
  return (state,view,ads,events,now,cue=false,playing=true)=>{
    poses.observe(state.players[index],events)
    if(cue || !display.ready())return false
    const elapsed=Math.max(0,(now-previous)*.001)
    const dt=Math.min(.35,elapsed)
    previous=now
    const shown=interpolate?interpolate(state,view,now,elapsed):state
    const {players,shots}=poses.consume(shown,elapsed)
    // If a single frame already takes longer than raising the gun,
    // finish the zoom on this frame. Avoid two expensive re-projections
    // for the same stationary view just a fraction of a degree apart.
    const me=players[index]
    const zoom=elapsed>.16 && me.weapon!=='sr'?Number(me.ads):ads
    const frame=packet(shown,index,view,zoom,dt,shots)
    frame.interval=playing?elapsed:0
    frame.state.players=players
    display.draw(frame)
    return true
  }
}
