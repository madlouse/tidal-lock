// The same fixed-step rules run in the browser and in the room server.
// Fields starting with _ are simulation details, never required by the view.
import { setPatrol, sweep } from './patrol.js'
import { BOTS, CACHES, EXITS, EXIT_RADIUS, EXIT_SECONDS, STANDARD_POST } from './map.js'
import { COVER, patrolClear, caseAt, radius, tuck } from './routing.js'
import { coordinate, advance, turn, regroup, alertBanks, inspectSeal, clearLane, noticeRound } from './squad.js'

import { SLOTS, SWAP, SCOPE_RETURN, WEAPON_BY_ROLE, validWeapon, weapon, spread, sightline, damageAt } from './weapons.js'
import { caseContact, caseGuard, LID_TRAVEL } from './cases.js'
import { CAPACITY, exchangeSlot, receiveItem, leaveCargo, recoverItem } from './cargo.js'
import { sealAt, SEAL_VALUE } from './manifest.js'
import { rangeTick } from './range.js'
import { riseAt, strideWeight, searchBend } from './footing.js'
import { difficulty, LEVELS } from './challenge.js'

export const EYE = 1.55
export const PVP_GRACE = 5
const DURATION = 180
const EPS = 1e-8
const LOOT = [
  ['common', [['防水胶带', 380], ['合金零件', 560], ['应急电池', 720]]],
  ['rare', [['航海罗盘', 1480], ['光纤模块', 1660], ['测深仪', 2030]]],
  ['epic', [['声呐阵芯', 3950], ['海图密匣', 4680]]],
  ['legendary', [['深海黑匣', 9800], ['铱金样本', 12600]]],
]

const dist = (a,b) => Math.hypot(a.x-b.x, a.z-b.z)
const clamp = (n,lo,hi) => Math.min(hi, Math.max(lo, n))
const finite = n => Number.isFinite(n) ? n : 0

function random(game) {
  game._seed = (Math.imul(1664525, game._seed) + 1013904223) >>> 0
  return game._seed / 4294967296
}

function emit(game, who, type, data) {
  game.events.push({id: ++game._seq, t: game.time, who, type, ...data})
}

export function createGame(count = 1, seed = 1, options = {}) {
  const level=count===2?'standard':difficulty(options.difficulty)
  const starting=id=>weapon(options.loadout?.[id]??options.weapon)
  const players = Array.from({length: count === 2 ? 2 : 1}, (_, id) => ({
    id, x: 0, z: id ? -32 : 32, yaw: id ? Math.PI : 0, pitch: 0,
    hp: 100, status: 'alive', moving: false, sprint: false, ads: false, aiming:false,
    weapon:starting(id).id, mag:starting(id).mag, reserve:starting(id).reserve,
    swap:0, stowed:0, next:null, cycle:0, kickX:0, kickY:0, steady:0, bloom:0,
    meds: 2, reload: 0, heal: 0, healPose: 0, kills: 0,
    rounds:0, hits:0, headshots:0, defeatedBy:null,
    _armory:Object.fromEntries(SLOTS.map(k=>[k,{mag:weapon(k).mag,reserve:weapon(k).reserve,ready:0}])),
    _round:0, _held:false, _queued:null,
    bag: [], value: 0, near: null, search: 0, releaseSearch: false, extract: 0, inExit: false,
    _cooldown: 0, _searchId: null, _advanced: false, _lastShot: -30, _shotPending:false,
  }))
  // Preserve the first solo patrol and range target. In a room each
  // bank faces the same radio operator, with unchanged AR stats.
  const roles=[count===2?'signal':'sentry','signal','raider','raider','marksman','marksman']
  // Fix the complement at launch. Disconnects do not despawn the wing.
  const posts=count===2?[...BOTS,{x:-34,z:14},{x:34,z:-14}]:BOTS
  if(count===2)roles.push('raider','raider')
  const bots = posts.map(({x,z}, i) => ({
    id: i+2, x, z, yaw: i % 2 ? 0 : Math.PI, pitch: 0,
    hp: 100, moving: false, target: null, looted: false,
    role:roles[i], weapon:WEAPON_BY_ROLE[roles[i]], cycle:0, lock:0,
    intent: 'patrol', reload:0, _rounds:roles[i]==='marksman'?5:6+2*(i%3), _follow:false, _fireAt:0, _spotted: -10, _turnAt: 0, _assignment:null, _side:0,
  }))
  // The second post in a solo game covers the left edge of the main
  // lane. Two stationary guards on one bearing looked like one person
  // and a burst through the first helmet could also clear the far post.
  // In a room both banks keep the same opening angle to their own guard.
  if(count===1)bots[1].x=-1.95
  // In solo standard the far post is screened by the low concrete wall
  // on the right. It opens up near mid-lane. Sliding toward the same wall
  // breaks that sight line before the blue containers end.
  if(count===1 && level==='standard')Object.assign(bots[4],STANDARD_POST,{_post:true})
  if(level==='lockdown'){
    // A visible, flankable marksman covers the long alley on the hardest
    // solo route. Pick between surveyed clear posts without consuming loot RNG.
    Object.assign(bots[4],{x:(seed&4)?-2.65:2.65,z:(seed&8)?-6:-12,_post:true})
  }
  const game = { difficulty:level, time: 0, left: DURATION, players, bots, opened: [], openedAt:CACHES.map(()=>null), events: [],
    _seed: seed >>> 0, _supply:{_seed:Math.imul(seed^0x6c27b31f,0x85ebca6b)>>>0}, _seq: 0, _reports:players.map(()=>null), _planAt:0 }
  if(options.patrol)setPatrol(game,seed)
  for (const p of players) p.near = nearby(game, p)?.kind ?? null
  return game
}

function finish(game, p, status) {
  if (!p || p.status !== 'alive') return
  p.status = status
  p.exchange=null
  if(game.players.length===2)leaveCargo(p)
  p.moving = p.sprint = p.ads = p.aiming = false
  p.stowed = p.swap = p.cycle = p.reload = p.heal = p.healPose = p.bend = p.search = 0
  p.next = null
  p.near = null
  p.seal=null
  // Only the last uninterrupted hold counts. A lethal shot on the
  // completion tick is resolved before escape, even with a full meter.
  if ((status === 'dead' || status === 'timeout') && p.inExit && p.bag.length && p.extract > 0)
    p.extractLeft = Math.max(0, (1-p.extract)*EXIT_SECONDS)
  if (status !== 'escaped') p.extract = 0
  emit(game, p.id, 'end', {status})
}

export function abandon(game, index) {
  finish(game, game.players[index], 'abandoned')
}

// Separate axes let the player slide along a container. No step is long
// enough to jump across a collider. Guards and operators need the same
// leg clearance at cases. An opened lid never turns a case into a path.
const separation2=(2*radius)**2
function contact(game,a,x,z) {
  for(const group of [game.bots,game.players])for(const b of group) {
    if (a===b || !b.hp || (b.status && b.status!=='alive')) continue
    if ((x-b.x)**2+(z-b.z)**2<separation2-EPS) return b
  }
}

function move(game, actor, dx, dz) {
  const {x,z} = actor
  actor.moving=false
  if (!dx && !dz) return
  let nextX=patrolClear(x+dx,z)?x+dx:x
  let nextZ=patrolClear(nextX,z+dz)?z+dz:z
  // Glancing along a case edge, carry part of the blocked stride around
  // it. A deliberate push into the middle of a face stops normally. Do
  // not override a strafe or increase speed on either bank.
  if(actor.id<2){
    if(nextZ===z && Math.abs(dx)<.07*Math.abs(dz)){
      const b=caseAt(x,z+dz)
      if(b && Math.abs(x-b.x)>.25){
        const slide=x+Math.sign(x-b.x)*Math.abs(dz)*.62
        if(patrolClear(slide,z))nextX=slide
      }
    }else if(nextX===x && Math.abs(dz)<.07*Math.abs(dx)){
      const b=caseAt(x+dx,z)
      if(b && Math.abs(z-b.z)>.19){
        const slide=z+Math.sign(z-b.z)*Math.abs(dx)*.62
        if(patrolClear(x,slide))nextZ=slide
      }
    }
  }
  // Steering softens a formation, but it cannot prevent two patrols crossing
  // on a corner. Slide along the other living body within the same step budget.
  const block=contact(game,actor,nextX,nextZ)
  if (block) {
    const nx=x-block.x, nz=z-block.z
    const length=Math.hypot(nx,nz)
    if (length<EPS) return
    const stride=Math.hypot(nextX-x,nextZ-z)/length
    const side=nx*dz-nz*dx>EPS?1:-1
    nextX=x-nz*stride*side
    nextZ=z+nx*stride*side
    if(!patrolClear(nextX,nextZ) || contact(game,actor,nextX,nextZ))return
  }
  actor.x=nextX
  actor.z=nextZ
  actor.moving = Math.hypot(nextX-x,nextZ-z)>EPS
  if (actor.moving) actor.heading = Math.atan2(nextX-x,z-nextZ)
}

// Slab intersection in horizontal metres. The vertical slope handles
// shooting at the ground or over a container. Sight and bullets use the
// same cover geometry. All cover extends from the floor above eye height.
function blockDistance(from, dx, dz, slope, limit, surface, eye=EYE) {
  let nearest = slope < 0 ? Math.min(limit, -eye/slope) : limit
  for (const b of COVER) {
    let start = 0, end = nearest
    if (Math.abs(dx) < EPS) {
      if (from.x < b.x0 || from.x > b.x1) continue
    } else {
      const a = (b.x0-from.x) / dx, c = (b.x1-from.x) / dx
      start = Math.max(start, Math.min(a,c))
      end = Math.min(end, Math.max(a,c))
    }
    if (end < start) continue
    if (Math.abs(dz) < EPS) {
      if (from.z < b.z0 || from.z > b.z1) continue
    } else {
      const a = (b.z0-from.z) / dz, c = (b.z1-from.z) / dz
      start = Math.max(start, Math.min(a,c))
      end = Math.min(end, Math.max(a,c))
    }
    if (start <= end && eye + slope*start <= b.h) {
      nearest = start
      if(surface)surface.block=b
    }
  }
  return nearest
}

export function visible(from, to, distance=dist(from,to)) {
  return distance < EPS || blockDistance(from, (to.x-from.x)/distance,
    (to.z-from.z)/distance, 0, distance) >= distance
}

function nearby(game, p) {
  if(game.range)return null
  let closest = 2.5, found = null
  function consider(pos, kind, index) {
    const distance = dist(p, pos)
    if (distance <= closest && visible(p, pos, distance)) {
      closest = distance
      found = {kind, index, id: kind + index}
    }
  }
  CACHES.forEach((c, i) => {
    if (!game.opened.includes(i)) consider(c, 'cache', i)
  })
  game.bots.forEach((b, i) => {
    if (!b.hp && !b.looted) consider(b, 'body', i)
  })
  for(const other of game.players){
    if(other!==p && other.status==='dead' && other.unclaimed>0 && game.time-other.fellAt>=.78)
      consider(other,'rival',other.id)
  }
  return found
}

// Preserve the simulation clock of existing replays, but sample cargo
// independently of how many guards have turned or fired since spawn.
function supplyRoll(game){
  random(game)
  return random(game._supply)
}

function loot(game, p, source) {
  if(source.kind==='rival'){
    const item=recoverItem(game.players[source.index])
    emit(game,p.id,'loot',{item,rival:true,...receiveItem(p,item)})
    return
  }
  const body = source.kind === 'body'
  const seal=!body && sealAt(source.index)
  if (body) {
    game.bots[source.index].looted = true
    alertBanks(game)
  } else {
    game.opened.push(source.index)
    game.openedAt[source.index]=game.time-LID_TRAVEL
    game._unlatched?.delete(source.index)
  }
  // The exposed flank crates and defeated guards have a higher rare-item chance.
  const roll = supplyRoll(game) * (!body && source.index < 2 ? 1.7 : 1)
  const [rarity, items] = LOOT[roll < .055 ? 3 : roll < .24 ? 2 : roll < .62 ? 1 : 0]
  const [name, value] = items[Math.floor(supplyRoll(game) * items.length)]
  // Consume the normal roll to keep subsequent supply rolls independent
  // of the reward type. Only a completed search breaks this radio seal.
  const item = seal?{name:seal.cargo,value:SEAL_VALUE,rarity:'epic'}:{name, value, rarity}
  if(seal)inspectSeal(game,source.index)
  const exchange=receiveItem(p,item)
  const meds = p.meds < 4 && supplyRoll(game) < .25 ? 1 : 0
  const precision=p.weapon==='sr'
  const ammo=meds?0:Math.max(0,Math.min((precision?35:180)-p.reserve,precision?(body?4:2):body?20:12))
  p.reserve += ammo
  p.meds += meds
  emit(game, p.id, 'loot', {item, ammo, meds, ...exchange, weapon:p.weapon, caseId:body?undefined:source.index})
}

// A player may keep holding through two ordinary crates. A different
// guard pack carries a new cost and always requires a fresh press.
// Keep this latch across brief gaps in range or a competing pickup.
function searchSource(game, p, held) {
  const source = nearby(game, p)
  if (!held) p._pressSource = undefined
  p.near = source?.kind ?? null
  p.seal=p.near==='cache' && sealAt(source.index)?source.index:null
  p.releaseSearch = !!held && (p.near==='body' || p.near==='rival' || p.seal!=null) && p._pressSource!==source.id
  p.rivalItems=p.near==='rival'?game.players[source.index].unclaimed:0
  return source
}

// Both players can be searching one case. Follow the leading hand,
// spring back if it lets go, and never give the trailing player credit
// for time spent by the leader. The lid, decals, rays and camera all use
// the same timestamp, including during a return to the locked position.
function hinges(game,dt){
  if(!game._unlatched?.size)return
  for(const i of game._unlatched){
    let lead=0
    for(const p of game.players)if(p._searchId==='cache'+i)lead=Math.max(lead,p.search)
    const start=game.openedAt[i]
    const returning=start==null?0:game.time-start-2*dt
    const phase=Math.max(lead-(1-LID_TRAVEL),returning)
    game.openedAt[i]=phase>EPS?game.time-phase:null
    if(phase<=EPS)game._unlatched.delete(i)
  }
}

function interact(game, p, held, free, dt) {
  const source = searchSource(game, p, held)
  if (!held || !free || !source || p.releaseSearch || (p.bag.length>=CAPACITY && p.exchange==null)) {
    p.search = 0
    p._searchId = null
    return
  }
  if (p._searchId !== source.id) p.search = 0
  p._searchId = source.id
  p.search += dt
  if (source.kind==='cache' && p.search>1-LID_TRAVEL+EPS) {
    const i=source.index
    if(game.openedAt[i]==null && !game._unlatched?.has(i)){
      emit(game,p.id,'unlock',{caseId:i})
      game._unlatched??=new Set()
      game._unlatched.add(i)
    }
  }
  if (p.search >= 1-EPS) {
    loot(game, p, source)
    if(source.kind==='rival')p._pressSource='spent'
    p.search = 0
    searchSource(game, p, held)
  }
}

// Intersect the ray with an upright cylinder. Return the
// entry distance, including when the player aims down at a nearby target.
function cylinder(along, lateral, slope, radius, bottom, top, eye) {
  if (lateral > radius) return Infinity
  const half = Math.sqrt(radius*radius - lateral*lateral)
  let start = Math.max(0, along - half), end = along + half
  if (Math.abs(slope) < EPS) {
    if (eye < bottom || eye > top) return Infinity
  } else {
    const a = (bottom-eye)/slope, b = (top-eye)/slope
    start = Math.max(start, Math.min(a,b))
    end = Math.min(end, Math.max(a,b))
  }
  return start <= end ? start : Infinity
}

// Scale the vertical axis so the ellipsoid becomes a sphere. This leaves
// room for a shot to clear either side of a curved helmet. Use the same
// horizontal distance as the torso and cover, including on inclined rays.
function crown(along,lateral,slope,{radius,top,bottom},eye) {
  if(lateral>radius)return Infinity
  const scale=2*radius/(top-bottom)
  const y=(eye-(top+bottom)*.5)*scale, k=slope*scale
  const a=1+k*k, b=along-k*y
  const d=b*b-a*(along*along+lateral*lateral+y*y-radius*radius)
  if(d<0)return Infinity
  const h=Math.sqrt(d)
  return b+h<0?Infinity:Math.max(0,(b-h)/a)
}

// A pack sits below the reader. The helmet travels down and forward
// from the hips during a sweep. Fit its path to the mesh in both poses,
// sharing the same time, return and crowding weights with the rig.
function reachPose(a,crowd){
  const bend=a.bend??searchBend(a,0)
  if(!bend)return 0
  return bend*(1-crowd)*(1-(a.walk??strideWeight(a)))
}
function dropAt(bend){
  return bend<0?-.055*bend:bend*(.226+.16*bend)
}
export function eyeAt(a,world){
  // Keep the ray inside the player's own cover radius, even while
  // leaning toward a pack on the far side of a narrow opening.
  const y=EYE+riseAt(a,world)
  if(a.id>=2 || !a.bend && !a.search)return y
  const crowd=world?Math.max(tuck(a,world),caseGuard(a,world)):0
  return y-dropAt(reachPose(a,crowd))
}

// Portable proxy for the rendered helmet. These offsets come from the
// three detail levels in patrol, braced aim and advancing pose. Keeping the
// proxies in the simulation prevents LOD, frame rate or screen size from
// changing the result. The camera is the player's own eye anchor.
export function helmetProfile(a,crowd=0) {
  if(a.id<2){
    const top=a.moving?1.71:1.775
    const bend=reachPose(a,crowd)
    if(!bend)return {x:a.x,z:a.z,top,bottom:Math.min(1.48,top-.272),radius:.21}
    const g=Math.abs(bend), yaw=a.bodyYaw??a.yaw
    const s=Math.sin(yaw),c=Math.cos(yaw)
    const x=(.02+(bend>0?.096:.02)*g)*(1-.43*crowd)
    const z=.09-.206*crowd+(bend>0?(.36-.126*g)*g:-.009*g)
    const y=1.585-dropAt(bend)-.061*(a.walk||0)
    return {x:a.x+s*z+c*x,z:a.z-c*z+s*x,top:y+.166,bottom:y-.142,radius:.176}
  }
  const raider=a.role==='raider', hood=a.role==='marksman'
  const walk=strideWeight(a)
  const run=a.intent==='patrol'?0:walk
  const aim=a.brace??(a.target!=null && !a.reload?1:0)
  const blend=(carry,ready)=>carry+(ready-carry)*aim
  const stow=raider && a.reload ? clamp(Math.min(weapon(a.weapon).reload-a.reload,a.reload)*5,0,1):0
  // Advance further over the toes in the lighter kit. The cheek
  // slides over the stock as the rifle reaches the shoulder.
  const forward=raider?blend(.126+.094*run,.133+.052*run):
    blend(.092+.09*run,(hood?.101:.128)+.027*run)
  const side=raider?blend(.046+.027*run,.117+.022*run):
    blend(.024+.012*run,(hood?.045:.082)+.01*run)
  const height=raider?blend(1.589-.075*run,1.526-.077*run):
    blend(1.591-.047*run,(hood?1.555:1.53)-.036*run)
  // Draw the head back as two bodies pass at arm's reach.
  const z=forward-.211*crowd-.034*stow
  // A raider lifts the shoulder and straightens up as the stock
  // clears a passing body. The running lean also unwinds here.
  const x=(side-.041*stow)*(1-.79*crowd)-(raider?.017*aim*crowd:0)
  const upright=raider?(.016+.035*run)*crowd:0
  const y=height+(.041*aim+.013)*crowd-.015*walk+.029*stow+upright
  const yaw=a.bodyYaw??a.yaw, s=Math.sin(yaw),c=Math.cos(yaw)
  return {x:a.x+s*z+c*x,z:a.z-c*z+s*x,
    bottom:y-(hood?.155:.138),top:y+(hood?.166:.148)+.009*walk,
    radius:(hood?.182:.155)+.012*walk}
}

// No random sampling or mutation. The shoulder reticle projects this very
// same line, including blocked targets and the two-player grace period.
export function traceAim(game, actor, yaw, pitch, lids=game) {
  const ai = actor.id >= 2
  const dx = Math.sin(yaw), dz = -Math.cos(yaw), slope = Math.tan(pitch)
  const surface={}, limit=100*Math.cos(pitch)
  const eye=eyeAt(actor,game)
  let distance = blockDistance(actor, dx, dz, slope, limit, surface,eye)
  const box=caseContact(lids,actor,eye,dx,slope,dz,distance)
  if(box)distance=box.distance
  let target = null, head = false
  function test(candidate) {
    if (candidate === actor || !candidate.hp || (candidate.status && candidate.status !== 'alive')) return
    const x = candidate.x-actor.x, z = candidate.z-actor.z
    const along = x*dx + z*dz, lateral = Math.abs(x*dz-z*dx)
    const leaning=candidate.id<2 && (candidate.bend || candidate.search)
    const margin=leaning?.56:.45
    if(lateral>margin || along< -margin || along>distance+margin)return
    const crowd=leaning?Math.max(tuck(candidate,game),caseGuard(candidate,game)):
      candidate.id<2?0:tuck(candidate,game)
    const pose=helmetProfile(candidate,crowd)
    const relativeEye=eye-riseAt(candidate,game)
    const hx=pose.x-actor.x,hz=pose.z-actor.z
    const depth=hx*dx+hz*dz, across=Math.abs(hx*dz-hz*dx)
    const helmet=candidate.id<2?
      cylinder(depth,across,slope,pose.radius,pose.bottom,pose.top,relativeEye):
      crown(depth,across,slope,pose,relativeEye)
    const torso=cylinder(along,lateral,slope,.36,0,pose.bottom,relativeEye)
    if (Math.min(helmet, torso) >= distance) return
    target = candidate
    distance = Math.min(helmet, torso)
    head = helmet < torso
  }
  // Allow both clients to finish loading. AI combat is live throughout.
  if (ai || game.time + EPS >= PVP_GRACE) game.players.forEach(test)
  // A teammate is solid for a guard as well as for an operator. The
  // shooter withholds the round before any damage or shot is emitted.
  game.bots.forEach(test)
  const x=actor.x+dx*distance, y=eye+slope*distance, z=actor.z+dz*distance
  if(box && !target){
    const {nx,ny,nz,caseId,lid,angle,latch}=box
    return {x,y,z,hit:'steel',nx,ny,nz,caseId,lid,angle,latch,target:null,head:false}
  }
  const b=surface.block
  const hit=target?'cloth':b?(b.type==='wall'?'concrete':'steel'):distance<limit?'ground':'air'
  let nx=0,ny=0,nz=0
  if(hit==='ground')ny=1
  else if(!target && b){
    if(Math.abs(x-b.x0)<EPS)nx=-1
    else if(Math.abs(x-b.x1)<EPS)nx=1
    else nz=Math.abs(z-b.z0)<EPS?-1:1
  }
  return {x,y,z,hit,nx,ny,nz,target:target?.id??null,head}
}

function obstructed(game,b,hit) {
  if(hit.target==null || hit.target<2)return false
  clearLane(game,b,game.players[b.target],game.bots.find(a=>a.id===hit.target),visible)
  return true
}

function shoot(game,actor,yaw,pitch,lids) {
  const ai=actor.id>=2
  const result=traceAim(game,actor,yaw,pitch,lids)
  if(ai && obstructed(game,actor,result))return false
  const target=result.target==null?null:
    result.target<2?game.players[result.target]:game.bots.find(b=>b.id===result.target)
  let damage=0
  if(!ai){
    actor.rounds++
    if(target)actor.hits++
    if(result.head)actor.headshots++
  }
  if (target) {
    const range=Math.hypot(result.x-actor.x,result.z-actor.z)
    damage = ai ? actor.weapon==='sr'?37:actor.weapon==='smg'?5+Math.floor(random(game)*4):
      7 + Math.floor(random(game)*5) : damageAt(actor.weapon,result.head,range)
    target.hp = Math.max(0, target.hp - damage)
    if (!target.hp) {
      if (!ai) actor.kills++
      if(target.id<2)target.defeatedBy={
        role:actor.role||'player',weapon:actor.weapon,distance:Math.round(range),
        // finish() clears action timers. Preserve an unfinished dressing
        // for the debrief, excluding the gap after a kit took effect.
        ...(target.heal>0?{interruptedHeal:true}:{}),
      }
      target.fellAt=game.time
      target.moving = false
      if (target.id >= 2) {
        target.target=null
        if(target.callProgress!=null)target.callProgress=null
        target._shift=null
        target.holdFire=false
        target.lock=target.reload=target.cycle=0
      }
    } else if (target.lock) {
      // A well-timed hit buys a fresh warning, even without a kill.
      target.lock=0
      target._fireAt=game.time+.37
    }
  }
  const round={...result, who:actor.id, damage, kill:target?.hp===0, weapon:actor.weapon,
    fromX:actor.x,fromY:eyeAt(actor,game),fromZ:actor.z}
  emit(game,actor.id,'shot',round)
  if(!ai && !game.range)noticeRound(game,actor,round)
  if (target?.status && !target.hp) finish(game, target, 'dead')
  return true
}

function select(game,p,request,dt) {
  if(validWeapon(request))p._queued=request
  if(!p.swap && !p.heal && p._queued){
    const wanted=p._queued
    p._queued=null
    if(p.weapon!==wanted){
      // Carry the interrupted assembly below the frame before exchanging
      // models. Its magazine is never credited from a cancelled animation.
      p.stowed=p.reload
      p.reload=p.search=p.steady=0
      p.swap=SWAP
      p.next=wanted
      emit(game,p.id,'switch',{weapon:wanted})
    }
  }
  if(!p.swap)return
  p.swap=Math.max(0,p.swap-dt)
  if(p.next && p.swap<=SWAP/2){
    p._armory[p.weapon]={mag:p.mag,reserve:p.reserve,ready:game.time+p.cycle}
    const {mag,reserve,ready}=p._armory[p.next]
    p.weapon=p.next
    p.stowed=0
    p.next=null
    p.mag=mag
    p.reserve=reserve
    p.cycle=p._cooldown=Math.max(0,ready-game.time)
    p.bloom=p.kickX=p.kickY=0
  }
}

// A separate sequence leaves guard decisions and loot rolls independent of
// accuracy. One dispersed line per round, shared with both clients.
function firePlayer(game,p,w,lids) {
  const {yaw,pitch}=sightline(p)
  const i=++p._round+23*p.id
  const angle=2.39996323*i
  const radius=Math.sqrt((i*.75487767)%1)*spread(p)
  shoot(game,p,yaw+Math.cos(angle)*radius,clamp(pitch+Math.sin(angle)*radius,-1.5,1.5),lids)
  const rise=w.kick*(1+.91*p.bloom)*(p.ads?.73:1)
  p.kickY=Math.min(.056,p.kickY+rise)
  p.kickX=clamp(p.kickX+Math.sin(i*1.46)*rise*.46,-.018,.018)
  p.bloom=Math.min(1,p.bloom+w.bloom)
  p._cooldown=w.interval+Math.min(0,p._cooldown)
  p.cycle=w.id==='sr'?w.interval:0
  p.mag--
  p._lastShot=game.time
  p._shotPending=true
}

function tickPlayer(game, p, input, dt, lids) {
  if (p.status !== 'alive') return
  // A pack can carry the helmet more than a head-width off axis. Track
  // the delayed turn here, so a quick pivot does not put the target on
  // the opposite side of the helmet for either participant in the room.
  const facing=p.bodyYaw??p.yaw
  if (Number.isFinite(input.yaw)) p.yaw = input.yaw % (2*Math.PI)
  if(facing!==p.yaw){
    const turn=p.yaw-facing
    const lag=Math.atan2(Math.sin(turn),Math.cos(turn))*Math.exp(-22*dt)
    p.bodyYaw=Math.abs(lag)<.0001?undefined:p.yaw-lag
  }
  if (Number.isFinite(input.pitch)) p.pitch = clamp(input.pitch, -1.5, 1.5)
  p.cycle=Math.max(0,p.cycle-dt)
  p._cooldown=p._cooldown>EPS?p._cooldown-dt:0
  const release=Math.exp(-dt*(p._held?7:11))
  p.kickX*=release
  p.kickY*=release
  // Settle on the original axis once both angles are below a tenth of a
  // microradian. Otherwise the idle camera never rests after a burst.
  if(Math.abs(p.kickX)<1e-7 && Math.abs(p.kickY)<1e-7)p.kickX=p.kickY=0
  p.bloom=Math.max(0,p.bloom-dt*(p._held?.85:2.8))
  select(game,p,input.weapon,dt)
  const w=weapon(p.weapon)
  if (!p.swap && !p.reload && !p.heal) {
    if (input.heal && p.meds && p.hp < 100) {
      p.heal = 2
      emit(game, p.id, 'heal')
    } else if (input.reload && p.mag < w.mag && p.reserve) {
      p.reload=w.reload
      emit(game, p.id, 'reload',{weapon:p.weapon})
    }
  }

  const forward = clamp(finite(input.forward), -1, 1)
  const right = clamp(finite(input.right), -1, 1)
  const free = !p.swap && !p.reload && !p.heal
  const scopeRecover=w.id==='sr' && p.cycle>SCOPE_RETURN && p.cycle<w.interval-.08
  p.aiming = free && !!input.ads && !(input.search && p.near && !input.fire)
  p.ads = p.aiming && !scopeRecover
  const aligned=p.steady+dt/w.raise
  p.steady=!p.ads?0:aligned>1-EPS?1:aligned
  p.sprint = free && !!input.sprint && !p.ads && !input.fire && !input.search && !!(forward || right)
  const speed = p.heal ? 2 : p.ads ? 3 : p.sprint ? 8 : 5
  const scale = dt * speed / Math.max(1, Math.hypot(forward, right))
  const sin = Math.sin(p.yaw), cos = Math.cos(p.yaw)
  let dx=(sin*forward+cos*right)*scale,dz=(-cos*forward+sin*right)*scale
  if(game.range){
    dx=clamp(p.x+dx,-3,3)-p.x
    const center=game.range.cover?1:32
    dz=clamp(p.z+dz,center-2,center+2)-p.z
  }
  move(game,p,dx,dz)
  if (Math.hypot(p.x, p.z-(p.id ? -32 : 32)) > 4) p._advanced = true

  if (free && input.fire && (w.id!=='sr' || !p._held) && p._cooldown<=EPS && p.mag>0)
    firePlayer(game,p,w,lids)
  p._held=!!input.fire
  const slot=exchangeSlot(p,input.offer)
  if(p.search && p.exchange!==slot && p.bag.length===CAPACITY)p.search=0
  p.exchange=slot
  // No hidden search underneath the bolt stroke. The visible scan gets
  // its full second even when E was pressed just after an SR-5 shot.
  interact(game, p, input.search, free && !input.fire && !p.cycle, dt)
  if(p.moving || p.walk){
    p.walk=(p.moving?1:0)+((p.walk||0)-(p.moving?1:0))*Math.exp(-16*dt)
    if(p.walk<.0001)p.walk=0
  }
  if(p.search || p.bend)p.bend=searchBend(p,dt)
  if (p.reload && (p.reload -= dt) <= EPS) {
    const n = Math.min(w.mag-p.mag, p.reserve)
    p.mag += n
    p.reserve -= n
    p.reload = 0
  }
  if(p.heal){
    // The pose can bridge the one-tick gap between two dressings.
    // Count each kit only when its own timer has run out.
    const continuing=input.heal && !p._queued && p.meds>1 && p.hp<50
    p.heal-=dt
    p.healPose=Math.min(p.healPose+4*dt,continuing?1:Math.min(1,Math.max(0,p.heal)*4))
    if(p.heal<=EPS){
      p.hp=Math.min(100,p.hp+50)
      p.meds--
      p.heal=0
      if(!continuing)p.healPose=0
    }
  }else p.healPose=0
  p.inExit = dist(p, EXITS[p.id]) <= EXIT_RADIUS+EPS
  p.extract = p.inExit && p.bag.length ? p.extract + dt/EXIT_SECONDS : 0
}

function tickBot(game,b,dt) {
  if (!b.hp) return
  const level=LEVELS[game.difficulty]
  b.cycle=Math.max(0,b.cycle-dt)
  if (b.reload) {
    b.reload=Math.max(0,b.reload-dt)
    if (b.reload<EPS) {
      b.reload=0
      b._rounds=weapon(b.weapon).mag
      b._fireAt=Math.max(b._fireAt,game.time+.36)
    }
  }
  if (b.target==null) {b._follow=false; b._burst=b.lock=0}
  // Once alerted, the squad owns the route. Never return to a stale waypoint.
  if(b.target!=null || b._assignment!=null || b._sound || b._watch)b._sweep=null
  if(sweep(game,b,dt,turn,move))return
  if (!advance(game,b,dt,visible,move)) {
    b.intent='patrol'
    b.pitch=0
    b._path=null
    if ((b.id<=3 || b._post) && game.time<10) {b.moving=false;return}
    if (b._turnAt<=game.time || b._patrolYaw==null ||
        (!b.moving && Math.cos(b.yaw-b._patrolYaw)>.95)) {
      b._patrolYaw=random(game)*Math.PI*2
      b._turnAt=game.time+2+random(game)*3
    }
    turn(b,b._patrolYaw,dt)
    move(game,b,Math.sin(b.yaw)*1.35*dt,-Math.cos(b.yaw)*1.35*dt)
    return
  }
  if (b.target==null) return
  const enemy=game.players[b.target]
  if (b._spotted===game.time) {
    // An operator still at spawn gets a visible wind-up after the initial
    // shield. Advancing into the port surrenders that extra time.
    b._follow=false
    const initial=b.weapon==='sr'?.3:b.weapon==='smg'?.92:1.25
    b._fireAt=game.time+(initial+random(game)*.5)*level.delay
  }
  if (!enemy || !enemy.hp || b.reload || b.holdFire || game.time<b._fireAt) return
  if (!enemy._advanced && game.time<(enemy._lastShot>0?PVP_GRACE+1.25:15)) return
  // Don't shoot through the other operator while bringing the muzzle up.
  // Keep tracking and moving, then reacquire a firing line before resuming.
  if(tuck(b,game)>.06) {
    b._follow=false
    b._burst=b.lock=0
    b._fireAt=game.time+.16
    return
  }
  const d=dist(enemy,b)
  const yaw=Math.atan2(enemy.x-b.x,b.z-enemy.z)
  // Orders never confer aim. The observer must turn and recheck its own
  // line of sight from the position reached this tick before each shot.
  if (Math.cos(yaw-b.yaw)<.986 || !visible(b,enemy,d)) {
    b.lock=b._burst=0
    b._follow=false
    return
  }

  // Check the intended sight line first. Dispersion or the marksman's
  // frozen bearing can still intersect a teammate, so shoot checks again.
  if(b.weapon==='smg' && d>21){b._burst=0;return}
  if(obstructed(game,b,traceAim(game,b,yaw,b.pitch)))return
  if(b.weapon==='sr'){
    // The cue tracks the current observer. Aim freezes before release, giving
    // a lateral dodge a chance. Each frame still checks the actual sight line.
    if(!b.lock)emit(game,b.id,'glint',{target:enemy.id})
    if(b.lock<.79)b._aim={x:enemy.x,z:enemy.z,rise:riseAt(enemy,game)}
    b.lock=Math.min(1,b.lock+dt/level.lock)
    if(b.lock<1)return
    b.lock=0
    const point=b._aim
    const azimuth=Math.atan2(point.x-b.x,b.z-point.z)
    const elevation=Math.atan2((point.rise||0)-riseAt(b,game)-.38,Math.max(1,dist(point,b)))
    if(!shoot(game,b,azimuth,elevation))return
    b.cycle=weapon('sr').interval
    b._fireAt=game.time+Math.max(b.cycle,(1.5+.5*random(game))*level.pause)
  } else if(b.weapon==='smg'){
    const chance=.52+level.accuracy-Math.max(0,d-7)*.025
    const error=random(game)<chance?.2:.65+random(game)
    const offset=(random(game)<.5?-1:1)*Math.atan2(error,Math.max(1,d))
    if(!shoot(game,b,yaw+offset,b.pitch))return
    b._burst=((b._burst||0)+1)%3
    b._fireAt=game.time+(b._burst?.1:(1.01+random(game)*.51)*level.pause)
    if(!b._burst)regroup(b)
  } else {
    // Each round in a pair has its own observation and ray.
    b._fireAt=game.time+(b._follow?(1.19+random(game)*.72)*level.pause:.16)
    const error=random(game)<(b._follow?.42:.36)+level.accuracy ? .16 : 1.25
    b._follow=!b._follow
    const offset=(random(game)<.5?-1:1)*Math.atan2(error,Math.max(1,d))
    if(!shoot(game,b,yaw+offset,b.pitch))return
    if(!b._follow)regroup(b)
  }
  if (--b._rounds===0) {
    b.reload=weapon(b.weapon).reload
    b._follow=false
    b._burst=0
    emit(game,b.id,'reload',{weapon:b.weapon})
  }
}

function tick(game, inputs, dt) {
  while (game.events.length && game.events[0].t < game.time+dt-1) game.events.shift()
  // Ease into and out of a step without tying the support height to the
  // local rendering frequency. The previous movement is known to both
  // the camera and the authority before either character can fire.
  for(const team of [game.players,game.bots])for(const a of team){
    if(a.moving || a.stepDrive)a.stepDrive=clamp((a.stepDrive||0)+(a.moving?6:-5.25)*dt,0,1)
  }
  if(game.range)return rangeTick(game,inputs[0],dt,tickPlayer,finish,visible,emit)
  // When either player fires during a scan, sample the last presented
  // lid before advancing the clock. The second player can complete the
  // same search on this tick. Neither input order nor the returning
  // spring should move that surface through an already fired round.
  const lids=game._unlatched?.size && inputs.some(p=>p?.fire)?
    {time:game.time,openedAt:game.openedAt.slice()}:undefined
  game.time = Math.min(DURATION, game.time + dt)
  game.left = DURATION - game.time
  if (game.left < EPS) {
    game.time = DURATION
    game.left = 0
    for (const p of game.players) finish(game, p, 'timeout')
    return
  }
  // Sample the rising edge before either player can move, open a case
  // or drop a guard. Holding through a new risky prompt is not consent.
  for(const p of game.players){
    if(p.status==='alive' && inputs[p.id]?.search && p._pressSource==null)
      p._pressSource=nearby(game,p)?.id??'empty'
  }
  for (const p of game.players) tickPlayer(game, p, inputs[p.id] ?? {}, dt, lids)
  hinges(game,dt)
  coordinate(game,visible,emit)
  // A guard can change heading while still shouldering the rifle. Match
  // the rig's angular lag, in seconds, without reading a render clock.
  for(const bot of game.bots)if(bot.hp){
    const facing=bot.bodyYaw??bot.yaw
    tickBot(game,bot,dt)
    const turn=bot.yaw-facing
    const delta=Math.atan2(Math.sin(turn),Math.cos(turn))*Math.exp(-22*dt)
    bot.bodyYaw=bot.yaw-(Math.abs(delta)>.0001?delta:0)
    // Same rates as the rig, including the slower release into a reload.
    const old=bot.brace||0
    if(bot.target!=null && !bot.reload && !bot.holdFire)bot.brace=1-(1-old)*Math.exp(-12*dt)
    else if(old)bot.brace=old<.0001?0:old*Math.exp(-5*dt)
  }
  for (const p of game.players) {
    if (p.status === 'alive' && p.extract >= 1-EPS) {
      p.extract = 1
      finish(game, p, 'escaped')
    }
  }
}

export function step(game, inputs = [], dt = 1/60) {
  if (!Number.isFinite(dt) || dt <= 0) return game
  const seconds = Math.min(dt, DURATION)
  const steps = Math.ceil(seconds * 30)
  // A press between polls belongs to the current tick. In particular a
  // stalled frame must not turn one tap into several automatic rounds.
  // Inputs with just fire=true represent an uninterrupted hold.
  let held=inputs,last=inputs
  if(inputs.some(p=>p?.trigger===true)){
    if(steps>1)held=inputs.map(p=>p?.trigger===true?{...p,fire:false}:p)
    last=inputs.map(p=>p?.trigger===true?{...p,fire:true}:p)
  }
  for (let i=0; i<steps; i++) {
    if (!game.players.some(p => p.status === 'alive')) break
    tick(game,i===steps-1?last:held,seconds/steps)
  }
  return game
}
