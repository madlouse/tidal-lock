// Both ships' charts are extracted like any other item. The client can
// choose a bearing, but only the room changes the shared case or cargo.
import { CACHES, EXITS } from './map.js'
import { patrolRoute } from './routing.js'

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

// Bearings are personal. Use the authoritative open list even after
// missing a pickup event or reconnecting to a later snapshot.
// A loaded carrier who leaves a flank needs the same corner guidance
// on the way out. Keep the green distance tied to the actual exit ring.
export function returnGuide(){
  let route=[],next=-1
  return (game,p,active)=>{
    if(!active || !p.bag.length || p.inExit || game.range){next=-1;return null}
    const goal=EXITS[p.id]
    if(game.time>=next){
      route=patrolRoute(p,goal)
      next=game.time+.28
    }
    while(route.length>1 && Math.hypot(route[0].x-p.x,route[0].z-p.z)<.46)route.shift()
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
