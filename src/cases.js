import { CACHES } from './map.js'

// Author the case once. The level batches its panels while the raycaster
// consumes the very same boxes, including the two latches and the grip.
// The two releases share a horizontal axle in lid coordinates.
export const PIN_Y=.074, PIN_Z=.866

function describe(base,lid,latch){
  const x=0,z=0,iron=0x273944
  base(x,.32,z,1.25,.58,.77,0x35434a)
  base(x,.605,z,1.14,.013,.67,0x0d1114)
  base(x,.13,z,1.32,.16,.82,iron)
  for (const sign of [-1,1]) {
    base(x+sign*.55,.34,z,.14,.57,.84,0x192226)
    for(const dir of [-1,1]) {
      for (const h of [.086,.515]) {
        base(x+sign*.565,h,z+dir*.365,.21,.145,.13,0x344149)
        base(x+sign*.568,h,z+dir*.436,.053,.047,.023,0x91958c)
      }
      base(x+dir*.347,.334,z+sign*.387,.095,.348,.043,0x213135)
      base(x+dir*.347,.433,z+sign*.421,.111,.127,.045,0x777b76)
      base(x+dir*.347,.419,z+sign*.455,.059,.078,.037,0x28363a)
      lid(dir*.34,.054,.398+sign*.411,.115,.07,.04,0x222a30)
      lid(dir*.31,.197,.389+sign*.19,.26,.021,.06,0xd36c1e)
    }
    base(x,.37,z+sign*.391,.36,.12,.038,0x151a1e)
    base(x,.37,z+sign*.412,.26,.07,.025,0xc6bda8)
    base(x,.53,z+sign*.392,1.08,.07,.03,0xf18c16)
    base(x+sign*.637,.38,z,.047,.2,.47,0xe57821)
    lid(sign*.54,.1,.4,.137,.22,.87,0x283035)
    lid(sign*.54,PIN_Y,.848,.172,.049,.07,iron)
    lid(sign*.54,PIN_Y,.88,.118,.035,.028,0x91958c)
    latch(sign*.54,-.119,0,.16,.238,.04,0xe3b879)
    latch(sign*.54,-.139,.03,.094,.09,.02,iron)
  }
  lid(0,.095,.4,1.31,.19,.834,0xff870a)
  lid(0,.198,.4,.76,.034,.53,0xffae16)
  for (const t of [-1,0,1])
    lid(t*.14,.218,.4,.076,.015,.31,iron,-.32)
  lid(0,.1,.822,.36,.073,.028,0xfff89a)
  lid(0,.002,.4,1.14,.018,.72,iron)
}

const panels=[],covers=[],releases=[]
function collect(group){
  return (...args)=>{
    const [x,y,z,w,h,d,,angle=0]=args
    group.push({args,x,y,z,w:w*.5,h:h*.5,d:d*.5,c:Math.cos(angle),s:Math.sin(angle)})
  }
}
describe(collect(panels),collect(covers),collect(releases))

export function drawCase(batch,lid,latch,x,z) {
  for(const {args} of panels){
    const [a,y,b,...rest]=args
    batch.box(x+a,y,z+b,...rest)
  }
  for(const {args} of covers)lid.box(...args)
  for(const {args} of releases)latch.box(...args)
}

function clamp01(x){return Math.max(0,Math.min(1,x))}

export function releaseAt(now,openedAt){
  if(openedAt==null)return 0
  const t=now-openedAt
  const lift=clamp01(t/.081),rest=clamp01((t-.108)/.19)
  return -.704*lift*lift*(3-2*lift)*(1-rest*rest*(3-2*rest))
}

export function angleAt(now,openedAt) {
  if(openedAt==null)return 0
  // The clasps first clear the strikes. A damper slows the last quarter
  // of the travel, with zero velocity at both ends and no back swing.
  const t=clamp01((now-openedAt-.076)/.34)
  return -1.86*t*t*(6-8*t+3*t*t)
}

function slab(origin,delta,half,contact){
  let near=0,far=contact.distance,face=0
  for(let i=0;i<3;i++){
    const velocity=delta[i]
    if(Math.abs(velocity)<1e-8){
      if(Math.abs(origin[i])>half[i])return false
      continue
    }
    const a=(-half[i]-origin[i])/velocity,b=(half[i]-origin[i])/velocity
    if(Math.min(a,b)>near){
      near=Math.min(a,b)
      face=-(i+1)*Math.sign(velocity)
    }
    far=Math.min(far,Math.max(a,b))
    if(near>far)return false
  }
  contact.distance=near
  contact.face=face
  return true
}

function test(group,origin,delta,hit,margin,i,side=1,angle=0,latch){
  const [x,y,z]=origin,[dx,dy,dz]=delta
  const a=angle+(latch||0),co=Math.cos(a),si=Math.sin(a)
  for(const b of group){
    const {c,s}=b,ox=x-b.x,oz=z-b.z
    if(!slab([c*ox-s*oz,y-b.y,s*ox+c*oz],
      [c*dx-s*dz,dy,s*dx+c*dz],[b.w+margin,b.h+margin,b.d+margin],hit))continue
    const j=Math.abs(hit.face),sign=Math.sign(hit.face)
    const nx=j===1?c:j===3?s:0, ny=j===2?1:0, nz=j===1?-s:j===3?c:0
    hit.nx=side*nx*sign
    hit.ny=(co*ny-si*nz)*sign
    hit.nz=side*(si*ny+co*nz)*sign
    hit.caseId=i
    hit.lid=group!==panels
    hit.latch=latch
    hit.angle=angle
  }
}

// The units are those of the caller. A shot uses horizontal metres. A camera
// uses a segment fraction and a positive clearance for its near plane.
export function caseContact(state,p,height,dx,dy,dz,limit,margin=0) {
  if(height+Math.min(0,dy*limit)>1.53+margin)return null
  const hit={distance:limit}
  for(let i=0;i<CACHES.length;i++) {
    const {x,z}=CACHES[i],side=z>0?1:-1
    const ox=p.x-x,oz=p.z-z
    if(!slab([ox,height-.79,oz],[dx,dy,dz],[.68+margin,.79+margin,1.38+margin],{distance:hit.distance}))continue
    test(panels,[ox,height,oz],[dx,dy,dz],hit,margin,i)
    const when=state.openedAt?.[i]
    const angle=angleAt(state.time,when),latch=releaseAt(state.time,when)
    const c=Math.cos(angle),s=Math.sin(angle)
    const y=height-.61,u=oz*side+.4
    const origin=[ox*side,c*y+s*u,c*u-s*y],delta=[dx*side,c*dy+s*dz*side,c*dz*side-s*dy]
    test(covers,origin,delta,hit,margin,i,side,angle)
    const a=origin[1]-PIN_Y,b=origin[2]-PIN_Z,ct=Math.cos(latch),st=Math.sin(latch)
    test(releases,[origin[0],ct*a+st*b,ct*b-st*a],
      [delta[0],ct*delta[1]+st*delta[2],ct*delta[2]-st*delta[1]],hit,margin,i,side,angle,latch)
  }
  return hit.caseId==null?null:hit
}
