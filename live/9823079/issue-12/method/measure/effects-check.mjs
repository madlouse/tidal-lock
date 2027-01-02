// Vite serves this read-only module into a dedicated, local browser context. No game source is edited.
import * as T from 'three'
import {effects} from './kit/effects.js'
import {loadModels} from './models.js'
import {createActors} from './actors.js'
const pair=(a,b)=>JSON.stringify(a)===JSON.stringify(b)
const must=(q,k)=>{if(!q)throw Error(k)}
export async function take(dpr,low){
 const board=document.createElement('canvas')
 document.body.replaceChildren(board)
 const renderer=new T.WebGLRenderer({canvas:board,antialias:false,preserveDrawingBuffer:false})
 renderer.setPixelRatio(dpr)
 renderer.setSize(848,464)
 renderer.shadowMap.enabled=!low
 renderer.shadowMap.type=T.PCFShadowMap
 const gl=renderer.getContext()
 const version=gl.getParameter(gl.VERSION)
 const device=gl.getParameter(gl.getExtension('WEBGL_debug_renderer_info').UNMASKED_RENDERER_WEBGL)
 const camera=new T.PerspectiveCamera(66,848/464,.025,450)
 const scene=new T.Scene()
 scene.add(camera,new T.AmbientLight(0xffffff,.4))
 scene.add(new T.DirectionalLight(0xffffff,2))
 const fx=effects(scene)
 const snapshot=()=>({
  viewport:renderer.getViewport(new T.Vector4()).toArray(),
  scissor:renderer.getScissor(new T.Vector4()).toArray(),
  clip:renderer.getScissorTest(),target:renderer.getRenderTarget()===null,
  rawVP:Array.from(gl.getParameter(gl.VIEWPORT)),rawClip:Array.from(gl.getParameter(gl.SCISSOR_BOX)),rawTest:gl.isEnabled(gl.SCISSOR_TEST),
  auto:renderer.shadowMap.autoUpdate,needs:renderer.shadowMap.needsUpdate,enabled:renderer.shadowMap.enabled,shadowType:renderer.shadowMap.type,
  camera:camera.projectionMatrix.toArray(),error:gl.getError(),lost:gl.isContextLost()
 })
 function initial(n){
  renderer.setViewport(9+n,13,704,389)
  renderer.setScissor(31,18+n,170,164)
  renderer.setScissorTest(!!(n&1))
  renderer.shadowMap.autoUpdate=!!(n&2)
  renderer.shadowMap.needsUpdate=!(n&1)
 }
 const rows=[]
 try{
  for(let i=0;i<4;i++){
   for(const fault of [false,true]){
    initial(i)
    const before=snapshot()
    const render=renderer.render
    const calls=[]
    let deliberate=false
    renderer.render=function(room,cam){
     const reading=snapshot()
     calls.push({reading,isolated:room!==scene&&cam!==camera})
     const result=render.call(this,room,cam)
     if(fault)throw Error('afterDraw')
     return result
    }
    try{fx.prepare(renderer,camera,scene)}catch(e){if(e.message!=='afterDraw')throw e;deliberate=true}finally{renderer.render=render}
    const after=snapshot()
    rows.push({i,fault,deliberate,before,calls,after,same:pair(before,after)})
   }
  }
  // Also inspect the real actor factory including startup materials and the alternate arms.
  const kits=await loadModels(low)
  const actorsScene=new T.Scene(),cam=new T.PerspectiveCamera(66,848/464,.025,450)
  actorsScene.add(cam,new T.AmbientLight(0xffffff,.5))
  initial(2)
  const before=snapshot()
  const calls=[]
  const render=renderer.render
  renderer.render=function(...args){
   const a=snapshot()
   calls.push(a)
   return render.apply(this,args)
  }
  let roster
  try{roster=createActors(actorsScene,cam,{renderer,low,kits,software:false})}finally{renderer.render=render}
  const after=snapshot()
  const factory={before,after,calls,same:pair(before,after)}
  roster.dispose()
  return {dpr,low,device,version,rows,factory,post:gl.getError()}
 }finally{renderer.dispose();renderer.forceContextLoss();board.remove()}
}
