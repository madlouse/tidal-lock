// Navigation and the simulation share one footprint. A route only contains
// walkable points. It never grants sight or permission to fire.
import { BLOCKS, BOUNDS } from './map.js'

export const radius = .36
export const COVER = BLOCKS.map(({x, z, w, d, h}) => ({
  x0:x-w/2, x1:x+w/2, z0:z-d/2, z1:z+d/2, h,
}))

export function clear(x, z) {
  return Math.max(Math.abs(x),Math.abs(z))+radius <= BOUNDS &&
    !COVER.some(b => x>b.x0-radius && x<b.x1+radius && z>b.z0-radius && z<b.z1+radius)
}

// Intersect a walking segment with the obstacle expanded by the actor radius.
// This also prevents cutting a corner when replacing a stair-step path.
function direct(a, b) {
  const dx=b.x-a.x, dz=b.z-a.z
  for (const wall of COVER) {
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
const open=points.map(p=>clear(p.x,p.z))
const edges=points.map((p,i)=>open[i] ?
  [i-1,i+1,i-side,i+side].filter(j=>open[j] && direct(p,points[j])) : [])

function nearest(p) {
  let best=-1, distance=Infinity
  for (let z=Math.round(p.z)-2; z<=Math.round(p.z)+2; z++) {
    for (let x=Math.round(p.x)-2; x<=Math.round(p.x)+2; x++) {
      if (Math.abs(x)>=BOUNDS || Math.abs(z)>=BOUNDS) continue
      const id=cell(x,z), d=(x-p.x)**2+(z-p.z)**2
      if (open[id] && d<distance && direct(p,points[id])) {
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
export function route(from, to) {
  if (!clear(to.x,to.z) || !clear(from.x,from.z)) return []
  const goal={x:to.x,z:to.z}
  if (direct(from,goal)) return [goal]
  const start=nearest(from), end=nearest(goal)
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
    while (j>0 && direct(a,walk[j-1])) j--
    a=walk[j]
    result.push(a)
    k=j-1
  }
  return result
}
