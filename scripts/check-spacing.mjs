// Move one or both players through four real routes, mirror the route for B.
// Check every fixed step, including the transition back to ordinary patrol.
import assert from 'node:assert/strict'
import { createGame,step } from '../src/sim.js'
import { patrolClear,patrolRoute,radius } from '../src/routing.js'

const paths=[
  [[0,27],[12,26],[12,13],[0,11],[0,-6],[-16,-12],[-17,-26]],
  [[0,29],[-12,28],[-12,15.5],[-18,11],[-18,24],[-31,27],[-31,-12]],
  [[0,14],[0,6],[-14,7],[0,5],[0,-12],[-16,-11],[-18,-36]],
  [[-15,32],[-38,32],[-38,8],[-30,0],[-30,-13],[-39,-30]]
]
function plan(player,points) {
  let start=player
  return points.flatMap(([x,z])=>{
    const path=patrolRoute(start,player.id?{x:-x,z:-z}:{x,z})
    assert.ok(path.length,`checkpoint unreachable ${x},${z}`)
    start=path.at(-1)
    return path
  })
}
function travel(player,path) {
  const distance=()=>Math.hypot(path[0].x-player.x,path[0].z-player.z)
  if(path.length && distance()<.13)path.shift()
  if(!path.length)return {}
  const yaw=Math.atan2(path[0].x-player.x,player.z-path[0].z)
  return {sprint:true,forward:Math.min(1,distance()*30/8),yaw}
}
let closest=Infinity,steps=0,runs=0
for(let i=1;i<=10;i++)for(const count of [1,2])for(const points of paths){
  const game=createGame(count,i*23281)
  const routes=game.players.map(p=>plan(p,points))
  for(let n=0;n<840 && game.players.some(p=>p.status==='alive');n++){
    step(game,game.players.map(p=>travel(p,routes[p.id])),1/30)
    steps++
    const people=[...game.bots,...game.players].filter(a=>a.hp)
    for(const a of people){
      assert.ok(patrolClear(a.x,a.z),'actor entered cover or case')
      for(const b of people){
        if(a.id<=b.id)continue
        const d=(a.x-b.x)**2+(a.z-b.z)**2
        if(d<closest) {
          closest=d
          assert.ok(d>=(2*radius)**2-1e-8,
            'overlap in run '+runs+' at '+game.time+' for '+a.id+' and '+b.id)
        }
      }
    }
  }
  runs++
}
console.log(runs,'runs /',steps,'fixed steps. Minimum center distance',Math.sqrt(closest),'m.')
