import { MathUtils } from 'three'

const {sin,cos,PI,atan2,hypot}=Math
const {lerp,smoothstep:smooth,clamp}=MathUtils
const wrap=a=>atan2(sin(a),cos(a))

// Keep a planted shoe in WORLD coordinates. A directional change can turn
// the pelvis immediately but cannot move the foot until the heel rises.
export function stride() {
  const feet=[-1,1].map(s=>({s,rise:0,roll:0,travel:0,bend:0}))
  let phase=0, stopped=true, settling=-1, initialized=false
  function step(a,yaw,dt,distance,moving,run,hipTurn,alarm) {
    const c=cos(yaw),s=sin(yaw)
    const spread=.133+.046*alarm
    const dx=sin(a.heading??a.yaw),dz=-cos(a.heading??a.yaw)
    const cycle=lerp(1.19,2.14,run)+(a.sprint?.76:0)
    const contact=Math.min(.5,.56/cycle)
    if(initialized && moving && stopped) {
      // The forward foot can hold more of the initial stride.
      const lead=feet[1].x*dx+feet[1].z*dz>feet[0].x*dx+feet[0].z*dz?1:0
      phase=lead*.5+.38*contact
      settling=-1
    }
    if(moving)phase=(phase+distance/cycle)%1
    for(const [i,f] of feet.entries()) {
      const lateral=f.s*spread
      f.restX=a.x+c*lateral-s*f.s*.084
      f.restZ=a.z+s*lateral+c*f.s*.084
      f.restAngle=-yaw-f.s*(.145+.14*alarm)
      // A slow presentation can skip the entire last step. If this foot
      // could no longer reach its hip at rest, the missed contact already
      // happened. Recover each side independently before settling the other.
      const hx=a.x+f.s*.098*cos(yaw-hipTurn)
      const hz=a.z+f.s*.098*sin(yaw-hipTurn)
      const missed=!moving && (distance>.001 || dt>.08) && hypot(f.x-hx,f.z-hz)>.296
      if(!initialized || distance>1.4 || missed) {
        f.x=f.restX
        f.z=f.restZ
        f.angle=f.restAngle
        f.rise=f.roll=f.travel=f.bend=0
        if(settling===i)settling=-1
      }
      f.error=hypot(f.restX-f.x,f.restZ-f.z)+.15*Math.abs(wrap(f.restAngle-f.angle))
    }
    initialized=true
    if(!moving) {
      // Finish the airborne step and then gather the trailing leg. Otherwise
      // damping the pose toward idle drags both soles along the ground.
      if(settling<0) {
        const i=feet[0].rise>0?0:feet[1].rise>0?1:feet[0].error>feet[1].error?0:1
        const f=feet[i]
        if(f.rise>0 || f.error>.068) {
          settling=i
          f.travel=0
          f.bend=f.rise
        }
      }
      for(const [i,f] of feet.entries()) {
        if(i!==settling && f.rise===0)continue
        const amount=i===settling?dt/(f.bend>.01?.132:.204):dt/.115
        const old=f.travel
        f.travel=clamp(old+amount,0,1)
        const fraction=(smooth(f.travel,0,1)-smooth(old,0,1))/Math.max(1e-8,1-smooth(old,0,1))
        f.x=lerp(f.x,f.restX,fraction)
        f.z=lerp(f.z,f.restZ,fraction)
        f.angle+=wrap(f.restAngle-f.angle)*fraction
        f.rise=f.travel===1?0:Math.max(.022,.092*sin(PI*f.travel)+f.bend*(1-f.travel))
        f.roll*=1-fraction
        if(i===settling && f.travel===1)settling=-1
      }
    } else {
      for(const [i,f] of feet.entries()) {
        const u=(phase+i*.5)%1
        const swing=smooth(u,contact,1)
        const along=.28*(u<contact?1-2*u/contact:2*swing-1)
        const side=f.s*spread
        const x=a.x+side*cos(yaw-hipTurn)+dx*along
        const z=a.z+side*sin(yaw-hipTurn)+dz*along
        const hx=a.x+f.s*.098*cos(yaw-hipTurn)
        const hz=a.z+f.s*.098*sin(yaw-hipTurn)
        const overreach=hypot(f.x-hx,f.z-hz)>.302+.048*run
        f.travel=f.bend=0
        if(u<contact && f.rise===0 && !overreach)continue
        // Take off early on a sharp turn. In swing, blend back towards the
        // stride arc. Keep a positive clearance even on a short first frame.
        const release=f.rise>0?1:Math.max(.21,smooth(swing,0,.3))
        const maxSpeed=2*distance+1.52*dt
        const delta=hypot(x-f.x,z-f.z)
        const take=Math.min(release,maxSpeed/Math.max(.0001,delta))
        f.x=lerp(f.x,x,take)
        f.z=lerp(f.z,z,take)
        f.angle+=wrap(f.restAngle+.65*hipTurn-f.angle)*take
        const reach=hypot(f.x-hx,f.z-hz)
        const limit=.32+.05*run
        if(reach>limit) {
          f.x=hx+(f.x-hx)*limit/reach
          f.z=hz+(f.z-hz)*limit/reach
        }
        const lift=sin(swing*PI)
        f.rise=u<contact && f.rise>0?0:Math.max(.021,lift*(.113+.082*run))
        f.roll=(-.5+.79*swing)*lift
      }
    }
    stopped=!moving
    for(const f of feet) {
      f.localX=c*(f.x-a.x)+s*(f.z-a.z)
      f.localZ=c*(f.z-a.z)-s*(f.x-a.x)
      f.localAngle=wrap(f.angle+yaw)
    }
    return phase
  }
  return {step,feet}
}
