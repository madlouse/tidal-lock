import * as T from 'three'
import { SUN } from '../level.js'
import { BLOCKS } from '../map.js'

// The first-person rig sits inside a compressed camera envelope, much
// smaller than a shadow texel. Project the actual stack silhouettes onto
// the held height instead. Work in metres of vertical rise toward the sun.
const xRise=SUN.y/-SUN.x,zRise=SUN.y/-SUN.z
const casters=BLOCKS.map(({x,z,w,d,h})=>({x0:x-w*.5,x1:x+w*.5,z0:z-d*.5,z1:z+d*.5,h}))
export function portShade(x,y,z) {
  let overlap=-.15
  for(const b of casters){
    const enters=Math.max(0,(x-b.x1)*xRise,(z-b.z1)*zRise)
    const leaves=Math.min(b.h-y,(x-b.x0)*xRise,(z-b.z0)*zRise)
    overlap=Math.max(overlap,leaves-enters)
    if(overlap>=.15)return 1
  }
  return T.MathUtils.smoothstep(overlap,-.15,.15)
}

// Both renderers keep tight contact under the actual boots. In light mode
// project the pose along the sun into a small reusable ground mask instead
// of running a second scene render and a shadow lookup on every pixel.
function projection(person) {
  const canvas=typeof document!=='undefined'?document.createElement('canvas'):new OffscreenCanvas(128,128)
  canvas.width=canvas.height=128
  const ctx=canvas.getContext('2d')
  const map=new T.CanvasTexture(canvas)
  const {root,limbs,weapon}=person
  const head=root.getObjectByName('Head')
  const belt=root.getObjectByName('Belt')
  const point=new T.Vector3()
  ctx.strokeStyle='#fff'
  ctx.lineCap='round'
  const line=(a,b,width,ox=0,oy=0,oz=0)=>{
    ctx.lineWidth=width
    ctx.beginPath()
    point.set(ox,oy,oz).applyMatrix4(a.matrixWorld)
    ctx.moveTo(point.x-point.y*SUN.x/SUN.y,point.z-point.y*SUN.z/SUN.y)
    point.setFromMatrixPosition(b.matrixWorld)
    ctx.lineTo(point.x-point.y*SUN.x/SUN.y,point.z-point.y*SUN.z/SUN.y)
    ctx.stroke()
  }
  function paint(x,z) {
    ctx.setTransform(1,0,0,1,0,0)
    ctx.clearRect(0,0,128,128)
    ctx.translate(64,64)
    ctx.scale(24,24)
    ctx.translate(-x,-z)
    line(head,belt,.47,0,-.12,0)
    line(head,head,.289,0,.046,0)
    for(const l of limbs) {
      line(l.thigh,l.shin,.196)
      line(l.shin,l.shoe,.147)
      line(l.shoe,l.shoe,.143,0,-.02,-.174)
      line(l.upper,l.fore,.153)
      line(l.fore,l.fore,.133,0,-.28,0)
    }
    line(weapon.root,weapon.muzzle,.081,0,-.1,.246)
    map.needsUpdate=true
  }
  return {map,paint}
}

export function footfall(person,soft,low) {
  const group=new T.Group()
  const geometry=new T.PlaneGeometry(1,1).rotateX(-Math.PI/2)
  function patch(map,opacity) {
    const plane=new T.Mesh(geometry,new T.MeshBasicMaterial({
      color:0x07121a,transparent:true,map,depthWrite:false,opacity,
    }))
    group.add(plane)
    return plane
  }
  const blur=patch(soft,.58)
  const pack=person.root.getObjectByName('Pack')
  const carrier=patch(soft,0),shins=[patch(soft,0),patch(soft,0)]
  const sleeves=[patch(soft,0),patch(soft,0)]
  const soles=[patch(soft,.79),patch(soft,.79)]
  const mask=low && (typeof document!=='undefined' || typeof OffscreenCanvas!=='undefined') ? projection(person) : null
  const cast=mask && patch(mask.map,.39)
  const dir=new T.Vector3()
  function update(actor,fall,distance) {
    group.visible=person.root.visible
    if(!group.visible)return
    blur.position.set(actor.x,.013,actor.z)
    blur.scale.set(1.21,.9,1.03+1.57*fall)
    // Follow the moving pelvis and carrier when the pack meets the
    // deck. A fixed ellipse at the former standing yaw misses the hip
    // that rolls out and makes the deck show through below the spine.
    const rest=T.MathUtils.smoothstep(fall,.55,.937)
    blur.rotation.y=person.root.rotation.y
    const near=distance<26
    const weight=rest*(1-T.MathUtils.smoothstep(distance,18,26))
    if(near)person.root.updateMatrixWorld()
    carrier.visible=weight>0
    if(carrier.visible){
      const p=carrier.position.set(0,.236,.158).applyMatrix4(pack.matrixWorld)
      p.y=.012
      carrier.rotation.y=blur.rotation.y
      carrier.scale.set(.914,1,1.52)
      carrier.material.opacity=weight*.83
    }
    for(let i=0;i<2;i++) {
      const foot=soles[i], shoe=person.limbs[i].shoe
      foot.visible=near
      const leg=shins[i]
      leg.visible=weight>0
      // Once a cuff drops, its hand and elbow need a small contact
      // shadow of their own. Track the live forearm so the touch-down
      // follows each loadout on both render paths.
      const sleeve=sleeves[i]
      sleeve.visible=weight>0
      if(sleeve.visible){
        const {fore}=person.limbs[i]
        const a=sleeve.position.setFromMatrixPosition(fore.matrixWorld)
        dir.set(0,-.28,0).applyMatrix4(fore.matrixWorld).sub(a)
        a.addScaledVector(dir,.62)
        const touch=1-T.MathUtils.smoothstep(a.y,.064,.19)
        sleeve.material.opacity=.72*weight*touch
        sleeve.visible=touch>.01
        a.y=.012
        sleeve.rotation.y=Math.atan2(dir.x,dir.z)
        sleeve.scale.set(.34,1,.76)
      }
      if(!near)continue
      if(leg.visible){
        const {shin,thigh}=person.limbs[i]
        const q=leg.position.setFromMatrixPosition(shin.matrixWorld)
        dir.setFromMatrixPosition(thigh.matrixWorld).sub(q)
        leg.material.opacity=weight*T.MathUtils.clamp(.94-1.4*q.y,.26,.69)
        leg.rotation.y=Math.atan2(dir.x,dir.z)
        q.addScaledVector(dir,.31)
        q.y=.012
        leg.scale.set(.53,1,.94)
      }
      // Track the loaded end of the sole. A rising heel must let the
      // wet ground show through even while the toe is still planted.
      const p=foot.position.set(0,-.089,-.148).applyMatrix4(shoe.matrixWorld)
      dir.set(0,-.089,.051).applyMatrix4(shoe.matrixWorld)
      const toe=1-T.MathUtils.smoothstep(p.y,.012,.148)
      const heel=1-T.MathUtils.smoothstep(dir.y,.012,.148)
      const load=Math.max(toe,heel),tilt=toe-heel
      foot.rotation.y=Math.atan2(dir.x-p.x,dir.z-p.z)
      // During a bound, a dark stamp glued to the ascending sole reads
      // as a sliding plant. Separate the diffuse print from the toe
      // along the direction of the sun, then sharpen it on landing.
      const clearance=Math.max(0,Math.min(p.y,dir.y)-.013)*(1-rest)
      p.lerp(dir,.5-.36*tilt)
      const lift=T.MathUtils.smoothstep(clearance,.002,.145)
      const castRise=Math.min(.13,clearance)*.65
      p.x-=SUN.x/SUN.y*castRise
      p.z-=SUN.z/SUN.y*castRise
      p.y=.014
      foot.scale.set(.349+.32*lift,1,.623-.18*Math.abs(tilt)+.28*lift)
      foot.material.opacity=(.088+.90*load)*(1-.63*lift)*(1-T.MathUtils.smoothstep(distance,20,26))
    }
    if(cast) {
      cast.visible=near
      if(!near)return
      cast.position.set(actor.x+.83,.011,actor.z+1.22)
      cast.scale.setScalar(128/24)
      cast.material.opacity=.39*(1-T.MathUtils.smoothstep(distance,20,26))
      mask.paint(cast.position.x,cast.position.z)
    }
  }
  // One patch shares the ground geometry with every foot. Use the
  // projected texture when present so the first shoulder has it ready.
  return {group,update,sample:cast||blur}
}
