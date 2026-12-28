import test from 'node:test'
import assert from 'node:assert/strict'
import * as T from 'three'
import { cargoCover, screenActors } from '../src/cover.js'
import { freight } from '../src/freight.js'

const wall={x:0,z:0,w:3,d:12,h:3.05,type:'container',color:0x215d77}
const vector=(...args)=>new T.Vector3(...args)
function cameraAt(x,y,z) {
  const camera=new T.PerspectiveCamera(65,16/9,.025,480)
  camera.position.set(x,y,z)
  camera.updateMatrixWorld()
  return camera
}

test('only a continuous sheet hides a whole mesh or its full swept shadow',()=>{
  const cover=cargoCover([wall])
  const camera=cameraAt(0,1.5,10)
  cover.prepare(camera)
  const p=vector(0,1.4,-2)
  assert.ok(cover.hides(p,.12))
  assert.ok(!cover.hides(p,.12,vector(4.7,0,-2)))
  assert.ok(cover.hides(p,.12,vector(.83,0,-2)))
  for(const point of [[0,1,6.2],[1.31,1.55,5.55],[0,3.05,5.64],[0,.154,5.61],[0,1.1,5.8]]){
    assert.ok(!cover.hides(vector(...point),.12))
  }
  camera.near=.75
  cover.prepare(camera)
  assert.ok(!cover.hides(p,.12))
  cover.prepare(new T.OrthographicCamera())
  assert.ok(!cover.hides(p,.12))
  const other=cargoCover([{...wall,type:'wall'}])
  other.prepare(cameraAt(0,1.5,10))
  assert.ok(!other.hides(p,.12))
})

test('the real corrugated sheet, door and seals intercept rays rejected by cargo cover',()=>{
  // Build from the same indexed meshes as the match. No map collision
  // box participates in the independent ray tests.
  const plate=new T.MeshBasicMaterial(),cube=new T.BoxGeometry()
  const ray=new T.Raycaster(),hits=[]
  let seed=7160
  const random=()=>((seed=(Math.imul(seed,1664525)+1013904223)>>>0)/4294967296)
  const symmetric=()=>random()*2-1
  for(const low of [true,false])for(const block of [wall,{...wall,w:12,d:3,z:-22},{...wall,d:9,z:12}]){
    const meshes=[]
    const batch={
      add(shape,tint,x,y,z,w,h,d,rotation){
        const mesh=new T.Mesh(shape,plate)
        mesh.position.set(x,y,z)
        mesh.scale.set(w,h,d)
        mesh.quaternion.copy(rotation)
        mesh.updateMatrixWorld()
        meshes.push(mesh)
      },
      box(x,y,z,w,h,d,tint,yaw=0){
        this.add(cube,tint,x,y,z,w,h,d,new T.Quaternion().setFromAxisAngle(vector(0,1,0),yaw))
      }
    }
    freight(batch,block,0,2,low)
    const cover=cargoCover([block])
    let kept=0,hidden=0
    for(let n=0;n<320;n++){
      const sign=n%2?-1:1
      const camera=n%4<2?cameraAt(sign*(block.w/2+.5+random()*14),.45+random()*2.5,block.z+symmetric()*8):
        cameraAt(symmetric()*8,.45+random()*2.5,block.z+sign*(block.d/2+.5+random()*14))
      cover.prepare(camera)
      const target=vector(symmetric()*block.w*.68,.24+2.62*random(),block.z+symmetric()*block.d*.68)
      const center=camera.position.clone().lerp(target,2.35)
      const radius=.07+random()*.31
      const end=center.clone().add(vector(symmetric(),-random(),symmetric()))
      const swept=n%3===1
      if(!cover.hides(center,radius,swept?end:null)){kept++;continue}
      hidden++
      for(let j=0;j<5;j++){
        const point=center.clone().lerp(end,swept?j*.25:0)
        point.addScaledVector(vector(symmetric(),symmetric(),symmetric()).normalize(),radius)
        ray.set(camera.position,point.clone().sub(camera.position).normalize())
        ray.far=point.distanceTo(camera.position)
        hits.length=0
        ray.intersectObjects(meshes,false,hits)
        assert.ok(hits.length,'uncovered ray from '+camera.position.toArray()+' to '+point.toArray())
      }
    }
    assert.ok(hidden>120 && kept>5,JSON.stringify({hidden,kept}))
  }
})

test('reflections still see equipment, shadows can veto the mask and release restores the scene',()=>{
  for(const casts of [false,true]){
    const scene=new T.Scene(),camera=cameraAt(0,1.5,10)
    const before=scene.onBeforeRender,after=scene.onAfterRender
    const mesh=new T.Mesh(new T.BoxGeometry(.35,.19,.19))
    const root=new T.Group()
    mesh.castShadow=true
    root.add(mesh)
    mesh.position.set(0,1.41,-2)
    root.updateMatrixWorld()
    const screen=screenActors(scene,[wall],{shadow:{getFrustum:()=>({intersectsObject:()=>casts})}})
    screen.actors([null,{root}])
    const pass=(target=null)=>scene.onBeforeRender({},scene,camera,target)
    pass()
    assert.equal(mesh.layers.mask,casts?1:0)
    let seen=false
    root.traverseVisible(o=>{if(o===mesh)seen=true})
    assert.ok(seen)
    scene.onAfterRender({},scene,camera)
    assert.equal(mesh.layers.mask,1)
    pass()
    pass({})
    assert.equal(mesh.layers.mask,1)
    mesh.layers.set(2)
    pass()
    assert.equal(mesh.layers.mask,4)
    mesh.layers.set(0)
    pass()
    screen.dispose()
    assert.equal(mesh.layers.mask,1)
    assert.equal(scene.onBeforeRender,before)
    assert.equal(scene.onAfterRender,after)
  }
})
