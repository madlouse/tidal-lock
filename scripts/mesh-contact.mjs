import { readFile } from 'node:fs/promises'
import * as T from 'three'
import { readKit } from '../src/kit/read.js'
import { decodeModels } from '../src/kit/tiers.js'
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
    if(list.length<=8){
      for(const f of list)f.bounds=new T.Box3().setFromPoints([f.tri.a,f.tri.b,f.tri.c])
      return {box,list}
    }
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
      // A leaf contains multiple triangles. Cull disjoint pairs using
      // their actual vertices in the same frame before the six edge tests.
      box.makeEmpty().expandByPoint(tri.a).expandByPoint(tri.b).expandByPoint(tri.c).expandByScalar(1e-8)
      if(!box.intersectsBox(y.box))continue
      for(const g of y.list){
        if(!box.intersectsBox(g.bounds))continue
        if(edge(tri,g.tri)||edge(g.tri,tri))return true
      }
    }
    return false
  }
  const size=new T.Vector3()
  return visit(tree(a.geometry),tree(b.geometry))
}
async function bytes(name) {
  const data=await readFile(new URL('../src/kit/'+name+'.glb',import.meta.url))
  return data.buffer.slice(data.byteOffset,data.byteOffset+data.byteLength)
}
async function load(name) {
  return readKit(await bytes(name))
}
// Use the game's full assembly path, including generated attachments.
export async function loadTiers(){
  const names=['rig','field','far','arms','armsField','armsFar']
  return decodeModels(await Promise.all(names.map(bytes)))
}
function meshes(group) {
  const list=[]
  group.traverse(obj=>{if(obj.isMesh)list.push(obj)})
  return list
}

export { load, meshes, overlaps }

// Measure the gap in world coordinates without using the solver's height
// field. Intersect each projected shoe triangle with nearby support faces.
// The height difference is affine over the intersection polygon, so one
// of its vertices attains the minimum. Vertical walls have no support
// area. Check actual mesh crossings (including walls) with overlaps().
function faces(part){
  const {index,attributes:{position}}=part.geometry
  const world=Array.from({length:position.count},(_,i)=>
    new T.Vector3().fromBufferAttribute(position,i).applyMatrix4(part.matrixWorld))
  const triangles=[]
  for(let i=0;i<index.count;i+=3){
    const a=world[index.getX(i)],b=world[index.getX(i+1)],c=world[index.getX(i+2)]
    const ux=b.x-a.x,uz=b.z-a.z,vx=c.x-a.x,vz=c.z-a.z
    const det=ux*vz-uz*vx
    if(Math.abs(det)<1e-13)continue
    const dx=(vz*(b.y-a.y)-uz*(c.y-a.y))/det
    const dz=(ux*(c.y-a.y)-vx*(b.y-a.y))/det
    triangles.push({
      points:det>0?[a,b,c]:[a,c,b],dx,dz,bias:a.y-dx*a.x-dz*a.z,
      x0:Math.min(a.x,b.x,c.x),x1:Math.max(a.x,b.x,c.x),
      z0:Math.min(a.z,b.z,c.z),z1:Math.max(a.z,b.z,c.z),
      bottom:Math.min(a.y,b.y,c.y),top:Math.max(a.y,b.y,c.y)
    })
  }
  return triangles
}
function outline(){return Array.from({length:8},()=>({x:0,z:0}))}
const contour=outline(),clipped=outline()
function clearance(shoe,face,gap){
  let n=3,p=shoe.points,q=contour
  for(let e=0;e<3;e++){
    const a=face.points[e],b=face.points[(e+1)%3],x=b.x-a.x,z=b.z-a.z
    let count=0,r=p[n-1],u=(r.z-a.z)*x-(r.x-a.x)*z
    for(let i=0;i<n;i++){
      const s=p[i],v=(s.z-a.z)*x-(s.x-a.x)*z
      if((u>=0)!==(v>=0)){
        const k=u/(u-v)
        q[count].x=r.x+k*(s.x-r.x)
        q[count++].z=r.z+k*(s.z-r.z)
      }
      if(v>=0){
        q[count].x=s.x
        q[count++].z=s.z
      }
      r=s
      u=v
    }
    if(!count)return gap
    n=count
    p=q
    q=p===clipped?contour:clipped
  }
  for(let i=0;i<n;i++){
    const {x,z}=p[i]
    gap=Math.min(gap,x*(shoe.dx-face.dx)+z*(shoe.dz-face.dz)+shoe.bias-face.bias)
  }
  return gap
}
// The supporting mesh is fixed for this sweep. Index its projected
// triangles once. Insert into every touched cell, including both ends
// of an exact boundary. The grid never replaces the triangle clip.
function deckCells(faces){
  const cell=x=>Math.floor(x*30)
  const columns=new Map()
  for(const f of faces){
    for(let x=cell(f.x0);x<=cell(f.x1);x++){
      if(!columns.has(x))columns.set(x,new Map())
      const column=columns.get(x)
      for(let z=cell(f.z0);z<=cell(f.z1);z++){
        if(!column.has(z))column.set(z,[])
        column.get(z).push(f)
      }
    }
  }
  return function measure(s,gap){
    for(let x=cell(s.x0);x<=cell(s.x1);x++){
      const column=columns.get(x)
      if(!column)continue
      for(let z=cell(s.z0);z<=cell(s.z1);z++){
        const list=column.get(z)
        if(!list)continue
        for(const f of list){
          if(s.bottom-f.top>=gap)break
          if(f.x1<s.x0 || f.x0>s.x1 || f.z1<s.z0 || f.z0>s.z1)continue
          // Pairs spanning more than one cell need only one clipping.
          if(x!==cell(Math.max(s.x0,f.x0)) || z!==cell(Math.max(s.z0,f.z0)))continue
          gap=clearance(s,f,gap)
        }
      }
    }
    return gap
  }
}
export function supportGap(parts){
  const shoeBox=new T.Box3(),surface=new T.Box3()
  const body=parts.filter(p=>p.visible && p.geometry.index).flatMap(faces)
  body.sort((a,b)=>b.top-a.top)
  for(const f of body)for(const p of f.points)surface.expandByPoint(p)
  const compare=deckCells(body)
  return boot=>{
    const box=shoeBox.setFromObject(boot,true)
    let gap=box.min.y
    if(gap<.003 || box.max.x<surface.min.x || box.min.x>surface.max.x ||
        box.max.z<surface.min.z || box.min.z>surface.max.z)return gap
    for(const s of faces(boot)){
      if(s.bottom-surface.max.y<gap)gap=compare(s,gap)
    }
    return gap
  }
}
