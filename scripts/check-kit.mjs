import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import { createHash } from 'node:crypto'
import * as T from 'three'
import { readKit } from '../src/kit/read.js'
import { operator } from '../src/kit/pose.js'
import { viewWeapon } from '../src/kit/view.js'
import { finishMaterial } from '../src/kit/surface.js'

const expected=['Carbine','Slide','Magazine','Trigger','Cradle','Head','Optics','Watch','Body',
  'Pack','Belt',...['L','R'].flatMap(s=>['Upper','Fore','Thigh','Shin','Shoe'].map(k=>k+s))]
const material=finishMaterial(null,{human:true})
const v=new T.Vector3()
function minY(obj) {
  const p=obj.geometry.attributes.position
  let y=Infinity
  for(let i=0;i<p.count;i++)y=Math.min(y,v.fromBufferAttribute(p,i).applyMatrix4(obj.matrixWorld).y)
  return y
}
function handCheck(person) {
  for(const [i,limb] of person.limbs.entries()){
    const wrist=person.weapon.wrists[i]
    const solved=v.set(0,-.28,0).applyMatrix4(limb.fore.matrix)
    assert.ok(wrist.distanceTo(solved)<.0001,'wrist lost contact')
    const ankle=v.set(0,-.427,0).applyMatrix4(limb.shin.matrix)
    assert.ok(ankle.distanceTo(limb.shoe.position)<.0001,'ankle lost contact')
  }
}
let previous=Infinity
for(const name of ['rig','field','far']) {
  const bytes=await readFile(new URL('../src/kit/'+name+'.glb',import.meta.url))
  const kit=await readKit(bytes.buffer.slice(bytes.byteOffset,bytes.byteOffset+bytes.byteLength))
  assert.deepEqual(Object.keys(kit).sort(),expected.sort())
  let tris=0
  for(const g of Object.values(kit)){
    assert.ok(g.boundingSphere.radius>0 && g.boundingSphere.radius<1,g.name+' outside expected units')
    for(const [key,a] of Object.entries(g.attributes)){
      assert.ok(a.count===g.attributes.position.count && a.array.every(Number.isFinite),key+' malformed')
    }
    assert.ok(g.index.array.every(i=>i<g.attributes.position.count))
    tris+=g.index.count/3
  }
  assert.ok(tris<previous/2)
  previous=tris
  console.log(name,bytes.length,'bytes',tris,'triangles',createHash('sha256').update(bytes).digest('hex'))
  const camera=new T.PerspectiveCamera(46,16/9,.025,480)
  const view=viewWeapon(camera,kit,material)
  view.update(0,0,{hp:100},1,false)
  camera.updateMatrixWorld()
  const ray=new T.Raycaster()
  ray.near=camera.near
  for(let i=-2;i<=2;i++)for(let j=-2;j<=2;j++){
    ray.setFromCamera({x:i*.024,y:j*.043},camera)
    const hits=ray.intersectObject(camera,true)
    assert.ok(hits.every(h=>h.object.material.transparent),'optic blocked '+name+' '+i+','+j)
  }
  for(const human of [false,true]) {
    const unit=operator(kit,material,human)
    const a={id:human?0:2,hp:100,x:0,z:0,yaw:0,pitch:0,heading:0,target:null,intent:'patrol'}
    let high=0,low=1,minFloor=1,handHigh=0,heel=1,heelGap=0,midFloor=1,midObject,midTime
    for(let n=0;n<420;n++){
      a.moving=n>32 && n<200
      if(a.moving){
        a.heading=n<110 ? 0 : Math.PI/2
        const d=n<91 ? 4.5/60 : 3.1/60
        a.z-=d*Math.cos(a.heading)
        a.x+=d*Math.sin(a.heading)
      }
      if(n===37)a.intent='left'
      if(n===91)Object.assign(a,{target:0,ads:true})
      if(n===172)unit.fire()
      if(n===213)unit.impact()
      a.reload=n>=230 && n<326?(326-n)/60:0
      if(n===361)a.hp=0
      const prone=unit.update(1/60,n/60,a)
      unit.root.updateMatrixWorld()
      unit.root.traverse(obj=>assert.ok(obj.matrixWorld.elements.every(Number.isFinite)))
      handCheck(unit)
      for(const limb of unit.limbs) {
        high=Math.max(high,limb.shin.scale.y)
        low=Math.min(low,limb.shin.scale.y)
        handHigh=Math.max(handHigh,limb.fore.scale.y)
        heel=Math.min(heel,minY(limb.shoe))
      }
      // A run can have a flight phase. Only test ground contact at rest
      // or once the boots have settled during the fall.
      if(n===0 || prone>.05)heelGap=Math.max(heelGap,Math.min(...unit.limbs.map(l=>minY(l.shoe))))
      if(prone>0)unit.root.traverse(o=>{
        if(!o.isMesh)return
        const h=minY(o)
        if(h<midFloor){midFloor=h;midObject=o.name;midTime=n}
      })
      if(!n) {
        const bounds=new T.Box3().setFromObject(unit.root,true)
        assert.ok(bounds.max.y<1.86 && bounds.max.y>1.715)
      }
      if(prone===1) {
        unit.root.traverse(o=>{if(o.isMesh)minFloor=Math.min(minFloor,minY(o))})
        break
      }
    }
    console.log('fall',midObject,midTime,midFloor,'boot maximum gap',heelGap)
    assert.ok(midFloor>=-.001 && heelGap<.006,'fall clips floor or floats')
    assert.ok(heel>=-.001 && heel<.006, 'sole leaves the floor or sinks')
    assert.ok(minFloor>=-.001 && minFloor<.006, 'fallen pack height')
    assert.ok(handHigh<1.03 && high<1.03,'excess limb stretch')
    console.log(human?'operator':'watch','shin scales',low.toFixed(3),high.toFixed(3),
      'arm max',handHigh.toFixed(3),'heel minimum',heel.toFixed(4),'fallen bottom',minFloor.toFixed(4))
  }
}
