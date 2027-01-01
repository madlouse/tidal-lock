// Navigation and the simulation share one footprint. A route only contains
// walkable points. It never grants sight or permission to fire.
import { BLOCKS, BOUNDS, CACHES } from './map.js'

export const radius = .36

// Keep the muzzle and support arm clear as two living bodies cross paths.
// Use the same continuous weight for the rig and the guard's trigger gate.
// Include the rear hemisphere at arm's length so a fast turn cannot swing
// the gun back through someone's pack.
export function tuck(actor,game) {
  if(actor.hp<=0)return 0
  let room=Infinity
  for(const team of [game.players,game.bots])for(const other of team) {
    if(actor===other || other.hp<=0 || (other.status && other.status!=='alive'))continue
    const dx=other.x-actor.x, dz=other.z-actor.z
    const d=Math.hypot(dx,dz)
    if(d>2.69)continue
    const rear=Math.max(0,dz*Math.cos(actor.yaw)-dx*Math.sin(actor.yaw))
    room=Math.min(room,d+Math.min(rear,Math.max(0,d-1.3))*.8)
  }
  const t=Math.max(0,Math.min(1,(2.69-room)/1.4))
  return t*t*(3-2*t)
}

export const COVER = BLOCKS.map(({x, z, w, d, h, type}) => ({
  x0:x-w/2, x1:x+w/2, z0:z-d/2, z1:z+d/2, h, type,
}))

// The closed case and its open lid need foot clearance during a stride.
// Both teams use this walking footprint. Shots and visibility use the
// physical height, so standing behind a low case leaves the head exposed.
const cases=CACHES.map(({x,z})=>({x,z,x0:x-.85,x1:x+.85,z0:z-.66,z1:z+.66}))
const PATROL=[...COVER,...cases]
const inside=(b,x,z)=>x>b.x0-radius && x<b.x1+radius && z>b.z0-radius && z<b.z1+radius
export function caseAt(x,z){return cases.find(b=>inside(b,x,z))}
export function patrolClear(x,z){return clear(x,z,PATROL)}
export function patrolDirect(from,to){return direct(from,to,PATROL)}
export function patrolRoute(from,to){return route(from,to,PATROL)}

export function clear(x, z, obstacles=COVER) {
  return Math.max(Math.abs(x),Math.abs(z))+radius <= BOUNDS &&
    !obstacles.some(b=>inside(b,x,z))
}

// Intersect a walking segment with the obstacle expanded by the actor radius.
// This also prevents cutting a corner when replacing a stair-step path.
function direct(a, b, obstacles) {
  const dx=b.x-a.x, dz=b.z-a.z
  for (const wall of obstacles) {
    let lo=0, hi=1
    if (Math.abs(dx)<1e-8) {
      if (a.x<=wall.x0-radius || a.x>=wall.x1+radius) continue
    } else {
      const p=(wall.x0-radius-a.x)/dx, q=(wall.x1+radius-a.x)/dx
      lo=Math.max(lo,Math.min(p,q))
      hi=Math.min(hi,Math.max(p,q))
      if (lo>=hi) continue
    }
    if (Math.abs(dz)<1e-8) {
      if (a.z<=wall.z0-radius || a.z>=wall.z1+radius) continue
    } else {
      const p=(wall.z0-radius-a.z)/dz, q=(wall.z1+radius-a.z)/dz
      lo=Math.max(lo,Math.min(p,q))
      hi=Math.min(hi,Math.max(p,q))
    }
    if (lo<hi) return false
  }
  return true
}

const side=2*BOUNDS+1, count=side*side
const cell=(x,z)=>(z+BOUNDS)*side+x+BOUNDS
const points=Array.from({length:count},(_,i)=>({
  x:i%side-BOUNDS, z:Math.floor(i/side)-BOUNDS
}))
const open=points.map(p=>patrolClear(p.x,p.z))
const edges=points.map((p,i)=>open[i] ?
  [i-1,i+1,i-side,i+side].filter(j=>open[j] && direct(p,points[j],PATROL)) : [])

function nearest(p,obstacles) {
  let best=-1, distance=Infinity
  for (let z=Math.round(p.z)-2; z<=Math.round(p.z)+2; z++) {
    for (let x=Math.round(p.x)-2; x<=Math.round(p.x)+2; x++) {
      if (Math.abs(x)>=BOUNDS || Math.abs(z)>=BOUNDS) continue
      const id=cell(x,z), d=(x-p.x)**2+(z-p.z)**2
      if (open[id] && d<distance && direct(p,points[id],obstacles)) {
        best=id
        distance=d
      }
    }
  }
  return best
}

// The grid is fixed and the simulation is synchronous. Reuse the work arrays
// across squads, without retaining any particular player's position.
const queue=new Int16Array(count), previous=new Int16Array(count)
export function route(from, to, obstacles=COVER) {
  if (!clear(to.x,to.z,obstacles) || !clear(from.x,from.z,obstacles)) return []
  const goal={x:to.x,z:to.z}
  if (direct(from,goal,obstacles)) return [goal]
  const start=nearest(from,obstacles), end=nearest(goal,obstacles)
  if (start<0 || end<0) return []
  previous.fill(-1)
  previous[start]=start
  queue[0]=start
  let tail=1
  for (let i=0; i<tail && previous[end]<0; i++) {
    for (const j of edges[queue[i]]) {
      if (previous[j]!==-1) continue
      previous[j]=queue[i]
      queue[tail++]=j
    }
  }
  if (previous[end]<0) return []
  const walk=[goal]
  for (let j=end; ; j=previous[j]) {
    walk.push(points[j])
    if (j===start) break
  }
  const result=[]
  let a=from
  for (let k=walk.length-1; k>=0;) {
    let j=k
    while (j>0 && direct(a,walk[j-1],obstacles)) j--
    a=walk[j]
    result.push(a)
    k=j-1
  }
  return result
}
