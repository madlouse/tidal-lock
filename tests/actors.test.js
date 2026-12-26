import test from 'node:test'
import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import { readKit } from '../src/kit/read.js'
import * as T from 'three'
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
  actors.update(0, game, index, 1, [])
  scene.updateMatrixWorld()
  checkSight(camera)
  assert.equal(actors.weaponPose(),'sighted')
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
        if(o.geometry?.type==='CylinderGeometry' && !o.isInstancedMesh)casing=true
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
      units.update(1/60,game,0,1)
      scene.updateMatrixWorld()
      checkSight(camera)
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
