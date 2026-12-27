import * as T from 'three'
import { reflection } from './reflection.js'
import { BLOCKS, CACHES } from './map.js'
import { aggregate } from './paving.js'
import { shade } from './freight.js'

// Wet concrete only resolves the large shapes. Build a proxy from the
// same stack order and shade it once. Include the major crane members
// but leave tiny rail hardware, lettering and cables out of this pass.
function skyline(batch,horizon,sun){
  let sequence=0
  for(const block of BLOCKS){
    const {x,z,w,h,d,color}=block
    if(block.type==='wall')batch.box(x,h/2,z,w,h,d,color)
    else for(let tier=0;tier<Math.round(h/3.05);tier++){
      const paint=shade(color,tier,sequence++)
      batch.box(x,(tier+.5)*3.05,z,w-.03,3.05,d-.03,paint)
    }
  }
  for(const {x,z} of CACHES){
    batch.box(x,.295,z,1.3,.59,.816,0x394243)
    batch.box(x,.69,z,1.21,.2,.813,0xf58b1b)
  }
  const scale=new T.Vector3()
  for(const [shape,pieces] of horizon.shapes){
    const keep=pieces.filter(({transform,surface})=>{
      if(surface!==8 && surface!==13)return false
      scale.setFromMatrixScale(transform)
      return Math.max(scale.x,scale.y,scale.z)>1.2 && Math.min(scale.x,scale.y,scale.z)>.119
    })
    if(keep.length)batch.shapes.set(shape,[...(batch.shapes.get(shape)||[]),...keep])
  }
  const mesh=batch.mesh(new T.MeshBasicMaterial())
  const {normal,color}=mesh.geometry.attributes
  const dir=sun.clone().normalize(),n=new T.Vector3()
  for(let j=0;j<color.count;j++){
    n.fromBufferAttribute(normal,j)
    const key=Math.max(0,n.dot(dir))
    color.setXYZ(j,color.getX(j)*(.23+key*.82),color.getY(j)*(.31+key*.64),color.getZ(j)*(.35+key*.53))
  }
  return mesh
}

// One instanced draw follows posed limb bounds. The silhouettes belong
// to the 3D world. Neither the viewmodel nor a hidden operator is sampled.
function silhouettes(){
  const mesh=new T.InstancedMesh(new T.IcosahedronGeometry(1,0),
    new T.MeshBasicMaterial({color:0x19222a}),256)
  mesh.instanceMatrix.setUsage(T.DynamicDrawUsage)
  mesh.frustumCulled=false
  const p=new T.Vector3(),s=new T.Vector3(),m=new T.Matrix4()
  const q=new T.Quaternion()
  function part(o){
    if(!o.isMesh || !o.castShadow || mesh.count>=mesh.instanceMatrix.count)return
    if(!o.geometry.boundingBox)o.geometry.computeBoundingBox()
    o.geometry.boundingBox.getSize(s).multiplyScalar(.613)
    o.geometry.boundingBox.getCenter(p)
    mesh.setMatrixAt(mesh.count++,m.compose(p,q,s).premultiply(o.matrixWorld))
  }
  return {
    mesh,
    pose(actors){
      mesh.count=0
      if(actors)for(const unit of actors)unit?.root.traverseVisible(part)
      mesh.visible=mesh.count>0
      if(mesh.visible)mesh.instanceMatrix.needsUpdate=true
    }
  }
}

export function puddles(bank,low,software){
  const active=!low || !software
  const reflected=active?reflection(0,low?216:432,.89,true):null
  const pool=active&&!software?silhouettes():null
  const grit=active?aggregate():null
  const uniforms={
    gravel:{value:grit},
    wetPreview:{value:false},
    wetProjection:{value:reflected?.view||new T.Matrix4()},
    wetMirror:{value:reflected?.texture||null},
    wetSky:{value:bank},wetHaze:{value:!!bank.image}
  }
  let terrain,operators
  function connect(floor,dome,horizon,batch,dir){
    if(!active)return
    terrain=skyline(batch,horizon,dir)
    const scene=reflected.probe
    scene.fog=new T.Fog(0x789396,12,91)
    scene.add(dome.clone(),terrain)
    if(pool)scene.add(pool.mesh)
    floor.onBeforeRender=(renderer,_,camera)=>{
      const enabled=camera.isPerspectiveCamera && !camera.parent?.isCubeCamera
      uniforms.wetPreview.value=enabled
      if(!enabled)return
      pool?.pose(operators)
      reflected.render(renderer,camera)
    }
  }
  return {
    connect,uniforms,actors(units){operators=units},
    dispose(){
      for(const o of [terrain,pool?.mesh]){
        if(!o)continue
        o.material.dispose()
        o.geometry.dispose()
        o.dispose?.()
      }
      reflected?.dispose()
      grit?.dispose()
    }
  }
}
