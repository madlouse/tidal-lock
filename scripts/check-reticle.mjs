// Reproject the animated local GLB onto the physical centre of the HUD reticle.
// A camera can be clear of a wall while the helmet still hides the target.
import * as T from 'three'
import assert from 'node:assert/strict'
import { load } from './mesh-contact.mjs'
import { createActors } from '../src/actors.js'
import { createGame, step } from '../src/sim.js'
import { combatCamera } from '../src/camera.js'
import { aimAmount } from '../src/weapons.js'
import { takes } from '../tests/scenarios.js'

const medium=Object.assign(await load('field'),await load('armsField'))
const far=Object.assign(await load('far'),await load('armsFar'))
const high=Object.assign(await load('rig'),await load('arms'))
const seen=new Set()
const hz=process.argv.includes('--full')?[24,30,60,120]:[30]
const routes=['wall','corner','handover','boarding','pressure']

function test(name,aspect,fps,low){
  const eye=new T.PerspectiveCamera(70,aspect,.025,480),compose=combatCamera(eye)
  const scene=new T.Scene()
  scene.add(eye)
  const actors=createActors(scene,eye,{low,kits:{near:low?medium:high,medium,far}})
  const ray=new T.Raycaster()
  const script=takes[name],game=createGame(1,script.seed,script),p=game.players[0]
  let ads=0,tick=0,last=0,visible=0,links=0
  const count=Math.round(script.seconds*fps)
  for(let n=0;n<count;n++){
    const t=n/fps,dt=n?1/fps:0
    while(tick<Math.round(t*60))step(game,[script.input(++tick/60)])
    if(!p.hp)break
    const events=game.events.filter(e=>e.id>last)
    if(events.length)last=events.at(-1).id
    const {third,side}=script.input(t)
    ads=aimAmount(p,ads,dt)
    const frame=compose(game,0,{third,side,yaw:p.yaw,pitch:p.pitch},ads,dt)
    actors.update(dt,game,0,ads,events.filter(e=>e.type==='shot'),p,frame)
    const body=actors.instances[0]?.root
    if(frame.external)assert.ok(body?.visible,name+' actor missing')
    if(!body?.visible)continue
    visible++
    if(frame.link)links++
    // Test through the swap even when the DOM hides the reticle.
    body.updateWorldMatrix(true,true)
    const pieces=[]
    body.traverseVisible(o=>{
      if(o.isMesh && o.castShadow){
        pieces.push(o)
        seen.add(o.name)
      }
    })
    assert.ok(frame.link?pieces.length>0:pieces.length>=22)
    ray.setFromCamera({x:frame.x,y:frame.y},eye)
    ray.near=eye.near
    const hit=ray.intersectObjects(pieces,false)[0]
    const where=[name,n,aspect,fps,low?'field':'near'].join(' ')
    assert.ok(Math.abs(frame.x)<1 && Math.abs(frame.y)<1,'off screen '+where)
    assert.ok(!hit,where+' occluded by '+hit?.object.name)
  }
  actors.dispose()
  assert.ok(visible>0,name+' never showed the player')
  return {visible,links}
}

let count=0
for(const fps of hz)for(const low of [true,false])for(const aspect of [16/9,9/16]){
  let visible=0,links=0
  for(const name of routes){
    const run=test(name,aspect,fps,low)
    visible+=run.visible
    links+=run.links
  }
  assert.ok(links>0,'missing aim transitions')
  count+=visible
  console.log(fps,low?'field':'near',aspect,visible,'rays,',links,'transitions')
}
assert.ok(seen.has('Head') && seen.has('Carbine') && seen.has('Pack'))
console.log(count,'frames with a visible rig, centre clear')
