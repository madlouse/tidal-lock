// Reproduce the close pass in tests/encounter.html, including actual GLB
// tiers and articulated limbs. A body-radius check cannot see a rifle barrel
// or the supporting forearm intersecting the other operator's pack.
import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import * as T from 'three'
import { readKit } from '../src/kit/read.js'
import { operator } from '../src/kit/pose.js'
import { createActors } from '../src/actors.js'
import { createGame, step } from '../src/sim.js'
import { CACHES } from '../src/map.js'

const trees=new WeakMap()
function tree(geo) {
  if(trees.has(geo))return trees.get(geo)
  const p=geo.attributes.position
  const v=i=>new T.Vector3().fromBufferAttribute(p,geo.index.getX(i))
  const tris=[]
  for(let i=0;i<geo.index.count;i+=3) {
    const tri=new T.Triangle(v(i),v(i+1),v(i+2))
    tris.push({tri,center:tri.getMidpoint(new T.Vector3())})
  }
  function split(list) {
    const box=new T.Box3()
    for(const {tri:{a,b,c}} of list)box.expandByPoint(a).expandByPoint(b).expandByPoint(c)
    if(list.length<=8)return {box,list}
    const {x,y,z}=box.getSize(new T.Vector3())
    const axis=x>y&&x>z?'x':y>z?'y':'z'
    list.sort((a,b)=>a.center[axis]-b.center[axis])
    const mid=list.length>>1
    return {box,left:split(list.slice(0,mid)),right:split(list.slice(mid))}
  }
  const root=split(tris)
  trees.set(geo,root)
  return root
}

const ray=new T.Ray(),hit=new T.Vector3(),box=new T.Box3(),tri=new T.Triangle()
function crosses(p,q,{a,b,c}) {
  ray.origin.copy(p)
  const length=ray.direction.subVectors(q,p).length()
  if(length<1e-8)return false
  ray.direction.multiplyScalar(1/length)
  if(!ray.intersectTriangle(a,b,c,false,hit))return false
  const distance=hit.distanceTo(p)
  return distance>1e-7 && distance<length-1e-7
}
function edge({a,b,c},other) {
  return crosses(a,b,other) || crosses(b,c,other) || crosses(c,a,other)
}
function overlaps(a,b) {
  const transform=b.matrixWorld.clone().invert().multiply(a.matrixWorld)
  if(!a.geometry.boundingBox)a.geometry.computeBoundingBox()
  if(!b.geometry.boundingBox)b.geometry.computeBoundingBox()
  if(!box.copy(a.geometry.boundingBox).applyMatrix4(transform).intersectsBox(b.geometry.boundingBox))return false
  function visit(x,y) {
    if(!box.copy(x.box).applyMatrix4(transform).intersectsBox(y.box))return false
    if(!x.list && (y.list || box.getSize(size).lengthSq()>y.box.getSize(size).lengthSq()))
      return visit(x.left,y)||visit(x.right,y)
    if(!y.list)return visit(x,y.left)||visit(x,y.right)
    for(const f of x.list){
      tri.copy(f.tri)
      tri.a.applyMatrix4(transform)
      tri.b.applyMatrix4(transform)
      tri.c.applyMatrix4(transform)
      for(const g of y.list)if(edge(tri,g.tri)||edge(g.tri,tri))return true
    }
    return false
  }
  const size=new T.Vector3()
  return visit(tree(a.geometry),tree(b.geometry))
}
async function load(name) {
  const data=await readFile(new URL('../src/kit/'+name+'.glb',import.meta.url))
  return readKit(data.buffer.slice(data.byteOffset,data.byteOffset+data.byteLength))
}
function meshes(group) {
  const list=[]
  group.traverse(obj=>{if(obj.isMesh)list.push(obj)})
  return list
}
// Include both forearms and the moving magazine. A correct wrist position
// alone cannot guarantee that the rest of the sleeve clears the armor.
function equipment(parts) {
  const gear=parts.filter(o=>/^(ForeL|ForeR|Carbine|Slide|Magazine|Trigger|Cradle)$/.test(o.name))
  const body=parts.filter(o=>/^(Head|Watch|Optics|Body|Belt|Pack|ThighL|ThighR)$/.test(o.name))
  return (frame,failures)=>{
    for(const a of gear)for(const b of body)
      if(overlaps(a,b))failures.push([frame,b.parent.name,a.name,b.name])
  }
}

const medium=await load('field'),far=await load('far'),high=await load('rig')
const errors=[]
const observer=process.argv.includes('--near')?{x:-3.89,z:15.5}:undefined
for(const low of [true,false])
for(const hz of [30,60,24])for(const shoot of [false,true]) {
  const scene=new T.Scene(),eye=new T.PerspectiveCamera(70,16/9,.025,480)
  scene.add(eye)
  const kits={near:low?medium:high,medium,far}
  const game=createGame(2,92)
  const actors=createActors(scene,eye,{low,kits})
  let last=0,closest=Infinity,stretch=0,leg=0
  actors.update(0,game,1,0,[])
  const guard=scene.getObjectByName('Guard'),runner=scene.getObjectByName('Operator')
  const sentry=meshes(guard),rival=meshes(runner)
  const guardGear=equipment(sentry),rivalGear=equipment(rival)
  const failures=[]
  let pairs=0,fired=false
  for(let n=1;n<=4.4*hz;n++){
    const drive=n<=3.7*hz?{forward:1,sprint:true}:{}
    step(game,[shoot && n===Math.round(62/30*hz)?{...drive,fire:true}:drive,drive],1/hz)
    const events=game.events.filter(e=>e.id>last)
    if(events.length)last=events.at(-1).id
    actors.update(1/hz,game,1,0,events,observer)
    if(observer && n===2*hz)assert.equal(runner.getObjectByName('Body').geometry,kits.near.Body)
    scene.updateMatrixWorld(true)
    const d=guard.position.distanceTo(runner.position)
    closest=Math.min(closest,d)
    if(d<=3) {
      pairs++
      for(const a of sentry)for(const b of rival)if(overlaps(a,b))failures.push([n,a.name,b.name])
    }
    // Follow the whole turn, including lifting and returning to the shoulder.
    if(d>3 && (n<40/30*hz || n>99/30*hz))continue
    guardGear(n,failures)
    rivalGear(n,failures)
    for(const parts of [sentry,rival])for(const piece of parts) {
      if(/^(Thigh|Shin)/.test(piece.name))leg=Math.max(leg,piece.scale.y)
      if(/^(Fore|Upper)/.test(piece.name)){
        if(process.env.TRACE && piece.scale.y>1.03)console.log('stretch',piece.parent.name,n,piece.name,piece.scale.y)
        stretch=Math.max(stretch,piece.scale.y)
      }
    }
    if(shoot && events.some(e=>e.who===0 && e.type==='shot')) {
      const m=runner.getObjectByName('Muzzle')
      const dir=new T.Vector3(0,0,-1).applyQuaternion(m.getWorldQuaternion(new T.Quaternion()))
      const event=events.find(e=>e.who===0 && e.type==='shot')
      assert.equal(event.target,2)
      assert.equal(event.damage,68)
      assert.ok(dir.z<-.98 && Math.abs(dir.y)<.05,'point-blank shot does not follow view')
      fired=true
    }
    if(process.env.TRACE)console.log(n,d.toFixed(2),guard.rotation.y.toFixed(2),runner.rotation.y.toFixed(2),
      guard.getObjectByName('AR30').rotation.x.toFixed(2),runner.getObjectByName('AR30').rotation.x.toFixed(2),
      ...events.map(e=>[e.type,e.who]))
  }
  actors.dispose()
  console.log(low?'low':'full',hz,shoot?'shot':'pass','closest',closest.toFixed(4),'stretch',stretch.toFixed(3),'leg',leg.toFixed(3),'intersections',failures.length)
  assert.equal(fired,shoot)
  assert.ok(closest>=.72 && closest<.8 && pairs>hz)
  assert.ok(stretch<=1.03 && leg<=1.03,'arm or leg overreach')
  if(failures.length)console.log(failures)
  errors.push(...failures)
}
assert.equal(errors.length,0,'intersections at close pass')

// Fall back five metres after the first kill to pull a guard around the
// first case. A flanker once crossed both its lid and its body. Use
// the entire approach so the planted feet have the same history on arrival.
for(const low of [true,false]) {
  const scene=new T.Scene(),eye=new T.PerspectiveCamera(70,16/9,.025,480)
  scene.add(eye)
  const kits={near:low?medium:high,medium,far}
  const game=createGame(1,1),actors=createActors(scene,eye,{low,kits})
  const {x,z}=CACHES[0]
  const boxes=[[1.25,.58,.77,.32],[1.31,.19,.834,.705]].map(([w,h,d,y])=>{
    const mesh=new T.Mesh(new T.BoxGeometry(w,h,d))
    mesh.position.set(x,y,z)
    mesh.updateMatrixWorld()
    return mesh
  })
  let last=0,checked=0,closest=Infinity
  const collisions=[]
  actors.update(0,game,0,0,[])
  const unit=scene.getObjectsByProperty('name','Guard').find(o=>o.userData.id===4)
  const parts=meshes(unit)
  for(let n=1;n<=560;n++){
    const ads=n>=115 && n<192
    step(game,[{ads,fire:n===180||n===189,reload:n===372,forward:n>=200 && n<260?-1:0}],1/60)
    const events=game.events.filter(e=>e.id>last)
    last=game._seq
    actors.update(1/60,game,0,Number(ads),events)
    const b=game.bots[2]
    const d=Math.hypot(b.x-x,b.z-z)
    closest=Math.min(closest,d)
    if(d>2.7)continue
    checked++
    scene.updateMatrixWorld(true)
    for(const a of parts)for(const box of boxes)if(overlaps(a,box))collisions.push([n,a.name])
  }
  console.log(low?'low':'full','flanker / case',checked,'near frames','minimum',closest,'intersections',collisions.length)
  assert.ok(checked>60 && closest<1.5)
  assert.deepEqual(collisions,[])
  actors.dispose()
  for(const b of boxes){b.geometry.dispose();b.material.dispose()}
}

// Isolated posture sweep. Unlike the route above, no opponent can make
// the operator change course midway through this reload or fall.
for(const low of [true,false])for(const human of [true,false]){
  const material=new T.MeshStandardMaterial()
  const unit=operator(low?medium:high,material,human)
  const a={id:human?0:2,hp:100,x:0,z:0,yaw:0,pitch:0,heading:0,target:null,intent:'patrol'}
  const check=equipment(meshes(unit.root)),collisions=[]
  let stretch=0
  for(let n=0;n<236;n++){
    a.moving=n>=18 && n<90
    if(a.moving)a.z-=human?.167:.108
    if(n===25)a.intent='push'
    if(n===42)Object.assign(a,{target:0,ads:true})
    if(n===74||n===79)unit.fire()
    if(n===87)unit.impact()
    if(n===117)a.ads=false
    a.reload=n>=117 && n<165?(165-n)/30:0
    if(n===175)Object.assign(a,{target:null,intent:'patrol'})
    if(n===187)a.hp=0
    unit.update(1/30,n/30,a)
    unit.root.updateMatrixWorld()
    check(n,collisions)
    for(const limb of unit.limbs)stretch=Math.max(stretch,limb.fore.scale.y)
  }
  console.log(low?'low':'full',unit.root.name,'236 frames, maximum reach',stretch.toFixed(3),'intersections',collisions.length)
  assert.ok(stretch<=1.03)
  assert.deepEqual(collisions,[])
  material.dispose()
}
