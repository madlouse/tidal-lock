// Drive the real rig through the fast side steps and the two pack stops in
// the playthrough. Only the controller inputs change. No pose overrides.
import assert from 'node:assert/strict'
import * as T from 'three'
import {load,meshes,overlaps} from './mesh-contact.mjs'
import {createActors} from '../src/actors.js'
import {createGame,eyeAt,step} from '../src/sim.js'
import {aimAmount,SLOTS,WEAPONS,reloadProgress} from '../src/weapons.js'
import {combatCamera} from '../src/camera.js'
import {takes} from '../tests/scenarios.js'
import {viewWeapon} from '../src/kit/view.js'
import {operator} from '../src/kit/pose.js'

const high=Object.assign(await load('rig'),await load('arms'))
const medium=Object.assign(await load('field'),await load('armsField'))
const far=Object.assign(await load('far'),await load('armsFar'))
const vector=()=>new T.Vector3()
const rates=process.argv.includes('--full')?[24,30,60,120]:[30]
const arms=['ForeL','ForeR','UpperL','UpperR']
const gear=['Carbine','Magazine','Slide','Trigger','TriggerIndex','TriggerThumb','Cradle','ForeL','ForeR']
const armor=['Body','Head','Belt','Pack','Optics']
const torso=armor.concat('ThighL','ThighR','ShinL','ShinR','ShoeL','ShoeR')
const leg=['Thigh','Shin','Shoe']
const separate=(a,b,context)=>assert.ok(!overlaps(a,b),context+' '+a.name+'/'+b.name)
function clearance(root,context,other,free,onMag=false){
  const get=k=>root.getObjectByName(k)
  const parts=gear.map(get)
  for(const part of parts){
    for(const body of torso)separate(part,get(body),context)
    if(part.name!=='ForeL' && part.name!=='Cradle'){
      separate(get('ForeL'),part,context)
      if(free || (!['Carbine','Slide'].includes(part.name) && !(onMag && part.name==='Magazine')))separate(get('Cradle'),part,context)
    }
  }
  if(other){
    const body=meshes(other)
    for(const a of parts.concat(armor.map(get)))for(const b of body)separate(a,b,context+' vs guard')
  }
  for(const name of arms)assert.ok(get(name).scale.y<1.003,context+' sleeve '+name+' '+get(name).scale.y)
}

function play(name,end,low,hz,control,test){
  const s=takes[name],game=createGame(1,s.seed,s),p=game.players[0]
  const camera=new T.PerspectiveCamera(70,16/9,.025,480),scene=new T.Scene()
  scene.add(camera)
  const kits={near:low?medium:high,medium,far}
  const actors=createActors(scene,camera,{low,kits})
  const compose=combatCamera(camera)
  let tick=0,ads=0,last=0
  for(let n=0;n<=end*hz/30;n++){
    const t=n/hz,dt=n?1/hz:0
    while(tick<Math.round(t*60)){
      const input=s.input(++tick/60)
      control?.(input,tick)
      step(game,[input])
    }
    const {third,side}=s.input(t)
    const shots=game.events.filter(e=>e.type==='shot' && e.id>last)
    last=game._seq
    ads=aimAmount(p,ads,dt)
    const frame=compose(game,0,{third,side,yaw:p.yaw,pitch:p.pitch},ads,dt)
    actors.update(dt,game,0,ads,shots,p,frame)
    scene.updateMatrixWorld(true)
    test(game,actors.instances,n*30/hz,n,shots)
  }
  actors.dispose()
}

function strafe(name,from,to,low,hz){
  let previous,air=0,skate=0,skating=0
  const stats={samples:0,contacts:0,gap:0,flight:0,slip:0,knee:0,boot:0}
  play(name,to,low,hz,null,(game,units,frame,n)=>{
    if(frame<from)return
    const unit=units[4],agent=game.bots.find(b=>b.id===4)
    assert.ok(agent.hp>0 && agent.role==='raider' && unit.root.visible)
    const context=[name,hz,low,n].join(' ')
    for(const a of leg)for(const b of leg)
      separate(unit.root.getObjectByName(a+'L'),unit.root.getObjectByName(b+'R'),context)
    const feet=unit.limbs.map(({shoe,thigh,shin},i)=>{
      const sole=new T.Box3().setFromObject(shoe,true).min.y
      const pos=shoe.getWorldPosition(vector()),knee=shin.getWorldPosition(vector())
      const toe=new T.Vector3(0,0,-1).applyQuaternion(shoe.quaternion)
      // Compare the knee's flexion plane to the direction of the toes.
      const bend=shin.position.clone().sub(shoe.position.clone().lerp(thigh.position,.5))
      toe.y=bend.y=0
      stats.gap=Math.max(stats.gap,T.MathUtils.radToDeg(toe.angleTo(bend)))
      if(previous){
        const last=previous[i]
        if(sole<.01 && last.sole<.01)stats.slip=Math.max(stats.slip,pos.distanceTo(last.pos))
        stats.boot=Math.max(stats.boot,pos.distanceTo(last.pos)*hz)
        stats.knee=Math.max(stats.knee,knee.distanceTo(last.knee)*hz)
      }
      return {sole,pos,knee}
    })
    // Both feet translating nearly as fast as the body, close to the
    // ground, can still read as sliding even without a planted-foot slip.
    if(previous){
      const [a,b]=feet.map((f,i)=>f.pos.distanceTo(previous[i].pos)*hz)
      const skim=Math.min(...feet.map(f=>f.sole))<.042 && Math.min(a,b)>2.3 && Math.abs(a-b)<2.3
      skate=skim?skate+1:0
      skating+=Number(skim)
      stats.skate=Math.max(stats.skate||0,skate/hz)
    }
    previous=feet
    const contact=feet.some(f=>f.sole<=.01)
    air=contact?0:air+1
    stats.flight=Math.max(stats.flight,air/hz)
    stats.contacts+=Number(contact)
    stats.samples++
  })
  stats.skating=skating/stats.samples
  console.log('strafe',hz,low,name,JSON.stringify(stats))
  assert.ok(stats.samples>=40 && stats.contacts>stats.samples*.4)
  assert.ok(stats.skate<.1 && stats.skating<.16)
  assert.ok(stats.slip<.012 && stats.flight<.155 && stats.gap<18)
  // Absolute speeds on the deck. Local coordinates jump on every new
  // simulation sample, even when the boot does not move in the world.
  assert.ok(stats.knee<12 && stats.boot<12)
}

function collect(weapon,interrupt,low,hz){
  // Request the alternate weapon on the first sprint. The switch and its
  // movement cost have resolved before the first pack is within reach.
  const control=(input,tick)=>{
    if(tick===135)input.weapon=weapon
    if(interrupt && tick>=265){
      input.fire=tick===265
      input.search=false
    }
  }
  let previous,fired=0
  const stats={stops:0,samples:0,reached:0,wrist:0,turn:0,drift:0}
  play('salvage',interrupt?148:292,low,hz,control,(game,units,frame,n,shots)=>{
    if(frame<117 || frame>148 && frame<261)return
    const p=game.players[0],unit=units[0]
    const root=unit.root,head=root.getObjectByName('Head'),hand=root.getObjectByName('Cradle')
    const context=[weapon,hz,low,interrupt,n].join(' ')
    const touching=p.near==='body' && p.search>.3 && p.search<.67
    assert.ok(p.hp && p.weapon===weapon && root.visible && unit.weapon.root.visible,context)
    const guard=units[frame<200?2:3].root
    clearance(root,context,guard,touching)
    const key=unit.reader()?.key
    if(key?.visible){
      for(const part of gear.concat(torso))if(part!=='Cradle')separate(key,root.getObjectByName(part),context)
      for(const part of meshes(guard))separate(key,part,context+' vs pack')
      assert.ok(overlaps(key,hand),context+' detached key')
    }
    const wrist=unit.weapon.wrists[0].clone().applyMatrix4(root.matrixWorld)
    const handTurn=hand.getWorldQuaternion(new T.Quaternion())
    const feet=unit.limbs.map(l=>l.shoe.getWorldPosition(vector()))
    if(touching){
      const hip=root.getObjectByName('Body').getWorldPosition(vector())
      assert.ok(wrist.y-hip.y<.115 && head.rotation.x<-.5,context)
      if(!previous?.touching)stats.stops++
      stats.reached++
    }
    stats.samples++
    if(previous?.n===n-1){
      stats.wrist=Math.max(stats.wrist,wrist.distanceTo(previous.wrist)*hz)
      stats.turn=Math.max(stats.turn,handTurn.angleTo(previous.handTurn)*hz)
      if(touching && previous.touching)
        for(const [i,f] of feet.entries())stats.drift=Math.max(stats.drift,f.distanceTo(previous.feet[i]))
    }
    if(shots.some(s=>s.who===0)){
      assert.equal(p.search,0)
      const tip=new T.Vector3(0,0,-1).transformDirection(unit.weapon.muzzle.matrixWorld)
      assert.ok(Math.abs(Math.atan2(tip.x,-tip.z)-p.yaw)<.06,context+' bore')
      fired++
    }
    previous={n,wrist,handTurn,feet,touching}
  })
  console.log('search',hz,low,weapon,interrupt,JSON.stringify(stats))
  assert.equal(fired,Number(interrupt))
  assert.equal(stats.stops,interrupt?1:2)
  assert.ok(stats.reached>=hz*(interrupt?.14:.6))
  assert.ok(stats.wrist<5 && stats.turn<9 && stats.drift<.002)
}

// Settle the pad, cross to the opposite shoulder, perform the whole
// magazine exchange, then clear the helmet on the return. Include both
// turns down toward a pack and upward toward the crane.
function shoulder(weapon,low){
  const material=new T.MeshBasicMaterial()
  const hz=60,span=WEAPONS[weapon].reload
  let poses=0
  for(const pitch of [0,.22,-.22,.43,-.43,.64,-.64,.86,-.86,1.05,-1.05,1.38,-1.38]){
    const unit=operator(low?medium:high,material,true)
    const p=createGame(1,1,{weapon}).players[0]
    Object.assign(p,{ads:true,pitch,yaw:0})
    for(let n=0;n<=Math.ceil((span+1.8)*hz);n++){
      const t=n/hz,dt=n?1/hz:0
      p.offhand=T.MathUtils.smoothstep(t,.55,.78)-T.MathUtils.smoothstep(t,span+1.35,span+1.58)
      p.reload=t<.89?0:Math.max(0,span+.89-t)
      unit.update(dt,t,p)
      unit.root.updateMatrixWorld(true)
      if(t<.5)continue
      const cycle=reloadProgress(p)
      clearance(unit.root,['shoulder',weapon,low,pitch,n].join(' '),null,false,cycle>.025&&cycle<.956)
      poses++
    }
  }
  console.log('shoulder',weapon,low,poses)
  material.dispose()
}

function aim(low,weapon){
  // Include both limits of the view and the intervening lift of the stock.
  const material=new T.MeshBasicMaterial()
  const p=createGame(1,18,{weapon}).players[0]
  let poses=0
  for(let i=-21;i<=21;i++){
    const unit=operator(low?medium:high,material,true)
    const actor={...p,weapon,pitch:i/20,ads:true}
    for(let n=0;n<=26;n++){
      unit.update(!n?0:n===26?.71:1/60,n/60,actor)
      unit.root.updateMatrixWorld(true)
      clearance(unit.root,['aim',low,weapon,i,n].join(' '))
      poses++
    }
  }
  material.dispose()
  console.log('aim',low,weapon,poses)
}

// Project the real key, including the handle. Both the first and final
// visible frame should enter below the screen on a fast display.
function keyScan(weapon,low,hz,stop=1){
  const cam=new T.PerspectiveCamera(70,16/9,.025,480)
  const p=createGame(1,31,{weapon}).players[0]
  const material=new T.MeshStandardMaterial()
  const rig=viewWeapon(cam,low?medium:high,material)
  const get=id=>rig.mount.getObjectByName(id)
  const palm=get('Cradle'),key=get('Access key'),lights=get('Access status')
  const v=vector(),box=new T.Box3()
  let first,last,previous,hot=-Infinity,gripped=0,wrist=0,turn=0
  const signal=new Set()
  for(let i=0;i<=hz*(stop+.45);i++){
    const t=i/hz,label=['key',weapon,low,hz,stop,i].join(' ')
    p.search=t<stop?t:0
    rig.update(i?1/hz:0,t,p,0,false)
    cam.updateMatrixWorld(true)
    const hand=palm.getWorldQuaternion(new T.Quaternion())
    if(previous){
      wrist=Math.max(wrist,rig.weapon.wrists[0].distanceTo(previous.w)*hz)
      turn=Math.max(turn,hand.angleTo(previous.h)*hz)
    }
    previous={h:hand,w:rig.weapon.wrists[0].clone()}
    if(key.visible){
      const {position}=key.geometry.attributes
      box.makeEmpty()
      for(let j=0;j<position.count;j++)
        box.expandByPoint(v.fromBufferAttribute(position,j).applyMatrix4(key.matrixWorld).project(cam))
      first??=box.max.y
      last=box.max.y
      hot=Math.max(hot,last)
      gripped++
      assert.ok(overlaps(palm,key),label+' loose key')
      separate(get('ForeL'),key,label)
      const filled=lights.geometry.drawRange.count/36
      signal.add(filled)
      assert.equal(filled,Math.floor(6*T.MathUtils.smoothstep(p.search,.208,.662)),label+' lights')
    }
    for(const item of ['Cradle','ForeL',...(key.visible?['Access key']:[])]){
      for(const part of ['Slide','Magazine','Carbine','Trigger','TriggerIndex','TriggerThumb','ForeR']){
        if(item==='Cradle' && !key.visible && ['Slide','Carbine'].includes(part))continue
        separate(get(item),get(part),label)
      }
    }
  }
  console.log('key',weapon,low,hz,stop,gripped,first,hot,last,wrist,turn)
  assert.ok(!key.visible && gripped>hz*.17)
  if(hz===120)assert.ok(first<-.99 && last<-.99)
  if(stop===1)assert.equal(signal.size,7)
  assert.ok(hot<-.02 && hot>-.45 && wrist<5 && turn<9)
  key.geometry.dispose()
  lights.geometry.dispose()
  material.dispose()
}

// A field dressing is held by the support glove and opened between two
// articulated fingertips. Measure contacts in metres in the unscaled rig,
// independently of camera orientation, screen size and zoom.
function opening(weapon,low,hz){
  const game=createGame(1,31,{weapon}),p=game.players[0]
  const camera=new T.PerspectiveCamera(70,16/9,.025,480)
  const material=new T.MeshStandardMaterial({vertexColors:true})
  const rig=viewWeapon(camera,low?medium:high,material)
  const get=k=>rig.mount.getObjectByName(k)
  const kit=get('Dressing'),tab=get('Pull tab')
  const offset=new T.Vector3(),tip=new T.Vector3()
  const index=new T.Vector3(.005,-.122,-.014),thumb=new T.Vector3(-.021,-.13,.01)
  const a=new T.Quaternion(),b=new T.Quaternion()
  let previous,raw,frames=0,gripped=0,tabLength=0,gap=0,velocity=0,turn=0
  for(let n=0;n<=hz*2;n++){
    const t=n/hz
    // Sample continuously, including between the 60 Hz logic ticks.
    p.heal=2-t
    p.healPose=Math.min(1,4*t,4*p.heal)
    rig.update(n?1/hz:0,t,p,0,false)
    camera.updateMatrixWorld(true)
    const label=['dressing',weapon,low,hz,n].join(' ')
    const [left,right]=rig.weapon.wrists
    const current={left:left.clone(),right:right.clone(),l:get('Cradle').getWorldQuaternion(a).clone(),
      r:get('Trigger').getWorldQuaternion(b).clone()}
    if(previous){
      velocity=Math.max(velocity,hz*left.distanceTo(previous.left),hz*right.distanceTo(previous.right))
      turn=Math.max(turn,hz*a.angleTo(previous.l),hz*b.angleTo(previous.r))
    }
    previous=current
    if(!kit.visible)continue
    frames++
    const box=new T.Box3().setFromObject(kit,true).applyMatrix4(camera.projectionMatrix)
    // Neither end of the roll can pop into or out of view.
    if(!raw)assert.ok(box.max.y<-.99,label)
    raw=box
    assert.ok(box.max.y<-.28,label)
    for(const piece of ['Dressing','ForeL','ForeR','Cradle']){
      for(const item of ['Slide','Magazine','Carbine'])separate(get(piece),get(item),label)
    }
    for(const part of ['Trigger','TriggerIndex','TriggerThumb']){
      for(const piece of ['Dressing','Cradle','ForeL'])separate(get(part),get(piece),label)
      if(t>.38 && t<1.62)for(const piece of ['Slide','Magazine','Carbine'])separate(get(part),get(piece),label)
    }
    assert.ok(overlaps(kit,get('Cradle')),label+' floating dressing')
    if(t>=.76 && t<=1.46){
      gripped++
      tab.localToWorld(offset.set(.5,0,0))
      for(const [k,point] of [['TriggerIndex',index],['TriggerThumb',thumb]]){
        get(k).localToWorld(tip.copy(point))
        gap=Math.max(gap,offset.distanceTo(tip)/rig.mount.scale.x)
      }
      tabLength=Math.max(tabLength,tab.scale.x)
    }
  }
  console.log('dressing',weapon,low,hz,{frames,gripped,tabLength,gap,velocity,turn})
  assert.ok(!kit.visible && raw.max.y<-.99)
  assert.ok(frames>hz && gripped>hz*.6 && tabLength>.09)
  assert.ok(gap<.015 && velocity<4 && turn<7)
  kit.geometry.dispose()
  tab.geometry.dispose()
  material.dispose()
}

// A second player can see the entire treatment, including the sling,
// hand-off and return to the stock. Check that view with a full stride
// and an incoming hit as well as the planted pose.
function treatment(weapon,rank,moving,hz){
  const material=new T.MeshStandardMaterial({vertexColors:true})
  const rig=operator([high,medium,far][rank],material,true)
  const p=createGame(1,31,{weapon}).players[0]
  const get=k=>rig.root.getObjectByName(k)
  const equipment=['Slide','Carbine','Magazine']
  const hands=gear.filter(k=>!equipment.includes(k))
  let supported=0
  for(let n=0;n<=hz*2;n++){
    const t=n/hz,label=['treatment',weapon,rank,moving,hz,n].join(' ')
    p.heal=2-t
    p.healPose=Math.min(1,4*t,4*p.heal)
    if(moving){
      p.moving=true
      p.z-=2/hz
      if(n===Math.round(hz*.83))rig.impact()
    }
    rig.update(n?1/hz:0,t,p,0)
    rig.root.updateMatrixWorld(true)
    for(const item of gear)for(const part of torso)separate(get(item),get(part),label)
    for(const name of arms)assert.ok(get(name).scale.y<1.003,label+' sleeve '+name)
    for(const part of hands){
      for(const item of equipment){
        if(item==='Carbine' && !part.startsWith('Fore') && (t<=.35 || t>=1.64))continue
        separate(get(part),get(item),label)
      }
      if(get('Sling')?.visible)separate(get(part),get('Sling'),label)
    }
    const kit=get('Dressing')
    if(kit?.visible){
      if(kit.scale.z>.8)assert.ok(overlaps(kit,get('Cradle')),label+' lost dressing')
      for(const item of equipment.concat(torso,hands)){
        if(item!=='Cradle')separate(kit,get(item),label)
      }
    }
    if(t>.27 && t<1.74){
      for(const name of ['Body','Carbine']){
        assert.ok(overlaps(get('Sling'),get(name)),label+' detached from '+name)
      }
      supported++
    }
  }
  assert.ok(!get('Sling').visible && !get('Dressing').visible)
  console.log('sling',weapon,rank,moving,hz,supported)
  for(const name of ['Sling','Dressing','Pull tab'])get(name).geometry.dispose()
  material.dispose()
}


// A new press clears the lamps immediately. The hand and eye must
// travel through the interruption, even between two display samples.
function repress(hz,external){
  const material=new T.MeshStandardMaterial()
  const camera=new T.PerspectiveCamera(70,16/9,.025,480)
  let velocity=0,turn=0,eye=0,runs=0
  for(const stop of [.11,.24,.34,.401,.57,.68,.79,.898])for(const gap of [1,3,6,10]){
    const g=createGame(1,11),[p]=g.players
    g.bots=[]
    const rig=external?operator(medium,material,true):viewWeapon(camera,medium,material)
    const root=external?rig.root:rig.mount,hand=root.getObjectByName('Cradle')
    const at=Math.floor(stop*60)
    let tick=0,last
    for(let n=0;n<=hz*(stop+.71);n++){
      while(tick<Math.round(n*60/hz)){
        tick++
        step(g,[{search:tick<=at || tick>at+gap}])
        if(tick===at+gap+1)assert.ok(p.search>0 && p.search<.02)
      }
      const dt=n?1/hz:0
      if(external)rig.update(dt,g.time,p)
      else rig.update(dt,g.time,p,0,false)
      root.updateMatrixWorld(true)
      const h=hand.getWorldQuaternion(new T.Quaternion()),w=rig.weapon.wrists[0].clone(),y=eyeAt(p,g)
      const key=root.getObjectByName('Access key')
      if(key?.visible){
        assert.ok(overlaps(key,hand))
        assert.equal(key.children[0].geometry.drawRange.count,36*Math.floor(6*T.MathUtils.smoothstep(p.search,.208,.662)))
      }
      if(last){
        velocity=Math.max(velocity,hz*last.w.distanceTo(w))
        turn=Math.max(turn,hz*last.h.angleTo(h))
        eye=Math.max(eye,hz*Math.abs(y-last.y))
      }
      last={w,h,y}
    }
    runs++
    root.removeFromParent()
  }
  material.dispose()
  console.log('repress',hz,external,{runs,velocity,turn,eye})
  assert.ok(velocity<5 && turn<(external?14:8) && eye<.7)
}

for(const low of [false,true]){
  for(const hz of rates){
    if(!low && !process.argv.includes('--dressing'))for(const external of [false,true])repress(hz,external)
    for(const weapon of SLOTS)opening(weapon,low,hz)
    if(process.argv.includes('--dressing'))continue
    for(const weapon of SLOTS){
      keyScan(weapon,low,hz)
      if(hz===120)for(const stop of [.314,.41,.59,.74])keyScan(weapon,low,hz,stop)
    }
    strafe('boarding',130,209,low,hz)
    strafe('deck',95,147,low,hz)
    for(const weapon of SLOTS)for(const interrupt of [false,true])collect(weapon,interrupt,low,hz)
  }
  if(!process.argv.includes('--dressing'))for(const weapon of SLOTS){
    aim(low,weapon)
    shoulder(weapon,low)
  }
}

for(const rank of [0,1,2]){
  for(const weapon of SLOTS)for(const moving of [false,true]){
    treatment(weapon,rank,moving,Math.max(...rates))
  }
}
