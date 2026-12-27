import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import * as T from 'three'
import { readKit } from '../src/kit/read.js'
import { operator } from '../src/kit/pose.js'
import { rehearsal } from '../tests/crew.js'
import { approach } from '../tests/approach.js'

const v=new T.Vector3()
function measure(unit,n) {
  unit.root.updateMatrixWorld()
  return unit.limbs.map(({shoe,shin})=>{
    const p=shoe.geometry.attributes.position
    let gap=Infinity
    for(let i=0;i<p.count;i++)gap=Math.min(gap,v.fromBufferAttribute(p,i).applyMatrix4(shoe.matrixWorld).y)
    const {x,z}=shoe.getWorldPosition(v)
    return {x,z,gap,n,stretch:shin.scale.y}
  })
}
function trial(parts,human,fps,move) {
  const actor={id:human?0:2,x:0,z:19,yaw:Math.PI,pitch:0,hp:100,target:null,intent:'patrol'}
  const unit=operator(parts,new T.MeshStandardMaterial(),human)
  let fastest=0,closest=1,at=0
  let last,slip=0,pair,stretch=0,bottom=1,drop=0,flight=0,plant=[0,0],sweeps=0
  for(let n=Math.ceil(2.25*fps);n<=Math.floor(5.65*fps);n++){
    move(actor,n,fps)
    unit.update(1/fps,n/fps,actor)
    const soles=measure(unit,n)
    const [l,r]=soles
    closest=Math.min(closest,Math.hypot(l.x-r.x,l.z-r.z))
    if(last){
      for(const [i,foot] of soles.entries()) {
        const prev=last[i]
        const speed=fps*Math.hypot(foot.x-prev.x,foot.z-prev.z)
        if(speed>fastest){fastest=speed;at=n}
        bottom=Math.min(bottom,foot.gap)
        stretch=Math.max(stretch,foot.stretch)
        if(foot.gap<=.01 && prev.gap<=.01) {
          const slide=Math.hypot(foot.x-prev.x,foot.z-prev.z)
          if(slide>slip) {slip=slide;pair=[prev,foot]}
          if(actor.moving)plant[i]++
        }
        if(foot.gap>.01 && prev.gap<=.01)sweeps++
      }
      if(soles.every(f=>f.gap>.01))flight+=1/fps
      else flight=0
      drop=Math.max(drop,flight)
    }
    last=soles
  }
  const msg=(human?'operator':'guard')+' '+fps+' fps, '+move.name
  console.log(msg,'slip',slip.toFixed(5),'m','sole minimum',bottom.toFixed(4),
    'm, stretch',stretch.toFixed(3),'support frames',plant,'longest flight',drop.toFixed(3),'steps',sweeps,'min gap',closest.toFixed(3),'peak speed',fastest.toFixed(2),'at',at)
  if(pair && process.env.GAIT_DETAILS)console.log(pair)
  assert.ok(slip<=.01,msg+' planted foot slip')
  assert.ok(closest>.17 && fastest<(human?18:11),msg+' crossing feet or discontinuous swing')
  assert.ok(bottom>=-.001 && stretch<1.03,msg+' reach')
  assert.ok(plant.every(p=>p>=Math.floor(.16*fps)) && drop<.26 && sweeps>=5,msg+' missing stance phase')
}
function sprint(actor,n,fps) {
  const t=n/fps,theta=t<3.7?0:Math.min((t-3.7)*3.4,Math.PI/2)
  actor.sprint=actor.moving=t>2.62 && t<4.9
  actor.yaw=actor.heading=Math.PI-theta
  if(actor.moving) {
    actor.x+=8*Math.sin(actor.heading)/fps
    actor.z-=8*Math.cos(actor.heading)/fps
  }
}
function patrol(actor,n,fps) {
  const t=n/fps
  actor.moving=t>2.35 && t<5.1
  actor.yaw=actor.heading=Math.PI+Math.max(0,Math.min(2,(t-3.9)*4.5))
  if(actor.moving) {
    actor.x+=1.35*Math.sin(actor.heading)/fps
    actor.z-=1.35*Math.cos(actor.heading)/fps
  }
}

// The trailing foot used to land for a single frame, jump up and land
// again when the patrol changed direction. Exercise the real shoe meshes,
// including the weight transfer as the pelvis turns back towards the camera.
function changeDirection(parts,fps,mirror){
  const {game,frame}=rehearsal(fps)
  const units=game.bots.map(()=>operator(parts,new T.MeshStandardMaterial(),false))
  let fastest=0,change=0,slide=0,longest=0,hover=0,stretch=0
  const landings=game.bots.map(()=>0)
  const previous=[],airborne=game.bots.map(()=>0)
  for(let n=0;n<6.4*fps;n++){
    const {dt,clock,shots}=frame(n)
    for(const [i,b] of game.bots.entries()){
      const unit=units[i]
      if(shots.some(e=>e.who===b.id))unit.fire()
      const a=mirror?{...b,x:-b.x,yaw:-b.yaw,heading:-b.heading}:b
      unit.update(dt,clock,a)
      if(n<5*fps)continue
      const feet=measure(unit,n),last=previous[i]
      previous[i]=feet
      const gap=Math.min(...feet.map(f=>f.gap))
      if(!b.moving)hover=Math.max(hover,gap)
      airborne[i]=gap>.01?airborne[i]+dt:0
      longest=Math.max(longest,airborne[i])
      if(!last)continue
      for(const [k,f] of feet.entries()){
        const old=last[k]
        f.dx=(f.x-old.x)*fps
        f.dz=(f.z-old.z)*fps
        const speed=Math.hypot(f.dx,f.dz)
        if(f.gap<=.01 && old.gap<=.01)slide=Math.max(slide,speed/fps)
        if(f.gap<=.01 && old.gap>.01)landings[i]++
        fastest=Math.max(fastest,speed)
        change=Math.max(change,Math.hypot(f.dx-(old.dx??0),f.dz-(old.dz??0)))
        stretch=Math.max(stretch,f.stretch)
      }
    }
  }
  const msg='side step '+fps+' fps '+(mirror?'mirrored':'direct')
  console.log(msg,'landings',landings,'peak speed',fastest.toFixed(2),'m/s, largest velocity change',
    change.toFixed(2),'m/s, slide',slide.toFixed(4),'m, at rest',hover.toFixed(4),'m')
  assert.ok(fastest<6.5 && change<5,msg+' boot snapping on takeoff or recovery')
  assert.ok(landings.every(n=>n>=3 && n<=5),msg+' missed step or stutter')
  assert.ok(slide<=.01 && longest<.09 && hover<=.003 && stretch<1.03,msg+' support or reach')
}
for(const name of ['rig','field','far']){
  const bytes=await readFile(new URL('../src/kit/'+name+'.glb',import.meta.url))
  const parts=await readKit(bytes.buffer.slice(bytes.byteOffset,bytes.byteOffset+bytes.byteLength))
  console.log(name)
  if(name==='field')for(const fps of [24,30,60,120]){
    changeDirection(parts,fps,false)
    changeDirection(parts,fps,true)
  }
  for(const fps of [24,60]){
    trial(parts,false,fps,approach)
    trial(parts,false,fps,patrol)
    trial(parts,true,fps,sprint)
  }
}
