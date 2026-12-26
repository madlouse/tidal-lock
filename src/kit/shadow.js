import * as T from 'three'
import { SUN } from '../level.js'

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
  const soles=[patch(soft,.79),patch(soft,.79)]
  const mask=low && (typeof document!=='undefined' || typeof OffscreenCanvas!=='undefined') ? projection(person) : null
  const cast=mask && patch(mask.map,.39)
  const dir=new T.Vector3()
  function update(actor,fall,distance) {
    group.visible=person.root.visible
    if(!group.visible)return
    blur.position.set(actor.x,.013,actor.z)
    blur.scale.set(1.21,.9,1.03+1.57*fall)
    blur.rotation.y=-actor.yaw
    const near=distance<26
    if(near)person.root.updateMatrixWorld()
    for(let i=0;i<2;i++) {
      const foot=soles[i], shoe=person.limbs[i].shoe
      foot.visible=near
      if(!near)continue
      const p=foot.position.set(0,-.046,-.035).applyMatrix4(shoe.matrixWorld)
      foot.material.opacity=T.MathUtils.clamp(.96-2.78*p.y,.14,.78)
      p.y=.014
      dir.set(0,0,1).transformDirection(shoe.matrixWorld)
      foot.rotation.y=Math.atan2(dir.x,dir.z)
      foot.scale.set(.295,1,.54)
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
  return {group,update}
}
