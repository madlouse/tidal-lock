// Reproduce the three Mac mini control routes in #13 at 60 Hz, then
// compare two explicit alternatives. These are scripted runs, not player odds.
import { createGame,step,traceAim } from '../src/sim.js'
import { LEVELS } from '../src/challenge.js'
import { STANDARD_POST } from '../src/map.js'

// Use --patrol to compare moving contacts. Blind shots at the historic
// two posts aren't a valid patrol tactic, so only compare no-fire routes.
const patrol=process.argv.includes('--patrol')
function run(seed,difficulty,tactic){
  const g=createGame(1,seed,{difficulty,weapon:'ar',patrol}),[p]=g.players
  const play=(n,input={})=>{
    for(let i=0;i<n && p.status==='alive';i++)step(g,[input])
  }
  const counter=tactic==='counter',flank=tactic==='flank'||counter
  play(68,{search:true})
  if(tactic==='near'||tactic==='clear')play(9,{fire:true})
  if(tactic==='clear'){
    play(20,{yaw:-.04186,ads:true})
    play(9,{yaw:-.04186,ads:true,fire:true})
    play(4,{yaw:0})
  }
  // Check the four known long-lane angles, not the seed or hidden AI state.
  // Hold for the sight to settle and fire once if the post is actually visible.
  const engage=yaw=>{
    play(27,{yaw,ads:true})
    play(1,{yaw,fire:true,ads:true})
    play(25,{yaw:0,weapon:'ar'})
  }
  if(counter){
    play(25,{weapon:'sr'})
    const yaw=[38,44].flatMap(d=>[1,-1].map(s=>Math.atan2(s*2.65,d)))
      .find(y=>traceAim(g,p,y,0).target===6)
    if(yaw!=null){
      engage(yaw)
      play(9,{fire:true})
    }else{
      play(25,{weapon:'ar'})
      play(9,{fire:true})
      while(p.status==='alive'&&p.z>12&&g.time<8)play(1,{forward:1,sprint:true,yaw:0})
      const angle=Math.atan2(STANDARD_POST.x-p.x,p.z-STANDARD_POST.z)
      if(traceAim(g,p,angle,0).target===6){
        play(25,{weapon:'sr'})
        engage(angle)
      }
    }
  }
  while(p.status==='alive'&&p.z>-33.5&&g.time<16){
    const lane=p.z>24?0:p.z>-19?2.4:-1.4
    const right=flank&&Math.abs(p.x-lane)>.07?Math.sign(lane-p.x):0
    play(1,{yaw:0,right,forward:1,sprint:p.z>-22.5})
  }
  play(1,{heal:true})
  while(p.status==='alive'&&g.time<180)play(1)
  return [seed,difficulty,tactic,p.status,+g.time.toFixed(2),p.hp,p.kills,p.rounds,p.defeatedBy?.role||'']
}

console.log('seed,difficulty,tactic,status,time,hp,kills,rounds,source')
for(const difficulty of Object.keys(LEVELS)){
  for(const tactic of patrol?['rush','flank']:['rush','near','clear','flank','counter']){
    for(let i=1;i<=100;i++)console.log(run(23281*i,difficulty,tactic).join(','))
  }
}
