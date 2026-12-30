// Aim through the animated helmet in retail poses. No knowledge of the
// hit shape is used to place these points. A wall, another operator or a
// closed case may intercept the shot before it can reach the sampled guard.
import assert from 'node:assert/strict'
import * as T from 'three'
import { loadTiers } from './mesh-contact.mjs'
import { createActors } from '../src/actors.js'
import { createGame, eyeAt, step, traceAim } from '../src/sim.js'
import { aimAmount, WEAPON_BY_ROLE } from '../src/weapons.js'
import { combatCamera } from '../src/camera.js'
import { takes } from '../tests/scenarios.js'

const {near,medium,far}=await loadTiers()
const routes=['boarding','deck','pressure','lookout','salvage','handover','wall']
// Approach the far rifle post, then hold position through its first
// reload. The older takes pass it at distance or remove it immediately.
const closePost={seed:42,seconds:12,difficulty:'standard',
  input:t=>({forward:t<=5.5?1:0,sprint:t<=5.5,yaw:0,pitch:0,third:false,side:1})}
const core=[[0,0,0],[0,.078,0]]
const visor=[[0,0,-.129],[-.047,-.004,-.117],[.047,-.004,-.117]]
const camera=new T.PerspectiveCamera(70,16/9,.025,480)
const aim=new T.Vector3()
const ray=new T.Raycaster()
const {cos,sin,hypot,atan2}=Math
const rates=process.argv.includes('--full')?[24,30,60,120]:[30]
const seen=new Set()

function rehearse(name,fps,low,stats,script=takes[name]){
  const game=createGame(1,script.seed,script),p=game.players[0]
  const scene=new T.Scene(),compose=combatCamera(camera)
  scene.add(camera)
  const actors=createActors(scene,camera,{low,kits:{near:low?medium:near,medium,far}})
  let tick=0,last=0,ads=0
  for(let n=0;n<Math.round(script.seconds*fps);n++){
    const t=n/fps,dt=n?1/fps:0
    while(tick<Math.round(t*60))step(game,[script.input(++tick/60)])
    if(p.status!=='alive')break
    const events=game.events.filter(e=>e.id>last)
    if(events.length)last=events.at(-1).id
    const {third,side}=script.input(t)
    ads=aimAmount(p,ads,dt)
    const frame=compose(game,0,{third,side,yaw:p.yaw,pitch:p.pitch},ads,dt)
    actors.update(dt,game,0,ads,events,p,frame)
    const eye=eyeAt(p,game)
    for(const b of game.bots){
      const x=b.x-p.x,z=b.z-p.z
      if(!b.hp || (sin(p.yaw)*x-cos(p.yaw)*z)<=.63*hypot(x,z))continue
      const unit=actors.instances[b.id].root,head=unit.getObjectByName('Head')
      unit.updateWorldMatrix(true,true)
      const angle=atan2(-x,z)-b.yaw
      const front=cos(angle)>.72
      const side=cos(angle)<-.72?[0,.011,.104]:[sin(angle)<0?-.104:.104,.013,-.011]
      const tier=[near,medium,far].findIndex(k=>k[head.geometry.name]===head.geometry)
      assert.ok(tier>=0)
      if(b.role==='signal'){
        const kit=[near,medium,far][tier]
        assert.equal(unit.getObjectByName('Watch').geometry,kit.SignalCrest)
        assert.equal(unit.getObjectByName('SignalRadio').geometry,kit.SignalRadio)
      }
      seen.add(b.role+' '+tier)
      stats.poses++
      if(b.reload){
        stats.reload++
        if(b.role==='signal')stats.signalReload++
      }
      // Include the back or the nearer temple as the guard turns.
      for(const local of [...core,...(front?visor:[side])]){
        aim.set(...local).applyMatrix4(head.matrixWorld)
        const dx=aim.x-p.x,dz=aim.z-p.z
        const hit=traceAim(game,p,atan2(dx,-dz),atan2(aim.y-eye,hypot(dx,dz)))
        if(hit.target===b.id && hit.head){stats.hits++;continue}
        if(hit.hit==='steel' || hit.hit==='concrete' || (hit.target!=null && hit.target!==b.id)){
          stats.intercepted++
          continue
        }
        // Diagnose a disagreement against the real triangle surface.
        ray.ray.origin.set(p.x,eye,p.z)
        ray.ray.direction.copy(aim).sub(ray.ray.origin).normalize()
        const first=ray.intersectObject(unit,true)[0]?.object.name
        console.error({name,fps,low,n,role:b.role,id:b.id,local,first,hit})
        stats.misses++
      }
    }
  }
  actors.dispose()
  scene.remove(camera)
}

for(const fps of rates)for(const low of [true,false]){
  const stats={poses:0,reload:0,signalReload:0,hits:0,intercepted:0,misses:0}
  for(const name of routes)rehearse(name,fps,low,stats)
  rehearse('close post',fps,low,stats,closePost)
  console.log(fps,low?'low':'high',JSON.stringify(stats))
  assert.ok(stats.poses>3000 && stats.reload && stats.hits>4000 && stats.intercepted)
  assert.ok(stats.signalReload>0)
  assert.equal(stats.misses,0)
}
const expected=Object.keys(WEAPON_BY_ROLE).flatMap(role=>[0,1,2].map(i=>role+' '+i))
assert.deepEqual([...seen].sort(),expected.sort(),'every guard at all three detail levels')
