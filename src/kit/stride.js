import { MathUtils } from 'three'
import { foothold } from './support.js'

const {sin,cos,PI,atan2,hypot}=Math
const {lerp,smoothstep:smooth,clamp}=MathUtils
const wrap=a=>atan2(sin(a),cos(a))

function planLanding(f,c,s,fallen){
  const p={x:f.restX,z:f.restZ,angle:f.restAngle}
  const upper=foothold(p,fallen)
  if(!upper || foothold(p,fallen,true)>.005)return
  // A grazing corner outside the sole should not turn a step onto the
  // deck into a climb. Bias the last swing a few cm around that corner.
  for(const dx of [.021,.042,.063]){
    p.x=f.restX+c*dx*f.s
    p.z=f.restZ+s*dx*f.s
    if(foothold(p,fallen)===0){
      f.restX=p.x
      f.restZ=p.z
      break
    }
  }
}

// Track planted soles in world coordinates, then constrain any turn
// which would bring a knee or toe through the opposite leg.
export function stride() {
  const feet=[-1,1].map(s=>({s,rise:0,roll:0,travel:0,bend:0}))
  let start=0,sideStep=0,previousX=0,previousZ=0
  let phase=0, stopped=true, settling=-1, initialized=false
  function step(a,yaw,dt,distance,moving,run,hipTurn,alarm,fallen,easy=0,lateralRun=0) {
    const c=cos(yaw),s=sin(yaw)
    const spread=.133+.046*alarm+.046*Math.abs(sin(hipTurn))
    const turn=yaw-hipTurn, ax=cos(turn),az=sin(turn)
    const dx=sin(a.heading??a.yaw),dz=-cos(a.heading??a.yaw)
    // A strafe begins on the leading side. Shorten the travel of the
    // trailing boot so the legs stay on opposite sides of the pelvis.
    const shift=smooth(Math.abs(dx*c+dz*s),.32,.92)*(a.sprint?.26:1)
    const broadside=smooth(shift,.56,.98)
    if(moving)sideStep=stopped?broadside:lerp(sideStep,broadside,Math.min(distance/.43,1))
    // A direct reversal of travel brakes the foot before it swings back.
    const reversing=dx*previousX+dz*previousZ<-.32
    previousX=dx
    previousZ=dz
    start=moving?Math.min(.126,stopped?dt:start+dt):0
    const drive=1-sideStep*(1-smooth(start,0,.126))
    // Lengthen the lateral swing at a run instead of playing the same
    // shuffle twice as fast. Stance distance stays within hip reach.
    // A fast sidestep needs shorter contacts and earlier toe clearance.
    // Otherwise both soles skim sideways as each leg reaches its limit.
    const bound=smooth(lateralRun,0.393,.96)
    const strideLength=.674+.56*run+.52*smooth(run,.04,.74)-0.26*bound
    const cycle=lerp((lerp(1.19,2.14,run)+(a.sprint?.76:0))*(1-.24*shift),strideLength,sideStep)
    const support=lerp(.267+.086*run,0.266,bound)
    const contact=Math.min(.5,lerp(.56,support,sideStep)/cycle)
    if(initialized && moving && stopped) {
      // Start the outside foot in swing on a full side step. Ease the
      // first 126 ms so a planted sole does not snap to mid-stride.
      const lead=feet[1].x*dx+feet[1].z*dz>feet[0].x*dx+feet[0].z*dz?1:0
      phase=lead*.5+lerp(contact*(shift>.42?1:.38),.63,sideStep)
      settling=-1
    }
    if(moving)phase=(phase+distance/cycle)%1
    for(const [i,f] of feet.entries()) {
      f.planted=f.rise===0
      f.lastLift=f.rise
      f.lastRoll=f.roll
      f.lastX=f.x
      f.lastZ=f.z
      const lateral=f.s*spread
      const lead=f.s*(.084+easy*(a.role==='raider'?.037:.072))
      const wide=lateral+.024*easy*f.s
      f.restX=a.x+c*wide-s*lead
      f.restZ=a.z+s*wide+c*lead
      f.restAngle=-yaw-f.s*(.145+.14*alarm)
      if(!moving && fallen?.length)planLanding(f,c,s,fallen)
      // A slow presentation can skip the entire last step. If this foot
      // could no longer reach its hip at rest, the missed contact already
      // happened. Recover each side independently before settling the other.
      const hx=a.x+f.s*.098*ax
      const hz=a.z+f.s*.098*az
      const missed=!moving && ((distance>.001 || dt>.08) && hypot(f.x-hx,f.z-hz)>.296 ||
        dt>=.24 && distance>.10)
      const u=(phase+i*.5)%1
      const reset=!initialized || distance>1.4 || missed
      if(reset || stopped || !moving || u<contact)f.braced=false
      if(reset || stopped || !moving || u>=contact || sideStep<.1)f.adjust=false
      if(reset) {
        // The previous footprint belongs to the old camera or position.
        // Applying its slip limit now would pin a boot metres behind us.
        f.planted=false
        f.lastLift=f.lastRoll=0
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
        const i=feet[0].rise || feet[1].rise ? (feet[0].rise>feet[1].rise?0:1) : feet[0].error>feet[1].error?0:1
        const f=feet[i]
        if(f.rise>0 || f.error>.068) {
          settling=i
          f.travel=0
          f.bend=f.rise
          f.duration=f.bend>.01 || f.error>.19 || f.above>.025?.132:.181
        }
      }
      for(const [i,f] of feet.entries()) {
        if(i!==settling){
          // Regain a support foot before gathering the trailing leg.
          // A pivot correction is not a request for a second swing.
          f.rise=Math.max(0,f.rise-dt*4.23)
          if(!f.rise)f.roll=0
          continue
        }
        const amount=dt/f.duration
        const old=f.travel
        f.travel=clamp(old+amount,0,1)
        const fraction=(smooth(f.travel,0,1)-smooth(old,0,1))/Math.max(1e-8,1-smooth(old,0,1))
        f.x=lerp(f.x,f.restX,fraction)
        f.z=lerp(f.z,f.restZ,fraction)
        f.angle+=wrap(f.restAngle-f.angle)*fraction
        const lift=f.bend>.01?f.bend*(1-f.travel):.073*sin(PI*f.travel)
        f.rise=f.travel===1?0:Math.max(.022,lift)
        f.roll*=1-fraction
        if(i===settling && f.travel===1)settling=-1
      }
    } else {
      for(const [i,f] of feet.entries()) {
        const u=(phase+i*.5)%1
        // When a reach correction lifts the trailing boot just before
        // toe-off, plant the descending boot early and hold it through
        // contact. Read the previous frame so left and right agree.
        if(feet[1-i].adjust && u>.84 && f.lastLift<.039 && !f.adjust)f.braced=true
        if(f.braced){
          f.rise=f.roll=0
          continue
        }
        const span=clamp((u-contact)/(1-contact),0,1)
        const swing=lerp(smooth(u,contact,1),span,0.42*bound)
        const travel=(.28-.104*shift)*(u<contact?1-2*u/contact:2*swing-1)
        // Subtract the distance already covered by the pelvis. The
        // lateral arc then meets the floor at zero world velocity.
        const along=lerp(travel,cycle*(.5*contact+swing-u),sideStep)
        const side=f.s*lerp(spread,.236+.025*run+0.024*bound,sideStep)
        let x=a.x+side*ax+dx*along
        let z=a.z+side*az+dz*along
        const reverse=Math.min(0,(x-f.x)*dx+(z-f.z)*dz)*sideStep
        x-=dx*reverse
        z-=dz*reverse
        const hx=a.x+f.s*.098*ax
        const hz=a.z+f.s*.098*az
        const overreach=hypot(f.x-hx,f.z-hz)>.302+.048*run+0.037*bound
        f.travel=f.bend=0
        if(u<contact && f.rise===0 && !overreach)continue
        // Take off early on a sharp turn. In swing, blend back towards the
        // stride arc. Keep a positive clearance even on a short first frame.
        const release=f.rise>0?1:Math.max(.21,smooth(swing,0,.3-0.21*bound))
        const maxSpeed=reversing && sideStep>.4 && run>.1 && !stopped ? .55*distance+dt : 2*distance+1.52*dt
        const delta=hypot(x-f.x,z-f.z)
        const rate=f.adjust ? .54*distance+.56*dt : maxSpeed
        const take=Math.min(release*drive,rate/Math.max(.0001,delta))
        f.x=lerp(f.x,x,take)
        f.z=lerp(f.z,z,take)
        f.angle+=wrap(f.restAngle+hipTurn-f.angle)*take
        const reach=hypot(f.x-hx,f.z-hz)
        const limit=.32+.05*run+0.037*bound
        if(reach>limit) {
          f.x=hx+(f.x-hx)*limit/reach
          f.z=hz+(f.z-hz)*limit/reach
        }
        const lift=sin(lerp(swing,span,0.4*bound)*PI)*drive
        const height=u<contact && f.rise>0 ? (f.adjust ? .021 : 0)
          : Math.max(.014,(.021+0.027*bound)*drive,lift*lerp((.113+.082*run)*(.999-.35*shift-.247*lateralRun),0.135,bound))
        f.rise=clamp(height,f.lastLift-dt*3.42,f.lastLift+dt*2.91)
        if(!height && f.rise<.014)f.rise=0
        f.roll=clamp((-.5+.79*swing)*lift*(1-.27*lateralRun+0.22*bound),f.lastRoll-dt*4.79,f.lastRoll+dt*4.79)
      }
    }
    stopped=!moving
    for(const f of feet) {
      // Work in the turned pelvis frame. In a sideways shuffle a
      // trailing ankle may approach the other boot but cannot cross it.
      const out=clamp(wrap(f.angle+turn)*f.s,-.53,.09)
      f.angle=out*f.s-turn
      const edge=.106+Math.max(-out*.047,out*.128)
      const x=f.x-a.x,z=f.z-a.z
      const width=Math.max(edge,f.s*(ax*x+az*z))
      const reach=.282+.059*run-.048*lateralRun+0.037*bound
      const zLocal=-az*x+ax*z
      // A radial projection avoids the square-root cusp that would
      // otherwise snap the toe fore/aft at maximum lateral extension.
      const k=Math.min(1,reach/hypot(width-.098,zLocal))
      const side=Math.max(edge,.098+(width-.098)*k)
      const range=Math.sqrt(reach**2-(edge-.098)**2)
      const forward=clamp(zLocal*k,-range,range)
      // While the pelvis untwists after a strafe, ease the airborne
      // boot back into reach. Keep the hard limits on uneven ground.
      const correct=!moving && f.rise && a.hp>0 && !fallen?.length
        ? 1-sideStep*(1-smooth(f.travel,0,.45)) : 1
      f.x=lerp(f.x,a.x+ax*side*f.s-az*forward,correct)
      f.z=lerp(f.z,a.z+az*side*f.s+ax*forward,correct)
      if(!f.rise && f.planted && dt<.13){
        const delta=hypot(f.lastX-f.x,f.lastZ-f.z)
        if(delta>.006 && moving){
          f.rise=.022
          f.adjust=sideStep>.1
        }
        else if(delta>.006 && !moving && a.hp>0 && distance<.12){
          // Grounded foot pivots on the ball instead of lifting to
          // correct a small error while the other foot is in transit.
          const t=Math.min(.007,dt*.21)/delta
          f.x=lerp(f.lastX,f.x,t)
          f.z=lerp(f.lastZ,f.z,t)
        }
      }
      f.localX=c*(f.x-a.x)+s*(f.z-a.z)
      f.localZ=c*(f.z-a.z)-s*(f.x-a.x)
      f.localAngle=wrap(f.angle+yaw)
    }
    return phase
  }
  return {step,feet,reset(){initialized=false;stopped=true;settling=-1;for(const f of feet)f.above=0}}
}
