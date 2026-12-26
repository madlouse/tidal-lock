import * as T from 'three'
import { tuck } from './routing.js'
import { viewWeapon } from './kit/view.js'
import { operator } from './kit/pose.js'
import { fabricMap, finishMaterial, capturePort } from './kit/surface.js'
import { radialMap, effects } from './kit/effects.js'
import { footfall } from './kit/shadow.js'

function fighter(kits,material,human,soft,pickupMaterial,low,software) {
  const person=operator(kits.far,material,human)
  const shadow=footfall(person,soft,low||software)
  const pickup=new T.Mesh(new T.OctahedronGeometry(.088),pickupMaterial)
  pickup.name='Salvage'
  let tier=kits.far
  const lifted=[false,false]

  function update(dt,time,a,distance,ads,footfalls,crowd) {
    // Hysteresis avoids swapping buffers on every step near an LOD boundary.
    // Keep all joints and the muzzle in place when the meshes change.
    const range=distance/(1+ads*.56)
    const near=low?11.5:software?4.6:12
    const middle=software?15:38
    const next=range<near+(tier===kits.near?1:0)?kits.near:
      !low && range<middle+(tier===kits.medium?2:0)?kits.medium:kits.far
    if(tier!==next) {
      tier=next
      person.quality(next)
    }
    const fall=person.update(dt,time,a,crowd)
    shadow.update(a,fall,distance)
    for(const [i,limb] of person.limbs.entries()) {
      const up=limb.shoe.position.y>.105
      if(!up && lifted[i] && a.hp>0 && a.moving && distance<14 && person.root.visible)
        footfalls.push(a)
      lifted[i]=up
    }
    pickup.visible=fall===1 && !human && !a.looted
    pickup.position.set(a.x,.79+.06*Math.sin(time*4),a.z)
    pickup.rotation.y=time*3
  }
  return {...person,shadow:shadow.group,pickup,update}
}

export function createActors(scene,camera,{low=false,renderer,kits,software=false}) {
  // Capture the empty level once. Reflecting the viewmodel in its own sights
  // would both obscure the target and couple the probe to the first spawn.
  const probe=renderer?capturePort(renderer,scene,low||software):null
  const fabric=fabricMap(), soft=radialMap()
  const materials=[false,true].map(human=>finishMaterial(fabric,{human,probe}))
  const view=finishMaterial(fabric,{human:true,probe,view:true})
  const gun=viewWeapon(camera,kits.near,view)
  const magazine=gun.mount.getObjectByName('Magazine')
  const world=new T.Group()
  scene.add(world)
  const fx=effects(world,soft)
  const pickup=new T.MeshBasicMaterial({color:0xffc347,wireframe:true})
  const instances=[]

  function update(dt,state,playerIndex,ads,events=[],viewer=state.players[playerIndex]) {
    let localShot=false
    const footfalls=[]
    const characters=[...state.players,...state.bots]
    for(const a of characters) {
      if(a.id===playerIndex || instances[a.id])continue
      const human=a.id<2
      const unit=instances[a.id]=fighter(kits,materials[Number(human)],human,soft,pickup,low,software)
      unit.root.userData.id=a.id
      world.add(unit.root,unit.shadow,unit.pickup)
    }
    for(const e of events) {
      if(e.type!=='shot')continue
      if(e.who===playerIndex)localShot=true
      else instances[e.who]?.fire()
      instances[e.target]?.impact()
    }
    gun.update(dt,state.time,state.players[playerIndex],ads,localShot)
    for(const a of characters) {
      if(a.id===playerIndex)continue
      const distance=Math.hypot(a.x-viewer.x,a.z-viewer.z)
      instances[a.id].update(dt,state.time,a,distance,ads,footfalls,tuck(a,state))
    }
    for(const e of events) {
      if(e.type!=='shot')continue
      const local=e.who===playerIndex
      fx.fire(e,local?gun.muzzle:instances[e.who].weapon.muzzle,local,ads,e.target===playerIndex)
    }
    fx.update(dt,camera.position)
    return footfalls
  }

  function dispose() {
    const resources=new Set([fabric,soft,...materials,view,pickup])
    // Far and near meshes may no longer be attached to the scene at exit.
    for(const tier of Object.values(kits))for(const g of Object.values(tier))resources.add(g)
    for(const node of [world,gun.mount,gun.dot]) {
      node.removeFromParent()
      node.traverse(object=>{
        if(object.geometry && !object.isSprite)resources.add(object.geometry)
        if(object.material)resources.add(object.material)
        if(object.material?.map)resources.add(object.material.map)
        if(object.isInstancedMesh)resources.add(object)
      })
    }
    for(const resource of resources)resource.dispose()
    probe?.dispose()
  }
  // Aiming and magazine withdrawal are visible poses. Do not replace the
  // crosshair until the actual collimator is on screen.
  const weaponPose=()=>gun.dot.visible?'sighted':magazine.position.y<-.045?'magazine-out':
    magazine.position.y<0?'magazine-moving':gun.reloading()?'loading':'ready'
  return {update,dispose,weaponPose}
}
