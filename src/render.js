import * as T from 'three'
import { softwareLayer } from './software/index.js'
import { backdrop, edgeShade } from './backdrop.js'
import { loadWeather } from './weather.js'
import { loadFinish, portFinish } from './finish.js'
import { createLevel } from './level.js'
import { createActors } from './actors.js'
import { decodeModels } from './kit/tiers.js'
import { frameGate, sceneScale, adaptiveScale } from './quality.js'
import { combatCamera } from './camera.js'

// The same renderer runs on the main thread or a dedicated OffscreenCanvas.
// Only the visible world is sent here. Input, rules, storage and the room
// connection all keep running if a WebGL call or a shader compile stalls.
export async function createView(canvas,context,options,progress){
  const {low,software,buffers}=options
  // Both the worker and the page have loaded their rendering code here.
  // The room milestone filter ignores an already reported download.
  progress?.('decode')
  const limit=options.fine&&!software?context.getParameter(context.MAX_RENDERBUFFER_SIZE):1600
  const light=low||software
  // On the full path, unpacking six meshes can keep the event loop busy
  // for the entire request deadline. Give both optional sources the same
  // bounded window *after* decoding. Keep the original worker/low path.
  const weather=light?loadWeather(options.weather,options.signal):null
  const kits=await decodeModels(buffers).catch(error=>{
    weather?.then(image=>image?.close())
    throw error
  })
  const [sky,pack]=await Promise.all([
    weather||loadWeather(options.weather,options.signal),
    light?null:loadFinish(options.signal)
  ])
  // Let the browser finish cancelling a timed-out fetch before synchronous
  // WebGL setup monopolizes this thread. A successful sky needs no delay.
  if(!sky && !options.signal?.aborted)await new Promise(resolve=>setTimeout(resolve,0))
  if(options.signal?.aborted){
    sky?.close()
    throw options.signal.reason
  }
  progress?.('port')
  const gate=frameGate(context,software)
  const renderer=new T.WebGLRenderer({canvas,context})
  renderer.shadowMap.enabled=!light
  renderer.shadowMap.type=software?T.PCFSoftShadowMap:T.PCFShadowMap
  const scene=new T.Scene()
  const camera=new T.PerspectiveCamera(70,1,.025,480)
  scene.add(camera)
  const compose=combatCamera(camera)
  const shade=options.shade?edgeShade(renderer,camera):null
  const finish=portFinish(pack,context)
  const level=createLevel(scene,light,software,sky,!low,finish)
  progress?.('actors')
  let fast=null
  if(software && sky)try{
    fast=await softwareLayer(renderer,scene,camera)
  }catch(e){console.warn('Using WebGL for opaque geometry',e)}
  if(software){
    try{level.prepareWater(renderer,low && fast?.shore)}catch(error){
      if(!fast)throw error
      level.restoreWater()
      console.warn('Using WebGL for reflections',error)
      level.prepareWater(renderer)
    }
  }
  const actors=createActors(scene,camera,{low,renderer,kits,software,port:fast?.probe,finish})
  level.reflectActors(actors.instances)
  level.animateShadows()
  let warm=!!software
  let plate=fast||(software?backdrop(renderer,level,scene,camera):null)
  function render(prime){
    if(!plate)return renderer.render(scene,camera)
    if(!fast)level.prepare(camera)
    try{plate.render(prime)}catch(error){
      if(!fast)throw error
      console.warn('Using WebGL for opaque geometry',error)
      level.restoreWater()
      fast.dispose()
      fast=null
      plate=backdrop(renderer,level,scene,camera)
      level.prepare(camera)
      plate.render()
    }
  }
  const adapt=adaptiveScale(options)
  let width,height,scale
  return {
    ready:gate.ready,
    hasPortLight:!!sky && !!finish,
    draw({state,index,yaw,pitch,third,side,fall,reduced,ads,shots,elapsed,w,h,dpr,turn,interval},present=true){
      const player=state.players[index]
      const base=sceneScale(w,h,dpr,options,limit)
      const ratio=adapt?adapt(w,h,base,interval,ads>.01||player.ads||player.aiming||player.swap||player.reload,
        shots.some(e=>e.who===index || e.target===index)):base
      if(width!==w || height!==h || scale!==ratio){
        width=w
        height=h
        scale=ratio
        renderer.setDrawingBufferSize(w,h,ratio)
        camera.aspect=w/h
      }
      const framing=compose(state,index,{yaw,pitch,third,side,fall,reduced},ads,elapsed)
      level.update(state.time,new Set(state.opened),state.range?-1:index,state.openedAt,framing.throughGlass,player,fall)
      const footfalls=actors.update(elapsed,state,index,ads,shots,player,framing)
      framing.eyeGuard=actors.eyeGuard()
      if(turn)framing.turn=turn
      // Review samples still advance every joint, decaying recoil,
      // unspent particles and the camera at the gameplay clock.
      if(present){
        if(warm && !fast){
          const release=actors.prime()
          try{render()}finally{release()}
        }
        render(warm && fast && actors.prime)
        if(shade){
          const bell=framing.scoped?null:framing.eyeGuard
          shade.draw(bell,camera.aspect)
          if(bell)framing.shaded=true
        }
        warm=false
        gate.submitted()
      }
      return {framing,held:player.weapon,shot:shots.findLast(e=>e.who===index)?.id,steps:footfalls.map(({x,z})=>({x,z})),weapon:actors.weaponPose(),
        motion:player.moving?'moving':'still'}
    },
    dispose(){
      shade?.dispose()
      plate?.dispose()
      gate.dispose()
      actors.dispose()
      level.dispose()
      renderer.dispose()
      renderer.forceContextLoss()
    }
  }
}
