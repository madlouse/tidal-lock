// Measure against the actual GLB triangles, every part of the case and
// the last pose of a fallen guard. The simulation's radius alone cannot
// detect a plated knee, raised toe, or an open lid through an ankle.
import * as T from 'three'
import assert from 'node:assert/strict'
import { load, meshes, overlaps, supportGap } from './mesh-contact.mjs'
import { operator } from '../src/kit/pose.js'
import { createActors } from '../src/actors.js'
import { createGame, step } from '../src/sim.js'
import { CACHES } from '../src/map.js'
import { angleAt, caseGuard, drawCase, releaseAt, PIN_Y, PIN_Z } from '../src/cases.js'
import { combatCamera } from '../src/camera.js'
import { aimAmount } from '../src/weapons.js'
import { takes } from '../tests/scenarios.js'

const medium=Object.assign(await load('field'),await load('armsField'))
const far=Object.assign(await load('far'),await load('armsFar'))
const high=Object.assign(await load('rig'),await load('arms'))
const detail=process.argv.includes('--high')
const choose=process.argv.includes('--short')?[true]:detail?[false]:[true,false]
const surface=detail?high:medium
const overlapsSeen=[]
function makeCase({x,z},id){
  const clasp=new T.Group(),hinge=new T.Group(),base=new T.Group(),side=Math.sign(z)
  const batch=group=>({box(x,y,z,w,h,d,_,yaw=0){
    const box=new T.Mesh(new T.BoxGeometry(w,h,d))
    box.name=(group===hinge?'lid':group===clasp?'clasp':'case')+group.children.length
    box.rotation.y=yaw
    box.position.set(x,y,z)
    group.add(box)
  }})
  drawCase(batch(base),batch(hinge),batch(clasp),x,z)
  clasp.position.set(0,PIN_Y,PIN_Z)
  const parts=[...base.children,...hinge.children,...clasp.children]
  hinge.add(clasp)
  hinge.position.set(x,.61,z-side*.4)
  hinge.rotation.set(0,side===1?0:Math.PI,0,'YXZ')
  base.updateMatrixWorld()
  return {x,z,parts,update(g){
    hinge.rotation.x=angleAt(g.time,g.openedAt[id])
    clasp.rotation.x=releaseAt(g.time,g.openedAt[id])
    hinge.updateMatrixWorld()
  }}
}
const boxes=CACHES.map(makeCase)
const partList=unit=>meshes(unit).filter(o=>o.visible&&!o.isSprite)

function contact(n,parts,other,context){
  const pairs=[]
  for(const a of parts)for(const b of other)if(overlaps(a,b))pairs.push(a.name+'/'+b.name)
  if(pairs.length){
    console.log(context,n,pairs.join(' '))
    overlapsSeen.push([context,n,pairs])
  }
}

// Two paths use only forward plus measured mouse deltas. The rest
// approach the same shoulder and weapon from analogue and diagonal
// inputs with small changes to the final stopping position.
const edgeRoutes={
  mouseLeft:null,mouseTurn:null,diagonal:null,
  left:[-.28971241175895557,-.5204531186074018],
  turn:[.4192112865136005,-.7867242415808141],
  centre:[-.29,-.52],near:[-.30,-.52],wide:[-.28,-.52],beyond:[-.29,-.53],
}
function steer(game,tick,route,input){
  if(tick<=130)return
  const j=tick-130
  if(route.startsWith('mouse')){
    const turn=route==='mouseTurn',steps=turn?46:42
    const first=turn?-46:-80,second=turn?128:22
    const end=turn?Math.round(second+(1366-second)*Math.min(1,(j-steps)/12)):0
    const yaw=(j<=(turn?21:24)?first:j<=steps?second:end)*.0023
    input.forward=j<=steps?1:0
    input.yaw=Math.atan2(Math.sin(yaw),Math.cos(yaw))
    return
  }
  if(route==='diagonal'){
    input.forward=j<=43?1:0
    input.right=j<=5?-1:0
    return
  }
  const p=game.players[0],b=game.bots[0]
  const turn=route==='turn',until=turn?48:44
  const yaw=turn?Math.PI*Math.min(1,j/20):0
  const [x,z]=edgeRoutes[route]
  const dx=j<=until?(b.x+x-p.x)*12/(until-j+1):0
  const dz=j<=until?(b.z+z-p.z)*12/(until-j+1):0
  input.yaw=yaw
  input.forward=dx*Math.sin(yaw)-dz*Math.cos(yaw)
  input.right=dx*Math.cos(yaw)+dz*Math.sin(yaw)
  assert.ok(Math.hypot(input.forward,input.right)<=1+1e-7)
}
const edges=process.argv.includes('--edges')
const stops=edges?Object.keys(edgeRoutes):
  [null,...Array.from({length:18},(_,i)=>74+i),...Object.keys(edgeRoutes)]
for(const low of choose)for(const name of edges?['pressure']:['corner','pressure','boarding'])
for(const brake of name==='pressure'?stops:[null]){
  const edge=typeof brake==='string'
  const game=createGame(1,takes[name].seed,takes[name]),p=game.players[0]
  const camera=new T.PerspectiveCamera(70,16/9,.025,480),scene=new T.Scene()
  scene.add(camera)
  const kits={near:low?medium:high,medium,far}
  const actors=createActors(scene,camera,{low,kits})
  const compose=combatCamera(camera)
  let tick=0,ads=0,last=0,nearCase=0,nearBody=0
  const hz=30
  const tag=(low?'low ':'full ')+name+(brake?' stop '+brake:'')
  let support,stationary=0,above=0,air=0,longest=0,drop=0,previous
  const frames=edge?118:brake?brake+19:Math.round(takes[name].seconds*hz)
  for(let n=0;n<frames;n++){
    const t=n/hz,dt=n?1/hz:0
    while(tick<Math.round(t*60)){
      const input=takes[name].input(++tick/60)
      if(edge)steer(game,tick,brake,input)
      else if(brake && tick>brake*2)input.forward=0
      step(game,[input])
    }
    const {third,side}=takes[name].input(t)
    const shots=game.events.filter(e=>e.type==='shot' && e.id>last)
    last=game._seq
    ads=aimAmount(p,ads,dt)
    const view={third,side,yaw:p.yaw,pitch:p.pitch}
    const frame=compose(game,0,view,ads,dt)
    actors.update(dt,game,0,ads,shots,p,frame)
    if(!frame.external || p.hp<=0)continue
    scene.updateMatrixWorld(true)
    const unit=scene.getObjectByName('Operator')
    assert.ok(unit.visible)
    const player=partList(unit)
    for(const box of boxes)if(Math.hypot(p.x-box.x,p.z-box.z)<2.6){
      nearCase++
      box.update(game)
      contact(n,player,box.parts,tag+' vs case')
    }
    for(const guard of scene.getObjectsByProperty('name','Guard')){
      const b=game.bots.find(b=>b.id===guard.userData.id)
      if(b.hp>0 || Math.hypot(p.x-b.x,p.z-b.z)>2.1)continue
      nearBody++
      const body=partList(guard)
      contact(n,player,body,tag+' vs guard '+b.id)
      if(name==='pressure' && b.id===2 && n>=72){
        support??=supportGap(body)
        if(edge){
          const leg=side=>['Shoe','Shin','Thigh'].map(k=>unit.getObjectByName(k+side))
          const legs=[...leg('L'),...leg('R')]
          const gear=['ForeL','ForeR','Magazine','Carbine','Cradle','Trigger','TriggerIndex','TriggerThumb','Slide'].map(k=>unit.getObjectByName(k))
          contact(n,leg('L'),leg('R'),tag+' crossed legs')
          contact(n,legs,gear,tag+' vs arms')
          for(const part of legs)assert.ok(part.scale.y<1.03,'leg overstretched')
        }
        const shoes=['ShoeL','ShoeR'].map(k=>unit.getObjectByName(k))
        const soles=shoes.map(o=>new T.Box3().setFromObject(o,true).min.y)
        const gaps=shoes.map(support)
        air=Math.min(...gaps)>.05?air+1:0
        longest=Math.max(longest,air)
        if(previous)drop=Math.max(drop,...soles.map((h,i)=>Math.abs(h-previous[i])))
        previous=soles
        if(brake && n>=(edge?105:brake+15)){
          stationary++
          above=Math.max(above,...gaps)
        }
      }
    }
  }
  console.log(tag,'near case',nearCase,'near body',nearBody)
  if(name==='corner')assert.ok(nearCase>=32)
  if(name==='pressure'){
    assert.ok(nearBody>=20)
    console.log(tag,{stationary,above,longest,drop})
    assert.ok(drop<.25,'abrupt foot height change during the crossing')
    if(brake)assert.ok(stationary>=4 && above<.03,'standing unsupported after releasing forward')
    assert.ok(longest<4,'both feet airborne for over a tenth of a second')
  }
  actors.dispose()
}
// The lid can move while the stock and the support hand are moving too.
// Walk the hinge edge, front lip, corners and release radius on each bank.
// Use the actual shoulder camera so close-wall fallback is respected.
if(!edges){
  const material=new T.MeshStandardMaterial()
  const camera=new T.PerspectiveCamera(70,16/9,.025,480)
  const stops=[[0,1.022],[0,-1.022],[-1.215,0],[1.215,0],[-1.21,-1.05],[1.21,-1.05],[1.25,1.95]]
  let runs=0,visible=0,grip=0,opened=0
  for(const bank of [0,1])for(const weapon of ['ar','smg','sr'])for(const side of [-1,1])
  for(const pitch of [0,-.48,.54])for(const [u,v] of stops){
    const box=boxes[bank], sign=bank?-1:1
    const g=createGame(1,7,{weapon}), p=g.players[0]
    g.bots=[]
    const yaw=Math.atan2(-sign*u,sign*v)
    Object.assign(p,{x:box.x+sign*u,z:box.z+sign*v,yaw,pitch})
    const compose=combatCamera(camera),unit=operator(surface,material,true)
    const root=unit.root
    const tag=[weapon,bank,u,v,side,pitch].join(' ')
    for(let n=-6;n<=40;n++){
      const dt=1/30
      if(n>0)step(g,[{search:n<=30}],dt)
      const frame=compose(g,0,{third:true,side,yaw,pitch},0,dt)
      const lift=caseGuard(p,g)
      unit.update(dt,n*dt,{...p,ads:!p.search,offhand:frame.offhand,caseLift:lift},lift)
      if(n<0)continue
      root.updateMatrixWorld(true)
      const key=root.getObjectByName('Access key')
      if(key?.visible){
        const palm=root.getObjectByName('Cradle')
        assert.ok(overlaps(key,palm),tag+' dropped the key at '+n)
        grip++
      }
      if(!frame.external)continue
      box.update(g)
      const parts=[]
      root.traverseVisible(o=>{if(o.isMesh)parts.push(o)})
      contact(n,parts,box.parts,tag+' vs lid')
      visible++
    }
    if(g.openedAt[bank]!=null)opened++
    runs++
  }
  console.log('unlock',{runs,visible,grip,opened,parts:boxes[0].parts.length})
  assert.ok(visible>runs*15 && grip>runs*8 && opened===runs,'unused angles in the unlock sweep')
  material.dispose()
}
assert.equal(overlapsSeen.length,0,'contact pairs above')

// A separate posture sweep holds the fallen pose fixed and translates
// the operator along known paths. This directly tests all approach angles
// below without relying on the outcome of combat, avoidance or pathfinding.
if(!edges && !process.argv.includes('--short')){
  const material=new T.MeshStandardMaterial()
  let passes=0,samples=0,stretch=0,delta=0,landings=0,unsupported=0
  // Both sides of the fall matter. A mirrored knee does not mirror
  // the pouches, the receiver or the radio hanging from the carrier.
  const ids=[2,3,4,5,6,7]
  for(const id of ids){
    console.log(new Date().toISOString(),detail?'near':'field','sweep',id)
    const game=createGame()
    const b=game.bots.find(x=>x.id===id)
    const down=operator(surface,material,false)
    Object.assign(b,{x:0,z:0,yaw:Math.PI,hp:0,fellAt:0})
    down.update(1,1,b)
    down.root.updateMatrixWorld(true)
    const obstacle=meshes(down.root)
    const gap=supportGap(obstacle)
    for(const yaw of [0,Math.PI/2,Math.PI,-Math.PI/2,Math.PI/4,-Math.PI*.75])
    for(const offset of [0,-.35,.35])for(const weapon of ['ar','sr','smg'])for(const speed of [3,5,8]){
      const person=operator(surface,material,true)
      const [p]=game.players
      Object.assign(p,{yaw,heading:yaw,moving:true,ads:speed<8,sprint:speed===8,weapon})
      const parts=meshes(person.root)
      const legs=parts.filter(o=>/^(Thigh|Shin|Shoe)/.test(o.name))
      const gear=parts.filter(o=>/^(Carbine|Slide|Trigger|Cradle|Magazine|ForeL|ForeR)/.test(o.name))
      const label=[id,b.role,yaw.toFixed(2),offset,weapon,speed].join(' ')
      const dt=1/30
      let last=0,n=0
      passes++
      for(let z=2.5;z>=-2.5;z-=speed*dt){
        n++
        samples++
        p.x=offset*Math.cos(yaw)-z*Math.sin(yaw)
        p.z=offset*Math.sin(yaw)+z*Math.cos(yaw)
        person.update(dt,n*dt+1,p,0,[b])
        person.root.updateMatrixWorld(true)
        const h=person.root.position.y
        delta=Math.max(Math.abs(last-h),delta)
        last=h
        for(const q of legs)if(!q.name.startsWith('Shoe'))stretch=Math.max(stretch,q.scale.y)
        contact(n,legs,obstacle,label+' vs body')
        contact(n,legs,gear,label+' vs own arms')
      }
    }
    // A slow client can receive the first stationary pose some distance
    // beyond its last running frame. Test both that frame and the final
    // stance, including edge cases at the marksman's long muzzle.
    for(const yaw of [0,Math.PI/2,Math.PI,-Math.PI/2,Math.PI/4,-Math.PI*.75]){
      const person=operator(surface,material,true)
      const [p]=game.players
      Object.assign(p,{yaw,heading:yaw,moving:false,ads:false,sprint:false,weapon:'ar'})
      const parts=meshes(person.root)
      const legs=parts.filter(o=>/^(Thigh|Shin|Shoe)/.test(o.name))
      const gear=parts.filter(o=>/^(Carbine|Slide|Trigger|Cradle|Magazine|ForeL|ForeR)/.test(o.name))
      for(let z=-11;z<=11;z++)for(let x=-8;x<=11;x++){
        p.x=x*.12
        p.z=z*.12
        const label=[id,b.role,yaw.toFixed(2),'stop',x,z].join(' ')
        for(const dt of [1,.25]){
          person.update(dt,2+landings*.25,p,0,[b])
          person.root.updateMatrixWorld(true)
          for(const limb of person.limbs){
            const height=gap(limb.shoe)
            if(height>=.03)console.log(label,limb.shoe.name,landings,dt,'gap',height)
            unsupported=Math.max(unsupported,height)
          }
          for(const q of legs)if(!q.name.startsWith('Shoe'))stretch=Math.max(stretch,q.scale.y)
          contact(landings,legs,obstacle,label+' vs body')
          contact(landings,legs,gear,label+' vs own arms')
          landings++
        }
      }
    }
  }
  material.dispose()
  console.log({detail:detail?'near':'field',passes,samples,landings,stretch,delta,unsupported})
  assert.ok(unsupported<.03,'sole more than 30 mm above visible support')
  assert.equal(passes,162*ids.length)
  assert.equal(samples,5400*ids.length)
  assert.equal(landings,5520*ids.length)
  assert.ok(stretch<1.03 && delta<.12,'leg length or step height changed abruptly')
  assert.equal(overlapsSeen.length,0,'posture sweep contacts above')
}
