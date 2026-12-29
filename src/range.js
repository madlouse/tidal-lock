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
  game.bots=lanes.map(({id,x,z})=>{
    const actor=game.bots.find(b=>b.id===id)
    return Object.assign(actor,{x,z,yaw:Math.atan2(-x,z-p.z),looted:true})
  })
}

export function rangeTick(game,input,dt,playerTick,finish){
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
    if(runner.hp){
      const next=lanes[0].x+1.15*Math.sin(run.elapsed*1.3)
      runner.moving=Math.abs(next-runner.x)>dt*.08
      runner.heading=next<runner.x?-Math.PI/2:Math.PI/2
      runner.x=next
      runner.yaw=Math.atan2(p.x-next,runner.z-p.z)
    }
  }
  const {rounds,hits,kills}=p
  playerTick(game,p,input||{},dt)
  if(p.rounds!==rounds){
    run.started??=game.time
    const stats=run.stats[p.weapon]
    stats.rounds+=p.rounds-rounds
    stats.hits+=p.hits-hits
    stats.kills+=p.kills-kills
  }
  if(p.kills===lanes.length){
    run.cleared=game.time
    p.moving=p.sprint=false
  }
}
