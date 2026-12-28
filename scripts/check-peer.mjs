// Project independent points on the actual helmet through a second
// player's sight line. Include the space vacated as the head comes down,
// a hard turn in mid-sweep and stopping with a boot on the pack.
import * as T from 'three'
import assert from 'node:assert/strict'
import {load} from './mesh-contact.mjs'
import {operator} from '../src/kit/pose.js'
import {createGame,step,traceAim,eyeAt,helmetProfile} from '../src/sim.js'
import {tuck} from '../src/routing.js'
import {caseGuard} from '../src/cases.js'
import {riseAt} from '../src/footing.js'

const tiers=[
  Object.assign(await load('rig'),await load('arms')),
  Object.assign(await load('field'),await load('armsField')),
  Object.assign(await load('far'),await load('armsFar')),
]
const material=new T.MeshBasicMaterial(),aim=new T.Vector3()
const sample=[[0,0,0],[0,.069,0],[0,.022,-.105],[.079,.019,-.019],[-.079,.019,-.019]]
const full=process.argv.includes('--full')
const getAngle=(f)=>[Math.sin(f),-Math.cos(f)]
const stats={run:0,frames:0,hits:0,miss:0,empty:0,blocked:0,errMid:0,errPos:0,errY:0}
const errors={}
for(const hz of full?[24,30,60,120]:[30])for(const tier of tiers)
for(const pitch of [0,-.74,.66])
for(const kind of ['cache','body','interrupt','crowd','walk','turn'])
for(const yaw of [0,Math.PI*.5,-Math.PI*.5,Math.PI]){
  const game=createGame(2,11)
  game.time=6
  const unit=operator(tier,material,true),[p,b]=game.players
  const [dx,dz]=getAngle(yaw)
  const cache=kind==='cache'
  Object.assign(b,{x:cache?-1.25:0,z:cache?31.68:0,yaw,pitch})
  if(cache)game.bots=[]
  else{
    const pack=game.bots[0]
    Object.assign(pack,{x:b.x+dx*1.52,z:b.z+dz*1.52,yaw,hp:0,fellAt:1})
    game.bots=[pack]
  }
  Object.assign(p,{x:0,z:cache?23:7})
  if(kind==='crowd')Object.assign(p,{x:dx*2.035,z:dz*2.035})
  const head=unit.root.getObjectByName('Head')
  let j=0
  stats.run++
  for(let n=0;n<=hz*1.1;n++){
    const t=n/hz
    while(j<Math.round(t*60)){
      const sec=++j/60
      step(game,[{},{
        yaw:kind==='turn' && sec>.318?yaw+1.6:yaw,pitch,
        search:kind!=='interrupt' || sec<.49,forward:kind==='walk' && sec<.361?.57:0
      }])
    }
    const crowd=Math.max(tuck(b,game),caseGuard(b,game))
    unit.update(1/hz,game.time,b,crowd,game.bots)
    unit.root.updateMatrixWorld(true)
    const profile=helmetProfile(b,crowd)
    const height=riseAt(b,game),eye=eyeAt(p,game)
    const ray=(x,y,z)=>traceAim(game,p,Math.atan2(x-p.x,p.z-z),Math.atan2(y-eye,Math.hypot(x-p.x,z-p.z)))
    const report=(label,pt,d)=>{
      const k=[kind,label].join('/')
      if(!errors[k])errors[k]={n:0,hz,t,pitch,yaw,pt,d}
      errors[k].n++
    }
    for(const pt of sample){
      aim.set(...pt).applyMatrix4(head.matrixWorld)
      const shot=ray(aim.x,aim.y,aim.z)
      if(shot.target===b.id && shot.head)stats.hits++
      else if(shot.hit==='steel' || shot.hit==='concrete')stats.blocked++
      else{
        stats.miss++
        report('head',pt,shot.target)
      }
      if(pt===sample[0]){
        if((kind!=='turn' || n===0) && b.bend && !b.walk)stats.errMid=Math.max(stats.errMid,Math.hypot(aim.x-profile.x,aim.z-profile.z))
        stats.errPos=Math.max(stats.errPos,Math.hypot(aim.x-profile.x,aim.z-profile.z))
        stats.errY=Math.max(stats.errY,Math.abs(aim.y-height-profile.top+.141))
      }
    }
    if(b.bend>.94 && crowd<.045 && !(b.walk>.06)){
      if(ray(b.x,1.589+height,b.z).target===b.id)report('open')
      else stats.empty++
    }
    stats.frames++
  }
}
console.log(stats)
assert.deepEqual(errors,{},'visor hit or vacated space disagreed with the animation')
assert.ok(stats.empty>stats.run*4 && stats.hits>stats.frames*4)
assert.ok(stats.errMid<.045 && stats.errPos<.105 && stats.errY<.063)
