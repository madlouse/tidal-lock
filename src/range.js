import { STANDARD_POST } from './map.js'
import { LEVELS } from './challenge.js'
import { SLOTS, weapon } from './weapons.js'

// A local rehearsal uses the same operators, guns, ray intersections and
// ammunition as a raid. No client-supplied mode can enter the room protocol.
const lanes=[
  {id:4,x:-2.47,z:24},
  {id:2,x:0,z:15},
  // Keep a clean strip of background between the visor and the first
  // warning stripe. The lane stays 38 m from the starting position.
  {id:6,x:2.28,z:-6}
]
export const DRILL_SECONDS=30

export function setUpRange(game,plan){
  if(game.players.length!==1)throw Error('The firing range is solo only')
  const [p]=game.players
  const stats=Object.fromEntries(SLOTS.map(id=>[id,{rounds:0,hits:0,kills:0}]))
  game.range={stats,started:null,elapsed:0,cleared:null,
    plan:{difficulty:game.difficulty,weapon:weapon(p.weapon).id,third:!!plan.third}}
  game.left=DRILL_SECONDS
  p.near=null
  p.meds=0
  if(plan.cover){
    p.z=1
    game.range.cover={hidden:false,broken:false}
    game.range.plan.cover=true
  }
  const targets=plan.cover?[{id:6,...STANDARD_POST}]:lanes
  game.bots=targets.map(({id,x,z})=>{
    const actor=game.bots.find(b=>b.id===id)
    return Object.assign(actor,{x,z,yaw:Math.atan2(-x,z-p.z),looted:true})
  })
}

// Only the shot is disabled. The same concrete wall, lock timing, optic
// and warning sound as the raid let the player rehearse without taking damage.
function rehearse(game,p,dt,visible,emit){
  const [b]=game.bots,cover=game.range.cover
  if(!b.hp)return
  cover.hidden=!visible(b,p,Math.hypot(p.x-b.x,p.z-b.z))
  if(cover.hidden){
    cover.broken=true
    b.target=null
    b.lock=0
    return
  }
  b.yaw=Math.atan2(p.x-b.x,b.z-p.z)
  if(game.time<b._fireAt)return
  b.target=p.id
  if(!b.lock)emit(game,b.id,'glint',{target:p.id})
  b.lock=Math.min(1,b.lock+dt/LEVELS[game.difficulty].lock)
}

export function rangeTick(game,input,dt,playerTick,finish,visible,emit){
  const run=game.range,p=game.players[0]
  game.time+=dt
  // Do not start on a loading frame, an empty click or a weapon change.
  if(run.cleared!=null){
    if(game.time-run.cleared>=.84)finish(game,p,'cleared')
    return
  }
  if(run.started!=null){
    run.elapsed=Math.min(DRILL_SECONDS,game.time-run.started)
    game.left=DRILL_SECONDS-run.elapsed
    if(game.left<1e-8){
      game.left=0
      finish(game,p,'timeout')
      return
    }
    // A fixed lane and clock make a second weapon directly comparable.
    // The near runner starts moving only after the first actual shot.
    const runner=game.bots[0]
    if(!run.cover && runner.hp){
      const next=lanes[0].x+1.15*Math.sin(run.elapsed*1.3)
      runner.moving=Math.abs(next-runner.x)>dt*.08
      runner.heading=next<runner.x?-Math.PI/2:Math.PI/2
      runner.x=next
      runner.yaw=Math.atan2(p.x-next,runner.z-p.z)
    }
  }
  const {rounds,hits,kills}=p
  playerTick(game,p,input||{},dt)
  if(run.cover)rehearse(game,p,dt,visible,emit)
  if(p.rounds!==rounds){
    run.started??=game.time
    const stats=run.stats[p.weapon]
    stats.rounds+=p.rounds-rounds
    stats.hits+=p.hits-hits
    stats.kills+=p.kills-kills
  }
  if(p.kills===game.bots.length){
    run.cleared=game.time
    p.moving=p.sprint=false
  }
}
