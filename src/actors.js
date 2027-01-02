import * as T from 'three'
import { caseGuard } from './cases.js'
import { tuck } from './routing.js'
import { viewWeapon } from './kit/view.js'
import { operator } from './kit/pose.js'
import { fabricMap, finishMaterial, capturePort } from './kit/surface.js'
import { radialMap, effects, shotLag } from './kit/effects.js'
import { sightline } from './weapons.js'
import { footfall } from './kit/shadow.js'

function fighter(kits,material,human,soft,marker,low,software) {
  const person=operator(kits.far,material,human)
  const shadow=footfall(person,soft,low||software)
  const pickup=marker.clone(false)
  pickup.name='Salvage'
  let tier=kits.far
  const lifted=[false,false]
  let contact=-Infinity

  function update(dt,time,a,distance,ads,footfalls,crowd,fallen) {
    // Hysteresis avoids swapping buffers on every step near an LOD boundary.
    // Keep all joints and the muzzle in place when the meshes change.
    const range=distance/(1+ads*.56)
    const near=low?(software?6.3:11.5):software?4.6:12
    const middle=software?15:38
    const next=range<near+(tier===kits.near?1:0)?kits.near:
      !low && range<middle+(tier===kits.medium?2:0)?kits.medium:kits.far
    if(tier!==next) {
      tier=next
      person.quality(next)
    }
    const fall=person.update(dt,time,a,crowd,fallen)
    shadow.update(a,fall,distance)
    for(const [i,limb] of person.limbs.entries()) {
      // Ignore toe pivots and the short lateral corrections between
      // strides. Only a full swing can produce the next heel strike.
      const heel=limb.shoe.position.y
      if(heel>.133)lifted[i]=true
      if(heel<.106 && lifted[i]){
        lifted[i]=false
        // A quick pivot between two steps can set the rear foot
        // down during the scrape of the first. Keep that one sound.
        // A sprint travels far enough for a separate heel strike.
        const interval=a.sprint?.112:.19
        if(a.hp>0 && a.moving && distance<14 && person.root.visible && time-contact>=interval){
          footfalls.push(a)
          contact=time
        }
      }
    }
    pickup.visible=fall===1 && (human?a.status==='dead' && a.unclaimed>0:!a.looted)
    pickup.position.set(a.x,.79+.06*Math.sin(time*4),a.z)
    pickup.rotation.y=time*3
  }
  return {...person,shadow:shadow.group,shadowSample:shadow.sample,pickup,update}
}

export function createActors(scene,camera,{low=false,renderer,kits,software=false,port=null,finish=null}) {
  // Capture the empty level once. Reflecting the viewmodel in its own sights
  // would both obscure the target and couple the probe to the first spawn.
  const probe=port||(renderer?capturePort(renderer,scene,low||software):null)
  const cpu=software
  const flash=cpu?new T.Vector4():null
  const fabric=fabricMap(), soft=radialMap()
  const pixelAngle={value:0}
  const materials=[false,true].map(human=>finishMaterial(fabric,{cpu,flash,human,probe,pixelAngle:human?null:pixelAngle,finish}))
  const guards={sentry:materials[0],signal:materials[0]}
  for(const role of ['raider','marksman']){
    guards[role]=finishMaterial(fabric,{cpu,flash,probe,role,pixelAngle,finish})
    materials.push(guards[role])
  }
  const view=finishMaterial(fabric,{cpu,flash,human:true,probe,view:true,finish})
  const gun=viewWeapon(camera,kits.near,view,low)
  const magazine=gun.mount.getObjectByName('Magazine')
  const world=new T.Group()
  scene.add(world)
  const fx=effects(world,finish)
  // A first kill can finish settling while the player changes shoulders.
  // Share one marker geometry, with a different tint for a rival's pack.
  const marker=new T.OctahedronGeometry(.088)
  const pickup=new T.Mesh(marker,new T.MeshBasicMaterial({color:0xffc347,wireframe:true}))
  const recovered=new T.Mesh(marker,new T.MeshBasicMaterial({color:0x84ddff,wireframe:true}))
  let standby
  if(renderer && !software){
    // The first shoulder swap introduces a separate player shader, while
    // the collimator is normally invisible until the first settled aim.
    // Hold this rig outside the scene until the first shoulder change.
    // No visible double, stale animation, or assumption about the local ID.
    standby=fighter(kits,materials[1],true,soft,recovered,low,false)
    standby.glass=glass(standby)
    const optics=new T.Mesh(kits.near.Optics,materials[1])
    optics.receiveShadow=true
    optics.position.z=-1
    // Geometry can be shared by a guard and the player's weapon, but
    // they use different materials. Include the receiver, action and
    // magazine of the alternate weapons even when a guard is out of view.
    const samples=[gun.dot,optics,standby.shadowSample,standby.lens,pickup]
    for(const name of ['Carbine','Slide','Magazine','Compact','CompactAction','CompactMag',
      'Precision','PrecisionAction','PrecisionMag']){
      const part=new T.Mesh(kits.near[name],view)
      part.position.z=-1
      samples.push(part)
    }
    fx.prepare(renderer,camera,scene,samples)
  }
  const instances=[]
  let external=false,scoped=false
  function glass(unit){
    // Front objective and a glint on the optical axis, depth tested by the
    // world. A different player's warning must never reveal a hidden sniper.
    const lens=new T.Mesh(new T.CircleGeometry(.034,24),new T.MeshStandardMaterial({
      color:0x28596b,metalness:.42,roughness:.18,transparent:true,opacity:.82,side:T.DoubleSide
    }))
    unit.lens=lens
    lens.position.z=-.19
    unit.weapon.root.add(lens)
    const glint=new fx.Sprite(new T.SpriteMaterial({map:soft,color:0xffba70,
      blending:T.AdditiveBlending,depthWrite:false}))
    glint.position.z=-.236
    unit.weapon.root.add(glint)
    const arc=new fx.Sprite(glint.material)
    arc.position.copy(glint.position)
    unit.weapon.root.add(arc)
    return (a,index,time,distance)=>{
      lens.visible=a.weapon==='sr'
      glint.visible=arc.visible=lens.visible && a.lock>0 && a.target===index && a.hp>0
      if(!glint.visible)return
      // Keep the warning at range, but let the shooter remain legible
      // close to the lens (including a magnified view of the lane).
      const far=T.MathUtils.smoothstep(distance,2.6,12)
      const pulse=.76+.24*Math.sin(time*14)
      const size=T.MathUtils.lerp(.112+.098*a.lock,.21+.32*a.lock,far)*pulse
      glint.material.opacity=.82+.18*far
      glint.scale.setScalar(size)
      arc.scale.set(size*(1.91+.49*far),size*.115,1)
    }
  }

  function update(dt,state,playerIndex,ads,events=[],viewer=state.players[playerIndex],framing={}) {
    // Projection already includes optic magnification. Use actual
    // raster samples, including the active automatic quality scale.
    if(renderer?.domElement?.height)pixelAngle.value=2/(renderer.domElement.height*camera.projectionMatrix.elements[5])
    external=!!framing.external
    scoped=!!framing.scoped
    const link=framing.link||0
    let localShot=false,hurt=false,lag=0
    const footfalls=[]
    const characters=[...state.players,...state.bots]
    const fallen=[]
    for(const a of characters) {
      if((a.id===playerIndex && !external && !link) || instances[a.id])continue
      const human=a.id<2
      let unit
      if(a.id===playerIndex && standby){
        unit=standby
        standby=null
      }else{
        unit=fighter(kits,human?materials[1]:guards[a.role]||guards.sentry,human,soft,human?recovered:pickup,low,software)
        if(human || a.role==='marksman')unit.glass=glass(unit)
      }
      instances[a.id]=unit
      unit.root.userData.id=a.id
      world.add(unit.root,unit.shadow,unit.pickup)
    }
    // A queued event can cross the midpoint of a weapon switch while
    // rendering stalls. Keep the impact, never fire the incoming mesh.
    const equipped=e=>!e.weapon || e.who>=2 || state.players[e.who]?.weapon===e.weapon
    // At one shot per frame, seeing only the raw peaks would pin
    // the slide at the end of its travel. Include some of the return.
    const recovery=Math.min(.025,.5*Math.max(0,dt-1/24))
    for(const e of events) {
      if(e.type!=='shot')continue
      // Events received after a display stall still leave a mark.
      // Aged events must not kick the next weapon or restart a flinch.
      const late=e.t==null?0:shotLag(state.time-e.t)
      if(late>.18)continue
      if(e.target===playerIndex)hurt=true
      instances[e.target]?.impact(late,e)
      if(!equipped(e))continue
      if(e.who===playerIndex){
        localShot=true
        lag=late+recovery
      }
      instances[e.who]?.fire(late+recovery)
    }
    // When the local rig reappears it is already facing the current view.
    // A turn made while using the scope must not sweep an old firing axis.
    const localRig=instances[playerIndex]
    if(localRig && !external && !link)localRig.recenter()
    // Resolve support before posing walkers, regardless of player index.
    for(const a of characters.sort((a,b)=>Number(!!a.hp)-Number(!!b.hp))) {
      const unit=instances[a.id]
      const local=a.id===playerIndex
      if(local && !external && !link){
        if(unit)unit.root.visible=unit.shadow.visible=false
        continue
      }
      const distance=Math.hypot(a.x-viewer.x,a.z-viewer.z)
      let pose=a
      if(a.id<2)pose={...a,...sightline(a),caseLift:caseGuard(a,state),offhand:local?framing.offhand:0,
        ads:a.ads || (local && !a.sprint && !a.swap && !a.search && !a.heal && !a.healPose)}
      unit.update(dt,state.time,pose,scoped?distance*.41:distance,ads,local?[]:footfalls,
        Math.max(tuck(a,state),pose.caseLift||0),fallen)
      if(local){
        unit.pickup.visible=false
        // Keep the helmet and carrier until the eye has passed them.
        // The moving stock and both forearms are rendered only once.
        if(link && !framing.passing)unit.root.visible=unit.shadow.visible=false
        if(link && unit.reader())unit.reader().key.visible=false
        if(link && unit.bandage()){
          const {kit,sling}=unit.bandage()
          kit.visible=sling.visible=false
        }
        unit.weapon.root.visible=!link
        for(const limb of unit.limbs)limb.fore.visible=limb.upper.visible=!link
      }
      if(unit.pickup.visible){
        const reading=viewer.search && viewer.near===(a.id<2?'rival':'body') && distance<=2.501
        const size=reading?1-T.MathUtils.smoothstep(viewer.search,0,.21):1
        unit.pickup.visible=size>0
        unit.pickup.scale.setScalar(size)
      }
      unit.glass?.(a,playerIndex,state.time,scoped?distance*.41:distance)
      if(!a.hp && a.fellAt!=null)fallen.push(pose)
    }
    gun.update(dt,state.time,state.players[playerIndex],ads,localShot,external||scoped,hurt,framing,localRig,lag)
    for(const e of events) {
      if(e.type!=='shot')continue
      const local=e.who===playerIndex && !external
      if(!equipped(e))continue
      fx.fire(e,local?gun.muzzle:instances[e.who].weapon.muzzle,local,ads,e.target===playerIndex,scoped,state.time,dt)
    }
    fx.follow(playerIndex,external?localRig?.weapon.muzzle:gun.muzzle)
    fx.update(dt,camera.position,state,scoped)
    if(flash)flash.copy(fx.burstLight.position).setW(fx.burstLight.intensity)
    return footfalls
  }

  function dispose() {
    const resources=new Set([fabric,soft,...materials,view,marker,pickup.material,recovered.material,...Object.values(fx.shapes)])
    // Far and near meshes may no longer be attached to the scene at exit.
    for(const tier of Object.values(kits))for(const g of Object.values(tier))resources.add(g)
    const roots=[world,gun.mount,gun.dot]
    if(standby)roots.push(standby.root,standby.shadow,standby.pickup)
    for(const node of roots) {
      node.removeFromParent()
      node.traverse(object=>{
        if(object.geometry && (!object.isSprite || object instanceof fx.Sprite))resources.add(object.geometry)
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
  const weaponPose=()=>scoped?'scope':gun.dot.visible?'sighted':magazine.position.y<-.045?'magazine-out':
    magazine.position.y<0?'magazine-moving':gun.reloading()?'loading':'ready'
  return {update,dispose,weaponPose,instances,eyeGuard:gun.eyeGuard,prime:()=>fx.prime(camera)}
}
