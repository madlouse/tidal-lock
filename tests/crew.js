import { MathUtils } from 'three'
import { createGame } from '../src/sim.js'
import { weapon } from '../src/weapons.js'
const smooth=MathUtils.smoothstep

// Drive the real operators and the numerical pose test from one rehearsal.
export function rehearsal(fps,signal=false) {
  const game=createGame(1,23281)
  const p=game.players[0]
  // Leave the aim marker just behind the fixed camera. The observer is
  // farther back so even the fully raised barrel stays out of frame.
  const marker={x:0,z:24.85}
  Object.assign(p,{x:0,z:27})
  game.bots=[4,signal?3:2,6].map(id=>game.bots.find(b=>b.id===id))
  const sets=[[2.07,2.17,2.27],[2.51,2.67],[3.18]]
  const starts=[2.65,3.03,4.36],strikes=[6.46,6.93,7.54]
  const track=[]
  let id=0
  function frame(n){
    const shots=[],dt=n?1/fps:0,t=n/fps,clock=t+1
    game.time=clock
    for(const [i,b] of game.bots.entries()){
      const due=s=>n===Math.round(s*fps)
      const fallen=t>=strikes[i]
      const reach=smooth(t,.35+i*.09,1.63+i*.09)
      const travel=smooth(t,1.25,1.94)-smooth(t,5.14,5.85)
      b.x=(i-1)*2.76+travel*.85-.425
      b.z=19+smooth(t,1.26,1.93)*.44
      b.moving=t>1.25 && t<1.94 || t>5.14 && t<5.85
      b.heading=t<5?2.04:-Math.PI*.5
      const clear=smooth(t,starts[i]-.05,starts[i]+.45)-
        smooth(t,starts[i]+.83,starts[i]+1.41)
      // Stagger the changes and open out towards the edges of the shot.
      // Keep the muzzles in frame without sweeping across another guard.
      b.yaw=((i===2?-1:1)*Math.PI+Math.atan2(b.x,marker.z-b.z))*reach+
        [1.36,.235,-.055][i]*clear
      b.pitch=-.056
      b.target=reach>.81 && !fallen?0:null
      b.intent=reach<.81?'patrol':b.moving?'left':'hold'
      b.lock=i===2 && n<Math.round(sets[i][0]*fps)?smooth(t,1.91,sets[i][0]):0
      const w=weapon(b.weapon)
      const previous=sets[i].findLast(s=>Math.round(s*fps)<=n)
      b.cycle=previous?Math.max(0,previous+w.interval-t):0
      b.reload=t>=starts[i]?Math.max(0,w.reload+starts[i]-t):0
      if(sets[i].some(due)){
        shots.push({type:'shot',id:++id,t:clock,who:b.id,weapon:b.weapon,hit:'air',
          x:0,y:1.2,z:marker.z,target:null,fromX:b.x,fromY:1.55,fromZ:b.z})
        track.push([t,'distant',b.weapon,.74*(i-1),.85])
      }
      if(fallen && b.hp){
        b.hp=0
        b.fellAt=clock
        b.looted=true
      }
    }
    return {dt,clock,shots}
  }
  return {game,marker,track,frame}
}
