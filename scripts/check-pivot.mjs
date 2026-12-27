// Drive the exact crew choreography plus retail encounter inputs. Check
// left vs right triangles even when the rig is occluded in the take.
import assert from 'node:assert/strict'
import * as T from 'three'
import { load, overlaps, supportGap } from './mesh-contact.mjs'
import { operator } from '../src/kit/pose.js'
import { rehearsal } from '../tests/crew.js'
import { takes } from '../tests/scenarios.js'
import { approach } from '../tests/approach.js'
import { createGame, step } from '../src/sim.js'

const high=process.argv.includes('--high'),far=process.argv.includes('--far')
assert.ok(!(high&&far),'Choose a single mesh tier')
const tier=high?'near':far?'far':'field'
const parts=Object.assign(await load(high?'rig':far?'far':'field'),await load(high?'arms':far?'armsFar':'armsField'))
const material=new T.MeshStandardMaterial()
const {max,min,sin,cos,PI}=Math
const vector=new T.Vector3()
const mm=v=>Math.round(v*1000)
function examine(name,actors,fps,ticks,advance){
  const units=actors.map(a=>operator(parts,material,a.id<2))
  const prev=new Map()
  const stats={name,frames:0,bad:0,slip:0,speed:0,knee:0,stretch:0,closest:999,air:0}
  for(let n=0;n<ticks;n++){
    const {clock=n/fps,dt=n?1/fps:0}=advance(n)||{}
    for(const [i,a] of actors.entries()){
      const unit=units[i]
      const fall=unit.update(dt,clock,a)
      unit.root.updateMatrixWorld()
      if(fall>=1)continue
      stats.frames++
      const [l,r]=unit.limbs
      const left=[l.thigh,l.shin,l.shoe],right=[r.thigh,r.shin,r.shoe]
      const shoeDist=l.shoe.position.distanceTo(r.shoe.position)
      stats.closest=min(stats.closest,mm(shoeDist))
      const hits=[]
      for(const a of left)for(const b of right)if(overlaps(a,b))hits.push(a.name+'/'+b.name)
      const at=prev.get(a)||{}
      const now={feet:[],air:0}
      let slip=0,speed=0,knee=0,stretch=0
      for(const [side,{shin,shoe,thigh}] of unit.limbs.entries()){
        let floor=Infinity
        const p=shoe.geometry.attributes.position
        for(let j=0;j<p.count;j++)floor=min(floor,vector.fromBufferAttribute(p,j).applyMatrix4(shoe.matrixWorld).y)
        const foot=shoe.getWorldPosition(new T.Vector3()),joint=shin.getWorldPosition(new T.Vector3())
        const last=at.feet?.[side]
        if(last && !fall){
          const delta=foot.distanceTo(last.foot)
          const lift=joint.distanceTo(last.joint)
          if(floor<.01 && last.floor<.01)slip=max(slip,mm(delta))
          speed=max(speed,delta*fps)
          knee=max(knee,lift*fps)
        }
        stretch=max(stretch,mm(shin.scale.y),mm(thigh.scale.y))
        now.feet.push({foot,joint,floor})
      }
      if(now.feet.every(q=>q.floor>.01))now.air=(at.air||0)+1
      stats.air=max(stats.air,now.air)
      prev.set(a,now)
      stats.slip=max(stats.slip,slip)
      stats.speed=max(stats.speed,+speed.toFixed(1))
      stats.knee=max(stats.knee,+knee.toFixed(1))
      stats.stretch=max(stats.stretch,stretch)
      if(hits.length)stats.bad++
      if(hits.length||slip>10||stretch>=1030)console.error({name,n,id:a.id,hits,slip,stretch})
    }
  }
  console.log(tier,JSON.stringify(stats))
  assert.equal(stats.bad,0,'leg mesh overlap')
  assert.ok(stats.closest>.17*1000 && stats.slip<=10 && stats.stretch<1030,'stance or reach')
}
const fps=Number(process.env.FPS||30)
assert.ok(Number.isInteger(fps) && fps>0,'Expected a positive integer frame rate')
const review=rehearsal(fps)
examine('crew',review.game.bots,fps,fps*9,review.frame)
for(const name of ['boarding','lookout','deck','pressure','salvage']){
  const take=takes[name],game=createGame(1,take.seed,take)
  let tick=0
  examine(name,game.bots,fps,Math.ceil(fps*take.seconds),n=>{
    while(tick<Math.round(n*60/fps))step(game,[take.input(++tick/60)])
  })
}
const a={id:2,hp:100,intent:'patrol',x:0,z:19,yaw:Math.PI,pitch:0}
examine('approach',[a],fps,3.46*fps,n=>{approach(a,n+Math.ceil(2.2*fps),fps)})
for(const [stepSpeed,name] of [[1.35,'patrol'],[3.1,'guard'],[4.35,'raider'],[5,'operator'],[8,'sprint']]){
 const crowd=Array.from({length:16},(_,i)=>({id:stepSpeed>=5?0:2,x:0,z:0,yaw:0,hp:100,pitch:0,sprint:stepSpeed===8,heading:i*PI/8,role:name,target:name==='patrol'?null:0,intent:name==='patrol'?name:'left'}))
 examine(name,crowd,fps,fps*2.4,n=>{
  for(const b of crowd){
    b.moving=n>fps*.27 && n<fps*1.84
    if(b.moving){
      b.x+=sin(b.heading)*stepSpeed/fps
      b.z-=cos(b.heading)*stepSpeed/fps
    }
  }
 })
}
// Test both ways of rolling off the pack, including the teammate's
// three possible weapons. Use real surface contact, not bone spacing.
function landing(){
  let combinations=0,closest=Infinity,farthest=0,samples=0,handTurn=0,foreTurn=0,maxGap=0
  const game=createGame(2,957)
  const loadouts=[...game.bots,...game.players.flatMap(p=>
    ['ar','smg','sr'].map(weapon=>({...p,weapon,status:'dead'})))]
  for(const a of loadouts){
    Object.assign(a,{x:0,z:0,yaw:0,pitch:0,hp:0,fellAt:1})
    const unit=operator(parts,material,a.id<2)
    const find=k=>unit.root.getObjectByName(k)
    // The gloves remain children of the weapon node. Only metal parts
    // count when measuring contact between the receiver and the vest.
    const gear=unit.weapon.pieces.filter(p=>['Carbine','Slide','Magazine'].includes(p.name))
    const forearms=[find('ForeL'),find('ForeR')]
    const gloves=[find('Cradle'),find('Trigger')]
    const legs=['ThighL','ShinL','ThighR','ShinR'].map(find)
    const released=[...forearms,...gloves]
    const arms=[...released,find('TriggerIndex'),find('TriggerThumb')]
    const floor=new T.Box3()
    const last=new Map()
    const carrier=['Body','Pack','Head','Belt',a.id<2?'Optics':'Watch'].map(find)
    const label=[a.id,a.weapon].join(' ')
    const solid=[...unit.weapon.pieces,...forearms]
    for(let n=0;n<=fps;n++){
      const fall=unit.update(n?1/fps:0,1+n/fps,a)
      unit.root.updateMatrixWorld(true)
      if(fall<.42)continue
      samples++
      for(const part of solid)for(const layer of [...carrier,...legs]){
        assert.ok(!overlaps(part,layer),[label,n,part.name,layer.name].join(' '))
      }
      for(const part of arms){
        const h=floor.setFromObject(part,true).min.y
        assert.ok(h>=-.001,label+' '+part.name+' below deck')
        if(released.includes(part)){
          if(fall===1){
            maxGap=max(maxGap,h)
            assert.ok(h<.015,label+' '+part.name+' suspended after landing')
          }
          const turn=part.getWorldQuaternion(new T.Quaternion())
          const before=last.get(part)
          if(before){
            const radians=before.angleTo(turn)
            if(gloves.includes(part))handTurn=max(handTurn,radians)
            else foreTurn=max(foreTurn,radians)
            assert.ok(radians*fps<17,label+' abrupt turn '+part.name)
          }
          last.set(part,turn)
        }
        if(fall>=.75)for(const piece of gear)
          assert.ok(!overlaps(part,piece),[label,n,part.name,piece.name].join(' '))
      }
      if(fall<1)continue
      const gap=supportGap(carrier)
      const distance=min(...gear.map(gap))
      closest=min(closest,distance)
      farthest=max(farthest,distance)
      assert.ok(distance>=0 && distance<.02,label+' weapon floats above carrier')
      combinations++
      break
    }
  }
  assert.equal(combinations,loadouts.length)
  const degrees=n=>+(n*180/PI).toFixed(2)
  console.log(tier,fps,'Hz','settled loadouts',combinations,'poses',samples,'weapon to carrier mm',mm(closest),mm(farthest),
    'max arm gap mm',mm(maxGap),'max degrees per frame, hand',degrees(handTurn),'forearm',degrees(foreTurn))
}
landing()
