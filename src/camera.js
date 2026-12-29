import * as T from 'three'
import { riseAt } from './footing.js'
import { EYE,eyeAt,traceAim } from './sim.js'
import { caseContact } from './cases.js'
import { COVER } from './routing.js'
import { BOUNDS } from './map.js'
import { weapon, sightline, spread } from './weapons.js'

const margin=.17

// Sweep the camera centre from the eye inside an expanded solid. This
// protects the entire near plane, including a shallow diagonal at a corner.
export function freeFraction(p, dx,dy,dz,state={},height=eyeAt(p,state)) {
  let clear=1
  if(dy<0)clear=Math.min(clear,(margin-height)/dy)
  for(const [origin,delta] of [[p.x,dx],[p.z,dz]]) {
    if(Math.abs(delta)>1e-8)
      clear=Math.min(clear,(Math.sign(delta)*(BOUNDS-margin)-origin)/delta)
  }
  for(const b of COVER) {
    let start=0,end=clear
    if(Math.abs(dx)<1e-8){
      if(p.x<b.x0-margin || p.x>b.x1+margin)continue
    }else{
      const left=(b.x0-margin-p.x)/dx, right=(b.x1+margin-p.x)/dx
      start=Math.max(start,Math.min(left,right))
      end=Math.min(end,Math.max(left,right))
    }
    if(start>end)continue
    if(Math.abs(dz)<1e-8){
      if(p.z<b.z0-margin || p.z>b.z1+margin)continue
    }else{
      const near=(b.z0-margin-p.z)/dz, far=(b.z1+margin-p.z)/dz
      start=Math.max(start,Math.min(near,far))
      end=Math.min(end,Math.max(near,far))
    }
    if(start<=end && height+dy*start<=b.h+margin)clear=start
  }
  const box=caseContact(state,p,height,dx,dy,dz,clear,margin)
  return Math.max(0,box?box.distance:clear)
}

export function combatCamera(camera){
  const eye=new T.Vector3(),offset=new T.Vector3(),axis=new T.Vector3(),point=new T.Vector3()
  const clip=new T.Matrix4(),rise=new T.Vector3(),carry=new T.Vector3()
  const {smoothstep:smooth,damp}=T.MathUtils
  let detail=0,scan=0,boom,wide,presented,blocked=false,close=false,behind=false
  let previousHand,handSpeed=0

  return (state,index,view,ads,dt)=>{
    const p=state.players[index],w=weapon(p.weapon)
    const {yaw,pitch}=sightline({yaw:view.yaw,pitch:view.pitch,kickX:p.kickX,kickY:p.kickY})
    eye.set(p.x,eyeAt(p,state),p.z)
    const sin=Math.sin(yaw),cos=Math.cos(yaw)
    axis.set(sin*Math.cos(pitch),Math.sin(pitch),-cos*Math.cos(pitch))
    const fall=p.status==='dead'?T.MathUtils.smoothstep(view.fall||0,.02,.96):0
    const sink=view.reduced?0:fall
    const hand=view.side===-1?-1:1
    const shoulder=!!view.third && !p.ads && !p.aiming && ads<.22
    // Integrate each displayed interval once. The next simulation tick
    // often overlaps two draws. Retain the authority's clock for a seek
    // or stall, but don't pay for a packet already covered between draws.
    presented??=state.time-dt
    const gap=state.time-presented
    const elapsed=gap>dt+.05?gap:dt
    presented+=elapsed
    boom??=shoulder?1:0
    wide??=view.third?1:0
    let external=false
    const limitArm=(x,y,z)=>freeFraction(p,x,y,z,state,eye.y)
    // Stage the camera on its way into the stock. Finish traversing the
    // shoulder before the eye sees the collimator or the exit pupil.
    const travel=Math.min(.154,w.raise*.91)
    const remaining=p.ads?1-(p.steady??1)*w.raise/travel:1
    const retreat=view.reduced?0:Math.max(0,Math.min(boom-elapsed/(p.aiming?travel:.195),remaining))
    if(shoulder || retreat>0){
      // Move parallel to the shoulder line. Check the swept distance at
      // the present angle, including while passing behind the player's head.
      // Follow a critically damped spring. A first-order ease covered
      // almost half the width in a single 30 Hz frame. Carry velocity
      // through a second tap and solve analytically for long frames.
      if(previousHand==null || view.reduced){
        previousHand=hand
        handSpeed=0
      }else if(previousHand!==hand || handSpeed){
        const rate=24,falloff=Math.exp(-rate*dt)
        const delta=previousHand-hand,drift=(handSpeed+rate*delta)*dt
        previousHand=hand+(delta+drift)*falloff
        handSpeed=(handSpeed-rate*drift)*falloff
        if(Math.abs(previousHand-hand)<.002 && Math.abs(handSpeed)<.04){
          previousHand=hand
          handSpeed=0
        }
      }
      const reaching=!view.reduced && p.search && (p.near==='body'||p.near==='rival')?smooth(p.search,0,.38)-smooth(p.search,.66,1):0
      detail=damp(detail,reaching,22,elapsed)
      if(detail<.0001)detail=0
      const aside=previousHand*Math.min(.78+.52*detail,camera.aspect*.77)
      // Carry the boom on the player's shoulders. The weapon kicks the
      // line of sight, not the whole orbit around the player's head.
      const bodySin=Math.sin(view.yaw),bodyCos=Math.cos(view.yaw)
      const bodyPitch=view.pitch
      const reachCos=Math.cos(bodyPitch)
      carry.set(bodySin*reachCos,Math.sin(bodyPitch),-bodyCos*reachCos)
      // The impact on the ground is much closer than the convergence
      // plane. Rise clear of the helmet and rifle while looking down.
      const height=.39+.39*detail+.062*smooth(-previousHand,0,1)+.336*smooth(-bodyPitch,.14,.88)
      const tilt=Math.min(0,bodyPitch)
      rise.set(-bodySin*Math.sin(tilt),Math.cos(tilt),bodyCos*Math.sin(tilt))
      offset.copy(carry).multiplyScalar(-2.15)
      offset.x+=bodyCos*aside
      offset.z+=bodySin*aside
      offset.addScaledVector(rise,height)
      const room=limitArm(offset.x,offset.y,offset.z)*offset.length()
      const steep=Math.abs(pitch)
      blocked=room<(blocked?.74:.61) || steep>(blocked?1.02:1.06)
      // At the other end, shorten the boom before the muzzle reaches
      // a crate. Use the same barrel line for full and partial tests.
      const length=w.butt+w.muzzle+.34
      const far=length+1.43
      const dx=axis.x+.13*cos/length,dz=axis.z+.13*sin/length
      // A search rotates the rifle upright. Following the unraised
      // bore here let the swinging clasps pull the eye into and back
      // out of first person for a few frames. Only lift the forward
      // sweep. The sight, shot and camera collision stay on their rays.
      const reachingCase=p.search && p.near==='cache'?
        smooth(p.search,0,.578)-smooth(p.search,.788,1):0
      scan=damp(scan,reachingCase,18,dt)
      if(scan<.001)scan=0
      // The eye descends toward a pack, while the rifle rolls out of
      // the way. Its return needs clearance at the shoulder, not a
      // sight line through the ground under the player's own boots.
      const shoulderY=p.bend?EYE+riseAt(p,state):eye.y
      let space=freeFraction(p,dx*far,axis.y*far,dz*far,state,shoulderY)*far
      if(scan){
        // Blend the clearance distances. Rotating the probe itself can
        // jump from one side of a thin clasp to clear air in one tick.
        const lifted=freeFraction(p,dx*far,Math.max(axis.y,.12)*far,dz*far,state,shoulderY)*far
        space=T.MathUtils.lerp(space,lifted,scan)
      }
      close=space<length+(close?.19:0)
      const vertical=Math.max(smooth(-pitch,.67,.992),smooth(pitch,.89,1.1))
      const blend=Math.min(smooth(space,length-.41,far),smooth(room,.47,2.23),1-vertical)
      // The camera follows the outside of the shoulder before arriving
      // on axis. At no point may the easing carry it through cover.
      const recovery=Math.min(blend,damp(boom,blend,15,elapsed),boom+5.2*elapsed)
      const reach=shoulder?(view.reduced?blend:recovery):Math.min(blend,retreat)
      boom=reach>.999?1:reach
      // Retain the hip angle through aiming and the bolt cycle. Widening
      // the angle as we move closer would briefly reverse a long zoom.
      if(shoulder)wide=Math.min(blend,Math.max(wide,boom))
      const arc=1-(1-boom)**2.16
      offset.copy(carry).multiplyScalar(-(2.15-0.47*detail)*boom*(.35+.65*boom))
      offset.x+=bodyCos*(aside*arc)
      offset.z+=bodySin*(aside*arc)
      // Follow a shallow arc over the crown as the eye catches the
      // receiver. Never move the final shoulder or first-person sights.
      const crown=1-smooth(boom,.408,.783)
      offset.addScaledVector(rise,(height+(.092+.323*crown)*Math.sin(boom*Math.PI))*(1-(1-boom)**6.3))
      offset.multiplyScalar(limitArm(offset.x,offset.y,offset.z))
      external=!blocked && !close && boom>(behind?.47:.51) && offset.length()>.53
      behind=external
    }else{
      blocked=close=behind=false
      previousHand=hand
      handSpeed=0
      offset.set(0,0,0)
      boom=detail=scan=0
    }
    const displaced=offset.lengthSq()>1e-8
    camera.position.copy(eye)
    if(displaced){
      camera.position.add(offset)
      // Converge gradually toward the deck, without following foreground
      // hits. A hard change of target depth must never wrench the view.
      const depth=13*Math.min(0,axis.y)/(EYE+.48-.89*detail)
      point.copy(eye).addScaledVector(axis,13/Math.sqrt(1+depth*depth))
      point.y-=sink*3.14
      camera.lookAt(point)
    }else{
      // Lower the eye on the player's own side of an open or closed case.
      if(sink)camera.position.y-=.98*sink*freeFraction(p,0,-.98,0,state)
      camera.rotation.set(pitch-.21*sink,-yaw,.105*sink,'YXZ')
    }
    const long=w.id==='sr'
    const scoped=long && p.ads && p.steady>=1 && !external && ads>=.86 && !p.swap && !p.reload && !p.heal && !p.search
    // Leave almost no change of magnification when the crosshair comes in.
    // aimAmount caps the unsettled long sight at .855, even at high Hz.
    const transition=long?T.MathUtils.smoothstep(ads,.236,.855):ads
    if(!view.third)wide=boom
    camera.fov=T.MathUtils.lerp(70-8*wide,w.fov,transition)
    camera.updateProjectionMatrix()
    camera.updateMatrixWorld()

    let x=0,y=0,nearCover=false,distance=0,identified
    // The small identification plate is earned by a settled sight and a
    // clear line to a living guard. It never tracks a last known position.
    const read=p.ads && p.steady>=1 && ads>.94 && !external
    if(displaced || scoped || read || close){
      const hit=traceAim(state,p,yaw,pitch)
      if(read && hit.target>=2)identified=hit.target
      point.set(hit.x,hit.y,hit.z)
      distance=eye.distanceTo(point)
      nearCover=distance<2.7 && !!(hit.nx||hit.nz)
      if(displaced){
        point.project(camera)
        x=point.x
        y=point.y
      }
    }
    const link=displaced && !external?smooth(boom,0,.51):0
    const passing=link>0 && boom>.235 && Math.abs(previousHand)>.73 &&
      pitch<.60 && offset.lengthSq()>.26
    // NDC offsets and radius survive high-DPI rendering and canvas resizing.
    return {clip:clip.multiplyMatrices(camera.projectionMatrix,camera.matrixWorldInverse).toArray(),
      external,passing,link,scoped,throughGlass:long?smooth(ads,.13,.58):0,
      // Move the stock and eye with the same spring. A second tap
      // reverses both gestures with their remaining momentum.
      offhand:smooth(-previousHand,-.35,.97),
      fall,x,y,nearCover,distance,identified,side:hand,fov:camera.fov,
      cone:Math.tan(spread(p))/Math.tan(camera.fov*Math.PI/360)}
  }
}
