import * as T from 'three'
import { createLevel } from './level.js'
import { createActors } from './actors.js'
import { decodeModels } from './kit/tiers.js'
import { frameGate } from './quality.js'
import { EYE } from './sim.js'

// The same renderer runs on the main thread or a dedicated OffscreenCanvas.
// Only the visible world is sent here. Input, rules, storage and the room
// connection all keep running if a WebGL call or a shader compile stalls.
export async function createView(canvas,context,{low,software,buffers}){
  const kits=await decodeModels(buffers)
  const gate=frameGate(context,software)
  const renderer=new T.WebGLRenderer({canvas,context})
  renderer.shadowMap.enabled=!low
  renderer.shadowMap.type=software?T.PCFSoftShadowMap:T.PCFShadowMap
  const scene=new T.Scene()
  const camera=new T.PerspectiveCamera(70,1,.025,480)
  scene.add(camera)
  const level=createLevel(scene,low,software)
  const actors=createActors(scene,camera,{low,renderer,kits,software})
  level.animateShadows()
  let width,height,scale
  return {
    ready:gate.ready,
    draw({state,index,yaw,pitch,ads,shots,elapsed,w,h,dpr}){
      const cap=low?640:software?768:1600
      const ratio=Math.min(dpr,1.5,cap/Math.max(w,h))
      if(width!==w || height!==h || scale!==ratio){
        width=w
        height=h
        scale=ratio
        renderer.setDrawingBufferSize(w,h,ratio)
        camera.aspect=w/h
      }
      const player=state.players[index]
      camera.position.set(player.x,EYE,player.z)
      camera.rotation.set(pitch,-yaw,0,'YXZ')
      camera.fov=70-24*ads
      camera.updateProjectionMatrix()
      level.update(state.time,new Set(state.opened),index)
      const footfalls=actors.update(elapsed,state,index,ads,shots)
      renderer.render(scene,camera)
      gate.submitted()
      return {steps:footfalls.map(({x,z})=>({x,z})),weapon:actors.weaponPose(),
        motion:player.moving?'moving':'still'}
    },
    dispose(){
      gate.dispose()
      actors.dispose()
      level.dispose()
      renderer.dispose()
      renderer.forceContextLoss()
    }
  }
}
