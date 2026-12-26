import { stride } from './stride.js'
import * as T from 'three'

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

// Rest axes follow the model's local -Y. Keep lateral seams pointing out even
// when an elbow or knee bends through 90 degrees.
export function orient(mesh, from, to, length) {
  yBasis.subVectors(from,to)
  mesh.scale.y=yBasis.length()/length
  yBasis.normalize()
  xBasis.set(1,0,0)
  if(Math.abs(yBasis.x)>.965)xBasis.set(0,0,-Math.sign(yBasis.x))
  zBasis.crossVectors(xBasis,yBasis).normalize()
  xBasis.crossVectors(yBasis,zBasis)
  mesh.quaternion.setFromRotationMatrix(basis.makeBasis(xBasis,yBasis,zBasis))
  mesh.position.copy(from)
}

// Analytic two-link solve. The wrist or ankle is authoritative. The soft cuff
// and overlapping sleeve absorb the small remaining stretch at full reach.
function solve(upper, lower, start, end, pole, a, b) {
  axis.subVectors(end,start)
  const length=Math.max(.0001,axis.length())
  axis.multiplyScalar(1/length)
  const d=Math.min(a+b-.001,length)
  const reach=(a*a-b*b+d*d)/(2*d)
  const h=Math.sqrt(Math.max(0,a*a-reach*reach))
  bend.copy(pole).addScaledVector(axis,-axis.dot(pole)).normalize()
  joint.copy(start).addScaledVector(axis,reach*length/d).addScaledVector(bend,h)
  orient(upper,start,joint,a)
  orient(lower,joint,end,b)
}

export function component(parts,material,parent,name) {
  const mesh=new T.Mesh(parts[name],material)
  mesh.name=name
  mesh.receiveShadow=!material.userData.view
  parent.add(mesh)
  return mesh
}

const restL=vec(-.064,-.129,-.166), restR=vec(.047,-.162,.099)
export function handWeapon(parts,material,parent) {
  const root=new T.Group()
  root.name='AR30'
  parent.add(root)
  const pieces=['Carbine','Slide','Magazine','Trigger','Cradle'].map(name=>component(parts,material,root,name))
  const [,slide,mag,,left]=pieces
  const muzzle=new T.Object3D()
  muzzle.name='Muzzle'
  muzzle.position.set(0,-.076,-.552)
  root.add(muzzle)
  const wrists=[vec(),vec()]
  function update(reload,kick,carry) {
    const grab=smooth(reload,.025,.215)-smooth(reload,.755,.956)
    const pull=smooth(reload,.245,.43)-smooth(reload,.505,.715)
    const arc=sin(grab*PI)
    mag.position.set(-pull*.04,-pull*.186,-pull*.052)
    if(carry)mag.position.add(carry)
    left.position.set(-.066*arc-.005*grab,-.136*grab-.045*arc,.125*grab).add(mag.position)
    slide.position.z=kick*.048
    root.updateMatrix()
    wrists[0].copy(restL).add(left.position).applyMatrix4(root.matrix)
    wrists[1].copy(restR).applyMatrix4(root.matrix)
  }
  return {root,pieces,muzzle,wrists,update}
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
  let walk=0, run=0, aim=0, alarm=0, kick=0, hit=0, fall=0
  let dx=0,prevX,prevZ,yaw,follow=0

  function quality(next) {
    for(const mesh of pieces)mesh.geometry=next[mesh.name]
  }

  function update(dt,t,a,crowd=0) {
    const alive=a.hp>0
    const distance=prevX==null ? 0 : Math.hypot(a.x-prevX,a.z-prevZ)
    prevX=a.x
    prevZ=a.z
    root.visible=!a.status || a.status==='alive' || a.status==='dead'
    if(!alive && fall===1)return 1
    fall=alive?0:Math.min(1,fall+dt*1.29)
    const prone=smooth(fall,.09,.93), collapse=sin(PI*fall)
    const angleDown=prone*PI*.5
    const moving=alive && !!a.moving
    const speed=a.sprint?8:human?(a.ads?3:5):a.intent==='patrol'?1.35:
      a.intent==='search'?2.65:a.target!=null?3.1:4.5
    walk=damp(walk,moving?1:0,16,dt)
    run=damp(run,moving?smooth(speed,1.6,5):0,12,dt)
    const angle=(a.heading??a.yaw)-a.yaw
    if(moving) {
      dx=damp(dx,sin(angle),21,dt)
    }
    yaw??=a.yaw
    yaw+=Math.atan2(sin(a.yaw-yaw),cos(a.yaw-yaw))*(1-Math.exp(-dt*22))
    follow=Math.max(0,follow-dt)
    const firing=alive && !a.reload && (human?(a.ads || follow>0):a.target!=null)
    const aware=alive && !human && a.intent && a.intent!=='patrol'
    alarm=damp(alarm,aware?1:0,9,dt)
    aim=damp(aim,firing?1:0,firing?12:5,dt)
    const up=aim*(1-prone)
    const hipTurn=-.93*dx*walk
    const phase=gait.step(a,yaw,dt,distance,moving,run,hipTurn,alarm)
    const swing=sin(phase*TAU)*walk, beat=cos(phase*TAU*2)*walk
    const breath=alive?sin(t*2.5+a.id*.63):0
    const impact=hit*(1-prone)
    const reload=a.reload?1-a.reload/1.6:0
    const tilt=smooth(reload,0,.19)-smooth(reload,.79,1)
    const low=a.heal?1:0
    const bob=beat*(.014+.017*run)+.0035*breath
    const height=.911-.018*alarm-.024*run-.021*walk-bob-.29*collapse
    root.position.set(a.x+.79*prone*sin(yaw), .297*prone+.019*collapse, a.z-.79*prone*cos(yaw))
    root.rotation.set(angleDown,-yaw,0,'YXZ')
    hip.set(.027*swing-.053*collapse,height,.06*crowd)
    belt.position.copy(hip)
    belt.rotation.set(.01,hipTurn+.098*swing,-.038*swing,'YXZ')
    body.position.copy(hip)
    body.rotation.set(-.056-.099*run-.063*alarm+.19*crowd+.18*impact-.07*collapse,
      -.13-.046*swing-.141*up+.13*hipTurn-(human?.30*crowd:0),
      -.02*swing-.092*impact+.14*collapse+.046*prone,'YXZ')
    pack.position.copy(hip)
    pack.rotation.copy(body.rotation)
    pack.position.y+=.012*beat
    const cheek=up*(1-crowd)
    head.position.set(.008+cheek*.04,.708-.061*cheek,-.053-(.021-.008*kick)*cheek+.023*crowd)
      .applyQuaternion(body.quaternion).add(hip)
    const scan=(alive && !human && a.target==null ? .17*sin(1.72*t+a.id)+.07*sin(2.41*t) : 0)
    head.rotation.set(-.052+(a.pitch||0)*.56+.018*breath+.21*impact+.19*collapse,
      scan-.08*up+.44*prone,-.059-.155*up+.042*swing-.21*prone,'YXZ')
    kit.position.copy(head.position)
    kit.rotation.copy(head.rotation)
    // Pivot at the stock on the shoulder. The hands remain on the prop when
    // the torso breathes, turns, takes a hit, reloads or raises the muzzle.
    const pitch=clamp(a.pitch||0,-1.04,1.07)
    const cant=-.46+.23*alarm-.13*run-.16*low
    gun.rotation.set(lerp(cant,pitch,up)+.035*swing+.012*breath+.125*kick+
      .19*tilt-.06*impact-.085*prone,
      lerp(.46-.23*alarm,.008,up)+.04*swing+.18*tilt+.73*prone,
      -.095+.07*up+.04*beat-.86*tilt-.45*prone,'YXZ')
    // Keep the butt pad ahead of the carrier. The front pouches require
    // more clearance when rolling the weapon for a reload or lying down.
    ready.set(lerp(.179,.091,up),.491+.033*up+.01*beat-.016*tilt-.056*prone,
      -.221+.018*up+.006*kick-.017*impact-.037*tilt-.087*prone).applyQuaternion(body.quaternion).add(hip)
    // The guard checks fire and lifts clear of the other pack. Players
    // retain trigger control. Bring the stock alongside their shoulder,
    // leaving the bore forward even on the exact tick of a passing shot.
    if(crowd>0 && human) {
      gun.rotation.set(lerp(gun.rotation.x,pitch+.023*kick,crowd),lerp(gun.rotation.y,.116,crowd),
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
    }
    // As the back takes the weight, let the rifle roll across the rig.
    // The wrists stay on the same two grips throughout the landing.
    if(fall>0) {
      const seat=smooth(fall,.24,.94)
      const bounce=sin(PI*smooth(fall,.78,1))
      gun.rotation.set(lerp(gun.rotation.x,-0.215,seat)-.045*bounce,
        lerp(gun.rotation.y,1.614,seat),lerp(gun.rotation.z,0.37,seat),'YXZ')
      ready.lerp(tucked.set(0.197,0.35,-0.347-.028*bounce).add(hip),seat)
    }
    stock.set(0,-.109,.259).applyQuaternion(gun.quaternion)
    gun.position.copy(ready).sub(stock)
    weapon.update(reload,kick)
    for(let i=0;i<2;i++) {
      const {s,upper,fore,thigh,shin,shoe}=limbs[i]
      shoulder.set(s*.211,.477,-.034).applyQuaternion(body.quaternion).add(hip)
      // The shoulder can glide a few centimetres with the collarbone at
      // full reach. This keeps both cuffs on the wrists through a turn.
      const span=shoulder.distanceTo(weapon.wrists[i])
      if(span>.586)shoulder.lerp(weapon.wrists[i],Math.min(.032,span-.586)/span)
      pole.set(s*.96,-1,-.57)
      if(fall>0)pole.lerp(tucked.set(s*1.35,-1,-.28),smooth(fall,.24,.87))
      if(crowd>0)pole.lerp(human?tucked.set(s*.16,.17,-1):tucked.set(s*.31,-1,.22),crowd)
      solve(upper,fore,shoulder,weapon.wrists[i],pole,.306,.28)
      const foot=gait.feet[i]
      start.set(.098*s,0,0).applyQuaternion(belt.quaternion).add(hip)
      // World-space foot plants in a moving or tumbling pelvis frame.
      shoe.rotation.set(foot.roll-.23*prone-.04*collapse,
        foot.localAngle,-.09*s*foot.rise,'YXZ')
      const ankleY=(fall || foot.rise?soleHeight(root,shoe):.094)+foot.rise
      const slide=smooth(fall,.16+.05*s,.95)
      const ankleZ=lerp(foot.localZ,-.59-.037*s,slide)
      const heightFromPivot=ankleY-root.position.y
      const forwardFromPivot=ankleZ+.79*prone
      end.set(foot.localX+s*.14*prone,
        cos(angleDown)*heightFromPivot+sin(angleDown)*forwardFromPivot,
        -sin(angleDown)*heightFromPivot+cos(angleDown)*forwardFromPivot)
      pole.set(s*(.18+.24*alarm)+dx*run*.38,0,-1)
      solve(thigh,shin,start,end,pole,.42,.427)
      shoe.position.copy(end)
    }
    kick*=Math.exp(-dt*23)
    hit*=Math.exp(-dt*9)
    return fall
  }
  return {root,weapon,limbs,quality,update,fire(){kick=1;follow=.45},impact(){hit=1}}
}
