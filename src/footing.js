// Shared by the two render paths and the authority. No render clock or
// camera state is needed to recover a character's current elevation.
const {sin,cos}=Math
function smooth(x,start,end){
  const t=Math.max(0,Math.min(1,(x-start)/(end-start)))
  return t*t*(3-2*t)
}
// Carry the pose briefly through an interrupted search. Positive reach
// is the deep bend to a pack, negative the shallower turn to a reader.
export function reachWeight(t){
  return smooth(t,0,.292)-smooth(t,.704,1)
}
export function searchBend(a,dt){
  const bend=a.bend||0
  const target=a.search?reachWeight(a.search)*(a.near==='body'?1:-1):0
  // A re-press starts an empty meter immediately. The player still
  // has to straighten up before changing the direction of the reach.
  const rate=bend<0?4.4:6
  return Math.max(bend-rate*dt,Math.min(bend+6*dt,target))
}
// Round off the start and end while limiting the centre slope. At sprint
// speed, the camera must move less than 12 cm vertically per 30 Hz frame.
function support(x){
  const t=1-x, k=.14
  if(t<k)return t>0?t*t/(2*k*(1-k)):0
  return x<k?1-x*x/(2*k*(1-k)):(t-k/2)/(1-k)
}
// Lighter kits roll over one hip on landing. Keep the standing
// surface and dropped model aligned in local play and on both clients.
export function restTurn(actor){
  const turn=actor.role==='raider'?-.79:actor.role==='marksman'?.265:0
  return actor.id%2?-turn:turn
}
// A fallen operator is searchable and never blocks a route. In the final
// pose the boots extend forward, the head rests behind the belt and the
// rifle sits across the chest. Place both soles over that shape before
// solving the knees. Keep the floor contact of a planted trailing foot.
export function strideWeight(a){
  return a.stepDrive??(a.moving?1:0)
}
export function stepHeight(x,z,fallen,t,foot=true,weight=1) {
  let height=0
  for(const b of fallen){
    if(b.hp || b.fellAt==null)continue
    const dx=x-b.x,dz=z-b.z
    if(dx*dx+dz*dz>5.29)continue
    const yaw=b.yaw+restTurn(b)
    const along=dx*sin(yaw)-dz*cos(yaw)
    const lateral=dx*cos(yaw)+dz*sin(yaw)
    const cross=Math.abs(lateral)
    if(!foot){
      const r=Math.hypot((along+.15)/1.69,lateral/(lateral<0?1.52:1.23))
      const walking=.422*support(r)
      // At rest the helmet is narrower than the shoulders. Do not
      // balance a stationary operator on the approach ramp.
      const span=.204+.046*smooth(along,-.74,-.53)
      // When one knee rolls outward only the upper leg remains
      // wide enough to carry both boots. Step down between the shins.
      const split=b.role==='raider' || b.role==='marksman'
      const supportEnd=split?smooth(along,.042,.234):smooth(along,.39,.72)
      const core=(1-smooth(cross,.035,span))*smooth(along,-.88,-.59)*(1-supportEnd)
      // One boot can settle against the lower side of a folded carrier.
      const standing=Math.min(walking,(split?.36:.398)*core)
      height=Math.max(height,(standing+(walking-standing)*weight)*smooth(t-b.fellAt,.34,.74))
      continue
    }
    // The folded knees form a lower step than the equipment strapped
    // over the torso. The two boots may touch different parts at once.
    const body=.577*smooth(along,-1.47,-1.08)*(1-smooth(along,.71,1.22))
    const kit=.198*smooth(along,-.98,-.7)*(1-smooth(along,.06,.35))
    const barrel=b.weapon==='sr'?.868:b.weapon==='ar'?.75:.57
    const rifle=smooth(along,-.86,-.55)*(1-smooth(along,-.13,.25))
    const width=.46+((lateral<0?barrel:.52)-.46)*rifle
    const edge=1-smooth(cross,width,width+.47)
    height=Math.max(height,(body+kit)*edge*smooth(t-b.fellAt,.34,.74))
  }
  return height
}

export function riseAt(a,world){
  if(!world || a.hp===0)return 0
  const rise=group=>group?stepHeight(a.x,a.z,group,world.time,false,strideWeight(a)):0
  return Math.max(rise(world.players),rise(world.bots))
}
