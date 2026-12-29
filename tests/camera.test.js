import test from 'node:test'
import assert from 'node:assert/strict'
import * as T from 'three'
import { createGame, EYE, traceAim, step } from '../src/sim.js'
import { combatCamera, freeFraction } from '../src/camera.js'
import { angleAt, caseContact, drawCase, releaseAt, PIN_Y, PIN_Z } from '../src/cases.js'
import { CACHES } from '../src/map.js'
import { scars } from '../src/kit/particles.js'
import { scopeReading, hitResponse, impactPosition } from '../src/sights.js'
import { takes } from './scenarios.js'
import { riseAt } from '../src/footing.js'
import { sightline, aimAmount } from '../src/weapons.js'

const near=(a,b,eps=1e-6)=>assert.ok(Math.abs(a-b)<eps,`${a} vs ${b}`)
const V=(...v)=>new T.Vector3(...v)
const camera=()=>new T.PerspectiveCamera(70,16/9,.025,480)

test('TL-05: project a settled shot at trigger time, then the same impact with recoil',()=>{
  for(const [weapon,damage] of [['ar',68],['smg',45],['sr',150]]){
    for(const aspect of [16/9,9/16,4/3]){
      const game=createGame(1,23281,{weapon}),p=game.players[0]
      const eye=camera(),compose=combatCamera(eye)
      eye.aspect=aspect
      step(game,[{ads:true}],.4)
      const before=compose(game,0,p,1,.4)
      const centre=traceAim(game,p,p.yaw,p.pitch)
      assert.equal(before.identified,2)
      assert.equal(before.scoped,weapon==='sr')
      const axis=impactPosition(before,centre,aspect,1)
      near(Math.hypot(axis.x,axis.y),0)
      step(game,[{ads:true,fire:true}],1/30)
      const shot=game.events.find(e=>e.type==='shot' && e.who===0)
      assert.ok(shot.head && shot.target===2 && shot.damage===damage)
      const point=impactPosition(before,shot,aspect,1)
      const error=Math.hypot(point.x*aspect,point.y)
      if(weapon==='sr'){
        assert.equal(before.cone,0)
        near(error,0)
      }else{
        assert.ok(error>0 && error<=before.cone)
        // Check against the original first-pull dispersion envelope,
        // independent of both the HUD projection and the mutable player.
        near(error/before.cone,Math.sqrt(.75487767),1e-5)
      }
      const after=compose(game,0,p,1,1/30)
      const drift=impactPosition(after,shot,aspect,1)
      const projected=V(shot.x,shot.y,shot.z).project(eye)
      near(drift.x,projected.x)
      near(drift.y,projected.y)
      assert.ok(drift.y<point.y && drift.x<point.x)
    }
  }
})

test('shoulder sight projects the first physical contact after recoil through the current camera',()=>{
  const game=createGame(1,129),p=game.players[0]
  for(const side of [-1,1])for(const aspect of [16/9,1,9/16]){
    const eye=camera()
    eye.aspect=aspect
    const compose=combatCamera(eye)
    for(const [yaw,pitch] of [[0,0],[-.54,-.35],[-.73,0],[.36,.073],[.11,-.3]]){
      Object.assign(p,{yaw,pitch,kickX:.0003,kickY:.0013})
      const frame=compose(game,0,{third:true,side,yaw,pitch},0,.016)
      assert.ok(frame.external)
      const aim=sightline(p),hit=traceAim(game,p,aim.yaw,aim.pitch)
      const expected=V(hit.x,hit.y,hit.z).project(eye)
      near(frame.x,expected.x)
      near(frame.y,expected.y)
      assert.ok(Math.abs(frame.x)<1 && Math.abs(frame.y)<1)
      assert.equal(frame.identified,undefined)
    }
  }
})

test('changing sides sweeps the shoulder, a wall in front or behind retracts the camera and recovery is stable',()=>{
  const game=createGame(1,28,{weapon:'sr'}),p=game.players[0]
  const eye=camera(),compose=combatCamera(eye)
  const view={third:true,side:1,yaw:0,pitch:0}
  const draw=()=>compose(game,0,view,0,1/60)
  assert.ok(draw().external)
  const start=eye.position.x
  view.side=-1
  draw()
  assert.ok(eye.position.x>0 && eye.position.x<start)
  for(let n=0;n<50;n++)draw()
  near(eye.position.x,-start)
  // Behind the left-hand stack, facing or backing up to its flat end.
  Object.assign(p,{x:-6,z:27.41})
  assert.ok(!draw().external)
  near(eye.position.z,p.z)
  view.yaw=Math.PI
  assert.ok(!draw().external)
  near(eye.position.z,p.z)
  p.z=31
  for(let i=0;i<45;i++)draw()
  assert.ok(draw().external)
  assert.ok(eye.position.z>=27.17)
  view.pitch=1.21
  assert.ok(!draw().external)
  view.pitch=0
  p.z=-41.61
  assert.ok(!draw().external)
})

test('shoulder motion accelerates from rest and follows the same path at 24–144 Hz',()=>{
  let common
  for(const hz of [24,30,60,90,120,144]){
    const game=createGame(1,28),eye=camera(),compose=combatCamera(eye)
    const view={third:true,side:1,yaw:0,pitch:0}
    const sample=dt=>compose(game,0,view,0,dt)
    assert.ok(sample(0).external)
    const start=eye.position.x
    view.side=-1
    let elapsed=0,old=0,peak=0
    for(let n=1;n<=Math.ceil(hz*.5);n++){
      const f=sample(1/hz)
      const fraction=(start-eye.position.x)/(2*start)
      const step=fraction-old
      elapsed+=1/hz
      assert.ok(f.external && step>=-1e-8 && fraction<=1+1e-8)
      if(n===1)assert.ok(step>0 && step<=.27,'left shoulder jumped on first frame')
      peak=Math.max(peak,step)
      if(elapsed>=.20)assert.ok(fraction>.95,'switch still lagging')
      if(n*2===hz)near(eye.position.x,-start)
      if(n*6===hz){
        common??=fraction
        near(fraction,common)
      }
      old=fraction
    }
    assert.ok(peak<=(hz===24?.35:.29))
  }
})

test('a 60 Hz simulation and a 30 Hz room snapshot keep the same shoulder travel time',()=>{
  for(const rate of [30,60])for(const hz of [24,30,60,90,120,144]){
    const game=createGame(1,28),eye=camera(),compose=combatCamera(eye)
    const view={third:true,side:1,yaw:0,pitch:0}
    assert.ok(compose(game,0,view,0,0).external)
    view.third=false
    for(let n=1;n<=Math.ceil(hz*.2);n++){
      game.time=Math.floor(n*rate/hz)/rate
      const frame=compose(game,0,view,0,1/hz)
      const boom=Math.max(0,1-n/(hz*.195))
      near(eye.position.z-game.players[0].z,2.15*boom*(.35+.65*boom))
      if(!boom)assert.ok(!frame.external && !frame.link)
    }
  }
})

test('a second shoulder tap carries velocity, and reduced motion snaps to the chosen side',()=>{
  const game=createGame(1,19),eye=camera(),compose=combatCamera(eye)
  const view={third:true,side:1,yaw:0,pitch:0}
  function x(dt){
    assert.ok(compose(game,0,view,0,dt).external)
    return eye.position.x
  }
  const start=x(0)
  view.side=-1
  const midway=x(.062)
  view.side=1
  const next=x(.005)
  assert.ok(next<midway && midway-next<.1)
  for(let i=0;i<30;i++)assert.ok(Math.abs(x(1/75))<=start+1e-6)
  near(eye.position.x,start)
  view.reduced=true
  view.side=-1
  near(x(.001),-start)
  view.reduced=false
  near(x(.08),-start)
  view.side=1
  near(x(.6),start)
})

test('only a settled, unobstructed view identifies a guard, scope is 4x and remembers shoulder across bolt cycle',()=>{
  const g=createGame(1,11,{weapon:'sr'}),p=g.players[0],eye=camera(),compose=combatCamera(eye)
  const view={third:true,side:-1,yaw:0,pitch:0}
  const draw=ads=>compose(g,0,view,ads,.02)
  const first=draw(0)
  assert.ok(first.external && !first.identified)
  step(g,[{ads:true}],.12)
  assert.equal(draw(.6).identified,undefined)
  step(g,[{ads:true}],.3)
  const scope=draw(1)
  assert.ok(scope.scoped && !scope.external)
  near(Math.tan(35*Math.PI/180)/Math.tan(scope.fov*Math.PI/360),4)
  assert.equal(scope.identified,2)
  step(g,[{fire:true,ads:true}])
  step(g,[{ads:true}],.3)
  const rearm=draw(.015)
  assert.ok(!rearm.external && !rearm.scoped)
  step(g,[],.4)
  assert.equal(draw(0).side,-1)
  assert.ok(draw(0).external)
  Object.assign(p,{x:-6,z:32,ads:true,steady:1})
  assert.equal(draw(1).identified,undefined)
  assert.ok(draw(1).distance<5.1)
})

// Consume the author's shape list with real Three.js boxes. This exercise
// uses a triangle raycaster independent of the simulation's slab equations.
function crate(i){
  const origin=CACHES[i],sign=Math.sign(origin.z)
  const parent=new T.Group(),lid=new T.Group(),latch=new T.Group()
  const box=new T.BoxGeometry(),mat=new T.MeshBasicMaterial()
  lid.position.set(origin.x,.61,origin.z-sign*.4)
  lid.rotation.set(0,sign<0?Math.PI:0,0,'YXZ')
  parent.add(lid)
  latch.position.set(0,PIN_Y,PIN_Z)
  lid.add(latch)
  const add=o=>({box(x,y,z,w,h,d,color,angle=0){
    const child=new T.Mesh(box,mat)
    child.position.set(x,y,z)
    child.scale.set(w,h,d)
    child.rotation.y=angle
    o.add(child)
  }})
  drawCase(add(parent),add(lid),add(latch),origin.x,origin.z)
  return {parent,lid,latch,dispose(){box.dispose();mat.dispose()}}
}

test('same case face, distance and normal as the mesh on both shores throughout opening',()=>{
  const g=createGame(2,73)
  for(const i of [0,1]){
    const {x,z}=CACHES[i],side=Math.sign(z)
    const {parent,lid,latch,dispose}=crate(i)
    const rc=new T.Raycaster()
    g.openedAt[i]=0
    let hits=0,covers=0,catches=0
    for(const time of [0,.025,.066,.08,.101,.137,.188,.249,.317,1]){
      g.time=time
      lid.rotation.x=angleAt(time,0)
      latch.rotation.x=releaseAt(time,0)
      parent.updateMatrixWorld()
      for(const [u,v] of [[.52,1.9],[-1.59,1.2],[.098,-2.1],[1.44,-.622]]){
        const eye=V(x+u,EYE,z+v*side)
        for(const col of [-.66,-.558,-.33,.025,.186,.432,.611])
        for(const height of [.12,.38,.597,.73,.88,1.015,1.21,1.46]){
          const dir=V(x+col,height,z).sub(eye).normalize()
          rc.set(eye,dir)
          rc.far=3.4
          const first=rc.intersectObject(parent)[0]
          const contact=caseContact(g,eye,EYE,dir.x,dir.y,dir.z,3.4)
          assert.equal(!!contact,!!first,'mesh vs trace at '+[i,time,u,v,col,height])
          if(!first)continue
          hits++
          if(contact.lid)covers++
          assert.equal(contact.caseId,i)
          const group=first.object.parent
          if(group===latch)catches++
          assert.equal(contact.lid,group===lid||group===latch)
          assert.equal(contact.latch!=null,group===latch)
          near(contact.distance,first.distance)
          const normal=first.face.normal.clone().transformDirection(first.object.matrixWorld)
          near(normal.dot(V(contact.nx,contact.ny,contact.nz)),1)
        }
      }
    }
    assert.ok(hits>500 && covers>190 && catches>10)
    dispose()
  }
})

test('a hit decal retains its local coordinates as a lid opens and obstructs a low camera',()=>{
  for(const i of [0,1]){
    const game=createGame(2,284),p=game.players[i]
    const {x,z}=CACHES[i],sign=Math.sign(z)
    Object.assign(p,{x,z:z+sign*2})
    near(freeFraction(p,0,-.45,-sign*3,game),1)
    const e=traceAim(game,p,p.yaw,-.364)
    assert.ok(e.lid)
    const {lid,dispose}=crate(i)
    const world=new T.Group(),mark=scars(world)
    mark(e)
    const mesh=world.getObjectByName('Surface marks')
    const expected=lid.worldToLocal(V(e.x,e.y,e.z).addScaledVector(V(e.nx,e.ny,e.nz),.002))
    game.openedAt[i]=0
    for(const t of [.01,.067,.173,.28]){
      game.time=t
      mark.follow(game)
      lid.rotation.x=angleAt(t,0)
      const matrix=new T.Matrix4()
      mesh.getMatrixAt(0,matrix)
      const got=lid.worldToLocal(V().setFromMatrixPosition(matrix))
      near(got.distanceTo(expected),0,.000003)
    }
    assert.ok(freeFraction(p,0,-.45,-sign*3,game)<.91)
    dispose()
    mesh.geometry.dispose()
    mesh.material.map.dispose()
    mesh.material.dispose()
    mesh.dispose()
  }
})

test('a hit stays on the release plate through both pivots, including a replay reset',()=>{
  for(const i of [0,1]){
    const game=createGame(2,73),p=game.players[i]
    const {x,z}=CACHES[i],side=Math.sign(z)
    const {lid,latch,dispose}=crate(i)
    Object.assign(p,{x:x+.54*side,z:z+1.85*side})
    const e=traceAim(game,p,i?Math.PI:0,Math.atan((.545-EYE)/(1.85-.506)))
    assert.ok(e.lid && e.latch!=null && e.caseId===i)
    const mark=scars(new T.Group())
    mark(e)
    const expected=latch.worldToLocal(V(e.x,e.y,e.z).addScaledVector(V(e.nx,e.ny,e.nz),.002))
    game.openedAt[i]=0
    for(let k=0;k<=55;k++){
      if(k===55)game.openedAt[i]=null
      game.time=k/120
      lid.rotation.x=angleAt(game.time,game.openedAt[i])
      latch.rotation.x=releaseAt(game.time,game.openedAt[i])
      mark.follow(game)
      const matrix=new T.Matrix4()
      mark.mesh.getMatrixAt(0,matrix)
      near(latch.worldToLocal(V().setFromMatrixPosition(matrix)).distanceTo(expected),0,.000003)
    }
    dispose()
    mark.mesh.geometry.dispose()
    mark.mesh.material.map.dispose()
    mark.mesh.material.dispose()
    mark.mesh.dispose()
  }
})

test('the final view settles on this side of an open case, without changing the round or reduced-motion view',()=>{
  for(const third of [false,true]){
    const game=createGame(1,10),p=game.players[0],eye=camera()
    const compose=combatCamera(eye)
    const view={yaw:p.yaw,pitch:0,third}
    const start=compose(game,0,{...view,fall:1},0,.01)
    assert.equal(start.fall,0)
    Object.assign(p,{status:'dead',hp:0})
    const original=structuredClone(game)
    const old=eye.matrixWorld.clone()
    compose(game,0,{...view,fall:1,reduced:true},0,.01)
    assert.ok(eye.matrixWorld.equals(old))
    for(let i=0;i<=30;i++)compose(game,0,{...view,fall:i/30},0,1/30)
    assert.ok(!eye.matrixWorld.equals(old))
    assert.deepEqual(game,original)
    if(!third){
      assert.ok(eye.position.y>.55 && eye.position.y<.6)
      Object.assign(p,CACHES[0])
      compose(game,0,{...view,fall:1},0,.016)
      assert.ok(eye.position.y>1.0)
      game.openedAt[0]=0
      game.time=.26
      compose(game,0,{...view,fall:1},0,.016)
      assert.ok(eye.position.y>.77)
    }
  }
})

test('near head hit stays at its impact when a second guard comes into view and the next shots miss',()=>{
  const take=takes.pressure,g=createGame(1,take.seed,take),p=g.players[0]
  const eye=camera(),compose=combatCamera(eye)
  let hit,misses=0,last=0
  for(let i=1;i<=82;i++){
    const input=take.input(i/60)
    step(g,[input])
    if(i%2!==0)continue
    const frame=structuredClone(compose(g,0,{...input,yaw:p.yaw,pitch:p.pitch},0,1/30))
    for(const e of g.events.filter(e=>e.id>last)){
      last=e.id
      if(e.who!==0 || e.type!=='shot')continue
      if(e.kill)hit=e
      if(hit && !e.damage)misses++
    }
    if(i<62 || i>80)continue
    assert.equal(hit.target,2)
    const expected=V(hit.x,hit.y,hit.z).project(eye)
    const mark=impactPosition(frame,hit,960,540)
    near(mark.x,expected.x)
    near(mark.y,expected.y)
    if(i===62){
      assert.ok(Math.abs(mark.x-frame.x)*480>25)
      assert.ok(Math.abs(mark.y-frame.y)*270>12)
    }
    assert.equal(impactPosition(frame,{x:p.x,y:EYE,z:p.z+8},960,540),undefined)
    assert.equal(impactPosition(frame,{x:p.x+50,y:EYE,z:p.z},960,540),undefined)
  }
  assert.ok(misses>=2)
})

test('releasing the precision optic takes several frames without retaining the precision reticle',()=>{
  for(const hz of [30,60,120])for(const fired of [false,true]){
    const game=createGame(1,3,{weapon:'sr'}),p=game.players[0]
    const compose=combatCamera(camera())
    const view={third:false,yaw:0,pitch:0}
    step(game,[{ads:true}],.45)
    const dt=1/hz
    let zoom=1,frame=compose(game,0,view,zoom,dt)
    assert.ok(frame.scoped && frame.identified===2)
    let samples=0
    for(let n=0;n<hz*.45;n++){
      step(game,[{ads:fired,fire:fired && n===0}],dt)
      zoom=aimAmount(p,zoom,dt)
      const prev=frame.fov
      frame=compose(game,0,view,zoom,dt)
      if(p.ads)continue
      assert.ok(!frame.scoped && frame.identified===undefined)
      assert.ok(frame.fov>=prev && (frame.fov-prev)*hz<600,
        'abrupt change at '+hz+' Hz, '+prev+' → '+frame.fov)
      if(frame.fov>20 && frame.fov<69)samples++
    }
    assert.ok(samples>=3)
    assert.equal(frame.fov,70)
    assert.equal(zoom,0)
  }
})

test('crossing a fallen guard raises the view, shot origin and both target volumes together',()=>{
  const g=createGame(1,862,{weapon:'sr'}),[p]=g.players,[down,target]=g.bots
  g.bots=[down,target]
  g.time=2
  Object.assign(p,{z:20,ads:true,steady:1})
  Object.assign(down,{x:0,z:20,yaw:Math.PI,hp:0,fellAt:0})
  Object.assign(target,{x:0,z:4,yaw:Math.PI})
  const rise=riseAt(p,g),eye=camera(),compose=combatCamera(eye)
  assert.ok(rise>.3 && rise<.5)
  const pitch=Math.atan2(-rise,p.z-target.z)
  const view=compose(g,0,{yaw:0,pitch},1,1/60)
  near(eye.position.y,EYE+rise)
  assert.equal(view.identified,target.id)
  assert.equal(traceAim(g,p,0,0).target,null,'level shot crosses above helmet')
  assert.equal(traceAim(g,p,0,pitch).head,true)
  down.z=target.z
  near(riseAt(p,g),0)
  const raised=riseAt(target,g)
  assert.ok(raised>.3)
  const level=traceAim(g,p,0,0)
  assert.equal(level.target,target.id)
  assert.equal(level.head,false,'level shot now meets the raised torso')
  assert.equal(traceAim(g,p,0,Math.atan2(raised,16)).head,true)
  down.z=p.z
  step(g,[{ads:true,pitch,fire:true}])
  const e=g.events.find(e=>e.type==='shot')
  assert.ok(e.head && e.kill && e.target===target.id)
  near(e.fromY,EYE+rise)
})

test('the same lane approach retracts at the muzzle and at the shoulder, then recovers only once',()=>{
  const script=takes.wall
  for(const hz of [24,30,60,120])for(const aspect of [16/9,9/16]){
    const game=createGame(1,script.seed,script),[p]=game.players
    const eye=camera(),compose=combatCamera(eye)
    eye.aspect=aspect
    let tick=0,shot
    const transitions=[]
    for(let n=0;n<script.seconds*hz;n++){
      const time=n/hz
      while(tick<Math.round(time*60))step(game,[script.input(++tick/60)])
      const {third,side}=script.input(time)
      const f=compose(game,0,{yaw:p.yaw,pitch:p.pitch,third,side},0,n?1/hz:0)
      assert.ok(third && eye.position.x>-4.5,'wall cut through the camera')
      if(transitions.at(-1)?.external!==f.external)
        transitions.push({external:f.external,near:f.nearCover,side})
      if(!shot && p.mag<30){
        shot=game.events.find(e=>e.who===0 && e.type==='shot')
        assert.equal(shot.hit,'steel')
        near(shot.x,-4.5)
        assert.ok(!f.external && f.nearCover)
      }
    }
    assert.ok(shot)
    assert.deepEqual(transitions.map(a=>a.external),[true,false,true,false,true])
    assert.ok(transitions[1].near && !transitions[3].near,'front and back contacts differ')
    assert.equal(transitions[4].side,-1)
  }
})

test('going to the stock never zooms out, the return never overshoots the previous shoulder',()=>{
  for(const hz of [24,30,60,120])for(const side of [-1,1])for(const id of ['ar','smg','sr']){
    const g=createGame(1,172,{weapon:id}),p=g.players[0],eye=camera()
    const view={yaw:p.yaw,pitch:p.pitch,third:true,side}
    const draw=combatCamera(eye),dt=1/hz
    const held=draw(g,0,view,0,0)
    assert.equal(held.fov,62)
    const origin=eye.position.clone(),before=origin.clone()
    let arm=origin.distanceTo(V(p.x,EYE,p.z)),zoom=0,f=held
    for(const ads of [true,false]){
      let intermediate=false
      for(let n=0;n<hz*.85;n++){
        step(g,[{ads}],dt)
        zoom=aimAmount(p,zoom,dt)
        const angle=f.fov
        f=draw(g,0,view,zoom,dt)
        const distance=eye.position.distanceTo(V(p.x,EYE,p.z))
        const sign=ads?1:-1
        assert.ok((f.fov-angle)*sign<=1e-6 && f.fov<=62.00001,[id,hz,ads,n,angle,f.fov].join(' '))
        assert.ok((distance-arm)*sign<=1e-6)
        assert.ok(eye.position.distanceTo(before)<31*dt,'jump instead of a shoulder sweep')
        assert.ok((f.link||0)<=1 && (!f.external || !f.link))
        if(f.link>0 && f.link<1)intermediate=true
        if(distance>0){
          const hit=traceAim(g,p,p.yaw,p.pitch),impact=V(hit.x,hit.y,hit.z).project(eye)
          near(f.x,impact.x)
          near(f.y,impact.y)
        }
        before.copy(eye.position)
        arm=distance
      }
      if(hz>=30)assert.ok(intermediate,'missing hand-off '+[hz,side,id,ads])
      if(ads){
        assert.equal(f.external,false)
        assert.equal(f.scoped,id==='sr')
        near(arm,0)
      }else{
        assert.ok(f.external && !f.scoped && f.side===side)
        near(f.fov,held.fov)
        near(eye.position.distanceTo(origin),0)
      }
    }
  }
})

test('manual shoulder changes pass through intermediate poses once, unless motion is reduced',()=>{
  for(const reduced of [false,true]){
    const g=createGame(1,93),eye=camera(),draw=combatCamera(eye)
    const view={third:false,reduced,yaw:0,pitch:0,side:1}
    const frame=()=>draw(g,0,view,0,1/60)
    const first=frame()
    assert.ok(!first.external && !first.link && first.fov===70)
    const eyePoint=eye.position.clone()
    for(const third of [true,false]){
      view.third=third
      let linked=0,changes=0,last=!third
      for(let i=0;i<54;i++){
        const f=frame()
        if(f.link)linked++
        if(f.external!==last)changes++
        last=f.external
      }
      assert.equal(changes,1)
      assert.equal(last,third)
      assert.ok(reduced?linked===0:linked>2)
      if(third){
        const right=eye.position.x
        view.side=-1
        frame()
        assert.ok(reduced?eye.position.x===-right:eye.position.x>0)
        for(let i=0;i<38;i++)frame()
        near(eye.position.x,-right)
      }
    }
    near(eye.position.distanceTo(eyePoint),0)
  }
})


test('the shoulder follows the deck but the reticle stays on each physical first hit',()=>{
  for(const weapon of ['ar','smg','sr'])for(const side of [-1,1]){
    const g=createGame(1,15,{weapon}),p=g.players[0],eye=camera()
    eye.aspect=320/568
    const draw=combatCamera(eye)
    for(let n=0;n<=100;n++){
      const pitch=-n*.01,yaw=-.28
      const f=draw(g,0,{third:true,side,yaw,pitch},0,1/60)
      const hit=traceAim(g,p,yaw,pitch),q=V(hit.x,hit.y,hit.z).project(eye)
      near(f.x,q.x)
      near(f.y,q.y)
      assert.ok(Math.abs(f.x)<.21 && Math.abs(f.y)<.14,[weapon,side,pitch,f.x,f.y].join(' '))
    }
  }
})

test('a sustained burst rotates the shoulder sight without throwing the camera around the player',()=>{
  for(const aspect of [16/9,844/390,390/844,1180/820])for(const side of [-1,1]){
    const game=createGame(1,27,{weapon:'smg'}),p=game.players[0]
    const eye=camera(),compose=combatCamera(eye)
    eye.aspect=aspect
    const view={third:true,side,yaw:.17,pitch:-.08}
    Object.assign(p,{yaw:view.yaw,pitch:view.pitch})
    assert.ok(compose(game,0,view,0,0).external)
    const pivot=eye.position.clone()
    const initial=eye.quaternion.clone()
    let turns=0
    for(let i=0;i<96;i++){
      p.kickX=.009*Math.sin(i*.65)
      p.kickY=.018*(1-Math.cos(i*.51))
      const f=compose(game,0,view,0,1/60)
      assert.ok(f.external)
      near(eye.position.distanceTo(pivot),0,1e-8)
      const aim=sightline(p),hit=traceAim(game,p,aim.yaw,aim.pitch)
      const marker=V(hit.x,hit.y,hit.z).project(eye)
      near(f.x,marker.x)
      near(f.y,marker.y)
      if(eye.quaternion.angleTo(initial)>.002)turns++
    }
    assert.ok(turns>75)
    view.yaw+=.42
    assert.ok(compose(game,0,view,0,1/60).external)
    assert.ok(eye.position.distanceTo(pivot)>.4)
  }
})

test('a later miss immediately clears the confirmation cross, including inside the same frame',()=>{
  assert.equal(hitResponse(-.001,false),null)
  assert.equal(hitResponse(.36,false),null)
  assert.equal(hitResponse(.1,false).pulse,0)
  assert.equal(hitResponse(0,false).pulse,1)
  assert.equal(hitResponse(.29,true),null)
  for(const hz of [24,30,60,120]){
    let last={pulse:1,opacity:1,lift:0}
    for(let n=0;n/hz<.36;n++){
      const hit=hitResponse(n/hz,false),miss=hitResponse(n/hz,true)
      assert.ok(hit.pulse<=last.pulse && hit.opacity<=last.opacity && hit.lift>=last.lift)
      assert.ok(!miss || !miss.pulse && miss.opacity<=.58 && miss.opacity<=hit.opacity)
      last=hit
    }
  }
})

test('scope samples only a visible subject and clears the range on the first unsighted frame',()=>{
  for(const [id,distance] of [[6,37.8],[3,47]]){
    const read=scopeReading(0),subject={id},aim={scoped:true,distance}
    const recoil={scoped:true,distance:100},shot={type:'shot',who:0,weapon:'sr',target:id}
    read(0,aim,[],subject)
    const held=read(.03,recoil,[shot])
    assert.equal(held.subject,subject)
    assert.equal(held.distance,distance)
    assert.equal(read(.062,recoil,[]).distance,distance)
    assert.equal(read(.067,{scoped:false},[]),undefined)
    assert.equal(read(.07,recoil,[]).distance,100)
    for(const e of [{who:1},{target:null},{target:id+1},{weapon:'ar'}]){
      read(1,aim,[],subject)
      assert.equal(read(1.03,recoil,[{...shot,...e}]).subject,undefined)
    }
    read(2,aim,[],subject)
    assert.equal(read(2.2,recoil,[shot]).distance,100)
    read(3,aim,[],subject)
    assert.equal(read(3.04,recoil,[shot]).distance,distance)
    assert.equal(read(3.2,recoil,[]).distance,100)
  }
})

test('an occupied worker cannot drop the last confirmed distance before the glass lowers',()=>{
  const read=scopeReading(0),subject={id:2},aim={scoped:true,distance:16.8}
  const shot={type:'shot',who:0,weapon:'sr',target:2}
  const skyline={scoped:true,distance:100}
  for(const lag of [.16,.24,.36,.56]){
    read(1,aim,[],subject)
    read(1.02,aim,[shot],null,.84)
    for(const now of [1.05,1.15,1+lag]){
      const result=read(now,skyline,[],null,1.86-now)
      assert.equal(result.subject,subject)
      assert.equal(result.distance,16.8)
    }
    assert.equal(read(1+lag+.01,{scoped:false},[],null,.25),undefined)
    assert.equal(read(1+lag+.02,skyline,[],null,.25).distance,100)
  }
  read(2,aim,[],subject)
  read(2.02,skyline,[shot],null,.83)
  // A stall could skip all unscoped frames. Never leak a previous label.
  assert.equal(read(2.88,skyline,[]).distance,100)
  read(3,aim,[],subject)
  read(3.01,skyline,[{...shot,target:null}],null,.84)
  assert.equal(read(3.04,skyline,[],null,.8).subject,null)
})

test('raising a barrel over a live clasp keeps the shoulder clear at both banks',()=>{
  for(const hz of [24,30,60,120])for(const side of [-1,1])for(const weapon of ['ar','smg','sr']){
    const g=createGame(2,321,{loadout:[weapon,weapon]}),eye=camera()
    g.bots=[]
    for(const p of g.players){
      const compose=combatCamera(eye),yaw=(p.id?Math.PI:0)-.57,pitch=-.338
      const input={search:true,yaw,pitch},view={yaw,pitch,side,third:true}
      const inputs=[]
      inputs[p.id]=input
      let tick=0,last=eye.position.clone()
      const proof=[hz,side,weapon,p.id].join(' ')
      for(let n=0;n<=1.35*hz;n++){
        while(tick<Math.round(n*60/hz)){tick++;step(g,inputs)}
        const frame=compose(g,p.id,view,0,1/hz)
        if(n>.36*hz)assert.ok(frame.external,proof+' switched at '+n)
        if(n>.58*hz)assert.ok(last.distanceTo(eye.position)*hz<5,proof+' popped at '+n)
        last.copy(eye.position)
      }
      assert.equal(p.bag.length,1)
    }
  }
})
