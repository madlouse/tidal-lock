// Fixed public inputs only. Comparing routes does not estimate human win rate.
import { createGame,step,traceAim } from '../src/sim.js'
import { LEVELS } from '../src/challenge.js'
import { pathToFileURL } from 'node:url'

export function attempt(seed,difficulty,method) {
  const snipe=method==='watch',counter=method==='counter',weave=method==='weave'||counter
  const g=createGame(1,seed,{difficulty,weapon:snipe||counter?'sr':'ar'})
  const [p]=g.players
  const play=(seconds,input={})=>step(g,[input],seconds)
  play(1.07,{search:true})
  if(snipe){
    // Stop to check both ends of the central alley. No aim correction or
    // knowledge of the server's random seed, targets or hit results.
    play(.43,{ads:true})
    play(.11,{ads:true,fire:true})
    const yaw=Math.atan2(-1.95,47)
    play(1.25,{ads:true,yaw})
    play(.11,{ads:true,fire:true,yaw})
    play(.5,{weapon:'ar',forward:1,sprint:true,yaw:0})
    play(6.43,{forward:1,sprint:true})
  }else{
    if(counter){
      // Only use a post if it has an unobstructed head-height line of
      // sight from the spawn. Two fixed bearings on each side of the lane.
      const bearing=[38,44].flatMap(d=>[1,-1].map(s=>Math.atan2(s*2.65,d)))
        .find(yaw=>traceAim(g,p,yaw,0).target===6)
      if(bearing!=null){
        play(.44,{ads:true,yaw:bearing})
        play(.1,{fire:true,ads:true,yaw:bearing})
      }
      play(.45,{weapon:'ar',yaw:0})
    }
    play(weave?.45:.28,{fire:true})
    if(weave){
      play(6.27,{forward:1,sprint:true})
      play(.44,{forward:1,right:1,sprint:true})
      play(.5,{forward:1,right:-1,sprint:true})
    }else play(6.83,{forward:1,sprint:true})
  }
  play(2.69,{forward:1})
  if(weave){
    // The walking pace changes during treatment. Turn at fixed marks inside
    // the circle rather than running out through the opposite edge.
    let right=1
    for(let i=0;i<40;i++){
      if(p.x*right>1.35)right*=-1
      play(.1,{right,heal:p.hp<80,forward:Math.max(-1,Math.min(1,p.z+36))})
    }
  }else play(3.18,{heal:method!=='rush'})
  return {escaped:p.status==='escaped',hp:p.hp,kills:p.kills,time:g.time,meds:p.meds}
}

export function sample(n=100){
  const records=[]
  for(const difficulty of Object.keys(LEVELS)){
    for(const path of ['rush','medic','watch','weave','counter']){
      if(difficulty!=='lockdown' && path==='counter')continue
      const runs=Array.from({length:n},(_,i)=>attempt((i+1)*23281,difficulty,path))
      const hp=runs.map(p=>p.hp).sort((a,b)=>a-b)
      const kills=runs.reduce((a,p)=>a+p.kills,0)/n
      const escaped=runs.filter(p=>p.escaped).length
      const median=(hp[Math.floor(n/2)]+hp[Math.floor((n-1)/2)])/2
      const row={difficulty,path,n,escaped,median,kills}
      console.log(JSON.stringify(row))
      records.push(row)
    }
  }
  return records
}

if(process.argv[1] && import.meta.url===pathToFileURL(process.argv[1]).href)sample(Number(process.argv[2]||100))
