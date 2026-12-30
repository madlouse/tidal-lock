import { signalKit } from './signal.js'
import { reader } from './reader.js'
import { weapon as spec, drawAmount, reloadProgress, boltStroke, boltReach } from '../weapons.js'
import { dressing } from './dressing.js'
import { stride } from './stride.js'
import * as T from 'three'
import { restSurface, forgetSurface, foothold, legGap } from './support.js'
import { stepHeight, strideWeight, restTurn, reachWeight } from '../footing.js'

const { sin, cos, PI } = Math
const { lerp, damp, smoothstep: smooth, clamp } = T.MathUtils
const vec = (x,y,z) => new T.Vector3(x,y,z)
const axis = vec(), bend = vec(), joint = vec(), xBasis=vec(), yBasis=vec(), zBasis=vec()
const basis = new T.Matrix4(), soleNormal=vec(), inverseFoot=new T.Quaternion()

// Support function of the loaded boot. During a fall the heel replaces the
// tread as the contact point. Different LODs need slightly different heights.
function soleHeight(root,shoe) {
  inverseFoot.multiplyQuaternions(root.quaternion,shoe.quaternion).invert()
  soleNormal.set(0,-1,0).applyQuaternion(inverseFoot)
  const {x,y,z}=soleNormal, p=shoe.geometry.attributes.position?.array
  if(!p)return .094
  let down=0
  for(let i=0;i<p.length;i+=3)down=Math.max(down,p[i]*x+p[i+1]*y+p[i+2]*z)
  return down+.001
}
const TAU = PI*2
const trail=f=>Math.hypot(f.localX-.098*f.s,f.localZ)

// Rest axes follow the model's local -Y. Keep lateral seams pointing out even
// when an elbow or knee bends through 90 degrees.
export function orient(mesh, from, to, length, turn=0) {
  yBasis.subVectors(from,to)
  mesh.scale.y=yBasis.length()/length
  yBasis.normalize()
  xBasis.set(cos(turn),0,-sin(turn))
  const lateral=yBasis.dot(xBasis)
  if(Math.abs(lateral)>.965)xBasis.set(-sin(turn),0,-cos(turn)).multiplyScalar(Math.sign(lateral))
  zBasis.crossVectors(xBasis,yBasis).normalize()
  xBasis.crossVectors(yBasis,zBasis)
  mesh.quaternion.setFromRotationMatrix(basis.makeBasis(xBasis,yBasis,zBasis))
  mesh.position.copy(from)
}

// Analytic two-link solve. The wrist or ankle is authoritative. The soft cuff
// and overlapping sleeve absorb the small remaining stretch at full reach.
function solve(upper, lower, start, end, pole, a, b, turn=0) {
  axis.subVectors(end,start)
  const length=Math.max(.0001,axis.length())
  axis.multiplyScalar(1/length)
  const d=Math.min(a+b-.001,length)
  const reach=(a*a-b*b+d*d)/(2*d)
  const h=Math.sqrt(Math.max(0,a*a-reach*reach))
  bend.copy(pole).addScaledVector(axis,-axis.dot(pole)).normalize()
  joint.copy(start).addScaledVector(axis,reach*length/d).addScaledVector(bend,h)
  orient(upper,start,joint,a,turn)
  orient(lower,joint,end,b,turn)
}

// Rotate around the hip-to-ankle axis when a knee meets a high part of
// the pack or muzzle. Preserve segment lengths and both endpoints.
const radial=vec(),pivot=vec(),candidate=vec()
function clearKnee(upper,lower,start,end,root,fallen,side=0,turn=0){
  const clearance=()=>Math.min(legGap(upper,root,fallen),legGap(lower,root,fallen))
  const cross=p=>(p.x-start.x)*cos(turn)-(p.z-start.z)*sin(turn)
  let best=side && cross(joint)*side<.003?-.034:clearance()
  if(best>.018)return best
  radial.subVectors(joint,start)
  radial.addScaledVector(axis,-axis.dot(radial))
  pivot.subVectors(joint,radial)
  if(radial.length()>.03){
    for(let n=1;n<=6 && best<.018;n++){
      for(const sign of [-1,1]){
        candidate.copy(radial).applyAxisAngle(axis,n*.16*sign).add(pivot)
        if(side && cross(candidate)*side<.003)continue
        orient(upper,start,candidate,.42,turn)
        orient(lower,candidate,end,.427,turn)
        const gap=clearance()
        if(gap>best){best=gap;joint.copy(candidate)}
        if(best>=.018)break
      }
    }
    orient(upper,start,joint,.42,turn)
    orient(lower,joint,end,.427,turn)
  }
  return best
}

// A walking step or a braking pose may leave the boot over the edge of a
// pack. Prefer the nearest reachable surface to folding the knee higher.
const placements=[]
for(let x=-16;x<=16;x++)for(let z=-16;z<=16;z++){
  if(x*x+z*z<=260 && (x||z))placements.push([x*.02,z*.02])
}
placements.sort(([x,z],[a,b])=>x*x+z*z-a*a-b*b)
const searchFoot={},nominal=vec()
function plantBoot(foot,shoe,thigh,shin,start,end,pole,root,fallen,lift,yaw,lowering,moving,drive,legTurn){
  nominal.copy(end)
  const c=cos(yaw),s=sin(yaw)
  const poleX=pole.x
  for(const turn of [0,-.37,.21,-.61])for(const [dx,dz] of placements){
    // On a passing step preserve the tread direction and only slide
    // to the adjacent patch of cloth. A full replant belongs at rest.
    if(moving && (turn || dx*dx+dz*dz>.08**2))break
    if((nominal.x+dx)*foot.s<.096)continue
    searchFoot.angle=foot.angle+turn*foot.s
    searchFoot.x=foot.x+c*dx-s*dz
    searchFoot.z=foot.z+s*dx+c*dz
    const floor=foothold(searchFoot,fallen)
    if(floor==null || floor>lift+.702)continue
    // Do not pop a descending leg back onto the top of the pack just
    // because the deck will be in reach one frame later.
    if(drive>0 && floor>foot.floor+.136)continue
    if(moving && floor<foot.floor-.122)continue
    if(floor>.018 && floor-foothold(searchFoot,fallen,true)>(moving?.016:.012))continue
    end.set(nominal.x+dx,.094+floor-lift,nominal.z+dz)
    // First test reach at the destination, then constrain the descent.
    // Testing a partially lowered boot admits an unreachable spot for
    // a single frame and makes the leg alternate between two ledges.
    if(end.distanceToSquared(start)>.864**2)continue
    end.y=Math.max(end.y,.094+lowering-lift)
    pole.x=poleX+foot.s*.89*(smooth(floor-lift,.21,.48)-smooth(foot.floor-lift,.21,.48))
    solve(thigh,shin,start,end,pole,.42,.427,legTurn)
    // A high foothold below the forearm can fold the knee back into
    // the ready position. Try a lower support before accepting that pose.
    if(clearKnee(thigh,shin,start,end,root,fallen,foot.s,legTurn)>.009 && joint.y<start.y+.109){
      shoe.rotation.y+=turn*foot.s
      return true
    }
  }
  pole.x=poleX
  end.copy(nominal)
  solve(thigh,shin,start,end,pole,.42,.427,legTurn)
  return false
}

export function component(parts,material,parent,name) {
  const mesh=new T.Mesh(parts[name],material)
  mesh.name=name
  mesh.receiveShadow=!material.userData.view
  parent.add(mesh)
  return mesh
}

// Settle each receiver at two separated points on the vest. The stock,
// handguard, magazine and scope have different contact planes in each kit.
const gunRest={
  ar:{pitch:-.491,yaw:1.3455,roll:-.307,x:.2021,y:.2594,depth:.254},
  smg:{pitch:.1881,yaw:1.2543,roll:-.7374,x:.2594,y:.2983,depth:.2992},
  sr:{pitch:.2396,yaw:1.3435,roll:-.5351,x:.372,y:.2625,depth:.2717},
}

// Each pack compresses to a different thickness. Wrist targets and
// elbow poles are relative to the settled hip, in the operator frame.
const handAngle=(x,y,z)=>new T.Quaternion().setFromEuler(new T.Euler(x,y,z,'YXZ'))
const leftRest={
  patrol:{wrist:vec(-.556,.199,.122),pole:vec(-.075,.107,1.5),hand:handAngle(-.782,2.092,.219)},
  raider:{wrist:vec(-.474,.106,.092),pole:vec(-.258,-.242,1.5),hand:handAngle(-1.149,2.112,.497)},
  marksman:{wrist:vec(-.597,.231,.097),pole:vec(.047,-.26,1.5),hand:handAngle(-.748,2.036,.368)},
}

const rightRest={
  patrol:{wrist:vec(.396,.022,.119),pole:vec(.237,.249,1.5),hand:handAngle(-1.712,-.122,.012)},
  raider:{wrist:vec(.618,.181,.105),pole:vec(.202,-.46,1.5),hand:handAngle(-.795,-1.568,-1.588)},
  marksman:{wrist:vec(.666,.254,.099),pole:vec(.052,.275,1.5),hand:handAngle(-.641,-1.665,-1.312)},
}

const triggerJoint=vec(.043,-.133,.034),thumbJoint=vec(.029,-.149,.076)
// Seat the heel of the support glove under each floorplate. The small
// rotations match the different well widths, lips and curves, so the
// fingers stay on the far side and the thumb can press against the near wall.
const baseGrip={
  ar:{offset:vec(.00871,-.1995,.12594),angle:vec(.06309,-.01417,-.15082)},
  smg:{offset:vec(.02832,-.16683,.1331),angle:vec(-.20576,.02469,-.30663)},
  sr:{offset:vec(-.03613,-.03486,.07766),angle:vec(-.45376,-.08397,.21714)}
}
const restL=vec(-.064,-.129,-.166), restR=vec(.047,-.162,.099)
export function handWeapon(parts,material,parent) {
  const root=new T.Group()
  root.name='AR30'
  parent.add(root)
  const pieces=['Carbine','Slide','Magazine','Trigger','Cradle'].map(name=>component(parts,material,root,name))
  const [receiver,slide,mag,right,left]=pieces
  const index=component(parts,material,right,'TriggerIndex')
  const thumb=component(parts,material,right,'TriggerThumb')
  pieces.push(index,thumb)
  let selected='ar'
  function equip(id,models=parts) {
    const w=spec(id)
    if(w.id===selected && parts===models)return
    parts=models
    selected=w.id
    root.name=w.name.replace('-','')
    const active=w.id!=='ar' && !!parts[w.model]
    receiver.geometry=active?parts[w.model]:parts.Carbine
    slide.geometry=active?parts[w.model+'Action']:parts.Slide
    mag.geometry=active?parts[w.model+'Mag']:parts.Magazine
    muzzle.position.z=-w.muzzle
  }
  const muzzle=new T.Object3D()
  muzzle.name='Muzzle'
  muzzle.position.set(0,-.076,-.552)
  root.add(muzzle)
  const wrists=[vec(),vec()]
  function update(reload,kick,carry,actor,grip=1) {
    // Return a partly extracted magazine to the well while the glove
    // still travels with it. Only then let the fingers clear the rim.
    const grab=(smooth(reload,.025,.215)-smooth(reload,.755,.956))*smooth(grip,0,.68)
    const pull=(smooth(reload,.245,.43)-smooth(reload,.505,.715))*smooth(grip,.626,1)
    const arc=sin(grab*PI)
    mag.position.set(-pull*.04,-pull*.186,-pull*.052)
    if(carry)mag.position.add(carry)
    const long=selected==='sr',short=selected==='smg'
    // Preserve shoulder-to-wrist reach across different padded stocks.
    // The forward hand slides back on the rail, then meets the magazine
    // at the same model-local point as it leaves the receiver.
    const rail=(spec(selected).butt-.259)*(1-grab)
    const {offset,angle}=baseGrip[selected]
    left.rotation.set(angle.x*grab,angle.y*grab,angle.z*grab)
    // Lift the fingers clear of the fore-end, then scoop up from
    // below. A straight slide cuts through the body of a long magazine.
    left.position.set(-.025*arc*arc,-.105*arc,rail-.028*arc)
      .addScaledVector(offset,grab).add(mag.position)
    const stroke=long && actor?boltStroke(actor)*grip:0
    const reach=long && actor?boltReach(actor)*grip:0
    slide.position.z=long?stroke*.085:kick*(short?.035:.048)
    slide.position.y=stroke*.007
    right.quaternion.identity()
    right.position.set(.069*reach+.063*sin(PI*reach),.03*reach+stroke*.007,.096*reach+.085*stroke)
    // Open the index and thumb on the way out, then close around
    // the moving handle. A cancelled cycle unrolls the same motion.
    const open=sin(PI*reach),curl=smooth(reach,.52,.995)
    index.rotation.set(-.07*curl+.18*open,.102*curl-.42*open,.104*curl,'YXZ')
    const lift=Math.min(.272,(1-reach)*4.25)*smooth(reach,.58,.903)
    thumb.rotation.set(.123*curl+.41*open+lift,.048*curl-.61*open,-.14*curl,'YXZ')
    setFingerJoints()
    root.updateMatrix()
    wrists[0].copy(restL).applyQuaternion(left.quaternion).add(left.position).applyMatrix4(root.matrix)
    wrists[1].copy(restR).add(right.position).applyMatrix4(root.matrix)
  }
  function setFingerJoints(){
    index.position.copy(triggerJoint).applyQuaternion(index.quaternion).negate().add(triggerJoint)
    thumb.position.copy(thumbJoint).applyQuaternion(thumb.quaternion).negate().add(thumbJoint)
  }
  function pinch(amount,pull){
    index.rotation.set(-(.121+.04*pull)*amount,(.246-.02*pull)*amount,(.125+.026*pull)*amount,'YXZ')
    thumb.rotation.set((.069-.04*pull)*amount,-(.011+.024*pull)*amount,-(.054-.02*pull)*amount,'YXZ')
    setFingerJoints()
  }
  const midway=handAngle(-1.64,.22,-.78)
  const turnOver=new T.Quaternion()
  const turning=new T.Quaternion(),hand=new T.Quaternion(),path=vec()
  function releaseGrip(hip,progress,rest,side=0){
    // Clear the fore-end before bringing the hand down. Work in operator
    // coordinates, then return the released glove to its weapon node.
    const glove=side?right:left
    turning.copy(root.quaternion).invert()
    hand.copy(root.quaternion).multiply(glove.quaternion)
    if(side && !rest.peel){
      // A direct turn can switch arcs as the moving grip passes 180°.
      // Use the same palm-down intermediate rotation across that seam.
      hand.slerp(midway,progress)
      turnOver.copy(midway).slerp(rest.hand,progress)
      hand.slerp(turnOver,progress)
    }else hand.slerp(rest.hand,progress)
    glove.quaternion.copy(turning).multiply(hand)
    const arc=sin(PI*progress)
    const wrist=wrists[side].lerp(path.copy(rest.wrist).add(hip),progress)
    if(rest.peel){
      // After slinging the rifle, clear its bolt with the thumb on
      // the way up. Return around the same handle in reverse order.
      wrist.x+=lerp(.22*arc,.14*arc+.097*sin(2*PI*progress),rest.sling)
      wrist.y+=lerp(-.067*arc,.219*arc*arc,rest.sling)
      wrist.z+=lerp(-.089,.044,rest.sling)*arc
    }else if(side){
      wrist.x+=(rest===rightRest.patrol?.193:.135)*arc
      wrist.y+=(rest===rightRest.patrol?.028:-.039)*arc
      wrist.z-=.122*arc
    }else{
      wrist.x-=(rest===leftRest.raider?.108:.076)*arc
      if(rest.collect){
        wrist.y+=.012*arc
        wrist.z+=.035*arc
      }else{
        wrist.y-=.095*arc*(1-progress)
        wrist.z-=.092*arc
      }
    }
    glove.position.subVectors(wrist,root.position).applyQuaternion(turning)
      .sub(path.copy(side?restR:restL).applyQuaternion(glove.quaternion))
  }
  return {root,pieces,muzzle,wrists,grip:left,equip,update,releaseGrip,pinch}
}

export function operator(parts,material,human) {
  const root=new T.Group()
  root.name=human?'Operator':'Guard'
  const add=name=>component(parts,material,root,name)
  const belt=add('Belt'), body=add('Body'), pack=add('Pack')
  const head=add('Head'), kit=add(human?'Optics':'Watch')
  const weapon=handWeapon(parts,material,root)
  const gun=weapon.root
  const limbs=['L','R'].map((suffix,i)=>({
    s:i*2-1, upper:add('Upper'+suffix), fore:add('Fore'+suffix),
    thigh:add('Thigh'+suffix), shin:add('Shin'+suffix), shoe:add('Shoe'+suffix),
  }))
  const pieces=[...root.children.filter(o=>o.isMesh), ...weapon.pieces]
  for(const mesh of pieces)mesh.castShadow=true
  const start=vec(), end=vec(), pole=vec(), shoulder=vec()
  const ready=vec(), hip=vec(), stock=vec(), tucked=vec()
  const gait=stride()
  let bandage,scanner
  const orientKey=new T.Euler()
  const collect={collect:true,wrist:vec(),hand:handAngle(-1.07,.09,.22),pole:vec(-1.42,-.76,-.44)}
  let atCase=false
  let reaching=0, drag=0, recover=0, searchClock=0, cyclePose=0
  let lastSpeed=0, stepDrive=0, delay=0
  let walk=0, run=0, brace=0, aim=0, alarm=0, kick=0, hit=0, fall=0
  let direction=1,still=0,dx=0,prevX,prevZ,yaw,scan,follow=0
  let fired=false,struck=false
  let lastHead=false,hitX=0,hitZ=0
  let carried=0,lowered=0
  const lastBolt={weapon:'sr',cycle:0,reload:0}

  let costume='',issued='ar',radio
  function dress(role) {
    costume=role
    const signaller=role==='signal'
    if(signaller){
      signalKit(parts)
      if(!radio){
        radio=component(parts,material,pack,'SignalRadio')
        radio.castShadow=true
      }
      radio.geometry=parts.SignalRadio
    }
    if(radio)radio.visible=signaller
    const id=signaller?'Signal':role==='raider'?'Raider':role==='marksman'?'Marksman':''
    head.geometry=parts[id+'Head']||parts.Head
    kit.geometry=human?parts.Optics:parts[id+'Crest']||parts.Watch
    pack.geometry=parts[id+'Pack']||parts.Pack
    for(const {upper} of limbs)upper.geometry=parts[id+upper.name]||parts[upper.name]
  }

  function quality(next) {
    forgetSurface(root)
    parts=next
    for(const mesh of pieces)mesh.geometry=next[mesh.name]
    dress(costume)
    weapon.equip(issued,next)
  }

  function update(dt,t,a,crowd=0,fallen=[]) {
    const alive=a.hp>0
    if(!human && a.role && a.role!==costume)dress(a.role)
    issued=a.weapon||'ar'
    weapon.equip(issued,parts)
    const distance=prevX==null ? 0 : Math.hypot(a.x-prevX,a.z-prevZ)
    prevX=a.x
    prevZ=a.z
    root.visible=!a.status || a.status==='alive' || a.status==='dead'
    if(alive || fall>=.58){lastHead=false;hitX=hitZ=0}
    if(!alive && fall===1){
      // Online snapshots and the other player's pose use fresh objects
      // even though the settled rig and its support field can be reused.
      restSurface(a,root,fall,false)
      return 1
    }
    // The hit may have happened seconds before this first visible frame.
    // If the authority has stopped, still finish the last pose locally.
    const sinceHit=a.fellAt==null?0:Math.max(0,t-a.fellAt)
    fall=alive?0:Math.min(1,Math.max(fall+dt*1.29,sinceHit*1.29))
    // The authority clears tuck, reload and bolt timers on a kill. Keep
    // their last visible pose long enough to release a raised weapon or
    // the half-seated magazine, without starting another action.
    const lettingGo=!human && !alive
    const grip=lettingGo?1-smooth(fall,0,.243):1
    if(lettingGo){
      crowd=carried*(1-smooth(fall,0,.384))
    }else if(!human){
      carried=crowd
      lowered=reloadProgress(a)
      lastBolt.cycle=a.cycle||0
      lastBolt.reload=a.reload||0
    }
    const prone=smooth(fall,.09,.93), collapse=sin(PI*fall)
    const angleDown=prone*PI*.5
    const assault=costume==='raider'
    // Lose support on one side before the back of the carrier lands.
    // The same identity always settles on the same side in both clients.
    const side=a.id%2?-1:1
    const spotter=costume==='marksman'
    const fold=side*(assault?-1:1)
    const spin=restTurn(a)
    // Even a square pack can land on one hip. Let the unsupported knee
    // open first, then turn the weight-bearing toe as the heel settles.
    const patrol=!assault && !spotter
    // The load on the back compresses after the heels hit. Let the
    // hips and the back of the helmet settle around it independently.
    const sunk=smooth(fall,.56,.984)
    // An ended match may keep broadcasting the last, moving snapshot
    // while its camera settles. Allow time for normal packet intervals.
    still=distance<.00005?still+dt:0
    // A path segment can finish on the last simulation tick of a
    // displayed frame. It can still contain a long stride, especially
    // when two or three ticks precede a single draw.
    const inTransit=dt>0 && dt<.14 && distance>.001 && distance<1
    const moving=alive && (a.moving && still<.108 || inTransit)
    const speed=a.sprint?8:human?(a.ads?3:5):a.intent==='patrol'?1.35:
      a.intent==='search'?2.65:a.target!=null?(assault?4.35:3.1):4.5
    walk=damp(walk,moving?1:0,16,dt)
    // The route can force a runner to shuffle the last few paces into
    // position. Match the stride to distance, with a stable velocity
    // estimate for repeated frames between simulation updates.
    const rate=dt>0 && dt<.12 && distance<1?distance/dt:speed
    const actual=moving && !distance && dt<1/55?lastSpeed:rate
    lastSpeed=actual
    run=damp(run,moving?smooth(Math.min(speed,actual),1.6,5):0,12,dt)
    const angle=(a.heading??a.yaw)-a.yaw
    // Under fire a runner shuffles instead of winding the pelvis
    // through 60 degrees on a reversal. Give the loaded foot time to
    // leave the ground before changing the plane of knee flexion.
    const sideRun=!human && moving && !a.sprint?smooth(Math.abs(sin(angle)),.44,.86):0
    brace=damp(brace,sideRun,16,dt)
    const lateralRun=brace*walk*alarm*smooth(run,.08,.72)*(1-prone)
    if(moving) {
      const forward=cos(angle)
      if(Math.abs(forward)>.31)direction=Math.sign(forward)
      const turn=Math.atan2(direction*sin(angle),direction*forward)
      const pivot=a.sprint?.93:.55-.388*lateralRun
      dx=damp(dx,T.MathUtils.clamp(turn,-pivot,pivot),10,dt)
    }else dx=damp(dx,0,9,dt)
    yaw??=a.yaw
    yaw+=Math.atan2(sin(a.yaw-yaw),cos(a.yaw-yaw))*(1-Math.exp(-dt*22))
    // Preserve the shoulder's movement between packets, but keep it
    // within the searcher's helmet at a sudden change of direction.
    if(human && a.bend && a.bodyYaw!=null){
      const lag=Math.atan2(sin(yaw-a.bodyYaw),cos(yaw-a.bodyYaw))
      yaw=a.bodyYaw+clamp(lag,-.077,.077)
    }
    const lying=yaw+spin*smooth(fall,.16,.96)
    // Only advance actions already in progress. A slow frame after
    // a hit must reveal a recovered stance, not the old peak recoil.
    if(!fired)kick*=Math.exp(-dt*23)
    if(!struck)hit*=Math.exp(-dt*9)
    if(!alive)reaching=0
    if(fired && reaching>.01)recover=1
    else recover*=Math.exp(-dt*10)
    fired=struck=false
    follow=Math.max(0,follow-dt)
    const firing=alive && !a.reload && (human?(a.ads || follow>0):a.target!=null && !a.holdFire)
    const aware=alive && !human && a.intent && a.intent!=='patrol'
    alarm=damp(alarm,aware?1:0,9,dt)
    aim=damp(aim,firing?1:0,firing?12:5,dt)
    const up=aim*(1-prone)
    // Distant casualties cannot support or obstruct a leg. Their mere
    // presence must not trigger the search for a different landing.
    if(fallen.length && !fallen.some(b=>(a.x-b.x)**2+(a.z-b.z)**2<5.29))fallen=[]
    const hipTurn=-dx*(1-prone)
    const reload=lettingGo?lowered:reloadProgress(a)
    const leanOver=smooth(reload,0,.19)-smooth(reload,.79,1)
    const tilt=leanOver*(grip+.86*grip*(1-grip))
    // At ease an operator settles over one boot. The lookout
    // supports the long receiver across the carrier. The raider
    // is already leaning forward. Load comes off that hip before
    // running, shouldering, taking a hit or dropping onto the pack.
    const easy=human?0:(1-smooth(fall,0,.27))*(1-alarm)*(1-walk)*(1-up)*(1-tilt)*(1-crowd)
    const shift=easy*(assault?-.033:spotter?.047:.043)*side
    const relax=easy*(assault?.002:.021+.006*sin(t*1.85+a.id))
    // A 120 Hz display can sample one 60 Hz update twice. Distribute
    // just the length of the step, leaving the body and head where the
    // game put them. Never use an extrapolated target for a footfall.
    const before=delay
    delay=!human && moving && dt>0 && dt<1/65 && distance<.14 && !fallen.length ?
      clamp(distance+before-dt*speed*1.04,0,.06) : 0
    const travel=distance+before-delay
    const phase=gait.step(a,yaw,dt,travel,moving,run,hipTurn,alarm,alive?fallen:[],easy,lateralRun)
    // Decelerate over the same duration as the step timer. At a high
    // refresh rate two consecutive pictures can carry one simulation pose.
    const destination=strideWeight(a)
    const drive=dt>0 && dt<.016 && Math.abs(stepDrive-destination)<.12 ?
      clamp(destination,stepDrive-5.25*dt,stepDrive+6*dt) : destination
    stepDrive=drive
    const lift=alive?stepHeight(a.x,a.z,fallen,t,false,drive):0
    for(const f of gait.feet){
      const ground=alive?foothold(f,fallen):0
      f.surface=ground
      // A stopped operator can extend a trailing leg below the approach
      // ramp while the centre of mass descends. Keep the ankle in reach.
      f.base=drive>0?Math.max(0,lift-.058):lift
      f.floor=Math.max(f.base,ground??stepHeight(f.x,f.z,fallen,t))
      if(moving && ground>.08 && f.rise)f.rise=Math.min(f.rise,.029)
      if(moving && f.rise && fallen.length && ground!=null && distance>.001){
        // At toe-off the heel can be nearly still. Look a fraction of a
        // stride along the direction of travel before the toe catches a
        // raised pouch or forearm on the next rendered frame.
        const heading=a.heading??a.yaw
        const step=Math.min(.284,distance/Math.max(.001,dt)*.057)
        const x=sin(heading),z=cos(heading)
        const ahead=foothold({x:f.x+step*x,z:f.z-step*z,angle:f.angle},fallen)
        // On a high obstacle start to lift on the preceding step,
        // before the toe reaches the barrel or top of the carrier.
        const next=foothold({x:f.x+2.2*step*x,z:f.z-2.2*step*z,angle:f.angle},fallen)
        f.floor=Math.max(f.floor,(ahead||0)-.132,(next||0)-.278)
      }
      if(alive && !moving && f.rise && fallen.length){
        const dx=f.restX-f.x,dz=f.restZ-f.z
        // Anticipate both the rim in front of the toe and the final
        // landing. Waiting for the footprint to overlap a high ledge
        // reverses a descending foot abruptly on the very last frame.
        const remaining=Math.hypot(dx,dz)
        const next=Math.min(1,.094/Math.max(.001,remaining))
        // Rotate the forecast with the toe. Sampling a future patch
        // at the current angle can touch a sling the actual boot will
        // miss and make the foot flick upwards for a single frame.
        const turn=f.restAngle-f.angle
        const delta=Math.atan2(sin(turn),cos(turn))
        const at=foothold({x:f.x+dx*next,z:f.z+dz*next,angle:f.angle+delta*next},fallen)
        const landing=foothold({x:f.restX,z:f.restZ,angle:f.restAngle},fallen)
        // While the player whips round, the pelvis is catching up
        // with the view. Allow clearance for that part of the arc as
        // well, before the ankle comes around over the raised pack.
        const turnAhead=clamp(Math.atan2(sin(a.yaw-yaw),cos(a.yaw-yaw)),-.38,.38)
        if(Math.abs(turnAhead)>.043){
          const x=f.restX-a.x,z=f.restZ-a.z,c=cos(turnAhead),s=sin(turnAhead)
          const around=foothold({x:a.x+c*x-s*z,z:a.z+s*x+c*z,angle:f.restAngle-turnAhead},fallen)
          f.floor=Math.max(f.floor,(around||0)-.178-.43*remaining)
        }
        f.floor=Math.max(f.floor,(at||0)-.111,(landing||0)-.045-.69*remaining)
      }
    }
    const swing=sin(phase*TAU)*walk, beat=cos(phase*TAU*2)*walk
    const breath=alive?sin(t*2.5+a.id*.63):0
    const impact=hit*(1-prone)*(lettingGo?smooth(fall,0,.08):1)
    // When the knees give, the weight of the weapon pulls the support
    // arm down before the pack lands. Sample the same fall clock as the
    // roots so a late snapshot cannot restart the reaction. The final
    // resting angle and boot contacts do not depend on an event packet.
    const give=lettingGo?smooth(fall,.012,.18)*(1-smooth(fall,.23,.58)):0
    const snap=give && lastHead?smooth(fall,0,.085)*(1-smooth(fall,.103,.29)):0
    const shove=give?hitX*cos(yaw)+hitZ*sin(yaw):0
    const low=a.healPose??(a.heal?1:0), swap=drawAmount(a)
    const action=lettingGo && issued==='sr'?lastBolt:a
    const cycle=boltStroke(action)*grip
    // Smooth the shoulder transfer during the bolt cycle. Between two
    // room updates the hand continues to move on the same clock.
    cyclePose=damp(cyclePose,cycle,20,dt)
    // Phase zero belongs to the left boot. Transfer weight to the
    // foot under load, then let the trunk counterbalance the belt.
    const transfer=-cos((phase-.066)*TAU)*lateralRun
    const bob=beat*(.014+.017*run)*(1-.47*lateralRun)+.0035*breath
    const rush=assault?(1-prone)*(1-crowd)*(1-tilt):0
    const across=human?(a.offhand||0)*(1-prone)*(1-crowd)*(1-low)*(1-swap)*(1-cyclePose):0
    const hood=costume==='marksman'?(1-prone):0
    // Bend into a staggered stop where one boot reaches the deck
    // and the other is still on a pack. The hip can yield a little
    // within the stance while the eye keeps its gameplay height.
    const stagger=alive && fallen.length && !moving && gait.feet.some(f=>
      f.surface===0 || f.surface>foothold(f,fallen,true)+.012)
    const flex=stagger ? .034*smooth(lift,0,.048)*(1-smooth(lift,.076,.162))*(1-drive) : 0
    // A one-second search still leaves the trigger hand on the grip.
    // Pivot the stock aside, lean from the hips and sweep the support
    // hand down over the pack. Keep both soles on the measured support.
    const scanPack=human && alive && a.search>0
    if(!reaching)drag=0
    if(scanPack)atCase=a.near==='cache'
    // The timer may be advanced less frequently than the display.
    // Follow it continuously, without anticipating a successful pickup.
    if(scanPack)searchClock=Math.min(a.search,searchClock+dt)
    else if(!reaching)searchClock=0
    if(scanPack && a.search-searchClock>.075)searchClock=a.search
    const reachTime=reachWeight(searchClock)
    // When a frame covers several ticks, only the last one might
    // have released search. Never convert that whole frame to return
    // travel. Ease the hand back, even on a quick re-press.
    const remaining=alive?Math.min(reaching,Math.abs(a.bend||0)):0
    const returnRate=atCase?4.4:6
    reaching=Math.max(scanPack?reachTime:0,reaching-returnRate*dt,remaining-.032)
    const strideEase=a.walk==null?walk:clamp(walk,a.walk-.034,a.walk+.034)
    const gather=reaching*(1-crowd)*(1-strideEase)*(1-prone)*(1-tilt)*(1-swap)
    // A shot interrupts the search immediately. We can bring the
    // barrel up independently, without teleporting the support hand.
    const lower=gather*(1-smooth(follow,.04,.2))
    const dressingNow=human && alive && !swap && !reload && !a.search?low:0
    const treatment=2-(a.heal||0)
    const readLabel=dressingNow*(smooth(treatment,.16,.67)-smooth(treatment,1.39,1.88))
    const lean=gather*(atCase?.088:.66)+.082*readLabel
    // The last trailing boot stays put while the pelvis brakes over it.
    // Yield a little at the hips before the leg reaches full extension.
    const over=alive?Math.max(trail(gait.feet[0]),trail(gait.feet[1])):0
    const braceStep=.009*smooth(over,.29,.381)
    const height=.911-(atCase?.024:.131)*gather-relax-flex-braceStep-.035*Math.abs(dx)-(.011+.027*run)*rush-.018*alarm-.024*run-.021*walk-bob-.29*collapse
    // Seat on the measured back panel, not only on the heels. The narrow
    // boarding pack and rolled shelter are thinner than the patrol pack.
    const depth=assault?.255:costume==='marksman'?.282:.297
    root.position.set(a.x+.79*prone*sin(lying),depth*prone+.019*collapse+lift,a.z-.79*prone*cos(lying))
    root.rotation.set(angleDown,-lying,0,'YXZ')
    const hipRest=assault?.166:spotter?.16:.181
    hip.set(shift+.027*swing*(1-lateralRun)+.042*transfer-.053*fold*collapse,height,.06*crowd+(depth-hipRest)*sunk+(atCase?.041:.117)*gather)
    if(delay){
      hip.x-=delay*.65*sin(angle)
      hip.z+=delay*.65*cos(angle)
    }
    belt.position.copy(hip)
    belt.rotation.set(.01,hipTurn+.098*swing-.135*easy,.63*shift-.038*swing*(1-lateralRun)+.039*transfer,'YXZ')
    // Slide the pad across the front plate, below the chin.
    // Keep right-hand trigger control while sighting from the left.
    const handover=across*(1-smooth(gather,0,.63))
    const bridge=sin(PI*handover)
    const pitch=clamp(a.pitch||0,-1.04,1.07)
    const braceCase=human?(a.caseLift||0):0
    const margin=issued==='ar'?.029:(issued==='sr'?.014*(1-up):0)+.022*smooth(pitch,.76,1)*up
    body.position.copy(hip)
    body.rotation.set(-.056-lean-easy*(assault?.013:.017)-.057*rush-.099*run-.063*alarm+.19*crowd+.18*impact-.07*collapse-.184*sunk+.065*give+.05*snap,
      -.13+.042*handover-.088*gather-easy*(assault?.042:.174)-.18*rush-.046*swing-.141*up+.13*hipTurn-(human?.30*crowd:0),
      .91*shift-.02*swing*(1-lateralRun)-.019*transfer-.092*impact+.14*fold*collapse+.046*prone+(.072*fold-.086*shove)*give,'YXZ')
    pack.position.copy(hip)
    pack.rotation.copy(body.rotation)
    pack.position.y+=.012*beat+.038*sunk
    pack.scale.z=1-(assault?.185:spotter?.225:.311)*sunk
    const cheek=up*(1-crowd)
    // The hood comes down to the collar. Draw the neck back as the pad
    // seats so its seams cannot be pinched against the stock.
    head.position.set(.008+cheek*(.04-.03*hood),.708-(.061-.019*rush-.02*hood)*cheek,
      -.053+(.044*hood+.018*rush-.021+.008*kick)*cheek+.023*crowd)
      .applyQuaternion(body.quaternion).add(hip)
    head.position.z+=.158*sunk
    // Following a pack with the eyes seats the back of the hood in
    // the collar. Do not rotate the neck away from the shoulder straps.
    head.position.x-=.092*handover
    head.position.z+=.037*gather+.016*handover
    head.position.y-=.029*sunk+(atCase?.016:.052)*gather
    // A change of assignment cannot zero an unfinished glance in one
    // frame. Settle quickly behind the sight, then look away more slowly.
    const looking=alive && !human && a.target==null
    const glance=looking?.17*sin(1.72*t+a.id)+.07*sin(2.41*t):0
    scan=damp(scan??glance,glance,looking?7:12,dt)
    head.rotation.set(-.052-(atCase?.37:.7)*gather-.39*readLabel+(human?pitch:a.pitch||0)*(.56-.168*gather)+.018*breath+.21*impact+.19*collapse+.178*sunk+.18*snap,
      scan-.08*up+(.11*fold+.18*shove)*give+fold*(assault?.68:spotter?.39:.44)*prone,-.059-.155*up+.042*swing-.21*prone+.105*fold*snap,'YXZ')
    kit.position.copy(head.position)
    kit.rotation.copy(head.rotation)
    // Pivot at the stock on the shoulder. The hands remain on the prop when
    // the torso breathes, turns, takes a hit, reloads or raises the muzzle.
    const cant=-.46+easy*(spotter?.135:assault?.089:.058)+.16*rush+.23*alarm-.13*run-.16*low
    gun.rotation.set(lerp(cant,pitch,up)+.035*swing+.012*breath+(issued==='sr'?.18:issued==='smg'?.079:.125)*kick-.6*swap-.062*cycle+
      .19*tilt-.06*impact-.085*prone,
      lerp(.46+easy*(spotter?.19:assault?.041:.145)+.28*rush-.23*alarm,.008,up)+.04*swing+.18*tilt+.73*prone,
      -.095-.146*easy+.07*up-.145*rush+.04*beat-.86*tilt-.45*prone-.51*swap-.26*cycle,'YXZ')
    // Keep the butt pad ahead of the carrier. The front pouches require
    // more clearance when rolling the weapon for a reload or lying down.
    ready.set(lerp(.179,.091+.036*hood+.01*rush,up),.491-relax+.033*up+.01*beat-.016*tilt-.056*prone,
      -.221+.018*up+.006*kick-.017*impact-.037*tilt-.087*prone).applyQuaternion(body.quaternion).add(hip)
    if(gather>0 && atCase){
      // Read a standing case at chest height. The clasps swing up
      // toward the operator. Hold the barrel outside their arc.
      const draw=smooth(lower,0,.95)
      gun.rotation.set(lerp(gun.rotation.x,1.07,draw),lerp(gun.rotation.y,-.48,draw),
        lerp(gun.rotation.z,-.23,draw),'YXZ')
      ready.lerp(tucked.set(.292,.363,-.305).add(hip),draw)
      ready.z-=.044*sin(PI*gather)
      ready.y+=.061*sin(PI*gather)
    }else if(gather>0){
      // Lay the long barrel farther out over the right knee, clear
      // of both the carrier and the fallen guard's weapon.
      const draw=smooth(lower,0,.95)
      gun.rotation.set(lerp(gun.rotation.x,issued==='sr'?-.37:-.78,draw),
        lerp(gun.rotation.y,issued==='sr'?-.63:-.465,draw),
        lerp(gun.rotation.z,-.29,draw),'YXZ')
      ready.lerp(tucked.set(.322,.335,-.467).add(hip),draw)
      ready.z-=.049*sin(PI*gather)
      ready.y+=.073*sin(PI*gather)
    }
    if(recover>.0001){
      gun.rotation.y=lerp(gun.rotation.y,.008,recover)
      gun.rotation.x+=recover*(1-up)*(pitch-cant)
    }
    // Let the carrier clear the butt as it swings up. At steep
    // elevations, roll the stock out past the rim of the helmet.
    if(human){
      const steer=up*(1-prone)*(1-lower)
      const swingOut=.021*sin(PI*up)*smooth(-pitch,0,.33)
      const drop=.033*steer*smooth(-pitch,.15,.48)+.008*steer*smooth(-pitch,.62,.89)
      const raise=steer*smooth(pitch,.15,.86)
      ready.z-=swingOut*(1-lower)*(1-prone)+drop+.023*raise
      ready.x+=.062*raise
    }
    if(handover>0){
      const drop=(.025+.034*walk)*smooth(-pitch,0,.38)*up+.014*smooth(-pitch,0,.35)+.014*walk
      ready.x-=handover*(.309-.112*tilt)
      ready.y-=.004*handover+.092*bridge
      ready.z-=handover*(.04+margin+drop+.096*up*(1-up)+.152*tilt*(1-tilt))+.049*bridge
      gun.rotation.z+=.242*handover*up
    }
    // The guard checks fire and lifts clear of the other pack. Players
    // retain trigger control. Bring the stock alongside their shoulder,
    // leaving the bore forward even on the exact tick of a passing shot.
    if(crowd>0 && human) {
      gun.rotation.set(lerp(gun.rotation.x,lerp(pitch,clamp(pitch,.092,.32),smooth(braceCase,0,.82))+.023*kick,crowd),lerp(gun.rotation.y,.116,crowd),
        lerp(gun.rotation.z,.01,crowd),'YXZ')
      ready.lerp(tucked.set(.306,.68,.279).add(hip),crowd)
      // Sweep above the shoulder before bringing the stock back.
      const lift=sin(PI*crowd)
      ready.x+=.082*lift
      ready.y+=.147*lift
      ready.z-=.099*lift
    } else if(crowd>0) {
      gun.rotation.set(lerp(gun.rotation.x,1.356,crowd),lerp(gun.rotation.y,.025,crowd),
        lerp(gun.rotation.z,.36,crowd),'YXZ')
      ready.lerp(tucked.set(.171,.248,-.264).applyQuaternion(body.quaternion).add(hip),crowd)
      ready.z-=.005*sin(PI*crowd)
      // Turn the well towards the supporting hand instead of reaching
      // around a nearly vertical weapon in a confined space.
      if(tilt){
        const access=tilt*smooth(lettingGo?lerp(crowd,carried,.76):crowd,.366,.965)
        gun.rotation.z=lerp(gun.rotation.z,-.877,access)
        ready.z-=.041*access
        ready.y+=.026*access
        ready.x+=.017*access
      }
    }
    if(dressingNow){
      // Let the rifle hang below the elbows to free both hands.
      const hang=dressingNow*(smooth(treatment,.12,.63)-smooth(treatment,1.64,1.98))
      gun.rotation.set(lerp(gun.rotation.x,-.879,hang),lerp(gun.rotation.y,.662,hang),
        lerp(gun.rotation.z,.17,hang),'YXZ')
      ready.lerp(tucked.set(.212,.126,-.351).add(hip),hang)
    }
    if(give){
      // Rotate out of a vertical tuck before swinging across the body.
      const raised=carried*(1-smooth(fall,.13,.463))
      const slack=give*(1-lerp(crowd,raised,.784))
      // Let a raised stock swing farther than a weapon at low ready.
      // Preserve room between the vest and the magazine as it rolls.
      gun.rotation.set(lerp(gun.rotation.x,spotter?-.416:-.51,slack),
        lerp(gun.rotation.y,.51+.085*shove,slack),lerp(gun.rotation.z,-.302,slack),'YXZ')
      ready.lerp(tucked.set(.175,.421,-.235).add(hip),slack)
      if(lowered){
        const arc=sin(PI*grip)*smooth(leanOver,0,.28)
        ready.z+=(.005+.008*carried)*arc
        ready.x-=(.052+.01*carried)*arc
        ready.y+=.025*arc
      }
      if(carried){
        const room=carried*sin(PI*smooth(fall,0,.372))
        ready.z+=.051*room
        ready.x+=.044*room
        ready.y+=.018*room
        gun.rotation.x+=.053*room
      }
    }
    // As the back takes the weight, let the rifle roll across the rig.
    // Stagger the two releases and allow the elbows to follow the wrists.
    const seat=smooth(fall,.24,.877)
    if(fall>0) {
      const bounce=sin(PI*smooth(fall,.78,1))
      // The released stock trails the rolling shoulder. Press it down
      // onto the vest as the back panel compresses under the torso.
      const bed=gunRest[issued]
      const laid=smooth(fall,.655,1)
      gun.rotation.set(lerp(lerp(gun.rotation.x,assault?-.289:-.315,seat)-.039*bounce,bed.pitch,laid),
        lerp(lerp(gun.rotation.y,issued==='smg'?1.466:1.614,seat),bed.yaw,laid),
        lerp(lerp(gun.rotation.z,.19,seat),bed.roll,laid),'YXZ')
      // As the shoulders tip back, the muzzle keeps falling until the
      // support elbow takes its weight. Then it swings across the vest.
      if(!human){
        const trail=smooth(fall,.146,.47)*(1-smooth(fall,.47,.82))*(1-crowd)
        gun.rotation.x-=.314*trail
        gun.rotation.y+=.24*trail
        ready.y-=.024*trail
        ready.z-=.032*trail
      }
      const reach=(spec(issued).butt-.259)*.7
      // A roll onto the radio side has to clear one more raised pouch.
      const rock=issued==='ar' && fold<0?.023*sin(PI*laid):0
      const offset=lerp(.347+reach,bed.depth,laid)+.016*bounce+rock+.011*sin(PI*laid)
      ready.lerp(tucked.set(lerp(.218,bed.x,laid),lerp(.324,bed.y,laid),-offset).add(hip),seat)
    }
    stock.set(0,-.109,lerp(spec(issued).butt,.259,seat)).applyQuaternion(gun.quaternion)
    gun.position.copy(ready).sub(stock)
    weapon.update(reload,kick,null,action,grip)
    if(gather>0){
      if(scanPack)drag=Math.max(drag-4.7*dt,smooth(searchClock,.39,.71))
      else if(reaching<.05)drag=0
      if(atCase)collect.wrist.set(-.358+.067*drag,.315+.049*drag,-.418-.045*drag)
      else collect.wrist.set(-.497+.093*drag,.057+.049*drag,-.559-.133*drag)
      collect.hand.setFromEuler(orientKey.set((atCase?.964:.41)+.088*drag,.21-.248*drag,-.438-.036*drag,'YXZ'))
      scanner??=reader(root,material,collect)
      weapon.releaseGrip(hip,gather,collect)
    }
    if(scanner){
      if(gather>0)collect.wrist.copy(weapon.wrists[0])
      collect.amount=gather
      scanner.seat(weapon,searchClock,gather,1,a.search)
    }
    if(dressingNow && !bandage)bandage=dressing(root,material,hip)
    if(bandage){
      bandage.update(weapon,treatment,dressingNow,impact)
      bandage.sling.visible=dressingNow>0
      if(dressingNow){
        start.set(.1,.289,-.166).applyQuaternion(body.quaternion).add(hip)
        end.set(-.012,-.109,spec(issued).butt-.032).applyQuaternion(gun.quaternion).add(gun.position)
        // Feed the short tether out of the carrier behind the glove.
        end.lerp(start,1-smooth(dressingNow,0,.55))
        orient(bandage.sling,start,end,1)
      }
    }
    const release=smooth(fall,.46,1)
    const rest=leftRest[costume]||leftRest.patrol
    if(release)weapon.releaseGrip(hip,release,rest)
    // A longer release keeps the firing hand from snapping through
    // the last quarter turn on the wider raider and marksman rigs.
    const loosen=smooth(fall,(assault || spotter)?.471:.566,.983)
    const trailing=rightRest[costume]||rightRest.patrol
    if(loosen)weapon.releaseGrip(hip,loosen,trailing,1)
    for(let i=0;i<2;i++) {
      const {s,upper,fore,thigh,shin,shoe}=limbs[i]
      shoulder.set(s*.211,.477,-.034).applyQuaternion(body.quaternion).add(hip)
      // The shoulder can glide a few centimetres with the collarbone at
      // full reach. This keeps both cuffs on the wrists through a turn.
      const span=shoulder.distanceTo(weapon.wrists[i])
      if(span>.586)shoulder.lerp(weapon.wrists[i],Math.min(human?.048:.032,span-.586)/span)
      pole.set(s*(.96-(s===1?.36:.66)*rush),-1,-.57-.12*rush)
      if(dressingNow && i)pole.lerp(tucked.set(1.16,-.83,-.51),dressingNow)
      if(grip<1 && grip>0 && lowered){
        pole.x+=(i?.144:-.084)*sin(PI*grip)*smooth(leanOver,0,.18)
      }
      if(fall>0)pole.lerp(tucked.set(s*1.56,-.83,.82),smooth(fall,.24,.87))
      if(crowd>0)pole.lerp(human?tucked.set(s*.16,.17,-1):tucked.set(s*.31,-1,.22),crowd)
      if(!i && handover)pole.lerp(tucked.set(-2,-.34,-.73),handover*up)
      if(i && handover)pole.z-=.23*handover*up*smooth(-pitch,.62,.95)
      if(!i && gather)pole.lerp(collect.pole,gather)
      if(i && gather)pole.lerp(tucked.set(1.36,-.42,-.4),sin(PI*gather))
      if(i===0 && release)pole.lerp(rest.pole,release)
      if(i===1 && loosen)pole.lerp(trailing.pole,loosen)
      if(handover && i===0){
        const roll=.024*smooth(pitch,0,.32)+.032*smooth(-pitch,0,.36)
        shoulder.x-=.033*handover+.014*bridge
        shoulder.z-=(.044+margin+(issued==='sr'?.022:0)+roll*up)*handover+.033*bridge
      }
      solve(upper,fore,shoulder,weapon.wrists[i],pole,.306,.28)
      const foot=gait.feet[i]
      const legTurn=belt.rotation.y
      // The loaded leg opens slightly at the hip while turning over
      // a planted foot. Keep that sole fixed until the next step.
      const inside=s*(foot.localX*cos(legTurn)-foot.localZ*sin(legTurn))
      const open=alive?.014*smooth(.099-inside,0,.126):0
      start.set((.098+.006*walk+.004*easy+open)*s,0,0).applyQuaternion(belt.quaternion).add(hip)
      // World-space foot plants in a moving or tumbling pelvis frame.
      const loose=s===fold
      const settle=smooth(fall,patrol?(loose?.524:.576):.55,.975)
      const bootTwist=loose?(assault?1.24:spotter?.91:1.02):(spotter?.33:patrol?.257:.45)
      // The last step onto a raised surface needs a flatter toe than
      // a stride over level ground. Apply this to the final pose only,
      // keeping the stride and the next foot placement independent.
      const settleFoot=alive && !moving && foot.rise?smooth(foot.surface-lift,.07,.24):0
      const roll=foot.roll*(1-.84*settleFoot)
      const rise=foot.rise*(1-.72*settleFoot)
      shoe.rotation.set(roll-lerp(.23,loose?.27:.03,settle)*prone-.04*collapse,
        lerp(foot.localAngle,-s*bootTwist,settle),-.09*s*rise,'YXZ')
      const sole=fall || foot.rise?soleHeight(root,shoe):.094
      const height=foot.floor+rise*(1-.64*foot.floor)
      // Keep the boot in its descending arc after the toe clears a high
      // edge. A new snapshot after a long stall has already landed.
      const lowering=alive && dt>0 && dt<.15 && distance<1?(foot.above||0)-5.6*dt:0
      const reach=foot.base<lift?start.y+lift-
        Math.sqrt(Math.max(0,.864**2-(start.x-foot.localX)**2-(start.z-foot.localZ)**2)):0
      const ankleY=Math.max(reach,sole+Math.max(height,lowering))
      const slide=smooth(fall,patrol?(loose?.129:.221):.16+.05*s,patrol && loose?.934:.95)
      const toe=loose?(assault?.267:spotter?.391:.522):patrol?.697:.682
      const ankleZ=lerp(foot.localZ,-toe,slide)
      const heightFromPivot=ankleY-root.position.y
      const forwardFromPivot=ankleZ+.79*prone
      const spread=loose?(assault?.401:spotter?.32:.299):patrol?.193:.218
      end.set(lerp(foot.localX,s*spread,slide),
        cos(angleDown)*heightFromPivot+sin(angleDown)*forwardFromPivot,
        -sin(angleDown)*heightFromPivot+cos(angleDown)*forwardFromPivot)
      const clearElbow=.89*smooth(foot.floor-lift,.21,.48)
      const lateral=s*lerp(.18+.24*alarm-.18*lateralRun+.74*lift+clearElbow,loose?(assault?2.5:spotter?1.34:.88):patrol?.39:.56,settle)
      pole.set(lateral*cos(hipTurn)-sin(hipTurn),0,-cos(hipTurn)-lateral*sin(hipTurn))
      if(!human && alive && !fallen.length){
        // The foot can be planted through a change of course. Let its
        // direction guide the knee while the hip turns above it.
        const toe=shoe.rotation.y
        const guide=alarm*.51*smooth(Math.abs(sin(angle)),.11,.41)
        pole.x=lerp(pole.x,-sin(toe),guide)
        pole.z=lerp(pole.z,-cos(toe),guide)
      }
      solve(thigh,shin,start,end,pole,.42,.427,legTurn)
      if(alive && fallen.length){
        for(let retry=0;retry<4;retry++){
          const gap=clearKnee(thigh,shin,start,end,root,fallen,s,legTurn)
          if(!retry && !foot.rise && foot.surface!=null && (!moving || foot.surface>.08) &&
            (gap<=.009 || foot.localX*s<.096 || foot.floor>.018 && (foot.surface>.001 || drive===0) &&
             foot.floor>foothold(foot,fallen,true)+(moving?.016:.012)) &&
            plantBoot(foot,shoe,thigh,shin,start,end,pole,root,fallen,lift,yaw,lowering,moving,drive,legTurn))break
          if(gap>.009)break
          end.y+=Math.min(.14,.032-gap)
          solve(thigh,shin,start,end,pole,.42,.427,legTurn)
        }
      }
      shoe.position.copy(end)
      foot.above=alive && fallen.length?end.y+root.position.y-sole:0
    }
    if(!alive)restSurface(a,root,fall)
    return fall
  }
  return {root,weapon,limbs,quality,update,
    bandage:()=>bandage,
    reader:()=>scanner,
    recenter(){
      yaw=prevX=prevZ=undefined
      still=lastSpeed=stepDrive=delay=reaching=recover=searchClock=cyclePose=0
      carried=lowered=lastBolt.reload=lastBolt.cycle=0
      lastHead=false
      hitX=hitZ=0
      gait.reset()
    },
    fire(age=0){kick=Math.exp(-age*23);follow=.45;fired=true},
    impact(age=0,event){
      hit=Math.exp(-age*9)
      struck=true
      if(event?.kill && !human){
        // Keep only the horizontal impulse and cue. A caller can recycle
        // its network event buffer as soon as this function returns.
        const x=event.x-event.fromX,z=event.z-event.fromZ
        const reach=Math.hypot(x,z)
        lastHead=Boolean(event.head)
        hitX=hitZ=0
        if(Number.isFinite(reach) && reach>.001){hitX=x/reach;hitZ=z/reach}
      }
    }}
}
