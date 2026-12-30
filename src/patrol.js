import { patrolRoute } from './routing.js'

// Surveyed in mirrored pairs. Sentries step out of the inner stacks,
// raiders cross the side aisles, marksmen watch the longer outer lines.
// Choose independently of loot, weapon spread and radio randomness.
const pairs=[
  [[-7,13,-1.5,13],[7,11,1.6,11],[-6,7,-1,7],[6,6,1.8,6]],
  [[-13,18,-11,9],[13,16,12,11],[-16,13,-12,8],[16,11,17,8]],
  [[-28,10,-27,5],[28,14,26,10],[-28,18,-29,5],[28,9,21,8]],
  [[-34,14,-40,8],[38,16,38,8],[-32,16,-36,15],[36,8,39,9]]
]
// The same pair can cross from the stacks or walk the long rail by the
// supply cases. Choose before the player moves, never from their position.
const approaches=[
  ...pairs[1],
  [38,21,45,9],[-38,21,-45,9],[45,21,43,3],[-45,21,-43,3]
]

export function setPatrol(game,seed){
  let n=Math.imul(seed^0x72cb034d,0x9e3779b1)>>>0
  const pick=choices=>{
    n=(Math.imul(n,1664525)+1013904223)>>>0
    return choices[Math.floor(n/0x100000000*choices.length)]
  }
  const includeShore=game.players.length===1 && game.difficulty!=='scout'
  for(const [i,choices] of pairs.entries()){
    const [x,z,tx,tz]=pick(includeShore && i===1?approaches:choices)
    for(const [j,s] of [1,-1].entries()){
      const b=game.bots[2*i+j]
      // The room's forward sentries protect identical opening lines.
      // Surveyed solo sniper posts remain the counter-sniping objective.
      if(!b || b._post || (game.players.length===2 && i===0))continue
      Object.assign(b,{x:x*s,z:z*s,yaw:Math.atan2(s*(tx-x),s*(z-tz))})
      b._sweep={goal:{x:tx*s,z:tz*s},delay:i*.74+(j && game.players.length===1 ? .8 : 0)}
    }
  }
}

export function sweep(game,b,dt,turn,move){
  const run=b._sweep
  if(!run)return false
  b.intent='patrol'
  b.moving=false
  if(!run.path){
    if(!game.players.some(p=>p._advanced || p._lastShot>0))return true
    run.delay-=dt
    if(run.delay>0)return true
    run.path=patrolRoute(b,run.goal)
  }
  const next=run.path[0]
  if(!next){b._sweep=null;return false}
  const x=next.x-b.x,z=next.z-b.z,d=Math.hypot(x,z)
  if(d<.12){run.path.shift();return true}
  const yaw=Math.atan2(x,-z)
  turn(b,yaw,dt)
  if(Math.cos(b.yaw-yaw)>.85){
    const stride=Math.min(1,(b.role==='raider'?3.1:2.2)*dt/d)
    move(game,b,x*stride,z*stride)
  }
  return true
}
