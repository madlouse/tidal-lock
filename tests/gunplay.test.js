import test from 'node:test'
import assert from 'node:assert/strict'
import { createGame, step, traceAim, EYE } from '../src/sim.js'
import { SLOTS, SWAP, weapon, validWeapon, damageAt, aimAmount, spread, sightline } from '../src/weapons.js'
import { LEVELS } from '../src/challenge.js'
import { missedBy } from '../src/sights.js'
import { CACHES } from '../src/map.js'

const near=(a,b,eps=1e-6)=>assert.ok(Math.abs(a-b)<eps,`${a} vs ${b}`)

function practice(id='ar') {
  const game=createGame(1,123,{weapon:id})
  const p=game.players[0], shots=[]
  game.bots.length=0
  const play=(input={},dt=1/60)=>{
    const seq=game._seq
    step(game,[input],dt)
    shots.push(...game.events.filter(e=>e.type==='shot' && e.id>seq))
  }
  return {game,p,play,shots}
}

test('only three valid selections, stable loadouts, server fixes both players to the same difficulty',()=>{
  assert.deepEqual(SLOTS,['ar','smg','sr'])
  for(const id of [null,'__proto__','constructor',[],{id:'sr'},1,'AR',NaN]) {
    assert.equal(validWeapon(id),false)
    const g=createGame(1,1,{weapon:id,difficulty:id})
    assert.equal(g.difficulty,'standard')
    assert.equal(g.players[0].weapon,'ar')
    step(g,[{weapon:id}])
    assert.equal(g.players[0].swap,0)
  }
  const g=createGame(2,5,{loadout:['smg','sr'],difficulty:'lockdown'})
  assert.deepEqual(g.players.map(p=>[p.weapon,p.mag,p.reserve]),[['smg',36,108],['sr',5,20]])
  assert.equal(g.difficulty,'standard')
  for(const level of Object.keys(LEVELS)){
    const g=createGame(1,5,{difficulty:level})
    assert.equal(g.difficulty,level)
    assert.deepEqual(g.bots.map(b=>[b.role,b.weapon,b.hp]),[
      ['sentry','ar',100],['sentry','ar',100],['raider','smg',100],
      ['raider','smg',100],['marksman','sr',100],['marksman','sr',100],
    ])
  }
})

test('held trigger has three distinct cadences. Bursts survive uneven sampling without free rounds',()=>{
  for(const [id,count] of [['sr',1],['smg',15],['ar',10]]){
    for(const period of [[.016,.018],[.035,.17,.078,.27,.034]]){
      const {p,play,shots}=practice(id)
      let t=0,i=0
      while(t<.997){
        const delta=Math.min(.997-t,period[i++%period.length])
        t+=delta
        play({fire:true},delta)
      }
      assert.equal(shots.length,count)
      assert.ok(shots.every(e=>e.weapon===id && e.damage===0 && !e.kill))
      assert.equal(p.mag,weapon(id).mag-count)
      play({fire:true},2.7)
      assert.equal(p.mag,id==='sr'?4:0)
      if(id==='sr'){
        play()
        play({fire:true})
        assert.equal(p.mag,3)
      }
      const total=p.mag+p.reserve
      play({reload:true},weapon(id).reload-.05)
      assert.ok(p.reload>0)
      assert.ok(p.mag<weapon(id).mag)
      play({},.051)
      assert.equal(p.mag,weapon(id).mag)
      assert.equal(p.mag+p.reserve,total)
    }
  }
})

test('switch cancels a reload, preserves every magazine and cannot skip a precision cycle',()=>{
  const {p,play,shots}=practice('sr')
  play({fire:true})
  play({reload:true})
  assert.ok(p.reload)
  play({weapon:'smg',fire:true},SWAP/2-.015)
  assert.equal(p.weapon,'sr')
  assert.equal(p.reload,0)
  play({fire:true},.03)
  assert.equal(p.weapon,'smg')
  assert.equal(p.mag,36)
  play({},SWAP/2)
  play({fire:true})
  assert.equal(p.mag,35)
  play({weapon:'sr'},SWAP+.01)
  assert.equal(p.mag,4)
  assert.ok(p.cycle>.1)
  play({fire:true})
  assert.equal(shots.length,2)
  play({},.4)
  play({fire:true})
  assert.equal(p.mag,3)
  assert.ok(shots.at(-1).t-shots[0].t>=weapon('sr').interval)
  play({weapon:'ar'},.43)
  assert.equal(p.mag,30)
  play({weapon:'smg'},.42)
  assert.equal(p.mag,35)
  assert.equal(p.reserve,108)
})

test('last selection wins and a weapon stays down until treatment completes',()=>{
  const {p,play}=practice()
  p.hp=40
  play({heal:true})
  play({weapon:'smg'})
  play({weapon:'sr'})
  play({fire:true},1)
  assert.equal(p.mag,30)
  assert.equal(p.swap,0)
  play({},1.5)
  assert.equal(p.weapon,'sr')
  assert.equal(p.hp,90)
  assert.equal(p.meds,1)
})

test('a short sight leaves the shoulder smoothly, without extending accuracy or drifting between frame rates',()=>{
  for(const id of ['smg','ar']){
    const {p,play}=practice(id)
    const hip=spread(p)
    play({ads:true},.3)
    const full=aimAmount(p,0,.3)
    assert.equal(full,1)
    play({},1/120)
    assert.equal(p.steady,0)
    assert.equal(spread(p),hip)
    const seconds=id==='smg'?.14:.16
    const move=(from,dt)=>aimAmount(p,from,dt)
    for(const hz of [24,30,60,90,120,144]){
      const dt=1/hz
      let current=full
      for(let i=1;i<=Math.ceil(seconds*hz)+1;i++){
        const next=move(current,dt)
        assert.ok(next<=current && next>=0)
        if(i===1)assert.ok(next<1 && next>.78)
        if(hz>=30)assert.ok(current-next<=.36)
        near(next,move(full,i*dt))
        current=next
      }
      assert.equal(current,0)
    }
    near(move(full,seconds/2),.5)
    for(const from of [.03,.35,.81,1]){
      near(move(from,0),from)
      near(move(move(from,.02),.037),move(from,.057))
      assert.equal(move(from,1),0)
      const back=move(from,.019)
      play({ads:true},1/120)
      assert.ok(aimAmount(p,back,1/120)>=back)
      play({},1/120)
    }
  }
})

test('ADS uses the recovering bore. Scope is clear only when steady and the hip shot is not a substitute',()=>{
  const {p,play}=practice('sr')
  const initial=spread(p)
  let ads=0
  for(let i=0;i<20;i++){
    play({ads:true})
    ads=aimAmount(p,ads,1/60)
    if(p.steady<1)assert.ok(ads<.86)
  }
  assert.ok(initial>.04)
  assert.equal(ads,1)
  assert.equal(spread(p),0)
  play({ads:true,right:1})
  assert.ok(spread(p)>.01)
  play({ads:true,fire:true})
  assert.ok(sightline(p).pitch>.02)
  play({ads:true},.37)
  assert.equal(p.aiming,true)
  assert.equal(p.ads,false)
  play({ads:true},.99)
  assert.equal(p.steady,1)
  near(sightline(p).pitch,0)
  near(spread(p),0)
  play({ads:true,search:true})
  assert.ok(p.search>0)
  assert.equal(p.ads,false)
  assert.equal(aimAmount(p,1,.05),0)
})

test('SMG is more forgiving on the move but loses damage down the lane. Sustained fire drifts then settles',()=>{
  assert.ok(spread({weapon:'smg',moving:true})<spread({weapon:'ar',moving:true}))
  assert.deepEqual([1,12,24,36,50].map(n=>damageAt('smg',false,n)),[27,27,19,11,11])
  const headTime=(id,m)=>(Math.ceil(100/damageAt(id,true,m))-1)*weapon(id).interval
  assert.ok(headTime('smg',9)<headTime('ar',9))
  assert.ok(headTime('smg',28)>headTime('ar',28))
  assert.equal(damageAt('sr',true,44),150)
  assert.equal(damageAt('sr',false,44),88)
  assert.equal(damageAt('ar',true,19),68)
  const {p,play,shots}=practice()
  const base=spread(p)
  play({fire:true},1.4)
  assert.ok(p.bloom>.93)
  assert.ok(spread(p)>base*30)
  assert.ok(shots.slice(8).some(e=>Math.abs(e.x-shots[0].x)>.3))
  play({},.89)
  near(spread(p),base)
  near(sightline(p).pitch,0,.00001)
})

test('stationary scope hits the first exposed target, cover wins before damage or a kill',()=>{
  const g=createGame(1,11,{weapon:'sr',difficulty:'lockdown'})
  const p=g.players[0]
  const marksman=g.bots[4]
  const yaw=Math.atan2(marksman.x,p.z-marksman.z)
  step(g,[{yaw,ads:true}],.41)
  assert.equal(traceAim(g,p,yaw,0).target,6)
  step(g,[{yaw,fire:true,ads:true}])
  assert.equal(g.events.find(e=>e.type==='shot').damage,150)
  assert.equal(marksman.hp,0)
  assert.equal(p.kills,1)
  p.x=-6
  const b=g.bots[0]
  b.x=-6
  b.z=11
  const result=traceAim(g,p,0,-.01)
  assert.equal(result.hit,'steel')
  assert.equal(result.target,null)
  near(result.z,27)
  step(g,[{yaw:0,ads:true}],1.3)
  step(g,[{yaw:0,ads:true,fire:true}])
  assert.equal(g.events.filter(e=>e.who===0&&e.type==='shot').at(-1).damage,0)
  assert.equal(p.kills,1)
})

function exposed(level='lockdown') {
  const game=createGame(1,9,{difficulty:level})
  const b=game.bots[4],p=game.players[0]
  game.bots=[b]
  Object.assign(b,{x:0,z:-6,yaw:Math.PI,_post:true})
  p._advanced=true
  let time
  for(let i=0;i<200 && b.lock<.81;i++){
    step(game)
    time??=game.events.find(e=>e.type==='glint' && e.target===0)?.t
  }
  assert.ok(time>0 && b.lock>=.81)
  return {game,b,p,time}
}

test('marksman telegraphs longer on scout, commits a bearing and rewards a late dodge',()=>{
  for(const level of Object.keys(LEVELS)){
    const {game,p,time}=exposed(level)
    const remaining=time+LEVELS[level].lock-game.time
    step(game,[{}],remaining+.05)
    const shot=game.events.find(e=>e.type==='shot')
    near(shot.t-time,LEVELS[level].lock,.04)
    assert.equal(shot.weapon,'sr')
    assert.equal(p.hp,63)
    const dodge=exposed(level)
    step(dodge.game,[{right:1}],remaining+.05)
    assert.equal(dodge.p.hp,100)
    assert.equal(dodge.game.events.find(e=>e.type==='shot').target,null)
  }
})

test('lost sight, a hit and a kill cancel the glint before it fires',()=>{
  const {game,b,p}=exposed()
  p.x=-6
  p.z=29
  step(game)
  assert.equal(b.lock,0)
  assert.equal(b.target,null)
  step(game,[],.48)
  assert.equal(p.hp,100)
  const duel=exposed()
  step(duel.game,[{fire:true}])
  assert.equal(duel.b.hp,32)
  assert.equal(duel.b.lock,0)
  step(duel.game,[{fire:true}],.15)
  assert.equal(duel.b.hp,0)
  assert.equal(duel.b.lock,0)
  assert.equal(duel.p.hp,100)
})

test('a crate, its raised lid and the ground are different contacts at either spawn',()=>{
  const game=createGame(2,28)
  for(const p of game.players){
    const box=CACHES[p.id],dir=1-2*p.id
    p.x=box.x
    p.z=box.z+dir*2
    const hit=h=>traceAim(game,p,p.yaw,Math.atan((h-EYE)/2))
    const closed=hit(.8)
    assert.ok(closed.lid)
    assert.equal(closed.caseId,p.id)
    assert.equal(closed.ny,1)
    assert.equal(hit(1.13).hit,'ground')
    assert.equal(hit(.25).hit,'steel')
    game.openedAt[p.id]=0
    game.time=.07
    assert.equal(hit(1.13).hit,'ground')
    // During travel the top edge crosses a line that clears the
    // inclined cover again as soon as it reaches its stop.
    game.time=.26
    assert.ok(hit(1.45).lid && hit(1.45).caseId===p.id)
    game.time=.416
    const open=hit(1.13)
    assert.ok(open.lid)
    assert.equal(open.caseId,p.id)
    assert.ok(open.nz*dir>.94)
    assert.ok(hit(.25).hit==='steel' && !hit(.25).lid)
    assert.equal(hit(1.45).hit,'ground')
    game.time=0
  }
})

test('only a shot actually passing the listener can be a near miss',()=>{
  const p={id:0,x:0,z:0}
  const e={type:'shot',who:2,fromX:.7,fromZ:10,x:.7,y:1.15,z:-10,target:null}
  near(missedBy(e,p),Math.hypot(.7,.05))
  assert.equal(missedBy({...e,target:0},p),Infinity)
  assert.equal(missedBy({...e,who:0},p),Infinity)
  assert.equal(missedBy({...e,z:1},p),Infinity)
})

test('a fresh trigger edge is never backdated across a slow frame, including a completed tap',()=>{
  for(const id of SLOTS)for(const dt of [1/60,1/30,.08,.13,.21,.35])for(const fire of [false,true]){
    const {game,p,play,shots}=practice(id),w=weapon(id)
    play({fire,trigger:true,forward:1},dt)
    assert.equal(shots.length,1,[id,dt,fire])
    near(shots[0].t,game.time)
    near(shots[0].fromZ,p.z)
    assert.equal(p.mag,w.mag-1)
    play({fire},.35)
    const next=fire && id!=='sr'?Math.floor(.35/w.interval):0
    assert.equal(shots.length,1+next,[id,dt,fire])
    // The new edge cannot bypass the cooldown.
    const trial=practice(id)
    trial.play({fire:true})
    trial.play({trigger:true},.016)
    assert.equal(trial.shots.length,1)
  }
})

test('firing and waiting restores the exact idle axis at each simulation rate',()=>{
  for(const id of SLOTS)for(const hz of [24,30,60,120]){
    const {p,play}=practice(id)
    const axis={yaw:-.35,pitch:.064}
    play({...axis,fire:true},1/hz)
    const x=p.kickX,y=p.kickY
    assert.ok(y>1e-4)
    for(let i=1;i<2*hz;i++){
      play(axis,1/hz)
      // Long inputs are subdivided. The held rate applies for just the
      // first slice after the player has let go of the trigger.
      const decay=Math.exp(-(11*i-4/Math.ceil(30/hz))/hz)
      near(p.kickX,x*decay,1e-7)
      near(p.kickY,y*decay,1e-7)
    }
    assert.deepEqual([p.kickX,p.kickY],[0,0])
    assert.deepEqual(sightline(p),axis)
  }
})

test('a shot interrupting the search hits the lid as presented on the previous tick',()=>{
  for(const hz of [24,30,60,120])for(const id of [0,1]){
    const game=createGame(2,741)
    game.bots=[]
    const p=game.players[id],box=CACHES[id],dir=1-2*id
    p.x=box.x
    p.z=box.z+dir*2
    const inputs=[]
    inputs[id]={search:true,pitch:Math.atan((1.36-EYE)/2)}
    step(game,inputs,.821)
    const previous=traceAim(game,p,p.yaw,p.pitch)
    assert.ok(previous.lid && previous.angle<-.9)
    inputs[id]={fire:true}
    step(game,inputs,Math.min(1/30,1/hz))
    const shot=game.events.find(e=>e.type==='shot')
    assert.ok(shot.lid && shot.caseId===id)
    near(shot.angle,previous.angle)
    assert.ok(!p.value && !p.search && !game.opened.length)
    assert.ok(traceAim(game,p,p.yaw,p.pitch).angle>previous.angle)
  }
})

test('a threshold rounded within a nanosecond plays the latch only once',()=>{
  const game=createGame(1,741)
  game.bots=[]
  const inputs=[{search:true}]
  step(game,inputs,.5840000001)
  step(game,inputs,.082)
  assert.equal(game.events.filter(e=>e.type==='unlock').length,1)
})

test('J16: a held SR-5 scope settles by the first legal follow-up, including mixed timesteps',()=>{
  for(const cadence of [[1/30],[1/60],[1/120],[.029],[.021],[.012,.027,.019,1/30]]){
    const g=createGame(1,36,{weapon:'sr'}),p=g.players[0]
    g.bots=[]
    step(g,[{ads:true}],.5)
    step(g,[{fire:true,ads:true}],cadence[0])
    let out=false
    for(let i=0;i<156 && p.cycle>1e-7;i++){
      step(g,[{ads:true,fire:true}],cadence[i%cadence.length])
      if(!p.ads)out=true
    }
    assert.ok(out && p.cycle<1e-7)
    assert.equal(p.mag,4)
    assert.equal(p.steady,1)
    assert.equal(aimAmount(p,0,cadence[0]),1)
    assert.equal(spread(p),0)
    step(g,[{right:1,ads:true}],cadence[0])
    assert.ok(spread(p)>0)
    step(g,[{}],cadence[0])
    step(g,[{ads:true}],cadence[0])
    assert.ok(p.steady<1 && spread(p)>0)
  }
})
