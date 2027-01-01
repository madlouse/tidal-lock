// Both ships' charts are extracted like any other item. The client can
// choose a bearing, but only the room changes the shared case or cargo.
import { CACHES, EXITS } from './map.js'
import { patrolRoute,patrolDirect } from './routing.js'

export const SEALS = [
  {id:5,label:'东箱',cargo:'引航密钥'},
  {id:4,label:'西箱',cargo:'潮汐底图'}
]
export const SEAL_VALUE=6800
export const sealAt=id=>SEALS.find(s=>s.id===id)

export function nextBearing(playerId,current,opened){
  const order=playerId?[...SEALS].reverse():SEALS
  const index=order.findIndex(s=>s.id===current)
  return order.slice(index+1).find(s=>!opened.includes(s.id))?.id??null
}

// Use the same expanded walls and case footprints as actual movement.
// Stop the route at a reachable face. Draw the short final tether to
// the seal itself, never command a player to walk through the lid.
export function approach(player,id){
  const box=CACHES[id],sign=Math.sign(box.x)
  const d=Math.hypot(box.x-player.x,box.z-player.z)
  if(d<=2.5)return [box]
  const paths=[
    {x:box.x,z:box.z+sign*1.62},
    {x:box.x-sign*1.72,z:box.z},
    {x:box.x,z:box.z-sign*1.62},
    {x:box.x+sign*1.72,z:box.z}
  ]
  let best=Infinity,result
  for(const face of paths){
    const path=patrolRoute(player,face)
    if(!path.length)continue
    let from=player,len=0
    for(const to of path){
      len+=Math.hypot(to.x-from.x,to.z-from.z)
      from=to
    }
    if(len<best){best=len;result=path}
  }
  return [...(result||[]),box]
}

// Both solo runs approach the same northern exit. The two outer cases
// face opposite ways. Sight lines can change, but the route never reads AI.
// Aim just past each inside corner before pointing down a long straight.
// A distant bearing alone can round to "forward" on an eight-way keyboard
// while the player's shoulder still clips the stack or the end of a wall.
const shoreTurns={
  10:[-9.5,-11.5,-17.5,-35.5].map(z=>({x:37.5,z,via:'穿箱巷'})),
  11:[
    {x:-45.6,z:.9,via:'绕短墙'},{x:-45.6,z:-3.5,via:'绕短墙'},
    {x:-32,z:-12,via:'切内侧'},{x:-30,z:-28.5,via:'沿黄箱'},
    {x:-19,z:-32.5}
  ]
}
const distance=(p,q)=>Math.hypot(q.x-p.x,q.z-p.z)

// Leave the suggestion once the carrier takes another lane. Advance on
// crossing a turn as well as walking up to it, so a sprint needn't hit a pin.
function shoreLine(id,goal){
  let from=CACHES[id]
  const turns=shoreTurns[id].slice()
  return player=>{
    for(;;){
      const to=turns[0]??goal,dx=to.x-from.x,dz=to.z-from.z
      const along=((player.x-from.x)*dx+(player.z-from.z)*dz)/(dx*dx+dz*dz)
      const t=Math.max(0,Math.min(1,along))
      // Allow a full stride around the outer face before judging a turn.
      if(Math.hypot(player.x-from.x-t*dx,player.z-from.z-t*dz)>4)return null
      if(!turns.length || (along<1 && distance(player,to)>1))return turns
      from=turns.shift()
    }
  }
}

// Start once on opening, even if a full pack kept the more valuable cargo.
// Missing a loot sound or pausing at a corner cannot restart the line.
// A purple pin always takes precedence.
export function returnGuide(patrol=false){
  let route=[],next=-1,seen=0,line,leg
  return (game,p,active)=>{
    const goal=EXITS[p.id]
    if(patrol && game.players.length===1 && game.difficulty!=='scout' && seen!==game.opened.length){
      seen=game.opened.length
      const id=game.opened.at(-1)
      line=shoreTurns[id] && distance(p,CACHES[id])<3?shoreLine(id,goal):null
    }
    if(!active || !p.bag.length || p.inExit || game.range || !p.hp){next=-1;line=null;return null}
    const turns=line?.(p)
    if(!turns)line=null
    const aim=turns?.[0]??goal
    if(game.time>=next || aim!==leg || (line && route.length && !patrolDirect(p,route[0]))){
      leg=aim
      route=patrolRoute(p,aim)
      if(aim!==goal && route.length)route.push(...turns.slice(1),goal)
      next=game.time+.28
    }
    // At sprint speed, two steering samples can straddle a near waypoint.
    // Skip it only when the entire next segment is clear of solid cover.
    while(route.length>1 && distance(route[0],p)<(line?1:.46) && (!line || patrolDirect(p,route[1])))route.shift()
    // On a northbound leg a grid point can fall behind a shoulder caught
    // on a corner. Show the sidestep instead of sending the runner back.
    // Both the lateral step and the approach to the turn must be walkable.
    if(turns?.length && aim.z<p.z && Math.abs(aim.x-p.x)<1 &&
        (route[0]?.z>p.z || (p.sprint && !p.moving)) &&
        !patrolDirect(p,{x:p.x,z:Math.max(p.z-.45,aim.z)})){
      const side={x:aim.x,z:p.z}
      if(patrolDirect(p,side) && patrolDirect(side,aim))
        return {route:[side,...turns,goal],point:side,shore:true,via:aim.via}
    }
    if(line && route.length)return {route,point:route[0],shore:true,via:aim.via}
    return route.length>1?{route,point:route[0]}:null
  }
}

export function routeGuide(){
  let target=null,route=[],next=-1
  return (game,player,requested)=>{
    const valid=sealAt(requested) && !game.opened.includes(requested) && !game.range
    if(!valid){target=null;route=[];return null}
    if(requested!==target || game.time>=next){
      route=approach(player,requested)
      target=requested
      next=game.time+.28
    }
    while(route.length>1 && Math.hypot(route[0].x-player.x,route[0].z-player.z)<.46)route.shift()
    const box=CACHES[requested]
    return {id:target,route,point:route[0],distance:Math.round(Math.hypot(player.x-box.x,player.z-box.z))}
  }
}
