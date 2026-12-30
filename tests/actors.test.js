import test from 'node:test'
import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import { readKit } from '../src/kit/read.js'
import * as T from 'three'
import {presentation,magazineReadout,reloadPhase} from '../src/presentation.js'
import { operator } from '../src/kit/pose.js'
import { combatCamera } from '../src/camera.js'
import { createActors } from '../src/actors.js'
import { createGame, EYE, step } from '../src/sim.js'

// CPU scene-graph checks for TL-05. Lighting and readability still require a
// browser capture. Inspect the actual viewmodel instead of an ideal aim vector.
function checkSight(camera) {
  const ray = new T.Raycaster()
  ray.near = camera.near
  ray.setFromCamera({ x: 0, y: 0 }, camera)
  const hits = ray.intersectObject(camera, true)
  assert.ok(hits.every(({object}) => object.material.transparent), 'blocked line of sight')
  const circles = new Set(hits.map(hit => hit.object).filter(o => o.geometry.type === 'CircleGeometry'))
  assert.equal(circles.size, 2, 'ray must pass through the dot and sight glass')
  for (const mesh of circles) {
    const center = mesh.getWorldPosition(new T.Vector3()).project(camera)
    assert.ok(mesh.visible && Math.hypot(center.x, center.y) < 1e-6)
    assert.ok(Math.abs(center.z) <= 1, 'aiming element outside camera depth')
  }
}

async function load(low) {
  const read=async name=>{
    const b=await readFile(new URL('../src/kit/'+name+'.glb',import.meta.url))
    return readKit(b.buffer.slice(b.byteOffset,b.byteOffset+b.byteLength))
  }
  const medium=await read('field')
  return {medium,near:low?medium:await read('rig'),far:await read('far')}
}

test('TL-05: returning to the shoulder after a first-person run forgets both old footprints',async()=>{
  const kits=await load(false)
  for(const reduced of [false,true]){
    const game=createGame(1,23281),p=game.players[0]
    const scene=new T.Scene(),camera=new T.PerspectiveCamera(70,16/9,.025,480)
    scene.add(camera)
    const actors=createActors(scene,camera,{kits})
    const compose=combatCamera(camera),origin=p.z
    let hidden=false,shown=false
    // Start on the shoulder, walk five metres in first person, stop
    // and return to the unobstructed shoulder on the other end.
    for(let n=0;n<=78;n++){
      const t=n/30,dt=n?1/30:0
      if(n)for(let j=0;j<2;j++)step(game,[{forward:t>.6 && t<=1.6 ? 1 : 0}])
      const view={third:t<.4 || t>2,side:1,yaw:p.yaw,pitch:p.pitch,reduced}
      const framing=compose(game,0,view,0,dt)
      actors.update(dt,game,0,0,[],p,framing)
      const unit=actors.instances[0]
      if(!n)assert.ok(unit.root.visible)
      if(t>1 && !unit.root.visible)hidden=true
      if(t<=2 || !unit.root.visible)continue
      shown=true
      for(const {shoe,shin} of unit.limbs) {
        assert.ok(Math.hypot(shoe.position.x,shoe.position.z)<.35)
        assert.ok(shin.scale.y<1.03)
      }
    }
    assert.ok(hidden && shown && Math.abs(p.z-origin)>4.9)
    actors.dispose()
  }
})

test('TL-05: a lethal hit takes the muzzle off line before the carrier lands',async()=>{
  const {medium}=await load(true)
  const material=new T.MeshStandardMaterial()
  for(const hz of [24,30,60,120]){
    function impact(head,side,extra={}){
      const unit=operator(medium,material,false)
      const a={id:2,role:'sentry',weapon:'ar',hp:100,x:0,z:0,pitch:0,yaw:0,target:0}
      for(let n=0;n<hz;n++)unit.update(1/hz,n/hz,a)
      const gun=unit.weapon.root,helmet=unit.root.getObjectByName('Head')
      const muzzle=()=>unit.weapon.muzzle.getWorldPosition(new T.Vector3())
      const start=muzzle(),forward=gun.getWorldDirection(new T.Vector3())
      const packet={kill:true,head,x:0,z:0,fromX:-side,fromZ:0,...extra}
      unit.impact(0,packet)
      // The transport may immediately reuse its object for another event.
      Object.assign(packet,{head:!head,fromX:side})
      Object.assign(a,{target:null,hp:0,fellAt:1})
      for(let n=1;n<=Math.ceil(.08*hz);n++)unit.update(1/hz,1+n/hz,a)
      const early=helmet.rotation.clone()
      const drop=start.y-muzzle().y
      const angle=forward.angleTo(gun.getWorldDirection(new T.Vector3()))
      assert(drop>.23 && angle>.3,`${hz} Hz: ${drop} m, ${angle} rad`)
      unit.update(1,2,a)
      unit.root.updateMatrixWorld(true)
      const settled=gun.matrixWorld.clone()
      unit.impact(0,{kill:true,head:true,fromZ:.1})
      unit.update(1/hz,2+1/hz,a)
      unit.root.updateMatrixWorld(true)
      assert.ok(settled.equals(gun.matrixWorld),'late event moved a resting gun')
      return {early,settled}
    }
    const left=impact(true,-1),right=impact(true,1),body=impact(false,-1)
    const unknown=impact(true,0,{fromX:undefined})
    assert.ok(right.early.y-left.early.y>.12)
    assert.ok(left.early.x-body.early.x>.09)
    assert.ok(Math.abs(unknown.early.y-(left.early.y+right.early.y)/2)<1e-6)
    for(const other of [right,body,unknown])assert.ok(left.settled.equals(other.settled))
  }
  material.dispose()
})

test('TL-05: a guard losing a magazine or a raised weapon has no single-frame snap',async()=>{
  const {medium}=await load(true)
  const material=new T.MeshStandardMaterial()
  const unit=operator(medium,material,false)
  const muzzle=unit.weapon.muzzle,mag=unit.weapon.root.getObjectByName('Magazine')
  const dt=1/120
  const a={id:2,role:'sentry',weapon:'ar',hp:100,x:0,z:0,pitch:0,yaw:0}
  for(const tucked of [0,1]){
    Object.assign(a,{hp:100,reload:.8})
    for(let n=0;n<120;n++)unit.update(dt,n*dt,a,tucked)
    const before=muzzle.getWorldPosition(new T.Vector3())
    assert(mag.position.y<-.18)
    unit.impact(0,{kill:true,head:true})
    Object.assign(a,{hp:0,reload:0,fellAt:1})
    unit.update(dt,1+dt,a)
    assert(mag.position.y<-.17)
    assert(before.distanceTo(muzzle.getWorldPosition(new T.Vector3()))<.045)
    unit.update(.35,1.36,a)
    assert.equal(mag.position.length(),0)
    unit.update(1,2.36,a)
    unit.recenter()
  }
  material.dispose()
})

test('TL-05: a patrol glance settles into aim and returns without snapping on radio state changes',async()=>{
  const {medium}=await load(true)
  const material=new T.MeshStandardMaterial()
  for(const fps of [30,60,120]){
    const guard=operator(medium,material,false)
    const a={id:2,role:'sentry',weapon:'ar',hp:100,x:0,z:0,pitch:0,yaw:0}
    const head=guard.root.getObjectByName('Head')
    const camera=guard.root.getObjectByName('Watch')
    let previous
    for(let i=0;i<=fps*3;i++){
      const t=i/fps
      a.target=i>0 && i<fps*2?0:null
      a.intent=a.target===null?'patrol':'hold'
      guard.update(i?1/fps:0,t,a)
      const yaw=head.rotation.y
      assert.ok(camera.quaternion.angleTo(head.quaternion)<1e-6)
      if(i)assert.ok(Math.abs(yaw-previous)*fps<3.5,'instant scan change at '+i+'/'+fps)
      else assert.ok(yaw>.12,'should already be looking across the lane')
      if(i===fps/2)assert.ok(Math.abs(yaw+.08)<.01,'still looking away from the sight')
      if(i===fps*3)assert.ok(yaw>.1,'glance never resumed')
      previous=yaw
    }
  }
  material.dispose()
})

async function inspect(low, index) {
  const scene = new T.Scene()
  const camera = new T.PerspectiveCamera(46, 16/9, .025, 480)
  scene.add(camera)
  const game = createGame(2)
  const self = game.players[index]
  camera.position.set(self.x, EYE, self.z)
  camera.rotation.set(self.pitch, -self.yaw, 0, 'YXZ')
  const kits=await load(low)
  const resources=new Map()
  for(const tier of new Set(Object.values(kits))) {
    for(const geo of Object.values(tier)) {
      resources.set(geo,0)
      geo.addEventListener('dispose',()=>resources.set(geo,resources.get(geo)+1))
    }
  }
  const actors = createActors(scene, camera, { low,kits })
  Object.assign(self,{ads:true,steady:1})
  actors.update(0, game, index, 1, [])
  scene.updateMatrixWorld()
  checkSight(camera)
  assert.equal(actors.weaponPose(),'sighted')
  Object.assign(self,{ads:false,steady:0})
  const remote=scene.getObjectByName('Operator'), sentry=scene.getObjectByName('Guard')
  assert.equal(remote.userData.id,1-index)
  assert.ok(remote.getObjectByName('Optics') && !remote.getObjectByName('Watch'))
  assert.ok(sentry.getObjectByName('Watch') && !sentry.getObjectByName('Optics'))
  assert.notEqual(remote.getObjectByName('Body').material,sentry.getObjectByName('Body').material)
  assert.equal(remote.getObjectByName('Head').geometry,kits.far.Head)
  assert.equal(camera.getObjectByName('Carbine').geometry,kits.near.Carbine)

  let triangles = 0
  scene.traverse(obj => {
    if (!obj.isMesh || obj.isInstancedMesh) return
    const g = obj.geometry
    triangles += (g.index ?? g.attributes.position).count / 3
  })
  let last = 0, shots = 0,withdrawn=false
  let impactFrame=false,casing=false
  const mag=camera.getObjectByName('Magazine')
  for (let frame = 0; frame < 160; frame++) {
    const input = { fire: frame < 12, reload: frame === 16 }
    step(game, [input, input])
    const events = game.events.filter(e => e.id > last)
    if (events.length) last = events.at(-1).id
    shots += events.filter(e => e.type === 'shot').length
    actors.update(1/60, game, index, 0, events)
    scene.updateMatrixWorld()
    if(mag.position.y<-.16){
      assert.equal(actors.weaponPose(),'magazine-out')
      withdrawn=true
    }
    if(events.some(e=>e.type==='shot' && e.who===index)) {
      scene.traverseVisible(o=>{
        if(o.isInstancedMesh && o.count>0)impactFrame=true
        if(o.name==='Ejected brass' && o.geometry.type==='LatheGeometry' && o.material.vertexColors)casing=true
      })
    }
    scene.traverse(obj => assert.ok(obj.matrixWorld.elements.every(Number.isFinite)))
  }
  assert.ok(shots > 0 && self.kills === 1)
  assert.equal(self.mag, 30)
  assert.ok(withdrawn && mag.position.length()<1e-6)
  assert.ok(impactFrame && casing)
  const drops=[]
  scene.traverseVisible(o=>{if(o.name==='Salvage')drops.push(o)})
  assert.equal(drops.length,2)
  assert.ok(game.bots[0].hp===0 && game.bots[1].hp===0)
  game.bots[0].looted=true
  actors.update(1/60,game,index,1,[])
  assert.equal(drops.filter(o=>o.visible).length,1)
  actors.dispose()
  assert.ok([...resources.values()].every(v=>v===1),'all LODs must dispose exactly once')
  assert.equal(scene.children.length, 1)
  assert.equal(scene.children[0], camera)
  assert.equal(camera.children.length, 0)
  return triangles
}

test('TL-05: centered ADS, stable combat transforms and clean disposal in both quality modes', async () => {
  const normal = await inspect(false, 0)
  const low = await inspect(true, 1)
  console.log('TL-05 combat scene graph triangles', {normal,low})
  assert.ok(low > 0 && low < normal / 2, 'low quality must halve actor triangles')
})

test('TL-05: leaving one raid releases its warmed sprites without disturbing another scene',async()=>{
  async function raid(low){
    const scene=new T.Scene(),camera=new T.PerspectiveCamera(70,16/9,.025,480)
    scene.add(camera)
    const game=createGame(1,23281)
    const actors=createActors(scene,camera,{kits:await load(low),low})
    const update=()=>actors.update(0,game,0,0,[],game.players[0],{external:true})
    update()
    const live=scene.getObjectsByProperty('isSprite',true)
    assert.ok(actors.instances[0].weapon.root.getObjectByProperty('isSprite',true),'scope glint')
    const release=actors.prime()
    const warmed=camera.getObjectsByProperty('isSprite',true)
    assert.ok(warmed.some(s=>s.name==='Muzzle flash') && warmed.some(s=>s.name==='Drift'))
    const geometries=new Set([...live,...warmed].map(s=>s.geometry))
    assert.equal(geometries.size,1,'flashes, smoke, glints and warm-up copies share the raid quad')
    const [quad]=geometries
    let disposals=0
    quad.addEventListener('dispose',()=>disposals++)
    release()
    assert.equal(disposals,0,'the live sprites still need the quad')
    return {actors,update,get disposals(){return disposals}}
  }
  const first=await raid(false),second=await raid(true)
  const stock=new T.Sprite()
  let touched=false
  const released=()=>{touched=true}
  stock.geometry.addEventListener('dispose',released)
  try{
    first.actors.dispose()
    assert.equal(first.disposals,1,'release all live and warmed sprite buffers once')
    assert.equal(second.disposals,0,'second raid must keep its buffers')
    second.update()
    const release=second.actors.prime()
    release()
    assert.equal(second.disposals,0)
    second.actors.dispose()
    assert.equal(second.disposals,1)
    assert.equal(first.disposals,1)
    assert.equal(touched,false,'leave the engine-wide sprite geometry alone')
  }finally{
    stock.geometry.removeEventListener('dispose',released)
    stock.material.dispose()
  }
})

test('TL-05: approach keeps pivots and the muzzle, produces footsteps and excludes departed rivals',async()=>{
  const scene=new T.Scene()
  const camera=new T.PerspectiveCamera(70,16/9,.025,480)
  scene.add(camera)
  const kits=await load(false)
  const units=createActors(scene,camera,{kits})
  const g=createGame(2,42),watch=g.bots[0]
  camera.position.set(0,EYE,32)
  units.update(0,g,0,0)
  const remote=scene.getObjectByName('Operator'),guard=scene.getObjectByName('Guard')
  const chest=guard.getObjectByName('Body')
  const muzzle=guard.getObjectByName('Muzzle')
  assert.equal(chest.geometry,kits.medium.Body)
  units.update(0,g,0,1)
  assert.equal(chest.geometry,kits.near.Body)
  assert.equal(guard.getObjectByName('Muzzle'),muzzle)
  g.players[1].status='escaped'
  let steps=0
  for(let i=0;i<30;i++) {
    g.time+=1/30
    watch.z+=.10
    watch.moving=true
    watch.target=0
    watch.intent='push'
    watch.heading=Math.PI
    const feet=units.update(1/30,g,0,0)
    assert.equal(feet.length,0,'distant footsteps')
  }
  assert.equal(remote.visible,false)
  for(let i=0;i<60;i++) {
    g.time+=1/30
    watch.z+=.10
    const feet=units.update(1/30,g,0,0)
    assert.ok(feet.every(f=>f===watch))
    steps+=feet.length
  }
  assert.ok(steps>=4 && steps<=14)
  assert.equal(chest.geometry,kits.near.Body)
  watch.moving=false
  const event={type:'shot',who:2,x:0,y:1.4,z:32,target:0,damage:9}
  units.update(1/60,g,0,0,[event])
  const origin=muzzle.getWorldPosition(new T.Vector3())
  const flashes=[]
  scene.traverseVisible(o=>{if(o.isSprite && o.material.blending===T.AdditiveBlending && o.scale.x>0)flashes.push(o)})
  assert.equal(flashes.length,1)
  const rays=scene.getObjectByProperty('isInstancedMesh',true)
  assert.equal(rays.count,6,'five muzzle rays and one tracer, no near-plane impacts')
  assert.ok(flashes[0].position.distanceTo(origin)<1e-5)
  for(let i=0;i<50;i++){
    g.time+=1/30
    assert.equal(units.update(1/30,g,0,0).length,0)
  }
  assert.equal(flashes[0].visible,false)
  units.update(1/30,g,0,0,[{...event,target:null,damage:0}])
  assert.equal(rays.count,6,'nearby cover must not fill the lens with sparks')
  units.update(.3,g,0,0)
  units.update(.3,g,0,0)
  units.update(1/30,g,0,0,[{...event,target:1,z:29}])
  assert.equal(rays.count,16,'impacts remain visible on a distant opponent')
  units.dispose()
})

test('TL-05: short muzzle light follows the weapon and is gone on the next 30 Hz frame',async()=>{
  const scene=new T.Scene(),eye=new T.PerspectiveCamera(70,16/9,.025,480)
  scene.add(eye)
  const g=createGame(2)
  const actors=createActors(scene,eye,{low:true,kits:await load(true)})
  actors.update(0,g,1,0,[])
  const muzzle=scene.getObjectByName('Operator').getObjectByName('Muzzle')
  const flash=()=>scene.getObjectsByProperty('isSprite',true).filter(s=>s.visible && s.material.blending===T.AdditiveBlending)
  const pos=()=>muzzle.getWorldPosition(new T.Vector3())
  const shot={type:'shot',who:0,x:0,y:1,z:0}
  actors.update(1/60,g,1,0,[shot])
  const origin=pos()
  assert.equal(flash().length,1)
  assert.ok(flash()[0].position.distanceTo(origin)<1e-6)
  g.players[0].x+=.08
  actors.update(1/60,g,1,0)
  assert.ok(pos().distanceTo(origin)>.04)
  assert.ok(flash()[0].position.distanceTo(pos())<1e-6)
  actors.update(1/60,g,1,0)
  assert.equal(flash().length,0)
  actors.update(1/30,g,1,0,[shot])
  assert.equal(flash().length,1)
  actors.update(1/30,g,1,0)
  assert.equal(flash().length,0)
  actors.dispose()
})

test('TL-05: pocket the first magazine below the frame, seat a spare and restore on redeploy',async()=>{
  const kits=await load(false)
  for(const [aspect,parts] of [[16/9,kits.near],[9/16,kits.medium]]){
    const scene=new T.Scene()
    const camera=new T.PerspectiveCamera(70,aspect,.025,480)
    camera.position.set(0,EYE,32)
    scene.add(camera)
    const low=parts===kits.medium
    const game=createGame(1,42)
    const p=game.players[0]
    const units=createActors(scene,camera,{low,kits:{...kits,near:parts}})
    const loaded=camera.getObjectByName('Magazine'),spare=camera.getObjectByName('Spare')
    const glove=camera.getObjectByName('Cradle')
    assert.ok(loaded.visible && !spare.visible)
    assert.equal(loaded.geometry,spare.geometry)
    assert.equal(spare.children.length,2)
    const v=new T.Vector3()
    function belowFrame(mesh) {
      const points=mesh.geometry.attributes.position
      for(let i=0;i<points.count;i++){
        v.fromBufferAttribute(points,i).applyMatrix4(mesh.matrixWorld).project(camera)
        if(v.y>=-1)return false
      }
      return true
    }
    for(const incoming of [spare,loaded]){
      let changes=0
      for(let frame=0;frame<=96;frame++){
        const before=loaded.visible
        p.reload=(96-frame)/60
        game.time+=1/60
        units.update(1/60,game,0,0)
        scene.updateMatrixWorld()
        assert.notEqual(loaded.visible,spare.visible)
        if(loaded.visible!==before){
          changes++
          assert.ok(incoming.visible)
          assert.ok(belowFrame(glove) && belowFrame(incoming))
          assert.equal(units.weaponPose(),'magazine-out')
        }
      }
      assert.equal(changes,1)
      assert.ok(incoming.visible && incoming.position.length()<1e-6)
      assert.equal(units.weaponPose(),'ready')
      camera.fov=46
      camera.updateProjectionMatrix()
      Object.assign(p,{ads:true,steady:1})
      units.update(1/60,game,0,1)
      scene.updateMatrixWorld()
      checkSight(camera)
      Object.assign(p,{ads:false,steady:0})
      camera.fov=70
      camera.updateProjectionMatrix()
    }
    p.reload=.6
    units.update(1/30,game,0,0)
    assert.ok(spare.visible)
    units.dispose()
    assert.equal(camera.children.length,0)
    const fresh=createActors(scene,camera,{low,kits:{...kits,near:parts}})
    fresh.update(0,createGame(),0,0)
    assert.ok(camera.getObjectByName('Magazine').visible)
    assert.equal(camera.getObjectByName('Spare').visible,false)
    assert.equal(fresh.weaponPose(),'ready')
    fresh.dispose()
  }
})

// Sample actual rig poses at irregular worker intervals. The first part
// of this test caches the visual classification only. Clocks, in-flight
// draws and the HUD are new for every replay.
test('TL-07: an irregular renderer shows withdrawal, then insertion, without displaying a premature refill',async()=>{
  for(const low of [true,false]){
    const scene=new T.Scene(),camera=new T.PerspectiveCamera(70,16/9,.025,480)
    scene.add(camera)
    const actors=createActors(scene,camera,{low,kits:await load(low),software:true})
    const actor=createGame(1,1).players[0]
    const cache=new Map()
    const visiblePose=reload=>{
      if(!cache.has(reload)){
        const view={time:1.6-reload,bots:[],players:[{...actor,reload}]}
        actors.update(1/60,view,0,0)
        cache.set(reload,{pose:actors.weaponPose(),y:camera.getObjectByName('Magazine').position.y})
      }
      return cache.get(reload).pose
    }
    // The last slow draw may show a seated magazine with the glove
    // still returning. Simulate n=0,3,..,75 then 144 at 60 Hz. After
    // n=96 the completed load must not wait on that glove beyond 450 ms.
    const readSeated=magazineReadout()
    const posesSeated=presentation(0)
    const user={mag:28,reserve:90,hp:91}
    let visible='ready',nextPose='ready',remaining=0
    for(let n=0;n<=144;n++){
      const t=n/60
      user.reload=Math.max(0,1.6-t)
      if(n>=96){user.mag=30;user.reserve=88}
      posesSeated.observe(user,n===0?[{type:'reload',who:0}]:[])
      if((n<=75 && n%3===0)||n===144){
        visible=nextPose
        remaining=posesSeated.consume({players:[user]},n===144?1.15:.05).players[0].reload
        nextPose=visiblePose(remaining)
        if(n>=69 && n<=75){
          assert.equal(nextPose,'loading')
          assert.equal(cache.get(remaining).y,0)
        }
      }
      const counters=readSeated(user,t,reloadPhase(visible,remaining))
      if(n>=124)assert.deepEqual(counters,{mag:30,reserve:88,seating:false})
    }
    // n=63 has just 35.5 mm left to travel, under the visual
    // "magazine-out" threshold. The HUD must still wait for insertion.
    const waiting=magazineReadout()
    const almost=visiblePose(.55)
    assert.equal(almost,'magazine-moving')
    assert.ok(Math.abs(cache.get(.55).y+.0355)<.0002)
    waiting({mag:28,reserve:90,reload:.55,hp:86},1.05,reloadPhase('magazine-out',.55))
    const finished={mag:30,reserve:88,reload:0,hp:80}
    assert.deepEqual(waiting(finished,2.15,reloadPhase(almost)),{mag:28,reserve:90,seating:true})
    assert.deepEqual(waiting(finished,2.25,reloadPhase('ready')),{mag:30,reserve:88,seating:false})
    let random=71296
    const unit=()=>{random=(Math.imul(random,1664525)+1013904223)>>>0;return random/4294967296}
    let trials=0,late=0
    for(const ceiling of [36,48,54,60,66,72])for(let k=0;k<768;k++){
      const advance=()=>2+Math.floor(unit()*(ceiling-1))
      const poses=presentation(0),read=magazineReadout()
      const player={mag:27,reserve:90,hp:92}
      const state={players:[player]}
      const period=advance()
      let next=1+Math.floor(unit()*period),previous=next-period
      let shown='ready',drawing='ready',pending=0,withdrawn=false,complete=false,slow=false
      for(let n=0;n<300;n++){
        const t=n/60
        player.reload=Math.max(0,1.6-t)
        if(n>=96){player.mag=30;player.reserve=87}
        poses.observe(player,n===0?[{type:'reload',who:0}]:[])
        if(n===next){
          shown=drawing
          const sample=poses.consume(state,(n-previous)/60).players[0].reload
          drawing=visiblePose(sample)
          pending=sample
          previous=n
          next+=advance()
        }
        const reading=read(player,t,reloadPhase(shown,pending))
        if(shown==='magazine-out'||shown==='magazine-moving'){
          if(shown==='magazine-out'){
            withdrawn=true
            if(t>2.05)slow=true
          }
          assert.equal(reading.mag,27)
          assert.equal(reading.reserve,90)
          if(n>=96)assert.equal(reading.seating,true)
        }
        if(n>=96 && shown==='ready' && !pending){
          assert.equal(reading.mag,30)
          assert.equal(reading.reserve,87)
          assert.equal(reading.seating,false)
          complete=true
          break
        }
      }
      assert.ok(withdrawn && complete,'missing phase '+[low,ceiling,k])
      trials++
      if(slow)late++
    }
    assert.ok(late>0)
    console.log('TL-07',low?'low':'full',trials,'reload schedules,',late,'withdrawals visible beyond 450 ms')
    actors.dispose()
  }
})

test('TL-05: a slow automatic burst samples the newest glow, with dark intervals and no delayed relight',async()=>{
  const {effects}=await import('../src/kit/effects.js')
  const scene=new T.Scene(),gun=new T.Object3D(),muzzle=new T.Object3D()
  gun.name='smg'
  gun.add(muzzle)
  scene.add(gun)
  const fx=effects(scene),dt=1/8
  const sample=(now,shots=[],scoped=false)=>{
    for(const t of shots)
      fx.fire({who:0,weapon:'smg',t,id:Math.round(15*t),x:0,y:1,z:-12,hit:'air'},muzzle,true,0,false,scoped,now,dt)
    fx.update(dt,null,null,scoped)
    return fx.burstLight.intensity
  }
  const peak=sample(.125,[.125])
  assert.ok(peak>0)
  const curve=[]
  for(let i=2;i<=7;i++){
    const t=i*dt
    curve.push(sample(t,[t-.113,t-.046]))
  }
  assert.deepEqual(curve.map(Boolean),[false,false,true,false,false,true])
  assert.ok(curve.every(x=>x<peak*.6))
  assert.equal(sample(1),0)
  assert.equal(sample(1.125),0)
  assert.equal(sample(1.25,[.945]),0)
  assert.equal(sample(1.375,[1.375],true),0)
})

test('J16: a blocked guard lowers the actual muzzle and shoulders it after yielding the lane',async()=>{
  const {medium}=await load(true)
  const material=new T.MeshStandardMaterial()
  const unit=operator(medium,material,false)
  const guard={id:2,role:'sentry',weapon:'ar',hp:100,x:0,z:0,pitch:0,yaw:0,target:0,intent:'hold'}
  const frames=[]
  for(let n=0;n<140;n++){
    guard.holdFire=n>=60 && n<93
    unit.update(1/60,n/60,guard)
    const muzzle=unit.weapon.muzzle.getWorldPosition(new T.Vector3())
    if(n>=60)assert.ok(muzzle.distanceTo(frames[n-1])<.06)
    frames.push(muzzle)
  }
  assert.ok(frames[59].y-frames[92].y>.17)
  assert.ok(frames[59].distanceTo(frames.at(-1))<.02)
  material.dispose()
})
