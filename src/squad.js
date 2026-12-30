// A guard knows what it can see plus the latest radio report. Assignment
// and travel use snapshots, never a hidden player's live transform.
import { CACHES, BOUNDS } from './map.js'
import { riseAt } from './footing.js'
import { missedBy } from './trajectory.js'
import { patrolClear, patrolRoute, radius as bodyRadius } from './routing.js'

const distance=(a,b)=>Math.hypot(a.x-b.x,a.z-b.z)
import { LEVELS } from './challenge.js'

const EARSHOT=23
// Acknowledgements have a brief, distinct turn after each report.
// The answering voice must still have a live, assigned guard to speak for.
const RESPONSE=[1.12,1.28,1.39,1.64]
export const RELAY_TIME=1.6

function observe(game, guard, visible) {
  let target=null, limit=guard.role==='marksman'?46:29
  for (const p of game.players) {
    if (p.status!=='alive') continue
    // Firing gives up the quiet start. Reinforcements that arrive after
    // the sound has faded must still be able to see a stationary shooter.
    if (!p._advanced && p._lastShot<0 && game.time<10 && guard.target!==p.id) continue
    const d=distance(guard,p)
    if (d>limit) continue
    const facing=(p.x-guard.x)*Math.sin(guard.yaw)-(p.z-guard.z)*Math.cos(guard.yaw)
    // A noise behind a guard can start a search below. It cannot put a
    // distant shooter in a guard's field of view, even down an empty lane.
    if (d>12 && facing<.32*d && guard.target!==p.id) continue
    if (!visible(guard,p,d)) continue
    target=p
    limit=d
  }
  return target
}

// Beyond audible muzzle range a real strike or a close pass still
// gives the guard a bearing. Investigate a few metres of that bearing,
// without giving out an unseen operator's position or sharing a lock.
export function noticeRound(game,p,round) {
  const dx=round.fromX-round.x,dz=round.fromZ-round.z
  const length=Math.hypot(dx,dz)
  if(length<1)return
  const yaw=Math.atan2(dx,-dz)
  for(const b of game.bots){
    if(!b.hp || b.target!=null || b._assignment!=null || b._watch || b._sound || distance(b,p)<=EARSHOT)continue
    if(round.target!==b.id && missedBy(round,b,riseAt(b,game))>1.15)continue
    let point={x:b.x,z:b.z}
    if(!b._post)for(const travel of [5,2.4]){
      const candidate={x:b.x+dx*travel/length,z:b.z+dz*travel/length}
      if(patrolRoute(b,candidate).length===1){
        point=candidate
        break
      }
    }
    b._sound={point,yaw,until:game.time+3.4}
    b._path=null
  }
}

// Opening a fallen guard's radio seal alerts each bank, without reporting
// who opened it or where. Only idle guards can leave their patrol. Keep the
// approach beside each starter case, clear of the extraction ring and lane.
const approaches=CACHES.slice(0,2).map(c=>({x:c.x+Math.sign(c.x)*1.4,z:c.z}))
export function alertBanks(game) {
  for(const post of approaches){
    let guard
    for(const b of game.bots){
      if(!b.hp || b._post || b.target!=null || b._assignment!=null || b.z*post.z<=0)continue
      if(b._watch?.seal!=null)continue
      if(b._watch){guard=b;break}
      if(!guard || distance(b,post)<distance(guard,post))guard=b
    }
    if(!guard)continue
    if(!guard._watch || guard._watch.relay!=null)guard._path=null
    guard._watch={...post,until:game.time+12}
  }
}

// The opened lock supplies a position, never the carrier's identity.
// Two available patrols inspect opposite sides. Leave active pursuits,
// sentries already covering an alarm and the fixed sniper alone.
export function inspectSeal(game,id) {
  const box=CACHES[id]
  const sign=Math.sign(box.x)
  // A fresh seal alarm takes priority over an unconfirmed radio lead.
  const available=game.bots.filter(b=>b.hp && (!b._watch || b._watch.relay!=null) &&
    !b._post && b.target==null && b._assignment==null)
  for(const side of [-1,1]){
    if(!available.length)break
    const post={x:box.x+side*sign*1.98,z:box.z}
    available.sort((a,b)=>distance(a,post)-distance(b,post))
    const guard=available.shift()
    guard._path=null
    guard._watch={...post,seal:id,until:game.time+12}
  }
}

function assign(team, report,radio) {
  const {id,x,z,axis} = report
  const candidates=team.filter(b=>
    !b._watch && (b.target===id || b.target==null) && (distance(b,report)<=radio || b.target===id) &&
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

// The radio operator can send one idle patrol to a fixed last sighting.
// Keep this separate from live wing orders. Neither a teammate's sight
// nor a muzzle report can complete the operator's interrupted call.
function relay(game,team,r,range,emit) {
  if(r.relayed)return
  const caller=team.find(b=>b.id===r.link?.caller && b.target===r.id) ||
    team.find(b=>b.role==='signal' && b.target===r.id)
  let reserve
  if(caller && patrolClear(r.x,r.z)){
    let nearest=range
    for(const b of team){
      if(b._post || b._watch || b._sound || b.target!=null || b._assignment!=null)continue
      const d=distance(b,caller)
      if(d>nearest)continue
      nearest=d
      reserve=b
    }
  }
  if(!reserve){
    r.link=null
    return
  }
  if(r.link?.caller!==caller.id)r.link={caller:caller.id,ready:game.time+RELAY_TIME}
  const remaining=r.link.ready-game.time
  if(remaining>1e-8){
    caller.callProgress=Math.max(0,1-remaining/RELAY_TIME)
    return
  }
  if(!patrolRoute(reserve,r).length){
    r.link=null
    return
  }
  reserve._watch={x:r.x,z:r.z,relay:r.id,until:game.time+10}
  reserve._path=null
  r.relayed=true
  emit(game,-1,'relay',{target:r.id})
}

// Each observer must reacquire sight before firing. Hearing only starts a
// search, and the short-lived contact disappears even if the target stays alive.
export function coordinate(game,visible,emit) {
  const now=game.time, team=game.bots.filter(b=>b.hp)
  const reports=game._reports
  const paired=game.players.length===2
  const range=LEVELS[game.difficulty].radio+(paired?4:0)
  let dirty=false
  for (const b of team) {
    if(b.callProgress!=null)b.callProgress=null
    const seen=observe(game,b,visible)
    // A confirmed sighting on either player supersedes the fixed post.
    const reportFor=b._watch?.relay
    if(b._watch && (seen || now>=b._watch.until ||
        (reportFor!=null && game.players[reportFor].status!=='alive'))){
      b._watch=null
      b._path=null
      dirty=true
    }
    if (b.target!==(seen?.id ?? null)) {
      b.target=seen?.id ?? null
      b.lock=0
      b._burst=0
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
    // Two banks can radio in simultaneously. Keep the same limit on
    // responders per sighting; expand coordination, not weapon damage.
    game._planAt=now+(paired ? .65 : .8)
    for (const r of reports) {
      if (!r) continue
      assign(team,r,range)
      if (r.sent || !r.visual) continue
      const witness=team.find(b=>b.target===r.id)
      if (!witness || !team.some(b=>b!==witness && b._assignment===r.id)) continue
      const p=game.players[r.id]
      // Alternate initial reports without advancing the simulation RNG.
      const close=distance(witness,r)<10
      r.call=p._called?3:close?2:((game._seed>>>7)^r.id)&1
      r.sender=witness.id
      r.answerAt=now+RESPONSE[r.call]
      r.sent=p._called=true
      emit(game,-1,'radio',{target:r.id,call:r.call})
    }
  }
  for (const r of reports) {
    if (!r) continue
    relay(game,team,r,range,emit)
    if (r.answerAt==null || now<r.answerAt) continue
    r.answerAt=null
    if (team.some(b=>b.id!==r.sender && b._assignment===r.id))
      emit(game,-1,'reply',{target:r.id,call:r.call})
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
  const overwatch=b.role==='marksman' && !search
  const close=b.role==='raider'
  const reach=search?1.6:overwatch?19:close?5.85:s?7.4:6.8
  // A short weapon takes a shallow diagonal even in the lead. Leave the
  // central lane to the supporting rifles and keep a side-step available.
  const bias=!search && !s && close ? (b.id%2?-.26:.26) : 0
  // Cover the inner dock from its own perimeter. The new outer lane
  // must not become a firing position behind a central extraction ring.
  // Pursuits that shift out onto the apron can use its full width.
  const perimeter=Math.max(BOUNDS-6,Math.abs(r.x)+bodyRadius,Math.abs(r.z)+bodyRadius)
  let best=r, cost=Infinity
  for (const arc of [0,.48,-.48,.95,-.95]) {
    const angle=(s?s*1.32:bias)+arc+(search?0:b._offset||0)
    const dx=f.x*Math.cos(angle)+f.z*Math.sin(angle)
    const dz=f.z*Math.cos(angle)-f.x*Math.sin(angle)
    for (const range of [reach,reach*.72,reach*1.25]) {
      const point={x:r.x+dx*range,z:r.z+dz*range}
      if (Math.max(Math.abs(point.x),Math.abs(point.z))+bodyRadius>perimeter || !patrolClear(point.x,point.z)) continue
      const score=6*Math.abs(arc)+Math.abs(range-reach)+(overwatch?.45:.17)*distance(b,point)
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

// The nearest guard keeps the lane. A blocked shooter sidesteps only to
// reachable ground with a sight line and enough space for another body.
// This order expires immediately if visual contact or assignment changes.
export function clearLane(game,b,enemy,blocker,visible) {
  const d=distance(b,enemy)||1
  const rightX=(b.z-enemy.z)/d,rightZ=(enemy.x-b.x)/d
  const obstruction=(blocker.x-b.x)*rightX+(blocker.z-b.z)*rightZ
  const side=Math.abs(obstruction)>.08?-Math.sign(obstruction):b._side||(b.id%2?1:-1)
  let position
  for(const width of [1.24,2.08,3.1]){
    for(const s of [side,-side]){
      const p={x:b.x+s*rightX*width,z:b.z+s*rightZ*width}
      if(!patrolClear(p.x,p.z) || !visible(p,enemy,distance(p,enemy)))continue
      if(game.bots.some(a=>a!==b && a.hp && (distance(p,a)<1.1 ||
        (a._shift && distance(p,a._shift.point)<1.05))))continue
      if(patrolRoute(b,p).length!==1)continue
      // Require some separation at the obstructing teammate, too.
      const gap=Math.abs((blocker.x-p.x)*(enemy.z-p.z)-(blocker.z-p.z)*(enemy.x-p.x))/distance(p,enemy)
      if(gap>.58){position=p;break}
    }
    if(position)break
  }
  b.lock=b._burst=0
  b._follow=false
  b._aim=null
  b._fireAt=game.time+.24
  if(!position)return
  b._shift={target:enemy.id,point:position,until:game.time+1.15}
  b.holdFire=true
  b._path=null
}

export function turn(b,yaw,dt) {
  const angle=Math.atan2(Math.sin(yaw-b.yaw),Math.cos(yaw-b.yaw))
  b.yaw+=Math.max(-dt*5.8,Math.min(dt*5.8,angle))
}

export function advance(game,b,dt,visible,move) {
  const watch=b._watch
  const r=game._reports[b._assignment]
  if(b._shift && (!r || r.id!==b._shift.target || b.target!==r.id || b.reload ||
      game.time>=b._shift.until || distance(b,b._shift.point)<.13)){
    b._shift=null
    b.holdFire=false
    b._path=null
    b._fireAt=Math.max(b._fireAt,game.time+.2)
  }
  if(!r || !b.reload || b._shelter?.id!==r.id)b._shelter=null
  if(b._sound && (r || watch || game.time>=b._sound.until))b._sound=null
  if(b._sound){
    const {point,yaw}=b._sound
    turn(b,yaw,dt)
    b.intent='search'
    b.pitch=0
    b.moving=false
    const d=distance(b,point)
    if(d>.11 && Math.cos(yaw-b.yaw)>.76){
      const travel=Math.min(1,2.65*dt/d)
      move(game,b,(point.x-b.x)*travel,(point.z-b.z)*travel)
    }
    return true
  }
  if (!r && !watch) {
    b._offset=0
    return false
  }
  if(r && b.reload && !b._shelter && b.target===r.id)
    b._shelter={id:r.id,point:nearbyShelter(b,r,visible)}
  const shelter=b._shelter?.point
  const search=r && (game.time-r.at>.65 || !r.visual)
  if(watch || search || b._order!==r?.id)b._offset=0
  // A marksman that has earned a usable line stops to telegraph the shot.
  // No view, no hold. A radio position alone still requires a move.
  const posted=r && b.role==='marksman' && b.target===r.id && distance(b,r)>11
  const plan=watch?'guard':shelter?'cover':b._shift?'clear':posted || b._side==null?'hold':search?'search':b._side<0?'left':b._side>0?'right':'push'
  if (!b._path || plan!==b._plan || b._order!==r?.id || game.time>=b._pathUntil) {
    b._path=plan==='hold'?[]:patrolRoute(b,watch||shelter||b._shift?.point||station(b,r,search,visible))
    b._order=r?.id
    b._plan=plan
    b._pathUntil=game.time+.72+b.id*.035
  }
  const path=b._path
  while (path.length && distance(b,path[0])<.11) path.shift()
  const next=path[0]
  const d=distance(b,watch||r)
  b.moving=false
  b.intent=plan
  if (next && !(b.target!=null && game.time-b._spotted<.26)) {
    const len=distance(b,next)
    const speed=shelter || search?2.65:b.target==null?4.5:b.role==='raider'?4.35:3.1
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
  if (watch && !next) {
    const box=CACHES[watch.seal]
    const bearing=box?Math.atan2(box.x-b.x,b.z-box.z)+.7*Math.sin(game.time*2+b.id):Math.atan2(-b.x,b.z*.5)
    turn(b,bearing,dt)
  } else if (shelter || b.target!=null || !next) {
    if (!shelter && !next && !search) b.intent='hold'
    const sweep=search && !next ? .85*Math.sin(game.time*2+b.id) : 0
    turn(b,Math.atan2(r.x-b.x,b.z-r.z)+sweep,dt)
  } else turn(b,Math.atan2(next.x-b.x,b.z-next.z),dt)
  b.pitch=b.target!=null ? Math.atan2(riseAt(game.players[b.target],game)-riseAt(b,game)-.38,Math.max(1,d)) : 0
  return true
}
