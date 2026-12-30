import test from 'node:test'
import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import * as T from 'three'
import { createGame, step, EYE } from '../src/sim.js'
import { decodeModels } from '../src/kit/tiers.js'
import { operator } from '../src/kit/pose.js'
import { footfall } from '../src/kit/shadow.js'
import { foothold } from '../src/kit/support.js'
import { combatCamera } from '../src/camera.js'
import { capturePort } from '../src/kit/surface.js'
import { rehearsal } from './crew.js'
import { models, order } from '../src/kit/catalog.js'
import { createActors } from '../src/actors.js'
import { weapon, WEAPON_BY_ROLE, SLOTS, SWAP, boltReach, boltStroke } from '../src/weapons.js'
import { effects } from '../src/kit/effects.js'
import { scars } from '../src/kit/particles.js'
import { CACHES } from '../src/map.js'
import { angleAt, caseContact } from '../src/cases.js'

async function create(low){
  const files=['rig','field','far','arms','armsField','armsFar']
  const buffers=await Promise.all(files.map(async (file,i)=>{
    if(low && i%3===0)return null
    const b=await readFile(new URL('../src/kit/'+file+'.glb',import.meta.url))
    return b.buffer.slice(b.byteOffset,b.byteOffset+b.byteLength)
  }))
  const kits=await decodeModels(buffers)
  const scene=new T.Scene(),eye=new T.PerspectiveCamera(70,16/9,.025,480)
  eye.position.set(0,EYE,32)
  scene.add(eye)
  const actors=createActors(scene,eye,{low,kits})
  const g=createGame(2,2717,{loadout:['sr','smg']})
  const p=g.players[0]
  const visible=name=>{
    const hits=[]
    scene.traverseVisible(o=>{if(o.name===name)hits.push(o)})
    return hits
  }
  const draw=(events=[],external=false,scoped=false,ads=0,dt=1/60)=>{
    actors.update(dt,g,0,ads,events,p,{external,scoped})
    scene.updateMatrixWorld()
  }
  return {g,kits,scene,actors,eye,draw,p,visible}
}

test('every issued guard and weapon appears once in the inspection order',()=>{
  assert.deepEqual([...order].sort((a,b)=>a-b),models.map((_,i)=>i))
  const issued=field=>models.map(m=>m[field]).filter(Boolean).sort()
  assert.deepEqual(issued('role'),Object.keys(WEAPON_BY_ROLE).sort())
  assert.deepEqual(issued('gun'),[...SLOTS].sort())
})

test('changing the rifle guard and detail level reuses the rig and removes the radio',async()=>{
  const {g,kits,actors}=await create(false)
  const guard=operator(kits.near,new T.MeshBasicMaterial(),false)
  const part=name=>guard.root.getObjectByName(name)
  const a=g.bots[0]
  for(const tier of [kits.near,kits.medium,kits.far,kits.near]){
    guard.quality(tier)
    for(const role of ['signal','sentry']){
      a.role=role
      guard.update(1/30,1,a)
      guard.root.updateMatrixWorld()
      const radio=part('SignalRadio')
      assert.equal(radio.visible,role==='signal')
      assert.equal(part('Watch').geometry,role==='signal'?tier.SignalCrest:tier.Watch)
      assert.equal(part('Carbine').geometry,tier.Carbine)
      assert.ok(part('Watch').matrixWorld.equals(part('Head').matrixWorld))
      if(radio.visible){
        assert.equal(radio.geometry,tier.SignalRadio)
        assert.ok(radio.matrixWorld.equals(part('Pack').matrixWorld))
      }
    }
  }
  part('Head').material.dispose()
  actors.dispose()
})

test('boot contact follows the loaded end of each sole, lifts, and fades at distance',async()=>{
  const {actors,g,draw}=await create(true)
  draw()
  const units=g.bots.map(a=>actors.instances[a.id])
  for(const unit of units){
    const shadow=footfall(unit,null,false)
    unit.root.visible=true
    unit.root.position.set(3,0,5)
    unit.root.rotation.set(0,.43,0)
    for(let i=0;i<2;i++){
      const {shoe}=unit.limbs[i]
      const foot=shadow.group.children.at(-2+i)
      const place=(pitch,y,distance=5)=>{
        shoe.position.set(.1,y,.2)
        shoe.rotation.set(pitch,0,0)
        shadow.update({x:3,z:5},0,distance)
        return foot.material.opacity
      }
      assert.ok(place(0,.089)>.95)
      const flat=foot.scale.z
      assert.ok(place(0,.308)<.1)
      assert.ok(place(-.7,.162)>.94)
      assert.ok(foot.scale.z<flat)
      const toe=new T.Vector3(0,-.089,-.148).applyMatrix4(shoe.matrixWorld).setY(.014)
      const heel=new T.Vector3(0,-.089,.051).applyMatrix4(shoe.matrixWorld).setY(.014)
      assert.ok(foot.position.distanceTo(toe)<.3*foot.position.distanceTo(heel))
      assert.ok(place(.8,.099)>.96)
      toe.set(0,-.089,-.148).applyMatrix4(shoe.matrixWorld).setY(.014)
      heel.set(0,-.089,.051).applyMatrix4(shoe.matrixWorld).setY(.014)
      assert.ok(foot.position.distanceTo(heel)<.3*foot.position.distanceTo(toe))
      assert.ok(place(0,.089,25)<.13)
      place(0,.089,26)
      assert.equal(foot.visible,false)
    }
  }
  actors.dispose()
})

test('the reflection probe excludes active waypoints and restores their visibility on errors',t=>{
  const scene=new T.Scene()
  const [arrow,inactive,port]=[new T.Group(),new T.Group(),new T.Group()]
  arrow.userData.navigation=inactive.userData.navigation=true
  inactive.visible=false
  scene.add(port,arrow,inactive)
  let scans=0
  t.mock.method(T.CubeCamera.prototype,'update',function(renderer,level){
    assert.equal(level,scene)
    assert.ok(!arrow.visible && !inactive.visible && port.visible)
    if(++scans===2)throw Error('interrupted render')
  })
  capturePort({},scene).dispose()
  assert.ok(arrow.visible && !inactive.visible)
  assert.throws(()=>capturePort({},scene,true),/interrupted render/)
  assert.ok(arrow.visible && !inactive.visible)
  assert.equal(scans,2)
})

// Use the same timing as the turntable scene. A stationary turn can
// produce two audible strikes without any actual stride, or leave two
// toes clear of the deck when the last moving frame lands on a stop.
test('the support foot stays planted on turns and strides do not double-trigger',async()=>{
  for(const signal of [false,true])for(const [low,fps] of [[true,24],[false,30],[true,60],[false,120]]){
    const {actors,scene,eye}=await create(low)
    eye.position.set(0,1.34,24.1)
    const {game,marker,frame}=rehearsal(fps,signal)
    const lastStrike=new Map(),counts=new Map(),bounds=new T.Box3()
    for(let n=0;n<fps*6.42;n++){
      const {dt,shots}=frame(n)
      const strikes=actors.update(dt,game,0,0,shots,marker,{external:true})
      scene.updateMatrixWorld()
      for(const actor of game.bots){
        const legs=actors.instances[actor.id].limbs
        const gap=Math.min(...legs.map(({shoe})=>bounds.setFromObject(shoe,true).min.y))
        if(!actor.moving)assert.ok(gap<=.008,'floating idle at '+[fps,n,actor.weapon,gap])
        for(const event of strikes)if(event===actor){
          assert.ok(actor.moving && gap<=.013)
          const elapsed=n-(lastStrike.get(actor)??-Infinity)
          assert.ok(elapsed/fps>=.19,'fast repeat at '+[fps,n,actor.weapon])
          lastStrike.set(actor,n)
          counts.set(actor,(counts.get(actor)||0)+1)
        }
      }
    }
    for(const b of game.bots)assert.ok(counts.get(b)>=2,'missing steps at '+[b.weapon,fps])
    actors.dispose()
  }
})

for(const low of [false,true])test('assembled kit, sight paths, glints, flashes and cleanup · '+(low?'low':'high'),async()=>{
  const {g,kits,scene,actors,eye,draw,p,visible}=await create(low)
  const released=new Map()
  for(const tier of new Set(Object.values(kits)))for(const mesh of Object.values(tier)){
    released.set(mesh,0)
    mesh.addEventListener('dispose',()=>released.set(mesh,released.get(mesh)+1))
  }
  draw([],true)
  const unit=id=>[...visible('Guard'),...visible('Operator')].find(o=>o.userData.id===id)
  const model=(id,name)=>unit(id).getObjectByName(name).geometry.name
  assert.equal(model(0,'Carbine'),'Precision')
  assert.equal(model(1,'Carbine'),'Compact')
  for(const id of [2,3]){
    assert.equal(model(id,'Watch'),'SignalCrest')
    assert.equal(model(id,'Head'),'Head')
    assert.equal(model(id,'Carbine'),'Carbine')
    const radio=unit(id).getObjectByName('SignalRadio')
    assert.equal(radio.parent.name,'Pack')
    const tier=id===2 && !low?kits.medium:kits.far
    assert.equal(radio.geometry,tier.SignalRadio)
    assert.equal(unit(id).getObjectByName('Watch').geometry,tier.SignalCrest)
  }
  assert.equal(model(4,'Head'),'RaiderHead')
  assert.equal(model(4,'UpperL'),'RaiderUpperL')
  assert.equal(model(6,'Watch'),'MarksmanCrest')
  assert.equal(model(6,'Carbine'),'Precision')
  const local=unit(0)
  const marksman=g.bots.find(b=>b.id===6)
  const gleam=()=>{
    let n=0
    unit(6).traverseVisible(o=>{if(o.isSprite)n++})
    return n
  }
  marksman.target=1
  marksman.lock=.7
  draw()
  assert.equal(gleam(),0)
  marksman.target=0
  draw()
  assert.equal(gleam(),2)
  const width=()=>{
    let width=0
    unit(6).traverseVisible(o=>{if(o.isSprite)width=Math.max(width,o.scale.x)})
    return width
  }
  const at=(distance,scoped=false)=>{
    actors.update(1/60,g,0,0,[],{x:marksman.x,z:marksman.z+distance},{scoped})
    return width()
  }
  assert.ok(at(2)<.4 && at(20)>.52 && at(14,true)<at(14))
  marksman.lock=0
  draw()
  assert.equal(gleam(),0)
  assert.ok(!local.visible)
  for(const id of SLOTS){
    const w=weapon(id)
    p.weapon=id
    const barrel=eye.getObjectByName('Muzzle')
    eye.fov=w.fov
    eye.updateProjectionMatrix()
    draw([],false,false,1)
    assert.equal(eye.getObjectByName('Carbine').geometry,kits.near[w.model])
    assert.equal(visible('Sight inlays').length,low && id==='ar'?1:0)
    assert.equal(eye.getObjectByName('Magazine').geometry,eye.getObjectByName('Spare').geometry)
    assert.equal(barrel.position.z,-w.muzzle)
    const ray=new T.Raycaster()
    ray.near=eye.near
    for(let a=-2;a<=2;a++)for(let b=-2;b<=2;b++){
      ray.setFromCamera({x:a*.021,y:b*.037},eye)
      const hits=ray.intersectObject(eye,true)
      assert.ok(hits.every(h=>h.object.material.transparent),w.name+' blocked at '+a+','+b)
    }
    const shot={id:32,who:0,type:'shot',weapon:id,x:0,y:1.55,z:0,hit:'air',target:null}
    draw([shot],true)
    assert.ok(!eye.children.some(o=>o.visible))
    assert.equal(model(0,'Carbine'),w.model)
    const [flash]=visible('Muzzle flash')
    assert.ok(flash.position.distanceTo(local.getObjectByName('Muzzle').getWorldPosition(new T.Vector3()))<1e-6)
    draw([],false,false,0,.1)
    draw()
    assert.equal(visible('Muzzle flash').length,0)
    Object.assign(p,{ads:true,steady:1})
    draw([shot],false,id==='sr',1)
    if(id==='sr'){
      assert.equal(actors.weaponPose(),'scope')
      assert.equal(visible('Muzzle flash').length,0)
      assert.ok(!local.visible && !eye.children.some(o=>o.visible))
    }else{
      assert.equal(actors.weaponPose(),'sighted')
      assert.ok(visible('Muzzle flash')[0].position.distanceTo(barrel.getWorldPosition(new T.Vector3()))<1e-6)
    }
    Object.assign(p,{ads:false,steady:0})
    if(id!=='sr'){
      draw([],false,false,.99,1/120)
      assert.notEqual(actors.weaponPose(),'sighted','dot lingered past release')
      Object.assign(p,{ads:true,steady:.05})
      draw([],false,false,.99,1/120)
      assert.notEqual(actors.weaponPose(),'sighted','quick re-press did not settle')
      Object.assign(p,{ads:false,steady:0})
    }
    for(let i=0;i<50;i++)draw()
    assert.equal(visible('Ejected brass').length+visible('Drift').length,0)
  }
  const stale={id:97,type:'shot',who:0,weapon:'ar',hit:'steel',x:1,y:1,z:-1,nx:1}
  draw([stale])
  assert.equal(visible('Muzzle flash').length,0)
  assert.equal(visible('Surface marks').length,0)
  actors.dispose()
  assert.equal(eye.children.length,0)
  assert.equal(scene.children.length,1)
  assert.ok([...released.values()].every(n=>n===1))
})

test('interrupting the precision cycle blends the bolt and hand, including a cancelled reload',async()=>{
  for(const command of [{reload:true},{weapon:'smg'}]){
    const g=createGame(1,10,{weapon:'sr'}),p=g.players[0]
    g.bots.length=0
    step(g,[{fire:true}])
    step(g,[],.375)
    assert.equal(boltStroke(p),1)
    assert.equal(boltReach(p),1)
    for(let i=0;i<18;i++){
      const a=boltStroke(p),b=boltReach(p)
      step(g,[i===0?command:{}])
      assert.ok(Math.abs(a-boltStroke(p))<.15 && Math.abs(b-boltReach(p))<.15)
    }
    assert.equal(boltStroke(p),0)
    assert.equal(boltReach(p),0)
    if(command.reload){
      step(g,[],.65)
      const remaining=p.reload
      step(g,[{weapon:'smg'}])
      assert.ok(remaining>0 && p.stowed===remaining && p.reload===0)
      step(g,[],SWAP)
      step(g,[{weapon:'sr'}],SWAP+.02)
      assert.deepEqual([p.weapon,p.mag,p.reserve,p.stowed],['sr',4,20,0])
    }
  }
})

test('hit marks rotate on both real hinges, fixed marks stay still and recycling cannot revive old hits',()=>{
  const world=new T.Group(),place=scars(world),marks=world.getObjectByName('Surface marks')
  const point=i=>{
    const m=new T.Matrix4()
    marks.getMatrixAt(i,m)
    return new T.Vector3().setFromMatrixPosition(m)
  }
  const open=CACHES.map(()=>0)
  const lids=[0,CACHES.findIndex(c=>c.z*CACHES[0].z<0)]
  for(const id of lids){
    const {x,z}=CACHES[id],side=Math.sign(z)
    const origin={x:x+side*.26,z:z+side*.2}
    const hit=caseContact({time:0,openedAt:open},origin,1.6,0,-1,0,2)
    assert.ok(hit.lid && hit.caseId===id)
    place({hit:'steel',weapon:'ar',...hit,...origin,y:1.6-hit.distance})
  }
  const ground={hit:'ground',x:2,y:0,z:6,nx:0,ny:1,nz:0}
  place(ground)
  const fixed=point(2)
  for(const time of [.05,.11,.2,.35,.65,1]){
    place.follow({time,openedAt:open})
    const a=angleAt(time,0)
    for(const [i,id] of lids.entries()){
      const {x,z}=CACHES[id],side=Math.sign(z)
      const expected=new T.Vector3(x+side*.26,.61+.217*Math.cos(a)-.6*Math.sin(a),
        z+side*(-.4+.217*Math.sin(a)+.6*Math.cos(a)))
      assert.ok(expected.distanceTo(point(i))<.00001)
    }
    assert.ok(fixed.equals(point(2)))
  }
  for(let i=0;i<48;i++)place(ground)
  place.follow({time:0,openedAt:open})
  assert.equal(marks.count,48)
  assert.ok(fixed.equals(point(0)) && fixed.equals(point(1)))
})

test('a stalled renderer never magnifies a spent case or replays a late collapse over a fresh sight',async()=>{
  const {g,p,actors,visible,draw}=await create(true)
  step(g,[{ads:true}],.36)
  step(g,[{fire:true,ads:true}])
  const [shot]=g.events.filter(e=>e.type==='shot')
  assert.ok(shot.kill && shot.target===2)
  draw([shot],false,true,1,.35)
  assert.equal(visible('Ejected brass').length,0)
  const target=g.bots[0]
  assert.equal(target.fellAt,shot.t)
  step(g,[{ads:true}],1.28)
  draw([],false,true,1,.15)
  assert.equal(visible('Ejected brass').length,0)
  assert.equal(visible('Salvage').length,1)
  draw([shot],false,false,0,.35)
  assert.equal(visible('Ejected brass').length,0)
  actors.dispose()
})

test('each case follows a single tumble in world space including the bolt opening within a frame',()=>{
  function sample(weapon,id,fps,end){
    const world=new T.Group(),fx=effects(world)
    const port=new T.Group(),muzzle=new T.Object3D()
    world.add(port)
    port.add(muzzle)
    port.position.set(2,1,0)
    port.rotation.set(.2,-1,.1,'YXZ')
    const view=new T.Vector3(0,1,1)
    fx.fire({id,weapon,who:2,x:10,y:1,z:0,hit:'air',t:0},muzzle,false,0)
    const shell=world.getObjectByName('Ejected brass')
    assert.equal(shell.geometry,fx.shapes[weapon])
    for(let n=1;n<=Math.round(end*fps);n++){
      fx.update(1/fps,view,{time:n/fps})
      if(weapon==='sr' && n/fps<.29)assert.ok(!shell.visible)
      if(shell.visible)port.position.x-=1 // receiver motion after ejection cannot drag a case
    }
    assert.ok(shell.visible)
    return shell
  }
  for(const id of SLOTS){
    const t=id==='sr'?.4:.2
    const reference=sample(id,37,60,t)
    for(const rate of [15,30,120]){
      const actual=sample(id,37,rate,t)
      assert.ok(reference.position.distanceTo(actual.position)<1e-6,id+' dropped a fraction of a step at '+rate)
      assert.ok(reference.quaternion.angleTo(actual.quaternion)<1e-6)
    }
    assert.ok(reference.quaternion.angleTo(sample(id,38,60,t).quaternion)>.1)
  }
})

test('a stalled handoff cannot extend a muzzle flash or freeze the bolt in the air',async()=>{
  const {g,actors,eye,visible,p,draw}=await create(true)
  p.weapon='smg'
  const shot={id:31,who:0,type:'shot',weapon:p.weapon,t:0,x:0,y:1.5,z:0,hit:'air'}
  const slide=eye.getObjectByName('Slide')
  draw([],true,false,0,0)
  const other=actors.instances[1].weapon.root.getObjectByName('Slide')
  const enemy={...shot,id:30,who:1}
  draw([enemy,shot],false,false,0,1/120)
  assert.equal(visible('Muzzle flash').length,2)
  assert.equal(visible('Traces').length,1)
  assert.ok(slide.position.z>.033 && other.position.z>.033)
  g.time=.22
  draw([],false,false,0,.22)
  assert.equal(visible('Muzzle flash').length,0)
  assert.equal(visible('Traces').length,0)
  assert.ok(slide.position.z<.001 && other.position.z<.001,'receiver still open')
  assert.equal(visible('Ejected brass').length,2)
  assert.equal(visible('Drift').length,2)
  draw([],false,false,0,1/120)
  assert.equal(visible('Muzzle flash').length,0)
  draw([{...shot,id:32,t:g.time}],false,false,0,1/120)
  assert.equal(visible('Muzzle flash').length,1)
  g.time+=1/120
  draw([],false,false,0,1/120)
  assert.equal(visible('Muzzle flash').length,1)
  actors.dispose()
})

test('a queued burst exposes one flash, separates the cases and keeps old impacts on the wall',()=>{
  const world=new T.Group(),fx=effects(world),muzzle=new T.Object3D()
  const port=new T.Group(),eye=new T.Vector3(0,1,1)
  port.name='smg'
  port.position.set(0,1,0)
  port.scale.setScalar(.32)
  port.add(muzzle)
  world.add(port)
  const visible=name=>world.children.filter(o=>o.name===name && o.visible)
  const traces=world.getObjectByName('Traces')
  const flash=world.getObjectByName('Muzzle flash')
  const shot=(id,t,dt,now,hit='air')=>{
    fx.fire({weapon:'smg',who:0,id,x:0,y:1,z:-10,nz:1,hit,t},
      muzzle,true,0,false,false,now,dt)
  }
  shot(1,.8,.2,1)
  shot(2,1-2/15,.2,1)
  shot(3,1-1/15,.2,1)
  shot(4,1,.2,1)
  fx.update(.2,eye,{time:1})
  assert.ok(flash.visible && flash.material.opacity>.25 && flash.material.opacity<.6)
  const density=flash.scale.x**2*flash.material.opacity
  assert.ok(fx.burstLight.intensity>0 && fx.burstLight.intensity<.012)
  assert.equal(traces.count,7) // five jets and two travelling streaks
  const cases=visible('Ejected brass')
  assert.equal(cases.length,4)
  for(let i=1;i<cases.length;i++)assert.ok(cases[i].position.distanceTo(cases[i-1].position)>.012)
  assert.ok(cases[3].position.distanceTo(port.localToWorld(new T.Vector3(.041,-.067,-.008)))<1e-6)
  shot(5,.1,.15,1.15,'steel')
  fx.update(.15,eye,{time:1.15})
  assert.equal(visible('Muzzle flash').length,0)
  assert.equal(traces.count,0)
  assert.equal(world.getObjectByName('Surface marks').count,1)
  assert.equal(visible('Ejected brass').length,4)
  fx.update(.1,eye,{time:2})
  assert.equal(visible('Ejected brass').length,0)
  shot(6,2,1/60,2)
  fx.update(1/60,eye,{time:2})
  assert.ok(flash.visible && flash.material.opacity>=.75)
  assert.ok(Math.abs(density/(flash.scale.x**2*flash.material.opacity)-1/4.8)<1e-6)
  port.name='ar'
  fx.update(1/60,eye,{time:2.0167})
  port.name='smg'
  fx.update(1/60,eye,{time:2.0333})
  assert.ok(!flash.visible)
})

test('slow bursts keep the first cue and alternate peaks with decay at the SMG cadence',()=>{
  const world=new T.Group(),fx=effects(world),muzzle=new T.Object3D()
  const port=new T.Group(),eye=new T.Vector3(0,1,1)
  port.name='smg'
  port.add(muzzle)
  world.add(port)
  const flash=world.getObjectByName('Muzzle flash')
  let id=0
  const frame=(dt,now,...discharges)=>{
    for(const t of discharges){
      fx.fire({weapon:'smg',who:0,id:++id,x:0,y:1,z:-10,hit:'air',t},
        muzzle,true,0,false,false,now,dt)
    }
    fx.update(dt,eye,{time:now})
    return flash.visible
  }
  assert.ok(frame(.125,.043,.01))
  assert.ok(!frame(.125,.176,.01+1/15,.01+2/15))
  assert.equal(world.children.filter(o=>o.name==='Ejected brass' && o.visible).length,3)
  assert.ok(frame(1/60,.21,.21))
  assert.ok(frame(.125,1,.967))
  const peaks=[]
  for(let i=1;i<=28;i++){
    const t=.967+i/15
    if(frame(1/15,t,t))peaks.push(i)
  }
  assert.ok(peaks.length>10 && peaks.length<25)
  // At 30 Hz a delayed packet on the room clock still gets one full sample.
  assert.ok(frame(1/30,2.93,2.9))
  assert.ok(!frame(1/30,2.963))
})

test('a late bolt opens at shot time plus its delay, even midway through a single long frame',()=>{
  const port=new T.Group(),muzzle=new T.Object3D()
  port.name='sr'
  port.add(muzzle)
  const eye=new T.Vector3(0,1,1)
  function sample(dt,t){
    const world=new T.Group(),fx=effects(world),shot={weapon:'sr',who:0,x:0,y:1,z:-10,t:0,id:33,hit:'air'}
    fx.fire(shot,muzzle,true,0,false,false,t,dt)
    fx.update(dt,eye,{time:t})
    const shell=world.getObjectByName('Ejected brass')
    return {fx,shell}
  }
  const early=sample(.35,.187),later=sample(.21,.317)
  assert.ok(!early.shell.visible && later.shell.visible)
  early.fx.update(.13,eye,{time:.317})
  assert.ok(early.shell.visible && early.shell.position.distanceTo(later.shell.position)<1e-6)
  assert.ok(early.shell.quaternion.angleTo(later.shell.quaternion)<1e-6)
})

test('a near miss crossing the shoulder never turns into a full-width bar in either sight',()=>{
  for(const scope of [true,false]){
    const world=new T.Group(),fx=effects(world),muzzle=new T.Object3D()
    world.add(muzzle)
    muzzle.position.set(-4,1,0)
    const view=new T.Vector3(0,1,1)
    const event={weapon:'ar',who:2,x:10,y:1,z:0,hit:'air',t:0}
    fx.fire(event,muzzle,false,0,false,scope)
    const rays=world.getObjectByName('Traces'),matrix=new T.Matrix4()
    const position=new T.Vector3(),color=new T.Color(),scale=new T.Vector3()
    fx.update(1/30,view,{time:0},scope)
    rays.getMatrixAt(rays.count-1,matrix)
    rays.getColorAt(rays.count-1,color)
    matrix.decompose(position,new T.Quaternion(),scale)
    assert.ok(position.distanceTo(view)<1.15)
    assert.ok(scale.y>0 && scale.y/position.distanceTo(view)<=(scope?.065:.236))
    assert.ok(color.r>0 && color.r<.04)
    fx.update(.25,view,{time:.26},scope)
    fx.update(.01,view,{time:.27},scope)
    assert.equal(rays.count,0)
  }
})

test('a late shot cannot light a replacement weapon on either shoulder or the opponent',async()=>{
  const {g,actors,draw,visible}=await create(true)
  for(const who of [0,1]){
    const shot={type:'shot',id:15,who,weapon:'ar',x:1,y:1,z:-1,t:g.time-.28,hit:'air'}
    draw([shot],true)
    assert.equal(visible('Muzzle flash').length,0)
    assert.equal(visible('Ejected brass').length,0)
    assert.equal(visible('Traces').length,0)
    draw([{...shot,id:16,t:g.time,weapon:g.players[who].weapon}],true)
    assert.equal(visible('Muzzle flash').length,1)
    for(let i=0;i<60;i++)draw([],true)
  }
  actors.dispose()
})

test('settled boots keep a visible support on fresh snapshots and follow detail changes',async()=>{
  const {g,kits,actors}=await create(true)
  const mat=new T.MeshStandardMaterial()
  const body=operator(kits.far,mat,true)
  const state={...g.players[1],hp:0,weapon:'smg',status:'dead',fellAt:0,yaw:0,x:0,z:0}
  const sole={angle:0,x:.02,z:.15}
  const second={...state}
  body.update(1,1,state)
  const far=foothold(sole,[state])
  assert.ok(far>.3)
  body.update(1/30,1.03,second)
  assert.equal(foothold(sole,[second]),far)
  body.quality(kits.near)
  const third={...second}
  body.update(1/30,1.067,third)
  const close=foothold(sole,[third])
  const reference=operator(kits.near,mat,true)
  reference.update(1,1,state)
  assert.equal(close,foothold(sole,[state]))
  assert.notEqual(close,far)
  actors.dispose()
  mat.dispose()
})

test('during the last part of a shoulder sweep both rigs agree on the gun, wrists and ejection port',async()=>{
  const {g,p,eye,scene,actors,visible}=await create(false)
  const v=()=>new T.Vector3()
  const delta=(a,b,name)=>{
    const gap=a.getWorldPosition(v()).distanceTo(b.getWorldPosition(v()))
    assert.ok(gap<.0001,name+' '+gap+' m')
  }
  const draw=(link,events=[],dt=1/120)=>{
    actors.update(dt,g,0,0,events,p,{external:false,scoped:false,link})
    scene.updateMatrixWorld()
  }
  for(const id of SLOTS){
    p.weapon=id
    p.yaw=-.345
    p.pitch=.24
    eye.rotation.set(p.pitch,.265,.074,'YXZ')
    eye.position.set(.65,1.89,32.24)
    eye.updateMatrixWorld()
    for(const part of [0,.27,.445,.52,.7,.94]){
      p.reload=part?weapon(id).reload*(1-part):0
      draw(1)
      const body=actors.instances[0]
      assert.ok(!body.root.visible && !body.shadow.visible)
      assert.ok(!visible('Operator').includes(body.root))
      for(const name of ['Muzzle','Trigger','Cradle','Magazine']){
        delta(eye.getObjectByName(name),body.root.getObjectByName(name),id+' '+part+' '+name)
      }
      for(const [i,name] of ['ForeL','ForeR'].entries()){
        const fore=eye.getObjectByName(name)
        const upper=eye.getObjectByName(i?'UpperR':'UpperL')
        assert.ok(upper.visible && fore.visible)
        const cuff=upper.localToWorld(new T.Vector3(0,-.306,0))
        assert.ok(cuff.distanceTo(fore.getWorldPosition(v()))<.0001)
        const wrist=fore.localToWorld(new T.Vector3(0,-.28,0))
        const point=body.root.localToWorld(body.weapon.wrists[i].clone())
        assert.ok(wrist.distanceTo(point)<.0001)
      }
    }
    p.reload=0
    const shot={id:23,type:'shot',t:g.time,who:0,weapon:id,x:0,y:1,z:-3,hit:'air'}
    draw(.65,[shot])
    const muzzle=eye.getObjectByName('Muzzle')
    assert.equal(visible('Muzzle flash').length,1)
    delta(muzzle,visible('Muzzle flash')[0],id+' blended flash')
    const brass=visible('Ejected brass')
    const s=muzzle.getWorldScale(v()).x
    assert.ok(s>.32 && s<1,'receiver must still be between the two mounts')
    if(id==='sr')assert.equal(brass.length,0)
    else assert.ok(Math.abs(brass[0].scale.x-s*.96)<.0001)
    actors.update(.008,g,0,0,[],p,{external:true})
    scene.updateMatrixWorld()
    delta(actors.instances[0].weapon.muzzle,visible('Muzzle flash')[0],id+' reattached flash')
    if(id==='sr'){
      actors.update(.29,g,0,0,[],p,{external:true})
      assert.equal(visible('Ejected brass')[0].scale.x,.96)
    }
    for(let i=0;i<22;i++)draw(0,[],.05)
    assert.equal(visible('Ejected brass').length,0)
  }
  actors.dispose()
})

test('the low muzzle and the helmet leave the reticle clear over the deck in landscape and portrait',async()=>{
  const {actors,g,eye,scene,p}=await create(true)
  g.bots=[]
  g.players=[p]
  const ray=new T.Raycaster(),meshes=[]
  for(const id of SLOTS)for(const aspect of [16/9,390/844])for(const pitch of [-.59,-.8,-.88,-.94]){
    p.pitch=pitch
    p.weapon=id
    eye.aspect=aspect
    const draw=combatCamera(eye)
    for(let n=0;n<22;n++){
      const third=n<10 || n>=15,side=n<3?1:-1
      const frame=draw(g,0,{yaw:p.yaw,pitch,third,side},0,1/30)
      actors.update(1/30,g,0,0,[],p,frame)
      scene.updateMatrixWorld()
      meshes.length=0
      for(const root of [eye,actors.instances[0].root])root.traverseVisible(o=>{
        if(o.isMesh && !o.material.transparent)meshes.push(o)
      })
      ray.setFromCamera({x:frame.x,y:frame.y},eye)
      if(frame.link){
        for(const side of ['L','R']){
          const fore=eye.getObjectByName('Fore'+side),upper=eye.getObjectByName('Upper'+side)
          assert.ok(upper.visible && fore.visible)
          const cuff=upper.localToWorld(new T.Vector3(0,-.306,0))
          assert.ok(cuff.distanceTo(fore.getWorldPosition(new T.Vector3()))<.0001)
        }
      }
      const [hit]=ray.intersectObjects(meshes,false)
      assert.ok(!hit,[id,aspect,pitch,n,hit?.object.name].join(' '))
    }
  }
  actors.dispose()
})

test('hip fire keeps a compact core without reducing the sighted plume or a guard’s flash',()=>{
  function sample(weapon,ads,local=true,scope=false){
    const world=new T.Scene(),fx=effects(world),port=new T.Group(),muzzle=new T.Object3D()
    port.name=weapon
    port.scale.setScalar(local?.32:1)
    port.add(muzzle)
    world.add(port)
    fx.fire({weapon,id:1,who:local?0:2,t:0,x:0,y:0,z:-20,hit:'air'},muzzle,local,ads,false,scope,0,1/30)
    fx.update(1/30,new T.Vector3(0,0,local?.45:10),{time:0},scope)
    const core=world.children.find(o=>o.name==='Muzzle flash' && o.visible)
    return {width:core?.scale.x||0,light:fx.burstLight.intensity}
  }
  for(const [id,gain] of [['ar',1],['smg',.81],['sr',1.38]]){
    const hip=sample(id,0),aim=sample(id,1),between=sample(id,.5)
    assert.ok(hip.width/gain>.067 && hip.width/gain<.073)
    assert.ok(aim.width/gain>.046 && aim.width/gain<.052)
    assert.ok(hip.width>between.width && between.width>aim.width)
    assert.ok(hip.light>0 && hip.light===aim.light)
    assert.ok(sample(id,0,false).width/gain>.5)
  }
  assert.equal(sample('sr',1,true,true).width,0)
})

test('warming the shot materials leaves the live chamber, camera and particle pools untouched',()=>{
  const scene=new T.Scene(),camera=new T.PerspectiveCamera(65,16/9,.01,500)
  scene.add(camera)
  camera.add(new T.Group())
  const fx=effects(scene)
  const snapshot=()=>{
    const state=[]
    scene.updateMatrixWorld()
    scene.traverse(o=>state.push([o.uuid,o.visible,o.matrixWorld.toArray(),o.count,
      o.instanceMatrix?.array.slice(),o.instanceColor?.array.slice()]))
    return state
  }
  const original=snapshot()
  for(let i=0;i<2;i++){
    const release=fx.prime(camera)
    const overlay=camera.children.at(-1)
    assert.equal(overlay.children.length,6)
    const disposed=[]
    for(const sample of overlay.children){
      assert.equal(sample.visible,true)
      const live=scene.children.find(o=>o.material && o.material===sample.material)
      assert.ok(live && live!==sample)
      if(!sample.isInstancedMesh)continue
      assert.notEqual(sample.instanceMatrix.array,live.instanceMatrix.array)
      sample.addEventListener('dispose',()=>disposed.push(sample))
    }
    release()
    assert.equal(overlay.parent,null)
    assert.equal(disposed.length,2)
    assert.deepEqual(snapshot(),original)
  }
  // Warm native WebGL by drawing only the isolated samples. A linked
  // shader alone does not cover the geometry or attachment formats.
  const textures=new Set(),disposed=[]
  const viewport=new T.Vector4(3,2,800,600),rect=new T.Vector4(4,5,60,90)
  const renderer={
    shadowMap:{enabled:true,autoUpdate:true,needsUpdate:true},
    viewport:viewport.clone(),rect:rect.clone(),clip:false,
    getViewport(v){return v.copy(this.viewport)},
    getScissor(v){return v.copy(this.rect)},
    getScissorTest(){return this.clip},
    setViewport(x,...rest){x.isVector4?this.viewport.copy(x):this.viewport.set(x,...rest)},
    setScissor(x,...rest){x.isVector4?this.rect.copy(x):this.rect.set(x,...rest)},
    setScissorTest(value){this.clip=value},
    render(stage,eye){
      assert.notEqual(eye,camera)
      assert.notEqual(stage,scene)
      assert.equal(stage.fog,scene.fog)
      assert.equal(stage.children.filter(o=>o.isPointLight).length,1)
      assert.equal(this.clip,true)
      assert.deepEqual(this.viewport.toArray(),[0,0,32,32])
      assert.ok(this.rect.equals(this.viewport))
      assert.deepEqual(this.shadowMap,{enabled:true,autoUpdate:false,needsUpdate:false})
      assert.deepEqual(snapshot(),original)
      assert.equal(eye.children.length,1)
      const pieces=eye.children[0].children
      assert.equal(pieces.length,8)
      for(const shape of Object.values(fx.shapes))assert.ok(pieces.some(o=>o.geometry===shape))
      for(const piece of pieces){
        if(piece.material.map)textures.add(piece.material.map)
        if(piece.isInstancedMesh){
          piece.addEventListener('dispose',()=>disposed.push(piece))
          if(piece.name==='Traces')assert.ok(piece.instanceColor)
        }
      }
      if(this.fail)throw Error('draw unavailable')
    }
  }
  const restored=()=>{
    assert.ok(renderer.viewport.equals(viewport))
    assert.ok(renderer.rect.equals(rect))
    assert.equal(renderer.clip,false)
    assert.deepEqual(renderer.shadowMap,{enabled:true,autoUpdate:true,needsUpdate:true})
    assert.deepEqual(snapshot(),original)
  }
  fx.prepare(renderer,camera,scene)
  assert.equal(textures.size,4)
  assert.equal(disposed.length,2)
  restored()
  renderer.fail=true
  assert.throws(()=>fx.prepare(renderer,camera,scene),/draw unavailable/)
  assert.equal(disposed.length,4)
  restored()
})

test('the roll and both hands stay registered across two kits, a shoulder change and a forced weapon switch',async()=>{
  for(const low of [true,false]){
    const {g,actors,p,draw,visible,scene}=await create(low)
    g.bots=[]
    Object.assign(p,{meds:2,hp:10})
    const kit=scene.getObjectByName('Dressing')
    const use=(heal,extra={},external=false)=>{
      step(g,[{heal,...extra}],1/60)
      draw([],external)
    }
    const had=[]
    let before=null
    for(let i=1;i<=244;i++){
      const shoulder=i>=56 && i<68
      use(true,{},shoulder)
      if(!p.heal)assert.equal(visible('Dressing').length,0)
      if(shoulder){
        assert.equal(visible('Sling').length,1)
        assert.deepEqual(visible('Dressing'),[actors.instances[0].bandage().kit])
        assert.ok(!kit.visible)
      }
      if([46,69,168,197].includes(i)){
        assert.deepEqual(visible('Dressing'),[kit])
        had.push(p.meds)
      }
      if(i===120)before=scene.getObjectByName('Dressing').parent.getObjectByName('Cradle')
        .getWorldPosition(new T.Vector3())
      if(i===121){
        const after=kit.parent.getObjectByName('Cradle').getWorldPosition(new T.Vector3())
        assert.ok(after.distanceTo(before)<.002)
      }
    }
    assert.deepEqual(had,[2,2,1,1])
    assert.equal(p.hp,100)
    Object.assign(p,{meds:1,hp:48})
    for(let i=0;i<50;i++)use(true)
    assert.ok(kit.visible)
    use(true,{weapon:'smg'})
    for(let i=0;i<125;i++)use(false)
    assert.equal(p.weapon,'smg')
    assert.equal(visible('Dressing').length,0)
    assert.equal(visible('Pull tab').length,0)
    assert.equal(p.meds,0)
    actors.dispose()
  }
})

test('a single dressing stays in the grip as the camera passes over either shoulder',async()=>{
  for(const low of [false,true]){
    const {g,p,actors,scene,visible,eye}=await create(low)
    g.bots=[]
    const compose=combatCamera(eye)
    const aim=()=>({yaw:p.yaw,pitch:p.pitch})
    eye.aspect=16/9
    eye.near=.025
    eye.far=480
    Object.assign(p,{hp:36,meds:1})
    const phases=new Set()
    for(let tick=0;tick<240;tick++){
      if(!(tick%2))step(g,[{heal:true}])
      const third=tick>=67 && tick<110 || tick>=138
      const frame=compose(g,0,{...aim(),third,side:tick<134?1:-1},0,1/120)
      actors.update(1/120,g,0,0,[],p,frame)
      scene.updateMatrixWorld()
      if(tick<64 || tick>177)continue
      const [kit,...duplicates]=visible('Dressing')
      assert.ok(kit && !duplicates.length)
      const [hand]=visible('Cradle').filter(h=>h.parent.parent===kit.parent)
      const grip=kit.getWorldPosition(new T.Vector3())
      const handBox=new T.Box3().setFromObject(hand,true)
      assert.ok(handBox.containsPoint(grip),'support glove lost the roll')
      if(tick>=97 && tick<=171){
        const tab=kit.getObjectByName('Pull tab').localToWorld(new T.Vector3(.5,0,0))
        const scale=kit.parent.getWorldScale(new T.Vector3()).x
        for(const [finger,offset] of [['TriggerIndex',[.005,-.122,-.014]],['TriggerThumb',[-.021,-.13,.01]]]){
          const tip=kit.parent.getObjectByName(finger).localToWorld(new T.Vector3(...offset))
          assert.ok(tab.distanceTo(tip)/scale<.015,finger+' missed at '+tick)
        }
      }
      if(frame.external)phases.add('back')
      else if(frame.link)phases.add(tick<134?'right':'left')
      else phases.add('eye')
    }
    assert.equal(phases.size,4)
    actors.dispose()
  }
})

test('one access key tracks the support palm through both camera hand-offs',async()=>{
  for(const low of [false,true])for(const side of [1,-1]){
    const {g,p,actors,scene,visible,eye}=await create(low)
    g.bots=[]
    const compose=combatCamera(eye),views=new Set(),lights=new Set()
    for(let tick=0;tick<150;tick++){
      if(!(tick%2))step(g,[{search:true}])
      const third=tick>=40 && tick<66
      const frame=compose(g,0,{yaw:p.yaw,pitch:p.pitch,third,side},0,1/120)
      actors.update(1/120,g,0,0,[],p,frame)
      scene.updateMatrixWorld()
      const keys=visible('Access key')
      const tag=[low,side,tick].join(' ')
      assert.ok(keys.length<=1,tag+' duplicate')
      if(tick>=35 && tick<83){
        const [key]=keys
        assert.ok(key,tag+' missing')
        const palm=key.parent.getObjectByName('Cradle')
        const grip=key.getWorldPosition(new T.Vector3())
        assert.ok(new T.Box3().setFromObject(palm,true).containsPoint(grip),tag+' loose')
        views.add(frame.external?'third':frame.link?third?'out':'in':'first')
      }
      if(keys.length)lights.add(visible('Access status')[0].geometry.drawRange.count/36)
    }
    assert.equal(views.size,4)
    assert.equal(lights.size,7)
    assert.equal(visible('Access key').length,0)
    assert.equal(p.bag.length,1)
    actors.dispose()
  }
})
