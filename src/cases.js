import { CACHES } from './map.js'
import { sealAt } from './manifest.js'

// Author the case once. The level batches its panels while the raycaster
// consumes the very same boxes, including the two latches and the grip.
// The two releases share a horizontal axle in lid coordinates.
export const PIN_Y=.074, PIN_Z=.866

function describe(base,lid,latch){
  const x=0,z=0,iron=0x273944
  // The tray and its six foam wells sit under the hinge. Preserve the
  // two outer skins so the latch strikes and grab handle stay flush.
  const inset=0x192124,foam=0x384043
  for(const side of [-1,1]){
    base(x,.32,z+side*.36,1.25,.58,.05,0x35434a)
    base(x+side*.59,.319,z,.07,.578,.67,0x243034)
    base(x,.546,z+side*.326,1.11,.115,.018,inset)
    base(x,.591,z+side*.314,1.11,.012,.006,0x697170)
  }
  base(x,.26,z,1.11,.46,.67,0x273238)
  base(x,.491,z,1.14,.012,.67,0x0d1114)
  // Correspond to the die cuts in the 760 x 466 patch of the atlas.
  // Every wall has a real depth, even on the software renderer.
  const pad=(l,t,r,b,h=.598,c=foam)=>base(
    (l+r-760)*.00075,(.497+h)/2,(t+b-466)*(.335/466),
    (r-l)*.0015,h-.497,(b-t)*(.67/466),c)
  pad(10,15,750,44)
  pad(10,420,750,451)
  pad(10,44,49,420)
  pad(708,44,750,420)
  pad(437,44,460,420)
  pad(49,258,437,280)
  pad(460,170,708,192)
  for(let i=0;i<2;i++)pad(167+i*135,280,183+i*135,420)
  // Finger notches and two woven lift tabs are visible even once empty.
  for(const l of [87,362]){
    pad(l,200,l+15,258,.512,0x86643a)
    pad(l,251,l+15,258,.599,0xba8443)
    base(-.57+(l+7.5)*.0015,.6,.051,.0225,.004,.03,0xdca960)
  }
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

// A pair of violet security bands, raised steel lock and gold pilot
// diamond. All follow the hinge, including ballistic and camera contact.
const sealed=[]
const band=collect(sealed)
for(const sign of [-1,1]){
  const x=sign*.422
  band(x,.222,.4,.081,.018,.866,0xc281ff)
  for(const z of [-.026,.826])band(x,.112,z,.081,.218,.016,0xa657f1)
  band(x,.232,.4,.014,.006,.856,0xf1d8ff)
  band(sign*.22,.24,.4,.14,.015,.046,0xffce79)
}
band(0,.234,.4,.59,.018,.238,0x392a57)
band(0,.247,.4,.241,.015,.241,0xaf5ceb,Math.PI/4)
band(0,.257,.4,.165,.009,.165,0xffde89,Math.PI/4)
band(0,.263,.4,.094,.006,.094,0x402244,Math.PI/4)

export function drawCase(batch,lid,latch,x,z,id) {
  for(const {args} of panels){
    const [a,y,b,...rest]=args
    if(sealAt(id) && [0xf18c16,0xe57821].includes(rest[3]))rest[3]=0xb86aff
    batch.box(x+a,y,z+b,...rest)
  }
  for(const {args} of covers){
    if(sealAt(id) && args[6]===0xff870a)lid.box(...args.slice(0,6),0x8139bf)
    else lid.box(...args)
  }
  if(sealAt(id))for(const {args} of sealed)lid.box(...args)
  for(const {args} of releases)latch.box(...args)
}

function clamp01(x){return Math.max(0,Math.min(1,x))}

// Both hinges travel in the final part of a one-second search.
// openedAt is the start of physical motion, opened is the loot record.
export const LID_TRAVEL=.416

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
  const t=clamp01((now-openedAt-.076)/(LID_TRAVEL-.076))
  return -1.86*t*t*(6-8*t+3*t*t)
}

// The lid leans out beyond the back of the crate. Fold the stock across
// the shoulder when it comes up inside the reach of the support arm.
export function caseGuard(p,game){
  if(!game.openedAt || !p.hp || p.id>=2)return 0
  let lift=0
  for(let i=0;i<CACHES.length;i++){
    const start=game.openedAt[i]
    if(start==null)continue
    const {x,z}=CACHES[i]
    const u=Math.max(0,Math.abs(x-p.x)-.664),v=(z-p.z)*Math.sign(z)-.56
    const d=Math.sqrt(u*u+v*v)
    if(d>1.65)continue
    const free=clamp01((1.65-d)/.92)
    const phase=clamp01((game.time-start-.024)/.172)
    lift=Math.max(lift,phase*phase*(3-2*phase)*free*free*(3-2*free))
  }
  return lift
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
    if(sealAt(i))test(sealed,origin,delta,hit,margin,i,side,angle)
    const a=origin[1]-PIN_Y,b=origin[2]-PIN_Z,ct=Math.cos(latch),st=Math.sin(latch)
    test(releases,[origin[0],ct*a+st*b,ct*b-st*a],
      [delta[0],ct*delta[1]+st*delta[2],ct*delta[2]-st*delta[1]],hit,margin,i,side,angle,latch)
  }
  return hit.caseId==null?null:hit
}
