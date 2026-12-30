// Inspect real mesh contacts while the game clears the guard's action
// timers. Include a mid-action interruption, not just a static end pose.
// Run node scripts/check-fall.mjs --full for all four display cadences.
import assert from 'node:assert/strict'
import * as T from 'three'
import {load,overlaps,meshes,supportGap} from './mesh-contact.mjs'
import {signalKit} from '../src/kit/signal.js'
import {operator} from '../src/kit/pose.js'
import {weapon} from '../src/weapons.js'

const material=new T.MeshStandardMaterial()
const armor=['Head','Watch','Body','Belt','Pack','ThighL','ThighR']
const protectedPart=m=>armor.includes(m.name)||m.name==='SignalRadio'
const moving=['Carbine','Magazine','Slide','Trigger','Cradle','TriggerIndex','TriggerThumb','ForeL','ForeR']
const tiers=[['field','armsField'],['rig','arms'],['far','armsFar']]
const equipment=[['sentry','ar'],['signal','ar'],['raider','smg'],['marksman','sr']]
const rates=process.argv.includes('--full')?[24,30,60,120]:[30]
const trials=[
  {key:'head',aim:true,head:true},
  {key:'left',aim:true,side:-1},
  {key:'right',aim:true,side:1,head:true},
  {key:'idle'},
  {key:'burst',aim:true,head:true,side:-1},
  {key:'sprint',head:true,heading:0,side:1},
  {key:'lean',aim:true,head:true,heading:-1.5},
  {key:'cross',aim:true,side:1,heading:1.5},
  {key:'close',aim:true,head:true,side:-1,tuck:.95},
  {key:'bolt',head:true,side:1},
  {key:'release',head:true,remaining:.4},
  {key:'withdraw',head:true,side:1,remaining:.64},
  {key:'raise',head:true,side:1,tuck:.48,remaining:.94},
  {key:'turn',head:true,side:1,tuck:.56,remaining:.56},
  {key:'wall',head:true,side:1,tuck:1,remaining:.27},
]
let frames=0,longest=0,fastest=0,angular=0,smallestDrop=Infinity
let landings=0,minGap=Infinity,maxGap=0

// All clients need the same resting pose, even if their first snapshot
// arrives after the event. Check the actual receivers, not the grip anchor.
function verifyRest(parts,role,name,tier){
  const unit=operator(parts,material,false)
  unit.update(0,4,{role,id:2,weapon:name,hp:0,x:0,z:0,yaw:0,pitch:0,fellAt:0})
  unit.root.updateMatrixWorld(true)
  const all=meshes(unit.root)
  const surface=all.filter(m=>protectedPart(m)||/^(Upper|Fore)[LR]$/.test(m.name))
  const contact=supportGap(surface)
  const receiver=all.filter(m=>['Carbine','Slide','Magazine'].includes(m.name))
  assert.equal(receiver.length,3)
  for(const part of receiver)for(const other of surface){
    assert(!overlaps(part,other),[tier,name,part.name,other.name,'at rest'].join('/'))
  }
  const gap=Math.min(...receiver.map(contact))
  assert(gap>0 && gap<.003,`${tier}/${name} resting gap ${gap} m`)
  landings++
  minGap=Math.min(minGap,gap)
  maxGap=Math.max(maxGap,gap)
}

function sample(parts,tier,role,name,hz,id,trial){
  const {key,heading,aim,side=0,head=false,remaining=0,tuck=0}=trial
  if(key==='bolt' && name!=='sr')return
  const unit=operator(parts,material,false)
  const actor={
    id,role,weapon:name,hp:100,x:0,z:0,yaw:0,pitch:0,
    heading:heading??0,moving:heading!=null,target:aim?0:null,
    intent:aim?'hold':heading!=null?'push':'patrol',
    cycle:key==='bolt'?weapon(name).interval-.34:0,
    reload:remaining*weapon(name).reload,
  }
  const dt=1/hz
  for(let n=0;n<hz;n++){
    if(actor.moving){
      actor.x+=Math.sin(heading)*dt*3.1
      actor.z-=Math.cos(heading)*dt*3.1
    }
    if(key==='burst' && n===hz-2)unit.fire()
    unit.update(dt,n*dt,actor,tuck)
  }
  const all=meshes(unit.root)
  const body=all.filter(protectedPart)
  const gear=all.filter(m=>moving.includes(m.name))
  assert.equal(body.length,armor.length+(role==='signal'?1:0))
  assert.equal(gear.length,moving.length)
  const tag=[tier,role,id,key,hz].join('/')
  unit.root.updateMatrixWorld(true)
  const {root,muzzle}=unit.weapon
  const prior=muzzle.getWorldPosition(new T.Vector3()),tip=new T.Vector3()
  const attitude=root.getWorldQuaternion(new T.Quaternion()),next=new T.Quaternion()
  const startY=prior.y
  const dropped=aim && !tuck && key!=='burst'
  let down=0
  const event={kill:true,head,x:actor.x,z:actor.z,fromX:actor.x-side,fromZ:actor.z+(side?0:3)}
  unit.impact(0,event)
  Object.assign(actor,{hp:0,fellAt:1,reload:0,cycle:0,target:null,moving:false})
  for(let n=1;n<=Math.ceil(.78*hz);n++){
    unit.update(dt,1+n*dt,actor)
    unit.root.updateMatrixWorld(true)
    muzzle.getWorldPosition(tip)
    root.getWorldQuaternion(next)
    const speed=prior.distanceTo(tip)*hz,turn=attitude.angleTo(next)*hz
    // Bound an adjacent-frame jump independently of monitor refresh.
    assert(speed<13 && turn<14,`${tag} frame ${n}: ${speed} m/s, ${turn} rad/s`)
    fastest=Math.max(fastest,speed)
    angular=Math.max(angular,turn)
    prior.copy(tip)
    attitude.copy(next)
    if(n<=Math.ceil(.14*hz))down=Math.max(down,startY-tip.y)
    for(const a of gear)for(const b of body){
      if(overlaps(a,b))assert.fail([tag,n,a.name,b.name].join('/'))
    }
    for(const limb of unit.limbs)for(const bone of [limb.upper,limb.fore]){
      const ratio=bone.scale.y
      assert(ratio>0 && ratio<1.03,`${tag} frame ${n}: ${bone.name} scale ${ratio}`)
      longest=Math.max(longest,ratio)
    }
    frames++
  }
  if(dropped){
    assert(down>.35,`${tag} dropped just ${down} m by first frame at 140 ms`)
    smallestDrop=Math.min(smallestDrop,down)
  }
}

for(const [tier,addon] of tiers){
  const parts=signalKit(Object.assign(await load(tier),await load(addon)),tier)
  for(const [role,name]of equipment){
    verifyRest(parts,role,name,tier)
    for(const hz of rates)for(const id of [2,3])for(const trial of trials){
      sample(parts,tier,role,name,hz,id,trial)
    }
    console.log(tier,role,frames,'poses checked')
  }
}
material.dispose()
console.log({frames,longest,fastest,angular,smallestDrop,landings,minGap,maxGap})
