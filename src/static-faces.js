import * as T from 'three'

// A CPU renderer pays for every submitted triangle. Use the camera's
// actual frustum and the winding of fixed opaque triangles to filter the
// index list. Preserve triangle order and retain straddling edges.
export function visibleTriangles(mesh){
  const g=mesh.geometry,p=g.attributes.position.array
  const base=g.index.array,mask=new Uint8Array(p.length/3)
  const split=mesh.castShadow?base.length:0
  const indices=split?new base.constructor(base.length*2):base
  if(split){
    // The sun has a different frustum. Keep its original indices at the
    // start of the same buffer, outside every camera update range.
    indices.set(base)
    g.setIndex(new T.BufferAttribute(indices,1))
    const full={start:0,count:split},visible=g.drawRange
    visible.count=split
    mesh.onBeforeShadow=()=>{g.drawRange=full}
    mesh.onAfterShadow=()=>{g.drawRange=visible}
  }
  const original=split?indices.subarray(0,split):base.slice()
  g.index.setUsage(T.DynamicDrawUsage)
  const faces=new Float32Array(original.length),v=new T.Vector3(),u=new T.Vector3(),w=new T.Vector3()
  for(let i=0;i<original.length;i+=3){
    v.fromArray(p,indices[i]*3)
    u.fromArray(p,indices[i+1]*3).sub(v)
    w.fromArray(p,indices[i+2]*3).sub(v)
    u.cross(w).normalize().toArray(faces,i)
  }
  const last=new T.Matrix4(),current=new T.Matrix4()
  return camera=>{
    current.multiplyMatrices(camera.projectionMatrix,camera.matrixWorldInverse)
    if(current.equals(last))return
    last.copy(current)
    const m=current.elements
    for(let i=0,j=0;i<p.length;i+=3,j++){
      const x=p[i],y=p[i+1],z=p[i+2]
      const a=x*m[0]+y*m[4]+z*m[8]+m[12],b=x*m[1]+y*m[5]+z*m[9]+m[13]
      const w=x*m[3]+y*m[7]+z*m[11]+m[15]+.001
      mask[j]=(a>w?1:a<-w?2:0)|(b>w?4:b<-w?8:0)|(w<0?16:0)
    }
    let count=split
    const eye=camera.position
    for(let i=0;i<original.length;i+=3){
      const a=original[i],b=original[i+1],c=original[i+2]
      if(mask[a]&mask[b]&mask[c])continue
      const j=3*a
      if((eye.x-p[j])*faces[i]+(eye.y-p[j+1])*faces[i+1]+(eye.z-p[j+2])*faces[i+2]<-.0001)continue
      indices[count++]=a;indices[count++]=b;indices[count++]=c
    }
    g.setDrawRange(split,count-split)
    if(count===split)return
    g.index.clearUpdateRanges()
    g.index.addUpdateRange(split,count-split)
    g.index.needsUpdate=true
  }
}

// The two launches share a mesh. At the far end of the quay most
// projected fittings fall entirely between neighbouring pixel centres.
// Keep the complete index list for reflections and other render passes.
// Use only on the single-sample software adapter.
export function launchFaces(geometry){
  const pos=geometry.attributes.position
  const original=geometry.index.array,total=original.length
  const packed=new original.constructor(total*2)
  packed.set(original,total)
  const index=new T.BufferAttribute(packed,1).setUsage(T.DynamicDrawUsage)
  geometry.setIndex(index)
  const full={start:total,count:total},partial={start:0,count:0}
  geometry.drawRange=full
  const modelView=new T.Matrix4(),matrix=new T.Matrix4(),rect=new T.Vector4()
  const X=new Float32Array(pos.count),Y=new Float32Array(pos.count)
  const clip=new Uint8Array(pos.count)
  let single
  function submit(renderer,scene,camera){
    const gl=renderer.getContext()
    if(!camera.isPerspectiveCamera || renderer.getRenderTarget())return
    single??=gl.getContextAttributes()?.antialias===false && gl.getParameter(gl.SUBPIXEL_BITS)>=4
    if(!single)return
    renderer.getCurrentViewport(rect)
    const w=rect.z,h=rect.w
    if(!(w>0 && h>0 && w<=768 && h<=768))return
    // Allow for fixed-point rasterisation and the difference between the
    // float shader and these double precision products.
    const slack=.09
    modelView.multiplyMatrices(camera.matrixWorldInverse,this.matrixWorld)
    const m=matrix.multiplyMatrices(camera.projectionMatrix,modelView).elements
    const p=pos.array
    for(let i=0,j=0;i<p.length;i+=3,j++){
      const x=p[i],y=p[i+1],z=p[i+2]
      const d=x*m[3]+y*m[7]+z*m[11]+m[15]
      if(d<1){clip[j]=16;continue}
      const u=X[j]=w*.5*(1+(x*m[0]+y*m[4]+z*m[8]+m[12])/d)
      const v=Y[j]=h*.5*(1+(x*m[1]+y*m[5]+z*m[9]+m[13])/d)
      clip[j]=(u<0?1:u>w?2:0)|(v<0?4:v>h?8:0)
    }
    let count=0
    for(let i=0;i<total;i+=3){
      const a=original[i],b=original[i+1],c=original[i+2]
      if(!((clip[a]|clip[b]|clip[c])&16)){
        if(clip[a]&clip[b]&clip[c])continue
        const x=X[a],y=Y[a],u=X[b],v=Y[b],s=X[c],t=Y[c]
        if(Math.floor(Math.min(x,u,s)+.5-slack)>Math.floor(Math.max(x,u,s)-.5+slack)
           || Math.floor(Math.min(y,v,t)+.5-slack)>Math.floor(Math.max(y,v,t)-.5+slack))continue
        const winding=(u-x)*(t-y)-(v-y)*(s-x)
        if(winding< -slack*2*(Math.abs(u-x)+Math.abs(t-y)+Math.abs(v-y)+Math.abs(s-x)+4*slack))continue
      }
      packed[count++]=a;packed[count++]=b;packed[count++]=c
    }
    partial.count=count
    geometry.drawRange=partial
    if(!count)return
    index.clearUpdateRanges()
    index.addUpdateRange(0,count)
    index.needsUpdate=true
  }
  function restore(){geometry.drawRange=full}
  return {submit,restore}
}

// If every projected vertex moves by at most slack per axis, any
// covered pixel centre is within that same distance of the original
// triangle. Test both orientations because a thin sliver can flip.
// Large faces are kept without scanning the whole shadow texture.
function mayCover(x,y,u,v,s,t,x0,x1,y0,y1,slack){
  if((x1-x0+1)*(y1-y0+1)>4)return true
  const ab=(Math.abs(u-x)+Math.abs(v-y))*slack
  const bc=(Math.abs(s-u)+Math.abs(t-v))*slack
  const ca=(Math.abs(x-s)+Math.abs(y-t))*slack
  for(let j=y0+.5;j<=y1+.5;j++)for(let i=x0+.5;i<=x1+.5;i++){
    const a=(u-x)*(j-y)-(v-y)*(i-x)
    const b=(s-u)*(j-v)-(t-v)*(i-u)
    const c=(x-s)*(j-t)-(y-t)*(i-s)
    if((a<=ab && b<=bc && c<=ca) || (a>=-ab && b>=-bc && c>=-ca))return true
  }
  return false
}

// The port, crates and sun do not move. Their depth pass repeats whenever
// an actor moves. Append one static list of potential shadow samples and
// leave the original range intact for reflections and camera rendering.
export function sunFaces(mesh,sun){
  const {geometry:g}=mesh,shadow=sun.shadow,eye=shadow.camera
  const pos=g.attributes.position,p=pos.array,base=g.index.array
  const size=shadow.mapSize.clone(),world=mesh.matrixWorld.clone()
  const projection=eye.projectionMatrix.clone(),view=eye.matrixWorldInverse.clone()
  const m=new T.Matrix4().multiplyMatrices(projection,view).multiply(world).elements
  const X=new Float32Array(pos.count),Y=new Float32Array(pos.count),clip=new Uint8Array(pos.count)
  // Allow for 4-bit subpixel coordinates plus shader arithmetic. Keep
  // boundary triangles since clipping can create new projected vertices.
  const slack=.09
  for(let i=0,j=0;i<p.length;i+=3,j++){
    const x=p[i],y=p[i+1],z=p[i+2]
    const u=X[j]=size.x*.5*(1+x*m[0]+y*m[4]+z*m[8]+m[12])
    const v=Y[j]=size.y*.5*(1+x*m[1]+y*m[5]+z*m[9]+m[13])
    const d=x*m[2]+y*m[6]+z*m[10]+m[14]
    clip[j]=(u<slack?1:u>size.x-slack?2:0)|(v<slack?4:v>size.y-slack?8:0)|(Math.abs(d)>.9999?16:0)
  }
  const extra=new base.constructor(base.length)
  let n=0
  for(let i=0;i<base.length;i+=3){
    const a=base[i],b=base[i+1],c=base[i+2]
    if(clip[a]&clip[b]&clip[c]&15)continue
    if(!(clip[a]|clip[b]|clip[c])){
      const x=X[a],y=Y[a],u=X[b],v=Y[b],s=X[c],t=Y[c]
      const left=Math.min(x,u,s),bottom=Math.min(y,v,t),right=Math.max(x,u,s),top=Math.max(y,v,t)
      const x0=Math.ceil(left-.5-slack),x1=Math.floor(right-.5+slack)
      const y0=Math.ceil(bottom-.5-slack),y1=Math.floor(top-.5+slack)
      if(x0>x1 || y0>y1)continue
      // The sum of absolute edge deltas is twice the extent on
      // each axis. Also allow for products of two rounding errors.
      const winding=(u-x)*(t-y)-(v-y)*(s-x)
      if(winding>slack*2*(right-left+top-bottom+4*slack))continue
      if(!mayCover(x,y,u,v,s,t,x0,x1,y0,y1,slack))continue
    }
    extra[n++]=a;extra[n++]=b;extra[n++]=c
  }
  if(n===base.length)return
  const packed=new base.constructor(base.length+n)
  packed.set(base)
  packed.set(extra.subarray(0,n),base.length)
  g.setIndex(new T.BufferAttribute(packed,1))
  const main={start:0,count:base.length},depth={start:base.length,count:n}
  g.drawRange=main
  let precise
  mesh.onBeforeShadow=(renderer,object,camera,light,geometry,material)=>{
    if(light!==eye || shadow.map?.samples>0 || material.side!==T.BackSide || !size.equals(shadow.mapSize) ||
       !view.equals(eye.matrixWorldInverse) || !projection.equals(eye.projectionMatrix) ||
       !world.equals(mesh.matrixWorld))return
    const gl=renderer.getContext()
    precise??=gl.getParameter(gl.SUBPIXEL_BITS)>=4
    if(precise)g.drawRange=depth
  }
  mesh.onAfterShadow=()=>{g.drawRange=main}
}

// For the main view, keep the original index buffer and skip stretches
// that miss the frustum. Preserve face order even where decals overlap.
// Running this inside the mesh callbacks keeps all reflection cameras,
// offscreen probes and shadow casters on their own ranges.
export function portView(mesh){
  const g=mesh.geometry,main=g.drawRange
  const count=Math.min(g.index.count,main.count)
  const batch=3*128,minimumGap=3*1536,maxGaps=9
  if(count<minimumGap || main.start!==0)return
  const p=g.attributes.position.array,indices=g.index.array
  const bounds=[],point=new T.Vector3()
  for(let i=0;i<count;i+=batch){
    const end=Math.min(count,i+batch)
    const b=new T.Box3()
    for(let n=i;n<end;n++)b.expandByPoint(point.fromArray(p,3*indices[n]))
    bounds.push(b.expandByScalar(.02))
  }
  const frustum=new T.Frustum(),matrix=new T.Matrix4()
  const pool=Array.from({length:maxGaps},()=>({start:0,count:0}))
  const gaps=[]
  const part={start:0,count:0}
  let end
  function skip(start,length){
    if(length<minimumGap)return
    let index=gaps.length
    if(index===maxGaps){
      index=0
      for(let i=1;i<maxGaps;i++)if(gaps[i].count<gaps[index].count)index=i
      if(length<=gaps[index].count)return
    }
    const gap=gaps[index]??=pool[index]
    gap.start=start
    gap.count=length
  }
  mesh.onBeforeRender=(renderer,scene,eye,geometry,mat,group)=>{
    if(!eye.isPerspectiveCamera || renderer.getRenderTarget() || g.drawRange!==main ||
       group || mat!==mesh.material || mat.wireframe || mat.transparent)return
    matrix.multiplyMatrices(eye.projectionMatrix,eye.matrixWorldInverse).multiply(mesh.matrixWorld)
    frustum.setFromProjectionMatrix(matrix)
    let start=-1
    end=gaps.length=0
    for(let j=0;j<bounds.length;j++){
      if(!frustum.intersectsBox(bounds[j]))continue
      const from=j*batch
      if(start<0)start=from
      else if(from>end)skip(end,from-end)
      end=Math.min(count,from+batch)
    }
    if(start===0 && end===count && !gaps.length)return
    if(!end)start=0
    if(gaps.length)gaps.sort((a,b)=>a.start-b.start)
    part.start=start
    part.count=(gaps.length?gaps[0].start:end)-start
    g.drawRange=part
  }
  mesh.onAfterRender=(renderer,scene,eye,geometry,mat)=>{
    if(g.drawRange!==part)return
    try{
      for(let i=0;i<gaps.length;i++){
        part.start=gaps[i].start+gaps[i].count
        part.count=(i+1<gaps.length?gaps[i+1].start:end)-part.start
        renderer.renderBufferDirect(eye,scene,g,mat,mesh,null)
      }
    }finally{
      g.drawRange=main
    }
  }
}

// Reject only casters whose entire projected shadow misses the eye.
// The original light frustum remains authoritative for map coverage.
// This is attached to the directional light, never the camera culler:
// offscreen arms can still cast onto the pier or appear in a puddle.
export function sunView(scene,sun,pier,cover){
  const s=sun.shadow
  const area=s.getFrustum()
  const original=area.intersectsObject
  const before=scene.onBeforeRender
  const matrix=new T.Matrix4(),frustum=new T.Frustum(),sphere=new T.Sphere()
  const ray=new T.Vector3(),end=new T.Vector3()
  let active=false
  scene.onBeforeRender=function(renderer,world,eye,target){
    before.call(this,renderer,world,eye,target)
    active=false
    if(target || !eye.isPerspectiveCamera || !s.autoUpdate || !renderer.shadowMap.enabled ||
       Math.abs(s.normalBias)>.05 || Math.abs(s.bias)>.001 || s.camera.right-s.camera.left>122 ||
       s.camera.top-s.camera.bottom>122 || s.camera.zoom!==1 ||
       renderer.shadowMap.type!==T.PCFShadowMap || s.radius>1 || s.mapSize.x<1024 || s.mapSize.y<1024)return
    ray.setFromMatrixPosition(sun.target.matrixWorld).sub(end.setFromMatrixPosition(sun.matrixWorld))
    if(ray.y>=0)return
    ray.divideScalar(-ray.y)
    cover?.prepare(eye)
    frustum.setFromProjectionMatrix(matrix.multiplyMatrices(eye.projectionMatrix,eye.matrixWorldInverse))
    active=true
  }
  area.intersectsObject=function(mesh){
    if(!original.call(this,mesh))return false
    if(!active || !mesh.isMesh || mesh.isInstancedMesh || mesh.isSkinnedMesh)return true
    const bounds=mesh.geometry.boundingSphere
    if(!bounds)return true
    sphere.copy(bounds).applyMatrix4(mesh.matrixWorld)
    const p=sphere.center
    // 45 cm covers the PCF kernel (122 m / 1024 pixels), receiver
    // bias and rounding. Include the two moving pilot boats (~6.63 m
    // bounding radius) but leave the big static batches intact.
    // The playing area has solid pavement down to y=0. Account for the
    // hulls and the lower shoreline if the swept sphere reaches an edge.
    const r=sphere.radius+.45
    if(r>8)return true
    const drop=Math.max(0,p.y+r)
    end.copy(p).addScaledVector(ray,drop)
    if(Math.max(Math.abs(p.x),Math.abs(p.z),Math.abs(end.x),Math.abs(end.z))+r>pier-1)
      end.copy(p).addScaledVector(ray,drop+6)
    for(const plane of frustum.planes)
      if(plane.distanceToPoint(p)<-r && plane.distanceToPoint(end)<-r)return false
    return !cover?.hides(p,r,end)
  }
  return ()=>{
    area.intersectsObject=original
    scene.onBeforeRender=before
  }
}
