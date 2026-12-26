// The same fixed-step rules run in the browser and in the room server.
// Fields starting with _ are simulation details, never required by the view.
import { BOTS, CACHES, EXITS, EXIT_RADIUS } from './map.js'
import { COVER, clear, patrolClear, radius, tuck } from './routing.js'
import { coordinate, advance, turn, regroup } from './squad.js'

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

export function createGame(count = 1, seed = 1) {
  const players = Array.from({length: count === 2 ? 2 : 1}, (_, id) => ({
    id, x: 0, z: id ? -32 : 32, yaw: id ? Math.PI : 0, pitch: 0,
    hp: 100, status: 'alive', moving: false, sprint: false, ads: false,
    mag: 30, reserve: 90, meds: 2, reload: 0, heal: 0, kills: 0,
    bag: [], value: 0, near: null, search: 0, extract: 0, inExit: false,
    _cooldown: 0, _searchId: null, _advanced: false, _lastShot: -30, _shotPending:false,
  }))
  const bots = BOTS.map(({x,z}, i) => ({
    id: i+2, x, z, yaw: i % 2 ? 0 : Math.PI, pitch: 0,
    hp: 100, moving: false, target: null, looted: false,
    intent: 'patrol', reload:0, _rounds:6+2*(i%3), _follow:false, _fireAt:0, _spotted: -10, _turnAt: 0, _assignment:null, _side:0,
  }))
  const game = { time: 0, left: DURATION, players, bots, opened: [], events: [],
    _seed: seed >>> 0, _seq: 0, _reports:players.map(()=>null), _planAt:0 }
  for (const p of players) p.near = nearby(game, p)?.kind ?? null
  return game
}

function finish(game, p, status) {
  if (!p || p.status !== 'alive') return
  p.status = status
  p.moving = p.sprint = p.ads = false
  p.reload = p.heal = p.search = 0
  p.near = null
  if (status !== 'escaped') p.extract = 0
  emit(game, p.id, 'end', {status})
}

export function abandon(game, index) {
  finish(game, game.players[index], 'abandoned')
}

// Separate axes let the player slide along a container. No step is long
// enough to jump across a collider. Guards keep their legs clear of
// the cases. Players can still traverse a pickup as on the original map.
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
  const available=actor.id>=2?patrolClear:clear
  let nextX=available(x+dx,z)?x+dx:x
  let nextZ=available(nextX,z+dz)?z+dz:z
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
    if(!available(nextX,nextZ) || contact(game,actor,nextX,nextZ))return
  }
  actor.x=nextX
  actor.z=nextZ
  actor.moving = Math.hypot(nextX-x,nextZ-z)>EPS
  if (actor.moving) actor.heading = Math.atan2(nextX-x,z-nextZ)
}

// Slab intersection in horizontal metres. The vertical slope handles
// shooting at the ground or over a container. Sight and bullets use the
// same cover geometry. All cover extends from the floor above eye height.
function blockDistance(from, dx, dz, slope, limit) {
  let nearest = slope < 0 ? Math.min(limit, -EYE/slope) : limit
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
    if (start <= end && EYE + slope*start <= b.h) nearest = start
  }
  return nearest
}

function visible(from, to, distance) {
  return distance < EPS || blockDistance(from, (to.x-from.x)/distance,
    (to.z-from.z)/distance, 0, distance) >= distance
}

function nearby(game, p) {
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
  return found
}

function loot(game, p, source) {
  const body = source.kind === 'body'
  if (body) game.bots[source.index].looted = true
  else game.opened.push(source.index)
  // The exposed flank crates and defeated guards have a higher rare-item chance.
  const roll = random(game) * (!body && source.index < 2 ? 1.7 : 1)
  const [rarity, items] = LOOT[roll < .055 ? 3 : roll < .24 ? 2 : roll < .62 ? 1 : 0]
  const [name, value] = items[Math.floor(random(game) * items.length)]
  const item = {name, value, rarity}
  p.bag.push(item)
  p.value += value
  const meds = p.meds < 4 && random(game) < .25 ? 1 : 0
  const ammo = meds ? 0 : Math.min(180-p.reserve, body ? 20 : 12)
  p.reserve += ammo
  p.meds += meds
  emit(game, p.id, 'loot', {item, ammo, meds})
}

function interact(game, p, searching, dt) {
  const source = nearby(game, p)
  p.near = source?.kind ?? null
  if (!searching || !source || p.bag.length >= 6) {
    p.search = 0
    p._searchId = null
    return
  }
  if (p._searchId !== source.id) p.search = 0
  p._searchId = source.id
  p.search += dt
  if (p.search >= 1-EPS) {
    loot(game, p, source)
    p.search = 0
    p.near = nearby(game, p)?.kind ?? null
  }
}

// Intersect the ray with the actor's two vertical cylinders. Return the
// entry distance, including when the player aims down at a nearby target.
function cylinder(along, lateral, slope, radius, bottom, top) {
  if (lateral > radius) return Infinity
  const half = Math.sqrt(radius*radius - lateral*lateral)
  let start = Math.max(0, along - half), end = along + half
  if (Math.abs(slope) < EPS) {
    if (EYE < bottom || EYE > top) return Infinity
  } else {
    const a = (bottom-EYE)/slope, b = (top-EYE)/slope
    start = Math.max(start, Math.min(a,b))
    end = Math.min(end, Math.max(a,b))
  }
  return start <= end ? start : Infinity
}

function shoot(game, actor, yaw, pitch) {
  const ai = actor.id >= 2
  const dx = Math.sin(yaw), dz = -Math.cos(yaw), slope = Math.tan(pitch)
  let distance = blockDistance(actor, dx, dz, slope, 100 * Math.cos(pitch))
  let target = null, head = false, damage = 0
  function test(candidate) {
    if (candidate === actor || !candidate.hp || (candidate.status && candidate.status !== 'alive')) return
    const x = candidate.x-actor.x, z = candidate.z-actor.z
    const along = x*dx + z*dz, lateral = Math.abs(x*dz-z*dx)
    const helmet = cylinder(along, lateral, slope, .21, 1.48, 1.83)
    const torso = cylinder(along, lateral, slope, .36, 0, 1.48)
    if (Math.min(helmet, torso) >= distance) return
    target = candidate
    distance = Math.min(helmet, torso)
    head = helmet < torso
  }
  // Allow both clients to finish loading. AI combat is live throughout.
  if (ai || game.time + EPS >= PVP_GRACE) game.players.forEach(test)
  if (!ai) game.bots.forEach(test)
  if (target) {
    damage = ai ? 7 + Math.floor(random(game)*5) : head ? 68 : 34
    target.hp = Math.max(0, target.hp - damage)
    if (!target.hp) {
      if (!ai) actor.kills++
      target.moving = false
      if (target.id >= 2) { target.target = null; target.reload=0 }
    }
  }
  emit(game, actor.id, 'shot', {
    x: actor.x + dx*distance, y: EYE + slope*distance, z: actor.z + dz*distance,
    target: target?.id ?? null, head, damage, kill: target?.hp === 0,
  })
  if (target?.status && !target.hp) finish(game, target, 'dead')
}

function tickPlayer(game, p, input, dt) {
  if (p.status !== 'alive') return
  if (Number.isFinite(input.yaw)) p.yaw = input.yaw % (2*Math.PI)
  if (Number.isFinite(input.pitch)) p.pitch = clamp(input.pitch, -1.5, 1.5)
  p._cooldown = Math.max(0, p._cooldown - dt)
  if (!p.reload && !p.heal) {
    if (input.heal && p.meds && p.hp < 100) {
      p.heal = 2
      emit(game, p.id, 'heal')
    } else if (input.reload && p.mag < 30 && p.reserve) {
      p.reload = 1.6
      emit(game, p.id, 'reload')
    }
  }

  const forward = clamp(finite(input.forward), -1, 1)
  const right = clamp(finite(input.right), -1, 1)
  const free = !p.reload && !p.heal
  p.ads = free && !!input.ads
  p.sprint = free && !!input.sprint && !p.ads && !input.fire && !input.search && !!(forward || right)
  const speed = p.heal ? 2 : p.ads ? 3 : p.sprint ? 8 : 5
  const scale = dt * speed / Math.max(1, Math.hypot(forward, right))
  const sin = Math.sin(p.yaw), cos = Math.cos(p.yaw)
  move(game,p, (sin*forward + cos*right)*scale, (-cos*forward + sin*right)*scale)
  if (Math.hypot(p.x, p.z-(p.id ? -32 : 32)) > 4) p._advanced = true

  if (free && input.fire && p._cooldown <= EPS && p.mag > 0) {
    p._cooldown = .1
    p.mag--
    p._lastShot=game.time
    p._shotPending=true
    shoot(game, p, p.yaw, p.pitch)
  }
  interact(game, p, free && input.search && !input.fire, dt)
  if (p.reload && (p.reload -= dt) <= EPS) {
    const n = Math.min(30-p.mag, p.reserve)
    p.mag += n
    p.reserve -= n
    p.reload = 0
  }
  if (p.heal && (p.heal -= dt) <= EPS) {
    p.hp = Math.min(100, p.hp+50)
    p.meds--
    p.heal = 0
  }
  p.inExit = dist(p, EXITS[p.id]) <= EXIT_RADIUS+EPS
  p.extract = p.inExit && p.bag.length ? p.extract + dt/3 : 0
}

function tickBot(game,b,dt) {
  if (!b.hp) return
  if (b.reload) {
    b.reload=Math.max(0,b.reload-dt)
    if (b.reload<EPS) {
      b.reload=0
      b._rounds=30
      b._fireAt=Math.max(b._fireAt,game.time+.36)
    }
  }
  if (b.target==null) b._follow=false
  if (!advance(game,b,dt,visible,move)) {
    b.intent='patrol'
    b.pitch=0
    b._path=null
    if (b.id<=3 && game.time<10) {b.moving=false;return}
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
    b._fireAt=game.time+1.25+random(game)*.5
  }
  if (!enemy || !enemy.hp || b.reload || game.time<b._fireAt) return
  if (!enemy._advanced && game.time<(enemy._lastShot>0?PVP_GRACE+1.25:15)) return
  // Don't shoot through the other operator while bringing the muzzle up.
  // Keep tracking and moving, then reacquire a firing line before resuming.
  if(tuck(b,game)>.06) {
    b._follow=false
    b._fireAt=game.time+.16
    return
  }
  const d=dist(enemy,b)
  const yaw=Math.atan2(enemy.x-b.x,b.z-enemy.z)
  // Orders never confer aim. The observer must turn and recheck its own
  // line of sight from the position reached this tick before each shot.
  if (Math.cos(yaw-b.yaw)<.986 || !visible(b,enemy,d)) return
  // Short pairs separated by a readable break. The second round is still a
  // distinct observation and ray, so stepping behind cover cancels the pair.
  b._fireAt=game.time+(b._follow?1.19+random(game)*.72:.16)
  const error=random(game)<(b._follow?.42:.36) ? .16 : 1.25
  b._follow=!b._follow
  const offset=(random(game)<.5?-1:1)*Math.atan2(error,Math.max(1,d))
  shoot(game,b,yaw+offset,b.pitch)
  if(!b._follow)regroup(b)
  if (--b._rounds===0) {
    b.reload=1.6
    b._follow=false
    emit(game,b.id,'reload')
  }
}

function tick(game, inputs, dt) {
  game.time = Math.min(DURATION, game.time + dt)
  game.left = DURATION - game.time
  if (game.left < EPS) {
    game.time = DURATION
    game.left = 0
    for (const p of game.players) finish(game, p, 'timeout')
    return
  }
  while (game.events.length && game.events[0].t < game.time-1) game.events.shift()
  for (const p of game.players) tickPlayer(game, p, inputs[p.id] ?? {}, dt)
  coordinate(game,visible,emit)
  for (const bot of game.bots) tickBot(game, bot, dt)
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
  for (let i=0; i<steps; i++) {
    if (!game.players.some(p => p.status === 'alive')) break
    tick(game, inputs, seconds / steps)
  }
  return game
}
