import { shape } from './prop.js'
import { reader, searchMotion } from './reader.js'
import { dressing } from './dressing.js'
import * as T from 'three'
import { eyepiece } from './eyepiece.js'
import { portShade } from './shadow.js'
import { boltStroke, drawAmount, reloadProgress, weapon as spec } from '../weapons.js'
import { handWeapon, component, orient } from './pose.js'

const {sin,cos,PI}=Math
const {smoothstep:smooth,damp}=T.MathUtils

function collimator(root,camera,{pier,pupil}) {
  const pane=eyepiece(pier,pupil)
  root.add(pane.glass)
  // Keep the red centre at a fixed angle with just enough coverage for
  // the smallest buffer. A hard ring can replace the whole head of a
  // 47 m silhouette, or miss every sample between two scanlines.
  const coverage={value:0},size=new T.Vector2()
  const dot=new T.Mesh(new T.CircleGeometry(.0012,20),new T.ShaderMaterial({
    transparent:true,depthTest:false,depthWrite:false,toneMapped:false,
    uniforms:{coverage},
    vertexShader:`
      varying vec2 axis;
      void main(){
        axis=position.xy*1000.;
        gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);
      }`,
    fragmentShader:`
      varying vec2 axis;
      uniform float coverage;
      void main(){
        float pixel=max(.0001,length(dFdx(axis)));
        float d=length(axis)/pixel;
        // At a low sample density a red core can fall exactly between
        // four pixels. Carry its light into the adjacent samples, then
        // taper back to the angular dot at native resolution.
        float small=smoothstep(.075,.162,pixel);
        float light=max(1.,.169/pixel);
        // Keep the point narrow enough for a far silhouette. When the
        // entire buffer is downsampled, light up neighbouring samples.
        light=max(light,max(coverage,1.+.34*smoothstep(0.,1.,coverage)));
        float edge=max(max(.75,.083/pixel),.58*coverage);
        float red=1.-smoothstep(light-.48,light+.48,d);
        float core=1.-smoothstep(.25*light-.29,.46*light+.29,d);
        core=mix(core,1.-smoothstep(.33,1.06,d),.91*small);
        float ring=1.-smoothstep(light+edge-.53,light+edge+.53,d);
        core=max(core,1.-smoothstep(.25*coverage,.68*coverage+.04,d));
        vec3 ink=mix(vec3(.041,.004,.002),vec3(1.,.044,.005),red);
        gl_FragColor=vec4(mix(ink,vec3(1.,.646,.222)+vec3(0.,.316,.222)*min(1.,coverage),core),ring*(.64+.36*red+.10*small*(1.-red)));
        #include <colorspace_fragment>
      }`
  }))
  // Angular dots can disappear between samples in a short landscape
  // viewport. Taper the minimum in CSS pixels as the view gets taller.
  dot.onBeforeRender=renderer=>{
    const h=renderer.getSize(size).y
    coverage.value=(1-smooth(h,420,680))*renderer.getPixelRatio()*1.32
  }
  dot.renderOrder=10
  dot.position.z=-.084
  camera.add(dot)
  return {dot,cut:pane.cut,relief:pane.relief}
}

// The mid-detail mesh simplifier drops the sub-millimetre inlays.
// Preserve their model-space seats from artwork/rig/cinder.py. Keep
// them part of the receiver, not the camera or the projected dot.
function sightInlays(material){
  const marks=new T.Mesh(shape((box,add)=>{
    box(0,-.024,.03455,.009,.00114,.0006,0xff8736,0,10)
    for(const s of [-1,1]){
      box(s*.0011,.02525,.02007,.003,.00082,.0005,0xb1b4a1,s*.506,3)
      box(s*.006,.025,.02007,.003,.00074,.0005,0x848f93,0,4)
    }
    // Connect each run of the original AR-30 stencil. Keeping just
    // the ink face avoids both internal seams and tiny side triangles.
    const letters=['010101111101101','110101110101101','000000111000000',
      '111001111001111','111101101101111']
    letters.forEach((glyph,i)=>{
      for(let y=0;y<5;y++){
        const row=glyph.slice(y*3,y*3+3)
        for(const span of row.matchAll(/1+/g)){
          const n=span[0].length
          const z=-.036+.007*i+.00155*(span.index+(n-1)*.5)
          const ink=new T.PlaneGeometry(.00155*n,.00155).rotateY(-Math.PI*.5)
          add(ink,0xc4bea1,-.02724,-.062-.00155*y,z,0,3)
        }
      }
    })
  }),material)
  marks.name='Sight inlays'
  return marks
}

export function viewWeapon(camera,parts,material,light=false) {
  const mount=new T.Group()
  // Real perspective within the collision envelope of the local camera.
  mount.scale.setScalar(.32)
  camera.add(mount)
  const weapon=handWeapon(parts,material,mount)
  const gun=weapon.root
  const marks=light?sightInlays(material):null
  if(marks)gun.add(marks)
  const treat=dressing(mount,material),scanner=reader(mount,material)
  const magazine=gun.getObjectByName('Magazine')
  const spare=component(parts,material,gun,'Magazine')
  spare.name='Spare'
  spare.visible=false
  // Two strips of cloth tape distinguish the spare as it comes out of
  // the pouch. The two magazines share geometry, never the loaded state.
  const tape=new T.MeshStandardMaterial({color:0xc98c32,roughness:.82})
  const strip=new T.BoxGeometry(.0398,.006,.074)
  for(const y of [-.23,-.24]){
    const mark=new T.Mesh(strip,tape)
    mark.position.set(0,y,-.096+(y+.23)*.33)
    mark.rotation.x=.31
    spare.add(mark)
  }
  const reaching=searchMotion()
  const carry=new T.Vector3(),inverse=new T.Quaternion()
  let fresh=false,exchanged=false
  const arms=['ForeL','ForeR'].map(name=>component(parts,material,mount,name))
  const sleeves=['UpperL','UpperR'].map(name=>component(parts,material,mount,name))
  const {dot,cut,relief:coating}=collimator(gun,camera,material.userData)
  let selected='ar'
  function select(id){
    const model=spec(id)
    if(selected===model.id)return
    selected=model.id
    weapon.equip(selected)
    spare.geometry=magazine.geometry
    exchanged=fresh=false
    kickTime=1
    const long=selected==='sr',short=selected==='smg'
    cut(selected)
    if(marks)marks.visible=selected==='ar'
    tape.color.setHex(short?0x328a7b:long?0xc3bd9a:0xc98c32)
    spare.children.forEach((mark,i)=>{
      const y=(long?-.18:short?-.225:-.23)-i*.01
      mark.position.set(0,y,long?-.08:short?-.074:-.096+(y+.23)*.33)
      mark.scale.set(long?1.16:short?1.04:1,1,long?1.11:short?.77:1)
      mark.rotation.x=long||short?0:.31
    })
  }
  const shoulder=new T.Vector3(),elbow=new T.Vector3(),lens=new T.Vector3()
  let kick=0, stride=0, pace=0, sprint=0, kickTime=.3, changing=false
  let lastYaw,lastPitch,lagX=0,lagY=0,impact=0,eyeGuard=null
  const gaze=new T.Vector3()
  const fromRig=new T.Matrix4(),reference=new T.Matrix4(),turn=new T.Quaternion(),arm=new T.Vector3()
  function update(dt,t,p,ads,shot,hidden=false,hurt=false,frame={},unit=null,lag=0) {
    const {fall=0,link=0}=frame
    select(p.weapon)
    const long=selected==='sr',short=selected==='smg'
    const cycle=boltStroke(p)
    if(shot)kickTime=lag
    // kickTime includes the last sampled interval. A longer gap
    // immediately after ignition must also return the slide to battery.
    else kickTime=Math.max(kickTime,dt)
    kick=Math.exp(-kickTime*(long?14:short?29:23))
    kickTime+=dt
    pace=damp(pace,p.moving?1:0,14,dt)
    sprint=damp(sprint,p.sprint?1:0,10,dt)
    stride+=dt*(9+6*sprint)
    const r=reloadProgress(p)
    const reload=smooth(r,0,.19)-smooth(r,.77,1)
    changing=reload>.01
    const heal=p.healPose ?? (p.heal?Math.min(1,p.heal*4,(2-p.heal)*4):0)
    const scan=reaching(p.search,dt,hidden || heal || r || p.swap || shot || fall || p.ads)
    const check=smooth(scan.time,0,.193)-smooth(scan.time,.808,1)
    const lower=Math.max(heal,fall*2.5,.625*check,drawAmount(p)*1.98)
    // Centre the long glass before the field of view narrows to the full
    // reticle. The housing stays opaque throughout the motion.
    const zoom=(long?smooth(ads,0,.84):ads)*(1-reload)*Math.max(0,1-lower)
    const loose=1-zoom
    // The stock leads the barrel a little on a fast turn. Sample the
    // actual camera (also in a room), release at the sight, and never
    // write to the simulation angles. Suppress discontinuities on cuts.
    camera.getWorldDirection(gaze)
    const shade=material.userData.sunShade
    if(shade && !hidden){
      // Average across the forearm and barrel, retaining the ambient sky,
      // the quay bounce and the local firing flash in a container's shade.
      const {x,y,z}=camera.position
      const sample=d=>portShade(x+gaze.x*d,y+gaze.y*d-.088,z+gaze.z*d)
      shade.value=.689*(.31*sample(.14)+.45*sample(.38)+.24*sample(.67))
    }
    const yaw=Math.atan2(gaze.x,-gaze.z),pitch=Math.asin(T.MathUtils.clamp(gaze.y,-1,1))
    const dx=yaw-(lastYaw??yaw),dy=pitch-(lastPitch??pitch)
    const damped=(v,d)=>damp(v,T.MathUtils.clamp(d/Math.max(dt,.012),-3.7,3.7),13,dt)
    lagX=hidden?0:damped(lagX,Math.atan2(sin(dx),cos(dx)))
    lagY=hidden?0:damped(lagY,dy)
    lastYaw=hidden?undefined:yaw
    lastPitch=hidden?undefined:pitch
    const drift=loose*loose*(1-reload)*(1-cycle)*(long?1:short?.65:.81)
    impact=hurt?1:impact*Math.exp(-dt*13)
    const flinch=impact*loose
    const bob=loose*(sin(2*t)*.0024+pace*.007*sin(stride*2))
    const side=Math.min(1,camera.aspect*.93)
    const recoil=kick*(1-zoom*.71)*(long?1.44:short?.68:1)
    // Seat the eye bell at 15.2 cm. Its 24 mm exit radius then occupies
    // the same angle as the live circular reticle at four-power zoom.
    const relief=long?.065*smooth(zoom,.21,.95):0
    gun.position.set(
      loose*(.139*side+.012*pace*cos(stride))+reload*.032-.124*cycle-.006*lagX*drift,
      loose*(-.104-.034*sprint)+bob-lower*.208+reload*.024+.028*cycle-.006*lagY*drift-.011*flinch,
      -.216-relief-loose*(short?.075:.096)+recoil*.037-reload*.094-.132*cycle
    )
    gun.rotation.set(
      loose*.111+recoil*.072-lower*.38-reload*.184-sprint*.157-.019*lagY*drift-.025*flinch,
      loose*.175*side+reload*.12+sprint*.201+.012*lagX*drift,
      -loose*.07-reload*1.05+bob*1.23+sprint*.14+.68*cycle-.21*lower-.032*lagX*drift-.06*flinch,'YXZ'
    )
    // Sling the stock to the left after the trigger hand has released.
    // The same registration point is used going into a shoulder view.
    const useKit=heal && !fall && !r && !p.swap && !shot && !hidden?heal:0
    const elapsed=2-(p.heal||0)
    const sheath=useKit*(smooth(elapsed,.31,.535)-smooth(elapsed,1.67,1.89))
    gun.position.x-=.115*sheath
    gun.position.y-=.31*sheath
    // A short hit on the deck may project well below the centre of an
    // offset camera. Aim the compact pose along that ray, too, before
    // blending with the shouldered stock. It never changes the shot.
    if(link>0 && (frame.x || frame.y)){
      const m=camera.projectionMatrix.elements
      arm.set(frame.x/m[0],frame.y/m[5],-1).normalize()
      turn.setFromUnitVectors(gaze.set(0,0,-1),arm)
      gun.position.applyQuaternion(turn)
      gun.quaternion.premultiply(turn)
    }
    // Seat the same stock under both cameras. Start at the world rig's
    // true mount in eye space and finish at the compact viewmodel mount.
    let weight=0
    if(link>0){
      unit.root.updateMatrix()
      fromRig.multiplyMatrices(camera.matrixWorldInverse,unit.root.matrix)
      reference.multiplyMatrices(fromRig,unit.weapon.root.matrix)
      // Interpolate the projected sight, accounting for the different
      // distances to the eye. Linear depth would save almost the entire
      // screen movement for the final frame at the stock.
      arm.setFromMatrixPosition(reference)
      const near=-.32*gun.position.z,far=Math.max(.075,-arm.z)
      weight=link*near/(link*near+(1-link)*far)
      gun.position.multiplyScalar(.32).lerp(arm,weight).divideScalar(.32+.68*weight)
      gun.quaternion.slerp(turn.setFromRotationMatrix(reference),weight)
    }
    mount.scale.setScalar(.32+.68*weight)
    if(material.userData.focus)
      material.userData.focus.value=long?0:smooth(zoom,.26,.59)*(1-smooth(zoom,.892,.985))
    eyeGuard=null
    if(material.userData.pupil){
      const pupil=material.userData.pupil.value
      pupil.z=0
      if(long && !hidden && !link && zoom>.36){
        // Angular coordinates in the camera's local frame. The aperture
        // follows the moving eye bell even while the rifle is canted.
        lens.set(0,0,.129).applyQuaternion(gun.quaternion).add(gun.position)
        const eye=smooth(zoom,.36,.94)
        pupil.set(lens.x,lens.y,.024*eye).multiplyScalar(-1/lens.z)
        coating.value=.28-.18*eye
        const fade=smooth(ads,.363,.856)*smooth(zoom,.42,.76)
        if(fade>0){
          const m=camera.projectionMatrix.elements
          eyeGuard={x:.5+.5*m[0]*pupil.x,y:.5-.5*m[5]*pupil.y,r:.5*m[5]*pupil.z,fade}
        }
      }else if(long)coating.value=.28
    }
    mount.visible=!hidden
    // The sight can still be in front of the eye during a quick re-press.
    // Keep the spread reticle until the shot itself has settled.
    dot.visible=mount.visible && !long && !link && zoom>.9 && !!p.ads && p.steady>=1
    // Retain the outgoing magazine below the camera. The support hand
    // follows both paths, including while the loaded mesh changes.
    const stow=smooth(r,.391,.46)-smooth(r,.485,.568)
    if(!r)exchanged=false
    if(!exchanged && r>=.47) {
      fresh=!fresh
      exchanged=true
    }
    // The shoulder rig keeps the exchange at the chest. Ease out the
    // additional below-frame reach before the registration point.
    carry.set((.015-.094*smooth(r,.426,.523))*stow,-.214*stow,.086*stow)
      .applyQuaternion(inverse.copy(gun.quaternion).invert()).multiplyScalar(1-weight)
    weapon.update(r,kick,carry,p)
    treat.update(weapon,elapsed,useKit,flinch,weight?unit.bandage?.():null,weight,fromRig,mount.scale.x)
    const other=weight?unit.reader?.()?.poseHand:null
    scanner.update(weapon,scan,check,lagX,flinch,other?.amount?other:null,weight,fromRig,mount.scale.x,p.search)
    spare.position.copy(magazine.position)
    spare.visible=fresh
    magazine.visible=!fresh
    for(let i=0;i<2;i++) {
      const wrist=weapon.wrists[i]
      sleeves[i].visible=link>0
      elbow.set(i?.345:-.278,-.44,.015).sub(wrist).setLength(.28).add(wrist)
      if(link>0){
        const limb=unit.limbs[i]
        arm.subVectors(limb.fore.position,unit.weapon.wrists[i]).transformDirection(fromRig)
        elbow.sub(wrist).lerp(arm.multiplyScalar(.28),weight).setLength(.28).add(wrist)
        // A wide, steep view can see past the elbow. Follow the forearm
        // with the actual upper sleeve, from the moving collar to the cuff.
        arm.copy(limb.upper.position).applyMatrix4(fromRig)
        shoulder.set(i?.211:-.211,-.205,.065).multiplyScalar(.32)
          .lerp(arm,weight).divideScalar(mount.scale.x)
        if(!frame.passing)shoulder.y=Math.min(shoulder.y,shoulder.z/camera.projectionMatrix.elements[5]-.116)
        orient(sleeves[i],shoulder,elbow,.306)
      }
      orient(arms[i],elbow,wrist,.28)
    }
  }
  return {mount,muzzle:weapon.muzzle,weapon,dot,update,eyeGuard:()=>eyeGuard,reloading:()=>changing}
}
