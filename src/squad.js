// A guard knows what it can see plus the latest radio report. Assignment
// and travel use snapshots, never a hidden player's live transform.
import { patrolClear, patrolRoute } from './routing.js'

const distance=(a,b)=>Math.hypot(a.x-b.x,a.z-b.z)
const VISION=29, RADIO=39, EARSHOT=23

function observe(game, guard, visible) {
  let target=null, limit=VISION
  for (const p of game.players) {
    if (p.status!=='alive') continue
    const loud=game.time-p._lastShot<.7
    // Firing gives up the quiet start. Reinforcements that arrive after
    // the sound has faded must still be able to see a stationary shooter.
    if (!p._advanced && p._lastShot<0 && game.time<10 && guard.target!==p.id) continue
    const d=distance(guard,p)
    if (d>limit) continue
    const facing=(p.x-guard.x)*Math.sin(guard.yaw)-(p.z-guard.z)*Math.cos(guard.yaw)
    if (d>12 && facing<.32*d && !loud && guard.target!==p.id) continue
    if (!visible(guard,p,d)) continue
    target=p
    limit=d
  }
  return target
}

function assign(team, report) {
  const {id,x,z,axis} = report
  const candidates=team.filter(b=>
    (b.target===id || b.target==null) && distance(b,report)<=RADIO &&
    (b._assignment==null || b._assignment===id || b.target===id)
  )
  const cost=b=>distance(b,report)-(b.target===id?9:0)-(b._assignment===id?(b._side?3:8):0)
  candidates.sort((a,b)=>cost(a)-cost(b) || a.id-b.id)
  for (const b of team) if (b._assignment===id) b._assignment=null
  const lead=candidates.shift()
  if (!lead) return
  lead._assignment=id
  lead._side=0
  // Take the nearer wing first. Avoid swapping sides whenever a player turns.
  const lateral=b=>(b.x-x)*axis.z-(b.z-z)*axis.x
  if (candidates.length) {
    const near=candidates.shift()
    near._assignment=id
    near._side=lateral(near)<0?-1:1
    if (candidates.length && report.visual) {
      const far=candidates.sort((a,b)=>near._side*(lateral(a)-lateral(b)))[0]
      far._assignment=id
      far._side=-near._side
    }
  }
  // Additional observers hold their own firing line instead of all running
  // to the same station. Never make a fourth responder omniscient.
  for (const b of candidates) {
    if (b.target!==id || b._assignment!=null) continue
    b._assignment=id
    b._side=null
  }
}

// Each observer must reacquire sight before firing. Hearing only starts a
// search, and the short-lived contact disappears even if the target stays alive.
export function coordinate(game,visible,emit) {
  const now=game.time, team=game.bots.filter(b=>b.hp)
  const reports=game._reports
  let dirty=false
  for (const b of team) {
    const seen=observe(game,b,visible)
    if (b.target!==(seen?.id ?? null)) {
      b.target=seen?.id ?? null
      if (seen) {
        b._spotted=now
        if (b._assignment!==seen.id) b._side=0
        b._assignment=seen.id
        b._announce=true
      }
      dirty=true
    }
  }
  for (const p of game.players) {
    let r=reports[p.id]
    if (r && (p.status!=='alive' || r.until<=now)) {
      reports[p.id]=r=null
      dirty=true
    }
    if (p.status!=='alive') continue
    const witness=team.find(b=>b.target===p.id)
    const listener=p._shotPending && team.find(b=>distance(b,p)<=EARSHOT)
    p._shotPending=false
    if (!witness && !listener) continue
    const source=witness||listener
    if (!r) {
      const d=distance(source,p)||1
      r=reports[p.id]={id:p.id,axis:{x:(source.x-p.x)/d,z:(source.z-p.z)/d},visual:false}
      dirty=true
    }
    if (witness && !r.visual) dirty=true
    r.visual=!!witness
    r.x=p.x
    r.z=p.z
    r.at=now
    r.until=now+(witness?8:5)
  }
  for (const b of team) {
    if (!reports[b._assignment]) b._assignment=null
  }
  if (dirty || game._planAt<=now) {
    game._planAt=now+.8
    for (const r of reports) {
      if (!r) continue
      assign(team,r)
      if (!r.sent && r.visual && team.filter(b=>b._assignment===r.id).length>=2) {
        emit(game,-1,'radio',{target:r.id})
        r.sent=true
      }
    }
  }
  for (const b of team) {
    if (b._announce) {
      emit(game,b.id,'alert',{target:b.target})
      b._announce=false
    }
  }
}

function station(b, r, search, visible) {
  const f=r.axis, s=b._side
  const reach=search?1.6:s?7.4:6.8
  let best=r, cost=Infinity
  for (const arc of [0,.48,-.48,.95,-.95]) {
    const angle=(s?s*1.32:0)+arc+(search?0:b._offset||0)
    const dx=f.x*Math.cos(angle)+f.z*Math.sin(angle)
    const dz=f.z*Math.cos(angle)-f.x*Math.sin(angle)
    for (const range of [reach,reach*.72,reach*1.25]) {
      const point={x:r.x+dx*range,z:r.z+dz*range}
      if (!patrolClear(point.x,point.z)) continue
      const score=6*Math.abs(arc)+Math.abs(range-reach)+.17*distance(b,point)
        +(visible(point,r,range)?0:12)
      if (score<cost) {cost=score;best=point}
    }
  }
  return best
}

// At the end of a pair an arrived guard can change the angle of its own
// station. The squad's axis and assignments stay fixed.
export function regroup(b) {
  if (b.intent!=='hold' || b._side==null) return
  const side=b._offset ? -Math.sign(b._offset) : (b.id%2 ? 1 : -1)
  // Reuse the already seeded pause, without changing the damage RNG.
  b._offset=side*(.14+.081*(b._fireAt%1))
  b._pathUntil=0
}

// Look only a few steps away, and only relative to a received report. Reject
// points requiring a detour longer than the reload itself. If no cover exists
// the active order remains in force, including any change of firing angle.
function nearbyShelter(b,r,visible) {
  const timeLeft=b.reload*2.65
  for (const radius of [1.1,2.1,3.25]) {
    if(radius>timeLeft)break
    for(let i=0;i<16;i++) {
      const angle=(i+b.id)*Math.PI/8
      const point={x:b.x+radius*Math.cos(angle),z:b.z+radius*Math.sin(angle)}
      if(!patrolClear(point.x,point.z) || visible(point,r,distance(point,r)))continue
      const path=patrolRoute(b,point)
      if(!path.length)continue
      let length=0,prev=b
      for(const p of path) {
        length+=distance(prev,p)
        prev=p
      }
      if(length<=timeLeft)return point
    }
  }
  return null
}

export function turn(b,yaw,dt) {
  const angle=Math.atan2(Math.sin(yaw-b.yaw),Math.cos(yaw-b.yaw))
  b.yaw+=Math.max(-dt*5.8,Math.min(dt*5.8,angle))
}

export function advance(game,b,dt,visible,move) {
  const r=game._reports[b._assignment]
  if(!r || !b.reload || b._shelter?.id!==r.id)b._shelter=null
  if (!r) {
    b._offset=0
    return false
  }
  if(b.reload && !b._shelter && b.target===r.id)
    b._shelter={id:r.id,point:nearbyShelter(b,r,visible)}
  const shelter=b._shelter?.point
  const age=game.time-r.at
  const search=age>.65 || !r.visual
  if(search || b._order!==r.id)b._offset=0
  const plan=shelter?'cover':b._side==null?'hold':search?'search':b._side<0?'left':b._side>0?'right':'push'
  if (!b._path || plan!==b._plan || b._order!==r.id || game.time>=b._pathUntil) {
    b._path=plan==='hold'?[]:patrolRoute(b,shelter||station(b,r,search,visible))
    b._order=r.id
    b._plan=plan
    b._pathUntil=game.time+.72+b.id*.035
  }
  const path=b._path
  while (path.length && distance(b,path[0])<.11) path.shift()
  const next=path[0]
  const d=distance(b,r)
  b.moving=false
  b.intent=plan
  if (next && !(b.target!=null && game.time-b._spotted<.26)) {
    const len=distance(b,next)
    const speed=shelter || search?2.65:b.target!=null?3.1:4.5
    let vx=(next.x-b.x)/len, vz=(next.z-b.z)/len
    for (const other of game.bots) {
      if (other===b || !other.hp) continue
      const gap=distance(b,other)
      if (gap<1.25 && gap>.001) {
        vx+=(b.x-other.x)*(1.25-gap)/gap
        vz+=(b.z-other.z)*(1.25-gap)/gap
      }
    }
    const scale=Math.min(len,dt*speed)/Math.max(1,Math.hypot(vx,vz))
    move(game,b,vx*scale,vz*scale)
    if (!b.moving) b._pathUntil=0
  }
  if (shelter || b.target!=null || !next) {
    if (!shelter && !next && !search) b.intent='hold'
    const sweep=search && !next ? .85*Math.sin(game.time*2+b.id) : 0
    turn(b,Math.atan2(r.x-b.x,b.z-r.z)+sweep,dt)
  } else turn(b,Math.atan2(next.x-b.x,b.z-next.z),dt)
  b.pitch=b.target!=null ? Math.atan2(-.38,Math.max(1,d)) : 0
  return true
}
