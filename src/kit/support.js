import * as T from 'three'

// Build the local support surface only when someone actually steps over a
// settled rig. The 18 mm samples include the visible helmet, knees, hands
// and the current weapon, excluding effects. Nothing is added to a network
// snapshot. Maps die with their snapshot and scene node respectively.
const rigs=new WeakMap(),fields=new WeakMap()
const count=152,half=count/2,cell=.018
const {min,max,floor,ceil,abs,cos,sin}=Math
export function restSurface(b,root,fall,changed=true){
  if(changed)fields.delete(root)
  if(fall===1)rigs.set(b,root)
}
export function forgetSurface(root){
  fields.delete(root)
}

function raster(b,root){
  const h=new Float32Array(count*count)
  // Retain the sub-cell position of a peak. A tall corner just outside
  // a boot may stop the leg from passing but cannot support the sole.
  const sx=new Int8Array(h.length),sz=new Int8Array(h.length)
  function add(x,y,z){
    const a=floor(x),c=floor(z)
    if(a<0 || c<0 || a>=count || c>=count)return
    const k=c*count+a
    if(y<=h[k])return
    h[k]=y
    sx[k]=(x-a-.5)*254
    sz[k]=(z-c-.5)*254
  }
  let peak=0
  root.updateWorldMatrix(true,true)
  root.traverseVisible(o=>{
    if(!o.isMesh || !o.geometry.index)return
    const {index,attributes:{position:p}}=o.geometry
    // readKit expands quantized positions to a contiguous float buffer.
    const q=p.array,m=o.matrixWorld.elements,xyz=new Float32Array(p.count*3)
    for(let i=0;i<q.length;i+=3){
      const a=q[i],c=q[i+1],d=q[i+2]
      xyz[i]=(m[0]*a+m[4]*c+m[8]*d+m[12]-b.x)/cell+half
      xyz[i+1]=m[1]*a+m[5]*c+m[9]*d+m[13]
      xyz[i+2]=(m[2]*a+m[6]*c+m[10]*d+m[14]-b.z)/cell+half
      peak=max(peak,xyz[i+1])
      add(xyz[i],xyz[i+1],xyz[i+2])
    }
    const id=index.array
    for(let i=0;i<id.length;i+=3){
      const a=3*id[i],c=3*id[i+1],d=3*id[i+2]
      const x=xyz[a],z=xyz[a+2],y=xyz[a+1]
      const ux=xyz[c]-x,uz=xyz[c+2]-z,uy=xyz[c+1]-y
      const vx=xyz[d]-x,vz=xyz[d+2]-z,vy=xyz[d+1]-y
      // Keep sharp corners even on triangles that do not contain a whole
      // texel. Sample longer edges and the interior at sub-cell spacing.
      const n=ceil(max(abs(ux),abs(uz),abs(vx),abs(vz),abs(vx-ux),abs(vz-uz))*1.4)||1
      // Vertices are shared by adjacent faces and were sampled above.
      if(n<2)continue
      for(let u=0;u<n;u++)for(let v=u?0:1;v<=(u?n-u:n-1);v++){
        add(x+(ux*u+vx*v)/n,y+(uy*u+vy*v)/n,z+(uz*u+vz*v)/n)
      }
    }
  })
  const patch={h,sx,sz,peak,x:b.x,z:b.z,yaw:b.yaw}
  fields.set(root,patch)
  return patch
}

function surface(b){
  const root=rigs.get(b)
  if(!root)return
  const f=fields.get(root)
  return f && f.x===b.x && f.z===b.z && f.yaw===b.yaw?f:raster(b,root)
}
function tread({h,sx,sz,x,z},foot,inside){
  const u=(foot.x-x)/cell+half-.5,v=(foot.z-z)/cell+half-.5
  const c=cos(foot.angle)*cell,s=sin(foot.angle)*cell
  // At rest require a second sample inside the outsole, not just the
  // outside of the conservative sweep used to keep the boot clear.
  const edge=inside?.061:.085,front=inside?.171:.201,back=inside?.073:.103
  let highest=0
  for(let i=max(0,ceil(v-13));i<=min(count-1,floor(v+13));i++){
    for(let j=max(0,ceil(u-13));j<=min(count-1,floor(u+13));j++){
      const top=h[i*count+j]
      if(top<=highest)continue
      const dx=inside?j-u+sx[i*count+j]/254:j-u
      const dz=inside?i-v+sz[i*count+j]/254:i-v
      const across=dx*c-dz*s,along=dx*s+dz*c
      if(abs(across)<edge && along>-front && along<back)highest=top
    }
  }
  return highest>0?highest+.004:0
}

export function foothold(foot,fallen,inside=false){
  let at=0
  for(const b of fallen){
    const dx=foot.x-b.x,dz=foot.z-b.z
    if(dx*dx+dz*dz>2.89)continue
    const patch=surface(b)
    if(!patch)return null
    at=max(at,tread(patch,foot,inside))
  }
  return at
}

// Test both segments of the articulated leg. A side-stepping
// knee can be over the sling with the sole planted beside it.
const matrix=new T.Matrix4()
export function legGap(segment,root,fallen){
  // The knee solver needs the minimum only within 18 mm of contact.
  let gap=.020
  segment.updateMatrix()
  const m=matrix.compose(root.position,root.quaternion,root.scale).multiply(segment.matrix).elements
  const p=segment.geometry.attributes.position.array
  for(const b of fallen){
    if((b.x-root.position.x)**2+(b.z-root.position.z)**2>4)continue
    const patch=surface(b)
    if(!patch)continue
    const {h,peak,x:x0,z:z0}=patch
    const tx=m[12]-x0,tz=m[14]-z0,ty=m[13]
    for(let i=0;i<p.length;i+=3){
      const x=p[i],y=p[i+1],z=p[i+2]
      const height=x*m[1]+y*m[5]+z*m[9]+ty
      if(height-peak>=gap)continue
      const a=floor((x*m[0]+y*m[4]+z*m[8]+tx)/cell+half)
      const c=floor((x*m[2]+y*m[6]+z*m[10]+tz)/cell+half)
      if(a<1 || c<1 || a>=count-1 || c>=count-1)continue
      const k=c*count+a
      const top=max(h[k],h[k+1],h[k-1],h[k+count],h[k-count])
      if(!top)continue
      if(height-top<gap)gap=height-top
    }
  }
  return gap
}
