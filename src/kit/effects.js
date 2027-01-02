import * as T from 'three'
import { spentCases } from './brass.js'
import { ignition, plume, scars } from './particles.js'

const UP = new T.Vector3(0, 1, 0)
const FLASH_TIME=.024

// Allow a new shot one visible sample on the 30 Hz room clock.
export const shotLag=(elapsed)=>Math.max(0,elapsed-1/30-1e-6)

// Shared radial falloff for contact shadows and optics.
export function radialMap() {
  const size = 64, bytes = new Uint8Array(size * size * 4).fill(255)
  for (let i = 0; i < size * size; i++) {
    const u = (i % size + 0.5) / 32 - 1, v = (Math.floor(i / size) + 0.5) / 32 - 1
    bytes[i * 4 + 3] = 255 * Math.max(0, 1 - u*u - v*v) ** 2
  }
  const texture = new T.DataTexture(bytes, size, size)
  texture.magFilter = texture.minFilter = T.LinearFilter
  texture.needsUpdate = true
  return texture
}

// A bounded pool for bright short tracers, sparks and muzzle light. All
// streaks share one instanced draw. No physics or damage is decided here.
export function effects(world,finish) {
  // Three's default sprite quad is global. Each renderer that draws it
  // registers a dispose listener holding its WebGL context. Own one quad
  // per raid, including the warm-up copies made by Object3D.clone().
  let quad
  class Sprite extends T.Sprite {
    constructor(material) {
      super(material)
      quad??=this.geometry.clone()
      this.geometry=quad
    }
  }
  const flame=ignition(),fog=plume()
  const burstLight=new T.PointLight(0xffa548,0,2.4,2)
  world.add(burstLight)
  // Shot events use absolute actor IDs. Both operators (0–1) and all
  // eight guards (2–9) can have an active muzzle flash in the same frame.
  const flares = Array.from({length:2+8},()=>{
    const sprite=new Sprite(new T.SpriteMaterial({
      map:flame,color:0xffedcf,blending:T.AdditiveBlending,depthWrite:false,fog:false,
    }))
    sprite.name='Muzzle flash'
    // The luminous gas extends in front of the muzzle. Give its
    // billboard a shallow depth while retaining the centre of the bore
    // and the regular occlusion test against cover.
    const plumeAxis=new T.Vector3()
    sprite.material.onBeforeCompile=shader=>{
      shader.uniforms.plumeAxis={value:plumeAxis}
      shader.vertexShader='uniform vec3 plumeAxis;\n'+shader.vertexShader.replace(
        'mvPosition.xy += rotatedPosition;',`
        // Project a short jet along the bore, stretching the turbulent
        // envelope laterally when seen off-axis. Looking into the muzzle
        // keeps the bulb round. The emitter still follows the receiver.
        vec3 jet=mat3(viewMatrix)*plumeAxis;
        vec2 throwXY=jet.xy-jet.z*mvPosition.xy/min(-.05,mvPosition.z);
        vec2 along=throwXY/max(.0001,length(throwXY));
        float side=min(1.,length(throwXY)/max(.001,scale.x*.11));
        mvPosition.xy+=rotatedPosition+throwXY+
          along*(dot(along,rotatedPosition)*.96*side);
        mvPosition.xyz*=1.-min(.018,.034*scale.x)/max(.05,-mvPosition.z);
        `)
    }
    world.add(sprite)
    sprite.visible=false
    return {sprite,plumeAxis,ttl:0}
  })
  const {shapes,material}=spentCases(finish)
  const cases=Array.from({length:12},()=>{
    const mesh=new T.Mesh(shapes.ar,material)
    mesh.name='Ejected brass'
    mesh.visible=false
    world.add(mesh)
    return {mesh,v:new T.Vector3(),axis:new T.Vector3(),age:0}
  })
  const smoke=Array.from({length:20},()=>{
    const puff=new Sprite(new T.SpriteMaterial({map:fog,color:0xe4e1d5,transparent:true,depthWrite:false}))
    puff.name='Drift'
    puff.visible=false
    world.add(puff)
    return {puff,age:0,v:new T.Vector3()}
  })
  const rotation=new T.Quaternion(),eject=new T.Quaternion().setFromAxisAngle(new T.Vector3(1,0,0),-Math.PI/2)
  let nextCase=0,nextCloud=0
  // Taper and darken both ends of the tiny incandescent streaks. Even
  // when seen sideways the muzzle jets shouldn't look like solid rods.
  const dart=new T.CylinderGeometry(.41,1,1,4,2)
  const heat=[]
  for(let i=0;i<dart.attributes.position.count;i++){
    const y=dart.attributes.position.getY(i)
    const a=y<0?.12:y>0?.29:1
    heat.push(a,a**1.47,a**1.86)
  }
  dart.setAttribute('color',new T.Float32BufferAttribute(heat,3))
  const rays = new T.InstancedMesh(dart,
    new T.MeshBasicMaterial({ transparent:true, vertexColors:true, depthWrite:false, blending:T.AdditiveBlending }),216)
  rays.frustumCulled = false
  rays.instanceMatrix.setUsage(T.DynamicDrawUsage)
  rays.name='Traces'
  world.add(rays)
  const mark=scars(world)
  const records = Array.from({length: rays.count}, () => ({
    ttl: 0, start: new T.Vector3(), delta: new T.Vector3(), color: new T.Color(),
  }))
  const gleam = new T.Color()
  const scratch = new T.Object3D(), dir = new T.Vector3(), offset = new T.Vector3()
  let next = 0
  function line(start, delta, color, size, duration, spark, streak = false, age = 0, energy = 1) {
    if(duration<=age)return
    const entry = records[next++ % records.length]
    entry.fresh=true
    entry.start.copy(start)
    entry.delta.copy(delta)
    entry.size = size
    entry.duration = duration
    entry.ttl = duration-age
    entry.spark = spark
    entry.streak = streak
    entry.color.set(color).multiplyScalar(energy)
  }
  function cloud(at,color,size,alpha,life,dx,dy,dz,dust=false,age=0) {
    if(life<=age)return
    const c=smoke[nextCloud++%smoke.length]
    c.fresh=true
    c.size=size
    c.start=life
    c.age=life-age
    c.alpha=alpha
    c.dust=dust
    c.v.set(dx,dy,dz)
    c.puff.position.copy(at).addScaledVector(c.v,age)
    c.puff.material.rotation=nextCloud*2.21
    c.puff.material.color.set(color)
  }

  function fire(e, muzzle, local, ads, hitViewer=false, scope=false, now=e.t, dt=0) {
    // A slow display can receive a whole burst at once. Give a fresh
    // discharge one sample, then age the backlog instead of stacking it
    // at full strength. The scorch mark still belongs to every impact.
    const elapsed=e.t==null?0:Math.max(0,now-e.t)
    const age=shotLag(elapsed)
    const exposure=1/Math.max(1,dt*24)
    const flare = flares[e.who]
    // At low refresh one packet may contain several rounds. Keep the
    // tap visible. For a running burst use the last discharge's age.
    if(!flare.fresh){
      // Count missed samples once per presented packet. Two rounds in
      // one update still own only one flash and one lighting impulse.
      const gap=e.t-flare.firedAt
      flare.continues=gap>0 && gap<.145 && flare.family===muzzle.parent.name
      flare.locked=flare.continues && flare.sprite.visible && flare.onPeak
      flare.missed=flare.continues && !flare.sprite.visible ? (flare.missed||0)+1 : 0
    }
    flare.firedAt=e.t
    const decay=flare.continues?T.MathUtils.smoothstep(dt,1/24,1/16):0
    // A 15 Hz display can sample the 15 rps gun exactly at every peak.
    // Integrate over part of the shutter when the last peak still fills
    // the screen. The glow varies with the same phase as the gas jets.
    const phase=.5+.5*Math.cos(2.4*(e.id||0))
    flare.onPeak=elapsed<.006
    const shutter=flare.locked && flare.onPeak?(.011+.021*phase):0
    let flashAge=T.MathUtils.lerp(age,Math.max(elapsed,shutter),decay)
    // At 8 Hz a 15 rps burst can repeatedly miss the 24 ms hot phase.
    // If two consecutive frames saw none, integrate a little of the newest
    // discharge. Don't replay old events, or add heat to an empty frame.
    if(flare.missed>=2 && dt>=1/12 && dt<=.22 && elapsed<.064 && flashAge>=FLASH_TIME)
      flashAge=.014+.003*phase
    const origin = muzzle.getWorldPosition(flare.sprite.position)
    flare.mount=muzzle
    const long=e.weapon==='sr',short=e.weapon==='smg'
    const scale=muzzle.getWorldScale(offset).x,seat=T.MathUtils.clamp((scale-.32)/.68,0,1)
    const power=long?1.38:short?.81:1
    const hidden=scope && local
    flare.local=local
    flare.family=muzzle.parent.name
    flare.ads=ads
    flare.power=power
    flare.fresh=true
    flare.ttl=hidden?0:FLASH_TIME-flashAge
    // Share excess exposure between the diameter and the brightness
    // of the gas. Dim the spill, but keep a tight amber core. The same
    // round has the same profile for both observers.
    flare.exposure=exposure
    flare.glow=exposure**.2*(1-.51*(1-exposure)*phase)
    flare.radius=Math.sqrt(exposure/flare.glow)
    flare.sprite.material.rotation=2.39996*(e.id||0)
    muzzle.getWorldQuaternion(rotation)
    const shell=cases[nextCase++%cases.length]
    shell.age=.49
    shell.delay=long?.29:0
    shell.expires=e.t+shell.delay+shell.age
    // update() advances a full frame. On catch-up, start each case
    // at its own port opening, including a delayed bolt action.
    if(e.t!=null && (dt>1/24 || age>0))shell.delay+=dt-elapsed
    shell.mount=muzzle
    shell.family=muzzle.parent.name
    shell.who=e.who
    shell.tight=local && !long?T.MathUtils.smoothstep(ads,.34,1):0
    // The local port follows the receiver, then the case is free in
    // world space. Use the event number so two views share the tumble.
    const phi=2.4*(e.id??nextCase),c=Math.cos(phi),s=Math.sin(phi)
    shell.mesh.geometry=shapes[e.weapon]||shapes.ar
    shell.v.set(1.24+.16*c,1.18+.26*s,.17+.073*c)
    shell.spin=27+4*s
    shell.axis.set(.32+1.25*s,.24*c,.86+.36*c).normalize()
    if(!hidden)cloud(origin,0xc3c9c9,power*scale*(1+.4*seat),T.MathUtils.lerp(.245-.148*ads,.36,seat),
      long?.63:.46,.147*scale,.402*scale,-.016,false,age)
    for(let i=0;i<(hidden?0:local && ads>.7?3:5);i++){
      const a=i*2.39996+phi
      const length=.054+.081*Math.sin(a*2.71)**2
      const scatter=.014+.029*Math.cos(a+phi)**2
      offset.set(Math.cos(a)*scatter,Math.sin(a)*scatter*.84,-length)
        .applyQuaternion(rotation).multiplyScalar(scale)
      line(origin,offset,i%2?0xff7920:0xffca67,(local&&ads>.7?.00185:.00325)*scale*power,.018,false,false,flashAge,exposure)
    }
    const end = new T.Vector3(e.x, e.y, e.z)
    dir.subVectors(end, origin)
    const length = dir.length()
    if (length > 1 && !hidden) {
      // Leave the near-camera part of the ray clear of the sight.
      offset.copy(origin).addScaledVector(dir, Math.min(.45, .85 / length))
      // Only a short moving part of the trajectory catches the light.
      // Fade the tail before it can pass through the player's near plane.
      dir.subVectors(end,offset)
      if(!local)dir.multiplyScalar(Math.max(0,1-1.15/dir.length()))
      if(dir.lengthSq()>.2)line(offset,dir,long?0xffd6a0:0xffba70,(local && ads>.7?.0037:.008)*power,long?.105:.076,false,true,age)
    }
    // A hit on the viewer already has a HUD and sound response. Its
    // contact is inside the first-person near field, not a distant surface.
    if(!hitViewer && e.hit!=='air' && length<90 && length>.7 && e.y>-.1){
      const metal=e.hit==='steel',fabric=e.hit==='cloth',earth=e.hit==='ground'
      mark(e)
      const n=fabric?(e.head?9:5):metal?14:e.damage?10:5
      if(e.hit) {
        // Keep the densest smoke away from the sight centre after a hit.
        const color=metal?0xbfcbc8:fabric?0xb3a180:earth?0xb7ac97:0xe5d9bf
        const size=(fabric?.48:metal?.65:.96)*power
        cloud(end,color,size,fabric?.41:.82,.47,(e.nx||0)*.33,.29,(e.nz||0)*.33,true,age)
        if(!fabric)cloud(end,color,size*.78,.46,.72,(e.nx||0)*.48+.12,.45,(e.nz||0)*.48,true,age)
      }
      for(let i=0;i<n;i++){
        const a=i*2.39996+(e.id||0)*.81, speed=.42+.56*Math.abs(Math.sin(a*.61))
        dir.set(Math.cos(a)+(e.nx||0)*.78,.17+Math.cos(a*3.36)+(e.ny||0),Math.sin(a)+(e.nz||0)*.78)
        if(e.nx)dir.x=e.nx*Math.abs(dir.x)
        if(e.nz)dir.z=e.nz*Math.abs(dir.z)
        dir.multiplyScalar(speed*(fabric?.29:metal?.94:.52)*power)
        const tone=metal?(i%3?0xffaa32:0xfff5ce):
          fabric?(e.head?0xffcc73:0xaa916f):0xb3aa92
        line(end,dir,tone,(metal?.0067:fabric?.01:.013)*power,.101+speed*(metal?.18:.095),true,false,age)
      }
    }
  }
  // A burst can straddle the transition between the world rig and the
  // viewmodel. The flash and a delayed case follow the live receiver.
  function follow(index,muzzle){
    if(!muzzle)return
    flares[index].mount=muzzle
    for(const c of cases)if(c.who===index && c.mount)c.mount=muzzle
  }
  function update(dt,eye,state,scoped=false) {
    if(state)mark.follow(state)
    // Smoke and sparks drift in world space, but the incandescent core
    // belongs on the moving barrel, even during a rapid turn or sprint.
    burstLight.intensity=0
    let closest=Infinity
    for (const data of flares) {
      const {sprite}=data
      // dt describes the interval that just ended. It applies to
      // existing effects only. A newly queued shot is already aged.
      if(!data.fresh && data.ttl>0)data.ttl-=dt
      data.fresh=false
      if(data.ttl>0 && (data.family!==data.mount.parent.name ||
          (scoped && data.local)))data.ttl=0
      sprite.visible=data.ttl>0
      if (sprite.visible) {
        data.mount.getWorldPosition(sprite.position)
        const strength=data.ttl/FLASH_TIME
        const scale=data.mount.getWorldScale(offset).x
        const seat=T.MathUtils.clamp((scale-.32)/.68,0,1)
        data.mount.getWorldQuaternion(rotation)
        // The compact first-person mount is close enough for the
        // projected hot core to cover a whole target at hip level.
        // Tighten only that plume. Keep the room pulse and lit receiver.
        const hip=(1-seat)*(1-data.ads)
        const vent=scale*(.078-.034*seat-.042*hip)*data.power*data.radius
        data.plumeAxis.set(0,0,-vent).applyQuaternion(rotation)
        const distance=eye?sprite.position.distanceToSquared(eye):1
        const range=T.MathUtils.smoothstep(distance,2.25,55)
        const diameter=T.MathUtils.lerp(.07-.021*data.ads,.325+.206*range,seat)
        sprite.scale.setScalar(diameter*data.power*Math.sqrt(strength)*data.radius)
        sprite.material.opacity=(.75+.21*range)*data.glow
        if(distance<closest){
          closest=distance
          burstLight.position.copy(sprite.position)
          burstLight.intensity=T.MathUtils.lerp(.054,1.85,seat)*data.power*strength*data.exposure
          burstLight.distance=T.MathUtils.lerp(.49,2.7,seat)
        }
      }
    }
    for(const obj of cases) {
      obj.mesh.visible=false
      if(obj.age<=0 || obj.expires<=state?.time)continue
      let elapsed=dt
      if(obj.mount){
        if(obj.mount.parent.name!==obj.family){obj.age=0;continue}
        obj.delay-=dt
        if(obj.delay>0)continue
        // A delayed bolt may open mid-frame. Only the remaining time
        // belongs to the free flight, even at low presentation rates.
        elapsed=-obj.delay
        obj.mount.getWorldQuaternion(rotation)
        obj.mount.parent.localToWorld(obj.mesh.position.set(.041,-.067,-.008))
        obj.scale=obj.mount.getWorldScale(offset).x
        // The compressed first-person camera sits within a handspan
        // of the port. Compensate its perspective only at the sight.
        const tight=obj.tight*(1-T.MathUtils.smoothstep(obj.scale,.32,.6))
        obj.mesh.scale.setScalar(.96*obj.scale*(1-.276*tight))
        obj.v.z-=.246*tight
        obj.mesh.quaternion.copy(rotation).multiply(eject)
        obj.v.multiplyScalar(obj.scale).applyQuaternion(rotation)
        obj.mount=null
      }
      // The viewer's spent brass is outside the optical path. Never
      // magnify a near-camera case on the first draw after a long stall.
      obj.mesh.visible=!(obj.scale<.999 && scoped)
      elapsed=Math.min(elapsed,obj.age)
      obj.mesh.position.addScaledVector(obj.v,elapsed)
      obj.mesh.position.y-=4.905*elapsed*elapsed*obj.scale
      obj.v.y-=elapsed*9.81*obj.scale
      obj.mesh.rotateOnAxis(obj.axis,elapsed*obj.spin)
      obj.age-=elapsed
    }
    for(const obj of smoke) {
      if(!obj.fresh && obj.age>0)obj.age-=dt
      obj.fresh=false
      obj.puff.visible=obj.age>0
      if(!obj.puff.visible)continue
      if(obj.dust && eye && obj.puff.position.distanceToSquared(eye)<.75){
        obj.puff.visible=false
        obj.age=0
        continue
      }
      const t=1-obj.age/obj.start
      obj.puff.scale.setScalar((.32+1.18*Math.sqrt(t))*obj.size)
      obj.puff.material.opacity=obj.alpha*(1-t)**1.6
      obj.puff.material.rotation+=dt*.62
      obj.puff.position.addScaledVector(obj.v,Math.min(.05,dt))
    }
    let count = 0
    for (const ray of records) {
      if(ray.ttl<=0)continue
      if(!ray.fresh)ray.ttl-=dt
      ray.fresh=false
      if(ray.ttl<=0)continue
      // A near miss against cover can also send a splinter into the lens.
      if(ray.spark && eye && ray.start.distanceToSquared(eye)<1.15**2) {
        ray.ttl=0
        continue
      }
      const t = 1 - ray.ttl / ray.duration, radius = ray.size * (1 - t)
      const length=ray.delta.length()
      const fraction=ray.streak?Math.min(.36,2.47/length):ray.spark?.148-.091*t:1
      // Sparks start on the struck side of the surface, move out fast,
      // then cool and drop. No segment passes back through the impact.
      const flight=ray.streak?.17+t*.83:ray.spark?t*(1.66-.66*t):.5
      const position=fraction*.5+flight*(1-fraction)
      scratch.position.copy(ray.start).addScaledVector(ray.delta,position)
      if(ray.spark)scratch.position.y-=4.905*(ray.duration*t)**2
      scratch.quaternion.setFromUnitVectors(UP, dir.copy(ray.delta).normalize())
      gleam.copy(ray.color)
      if(!ray.streak)gleam.multiplyScalar(ray.spark?.68*(1-t)**1.12:.184)
      // Fade short tracers near the eye. The closest part, not the centre,
      // controls brightness when an incoming near miss crosses the frame.
      let segment=length*fraction
      if(ray.streak){
        // Cap apparent length through both the open camera and the long
        // sight. A world-space metre of streak can fill the whole lens.
        if(eye)segment=Math.min(segment,scratch.position.distanceTo(eye)*(scoped?.064:.235))
        const half=segment*.5
        const rel=eye && offset.subVectors(scratch.position,eye)
        if(rel)rel.addScaledVector(dir,T.MathUtils.clamp(-rel.dot(dir),-half,half))
        const fade=rel?T.MathUtils.smoothstep(rel.length(),.48,5.8):1
        gleam.multiplyScalar((.019+.45*fade)*(1-.72*t))
      }
      scratch.scale.set(radius,segment,radius)
      scratch.updateMatrix()
      rays.setMatrixAt(count, scratch.matrix)
      rays.setColorAt(count++, gleam)
    }
    rays.count = count
    rays.visible = count > 0
    if (count) rays.instanceMatrix.needsUpdate = rays.instanceColor.needsUpdate = true
  }
  // Run the firing materials with the same camera, lighting, depth
  // and target as the first frame. Do not sample the live particle pools
  // or fire a dummy round. A spent case and at least two wisps exercise
  // both the opaque and overlapping transparent paths.
  function samplesForShot(){
    const overlay=new T.Group()
    const samples=[flares[0].sprite,smoke[0].puff,smoke[1].puff,cases[0].mesh,rays,mark.mesh]
    for(const [index,source] of samples.entries()){
      const piece=source.clone()
      piece.visible=true
      piece.frustumCulled=false
      piece.position.set((index-2)*.062,0,-.36-index*.021)
      piece.scale.setScalar(source===cases[0].mesh?3:.068)
      if(source===rays)piece.rotation.x=.7
      if(piece.isInstancedMesh){
        piece.count=source===rays?15:1
        for(let i=0;i<piece.count;i++){
          piece.setMatrixAt(i,new T.Matrix4().makeTranslation(i*.14,.05*i,0))
          if(source===rays)piece.setColorAt(i,new T.Color())
        }
      }
      overlay.add(piece)
    }
    return overlay
  }
  function release(overlay){
    overlay.removeFromParent()
    for(const piece of overlay.children)if(piece.isInstancedMesh)piece.dispose()
  }
  function prime(camera){
    const overlay=samplesForShot()
    camera.add(overlay)
    return ()=>release(overlay)
  }
  // Linking a program is not a draw. Submit the actual effect geometry
  // and blending modes once, on the canvas before it is shown. The small
  // staging scene shares fog and light variants but has no port passes,
  // live particles or shadow renders. The first world render clears it.
  function prepare(renderer,camera,scene,extras=[]){
    // Camera.clone() copies all children, including the first-person rig.
    const stage=new T.Scene(),eye=new T.PerspectiveCamera().copy(camera,false)
    stage.fog=scene.fog
    scene.traverseVisible(node=>{
      if(node.isLight && node.layers.test(camera.layers))stage.add(node.clone(false))
    })
    stage.add(eye)
    const overlay=samplesForShot()
    eye.add(overlay)
    for(const geometry of [shapes.smg,shapes.sr]){
      const shell=new T.Mesh(geometry,material)
      shell.position.set(geometry===shapes.smg?-.08:.08,.055,-.21)
      shell.scale.setScalar(3)
      overlay.add(shell)
    }
    for(const source of extras){
      const item=source.clone(false)
      item.visible=true
      item.frustumCulled=false
      // Detached floor patches and pack markers start at the eye origin.
      if(!item.position.z)item.position.z=-1
      overlay.add(item)
    }
    const viewport=renderer.getViewport(new T.Vector4()),rect=renderer.getScissor(new T.Vector4())
    const clipped=renderer.getScissorTest(),shadows=renderer.shadowMap
    const {autoUpdate,needsUpdate}=shadows
    try{
      shadows.autoUpdate=shadows.needsUpdate=false
      renderer.setViewport(0,0,32,32)
      renderer.setScissor(0,0,32,32)
      renderer.setScissorTest(true)
      renderer.render(stage,eye)
    }finally{
      shadows.autoUpdate=autoUpdate
      shadows.needsUpdate=needsUpdate
      renderer.setViewport(viewport)
      renderer.setScissor(rect)
      renderer.setScissorTest(clipped)
      release(overlay)
    }
  }
  return {update,follow,fire,burstLight,prime,prepare,shapes,Sprite}
}
