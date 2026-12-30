import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import { createHash } from 'node:crypto'
import * as T from 'three'
import { ConvexHull } from 'three/addons/math/ConvexHull.js'
import { overlaps } from './mesh-contact.mjs'
import { signalKit } from '../src/kit/signal.js'
import { readKit } from '../src/kit/read.js'
import { weapon, boltReach } from '../src/weapons.js'
import { operator, handWeapon } from '../src/kit/pose.js'
import { viewWeapon } from '../src/kit/view.js'
import { finishMaterial } from '../src/kit/surface.js'
import { studio } from '../src/kit/studio.js'

const expected=['Carbine','Slide','Magazine','Trigger','TriggerIndex','TriggerThumb','Cradle','Head','Optics','Watch','Body',
  'Pack','Belt',...['L','R'].flatMap(s=>['Upper','Fore','Thigh','Shin','Shoe'].map(k=>k+s))]
const issued=['RaiderUpperL','RaiderUpperR','RaiderHead','RaiderCrest','RaiderPack','MarksmanHead','MarksmanCrest','MarksmanPack',
  ...['Precision','Compact'].flatMap(name=>[name,name+'Action',name+'Mag'])]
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
// Project the actual index and thumb surfaces onto the moving bolt
// knob. A test of the palm transform alone misses a fist in mid-air.
function checkPinch(kit,tier){
  const gun=handWeapon(kit,material,new T.Group())
  gun.equip('sr')
  const bolt=gun.root.getObjectByName('Slide')
  const knob=new T.Vector3(),tip=new T.Vector3(),tri=new T.Triangle()
  const pads=['TriggerIndex','TriggerThumb'].map(k=>gun.root.getObjectByName(k))
  const reach=[]
  function contact(pad){
    const {attributes:{position},index}=pad.geometry
    let best=Infinity,along=0
    for(let j=0;j<index.count;j+=3){
      tri.a.fromBufferAttribute(position,index.getX(j)).applyMatrix4(pad.matrixWorld)
      tri.b.fromBufferAttribute(position,index.getX(j+1)).applyMatrix4(pad.matrixWorld)
      tri.c.fromBufferAttribute(position,index.getX(j+2)).applyMatrix4(pad.matrixWorld)
      tri.closestPointToPoint(knob,tip)
      const dist=tip.distanceTo(knob)
      if(dist<best){best=dist;along=tip.z-knob.z}
    }
    return [best,along]
  }
  const interval=weapon('sr').interval
  for(let n=0;n<=288;n++){
    const a={weapon:'sr',cycle:interval*(1-n/288)}
    gun.update(0,0,null,a)
    gun.root.updateMatrixWorld()
    knob.set(.059,-.096,.101).applyMatrix4(bolt.matrixWorld)
    const [index,thumb]=pads.map(contact)
    if(n===0 || n===288)assert.ok(index[0]>.047 && thumb[0]>.037)
    if(boltReach(a)===1)reach.push([knob.z,...index,...thumb])
  }
  const span=Math.max(...reach.map(a=>a[0]))-Math.min(...reach.map(a=>a[0]))
  assert.ok(reach.length>130 && span>.08,'pinch did not follow the full pull')
  const radius={rig:.014,field:.017,far:.020}[tier]
  for(const [,index,front,thumb,back] of reach){
    assert.ok(front<-.006 && back>.006,'both fingers on the same side of the handle')
    // Compare to the centre of the 12 × 15 × 12 mm ellipsoid. Mesh
    // reduction flattens the fingertip on the two smaller models.
    assert.ok(index>.010 && index<radius && thumb>.010 && thumb<radius,'lost contact with bolt')
  }
  console.log(tier,'pinched poses',reach.length,'pull mm',Math.round(span*1000))
}
// Signed distances to the magazine's outer envelope, in its own frame.
// This includes the rim and ribs. It is deliberately conservative about
// soft glove compression and does not infer finger contact from a wrist.
function checkSeat(kit,tier){
  const gun=handWeapon(kit,material,new T.Group())
  const palm=gun.root.getObjectByName('Cradle'),mag=gun.root.getObjectByName('Magazine')
  const points=mesh=>{
    const p=mesh.geometry.attributes.position
    return Array.from({length:p.count},(_,i)=>new T.Vector3().fromBufferAttribute(p,i))
  }
  const fingers=points(palm),local=new T.Matrix4(),point=new T.Vector3()
  for(const id of ['ar','smg','sr']){
    gun.equip(id)
    const {faces}=new ConvexHull().setFromPoints(points(mag))
    let fixed,depth=0,thumb=Infinity,tips=Infinity
    for(let n=0;n<=48;n++){
      gun.update(n/48,0)
      gun.root.updateMatrixWorld()
      local.copy(mag.matrix).invert().multiply(palm.matrix)
      if(n===12){
        fixed=local.clone()
        // Also require actual triangle contact. A vertex can miss a broad
        // face by several mm on the most aggressively decimated glove.
        assert.ok(overlaps(mag,palm),'unsupported '+id+' magazine at '+tier)
      }
      if(n===7 || n===41){
        assert.ok(!overlaps(mag,palm),'glove cutting across '+id+' on approach')
      }
      if(n===12 || n===7){
        for(const part of ['Carbine','Trigger']){
          assert.ok(!overlaps(gun.root.getObjectByName(part),palm),id+' left glove crosses '+part)
        }
      }
      if(n>12 && n<=36){
        assert.ok(local.elements.every((v,i)=>Math.abs(v-fixed.elements[i])<1e-6),'glove slips on '+id)
        continue
      }
      for(const p of fingers){
        point.copy(p).applyMatrix4(local)
        let gap=-Infinity
        for(const f of faces){
          gap=Math.max(gap,f.distanceToPoint(point))
          if(gap>.016)break
        }
        depth=Math.min(depth,gap)
        if(n!==12)continue
        // Select pads from the neutral glove. They need to reach opposite
        // walls even when the knuckles rotate under the receiver.
        if(p.x<-.018 && p.y>-.084 && p.z<-.218 && point.x<0)thumb=Math.min(thumb,gap)
        if(p.x>.012 && p.y>-.109 && point.x>0)tips=Math.min(tips,gap)
      }
    }
    const coarse=tier==='far'
    console.log(tier,id,'glove mm',...[thumb,tips,depth].map(d=>(d*1e3).toFixed(2)))
    assert.ok(Math.max(thumb,tips)<(coarse?.008:.001),'lost opposed grip on '+id)
    assert.ok(depth>-(coarse?.0045:.003),'glove sinks into '+id)
  }
}

// 888398f shipped these three original GLBs. Rebuilding the base rig
// also changes the download, so count the complete set against that build.
const baselineBytes=951232+259036+95740
let previous=Infinity,addedBytes=0,allBytes=0
// An inward-facing screw cap or a second coplanar face gives a noisy
// flash as the rifle crosses a light. Sample the centre of each socket
// just off the fan vertex. Even an unlit backface must not hide the cap.
function checkSockets(geometry,x,y,front) {
  const steel=new T.MeshBasicMaterial({side:T.DoubleSide})
  const mesh=new T.Mesh(geometry,steel)
  const normals=geometry.attributes.normal
  for(const side of [-1,1]){
    const from=new T.Vector3(.001*x*side+.00013,.001*y+.00014,.1)
    const ray=new T.Raycaster(from,new T.Vector3(0,0,-1))
    const [socket,plate]=ray.intersectObject(mesh,false)
    assert.ok(socket && plate && Math.abs(socket.point.z-.001*front)<.00004,'missing socket')
    assert.ok(plate.distance-socket.distance>.000045,'socket overlaps face')
    const {a,b,c,normal}=socket.face
    assert.ok(normal.z>.99 && [a,b,c].every(i=>normals.getZ(i)>.99),'socket cap not axial')
  }
  steel.dispose()
}

for(const name of ['rig','field','far']) {
  const bytes=await readFile(new URL('../src/kit/'+name+'.glb',import.meta.url))
  const kit=await readKit(bytes.buffer.slice(bytes.byteOffset,bytes.byteOffset+bytes.byteLength))
  assert.deepEqual(Object.keys(kit).sort(),expected.sort())
  const tier={rig:'arms',field:'armsField',far:'armsFar'}[name]
  const addon=await readFile(new URL('../src/kit/'+tier+'.glb',import.meta.url))
  const gear=await readKit(addon.buffer.slice(addon.byteOffset,addon.byteOffset+addon.byteLength))
  assert.deepEqual(Object.keys(gear).sort(),issued.sort())
  if(name==='rig'){
    checkSockets(kit.Carbine,26,-24,19.918)
    checkSockets(gear.Compact,23,-28,38.141)
  }
  allBytes+=bytes.length+addon.length
  addedBytes+=addon.length
  assert.ok(addedBytes<=1.2*1024*1024,`Combined high-detail additions exceed 1.2 MiB at ${tier}: ${addedBytes} bytes`)
  if(name==='far'){
    console.log('All LODs:',allBytes,'bytes, increase',allBytes-baselineBytes)
    assert.ok(allBytes-baselineBytes<=1.2*1024*1024,'Total model download grew by more than 1.2 MiB')
  }
  console.log(tier,addon.length,'bytes',createHash('sha256').update(addon).digest('hex'))
  signalKit(Object.assign(kit,gear),name)
  checkPinch(kit,name)
  checkSeat(kit,name)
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
  for(const [role,id] of [[null,'ar'],['sentry','ar'],['signal','ar'],['raider','smg'],['marksman','sr'],[null,'smg'],[null,'sr']]) {
    const human=!role
    const unit=operator(kit,material,human)
    const a={role,weapon:id,id:human?0:2,hp:100,x:0,z:0,yaw:0,pitch:0,heading:0,target:null,intent:'patrol'}
    let packFloor=1
    let high=0,low=1,minFloor=1,handHigh=0,heel=1,heelGap=0,midFloor=1,midObject,midTime
    for(let n=0;n<420;n++){
      a.moving=n>32 && n<200
      if(a.moving){
        a.heading=n<110 ? 0 : Math.PI/2
        const d=(n<91?4.5:role==='raider'?4.35:3.1)/60
        a.z-=d*Math.cos(a.heading)
        a.x+=d*Math.sin(a.heading)
      }
      if(n===37)a.intent='left'
      if(n===91)Object.assign(a,{target:0,ads:true})
      if(n===172)unit.fire()
      if(n>=172 && id==='sr')a.cycle=Math.max(0,weapon(id).interval-(n-172)/60)
      if(n===213)unit.impact()
      a.reload=n>=230 && n<326?(326-n)/96*weapon(id).reload:0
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
        packFloor=minY(unit.root.getObjectByName('Pack'))
        unit.root.traverse(o=>{if(o.isMesh)minFloor=Math.min(minFloor,minY(o))})
        break
      }
    }
    console.log(role||'operator',id,'pack at rest',packFloor,'fall',midObject,midTime,midFloor,'boot maximum gap',heelGap)
    assert.ok(midFloor>=-.001 && heelGap<.006,'fall clips floor or floats')
    assert.ok(heel>=-.001 && heel<.006, 'sole leaves the floor or sinks')
    assert.ok(packFloor>=-.001 && packFloor<.006,'fallen pack contact')
    assert.ok(minFloor>=-.001 && minFloor<.006, 'fallen pack height')
    assert.ok(handHigh<1.03 && high<1.03,'excess limb stretch')
    console.log(human?'operator':'watch','shin scales',low.toFixed(3),high.toFixed(3),
      'arm max',handHigh.toFixed(3),'heel minimum',heel.toFixed(4),'fallen bottom',minFloor.toFixed(4))
  }
  if(name==='rig')checkStudio(kit)
}

// Project actual surfaces through the equipment camera. Check the clear
// part between the controls on the small phone and tablet layouts, including
// the transition when a guard turns a lowered muzzle to face the viewer.
function checkStudio(parts){
  const size=[[280,518,119,402],[350,771,119,625],[528,289,40,238],[981,702,50,612]]
  const screen=new T.Matrix4(), clip=new T.Matrix4(), p=new T.Vector3()
  let top,bottom,body,where,frames=0
  const renderer={shadowMap:{},render(scene,camera){
    scene.updateMatrixWorld()
    camera.updateMatrixWorld()
    screen.multiplyMatrices(camera.projectionMatrix,camera.matrixWorldInverse)
    let checked=0
    scene.traverseVisible(mesh=>{
      if(!mesh.isMesh || !mesh.name)return
      if(!body && !/^(Head|Watch|SignalRadio|Optics|Carbine|Magazine|Slide)$/.test(mesh.name))return
      clip.multiplyMatrices(screen,mesh.matrixWorld)
      const points=mesh.geometry.attributes.position
      for(let i=0;i<points.count;i++){
        p.fromBufferAttribute(points,i).applyMatrix4(clip)
        if(Math.abs(p.x)>.999 || p.y>1-2*top || p.y<1-2*bottom)
          assert.fail(where+' clipped '+mesh.name+' '+p.toArray().join(','))
      }
      checked+=points.count
    })
    assert.ok(checked>1000,where+' empty projection')
    frames++
  }}
  for(const weapon of ['ar','smg','sr']){
    const light={probe:{width:192,texture:null,dispose(){}}}
    const stage=studio(renderer,parts,false,weapon,light)
    for(const slot of weapon==='ar'?[0,1,7,3,4,2,5,6]:[0]){
      for(const [w,h,start,end] of size){
        top=start/h;bottom=end/h;body=w<h
        stage.fit(top,1-bottom)
        stage.select(slot)
        where=weapon+' '+slot+' '+w+'×'+h
        stage.draw(0,0,w/h)
        if(slot===7){
          // A tall radio on the pack comes closer as the user turns.
          for(let i=0;i<15;i++){
            stage.rotate(Math.PI/8,0)
            stage.draw(0,0,w/h)
          }
          stage.reset()
        }
        if(stage.weaponId)continue
        stage.aim(true)
        for(const dt of [.04,.08,.2,.2])stage.draw(dt,dt,w/h)
      }
    }
    stage.dispose()
  }
  console.log('Equipment framing',frames,'frames')
}
