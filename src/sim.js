// The same fixed-step rules run in the browser and in the room server.
// Fields starting with _ are simulation details, never required by the view.
import { BLOCKS, BOUNDS, BOTS, CACHES, EXITS, EXIT_RADIUS } from './map.js'

export const EYE = 1.55
export const PVP_GRACE = 5
const DURATION = 180
const EPS = 1e-8
const COVER = BLOCKS.map(({x, z, w, d, h}) => ({
  x0: x-w/2, x1: x+w/2, z0: z-d/2, z1: z+d/2, h,
}))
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
    _cooldown: 0, _searchId: null, _advanced: false,
  }))
  const bots = BOTS.map(({x,z}, i) => ({
    id: i+2, x, z, yaw: i % 2 ? 0 : Math.PI, pitch: 0,
    hp: 100, moving: false, target: null, looted: false,
    _fireAt: 0, _lastSeen: null, _turnAt: 0, _strafe: i % 2 ? -1 : 1,
  }))
  const game = { time: 0, left: DURATION, players, bots, opened: [], events: [],
    _seed: seed >>> 0, _seq: 0 }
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
// enough to jump across a collider. Pickup props never block the lane.
function clear(x, z, radius = .36) {
  if (Math.max(Math.abs(x), Math.abs(z)) + radius > BOUNDS) return false
  for (const b of COVER) {
    if (x > b.x0-radius && x < b.x1+radius && z > b.z0-radius && z < b.z1+radius) return false
  }
  return true
}

function move(actor, dx, dz) {
  const {x,z} = actor
  if (clear(x+dx, z)) actor.x += dx
  if (clear(actor.x, z+dz)) actor.z += dz
  actor.moving = dist(actor, {x,z}) > EPS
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
      if (target.id >= 2) target.target = null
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
  move(p, (sin*forward + cos*right)*scale, (-cos*forward + sin*right)*scale)
  if (Math.hypot(p.x, p.z-(p.id ? -32 : 32)) > 4) p._advanced = true

  if (free && input.fire && p._cooldown <= EPS && p.mag > 0) {
    p._cooldown = .1
    p.mag--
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

function acquire(game, bot) {
  let best = null, closest = 29
  for (const p of game.players) {
    if (p.status !== 'alive' || (!p._advanced && game.time < 10)) continue
    const distance = dist(bot, p)
    if (distance > closest) continue
    const facing = (p.x-bot.x)*Math.sin(bot.yaw) - (p.z-bot.z)*Math.cos(bot.yaw)
    if (distance > 12 && facing < .32*distance && !p._cooldown && p.id !== bot.target) continue
    if (!visible(bot, p, distance)) continue
    best = p
    closest = distance
  }
  return best
}

function tickBot(game, b, dt) {
  if (!b.hp) return
  const enemy = acquire(game, b)
  const sentry = b.id <= 3 && game.time < 10
  if (!enemy) {
    b.target = null
    b.pitch = 0
    if (sentry) return
    // Check the last visible position briefly, then resume patrol.
    const last = b._lastSeen
    if (last && last.until > game.time && dist(b,last) > 1) {
      b.yaw = Math.atan2(last.x-b.x, b.z-last.z)
    } else if (b._turnAt <= game.time || !b.moving) {
      b.yaw = random(game)*Math.PI*2
      b._turnAt = game.time + 2 + random(game)*3
    }
    move(b, Math.sin(b.yaw)*1.35*dt, -Math.cos(b.yaw)*1.35*dt)
    return
  }

  if (b.target !== enemy.id) {
    b.target = enemy.id
    b._fireAt = game.time + 1.25 + random(game)*.5
    emit(game, b.id, 'alert', {target: enemy.id})
  }
  b._lastSeen = {x: enemy.x, z: enemy.z, until: game.time + 2.2}
  const distance = dist(enemy, b)
  const yaw = Math.atan2(enemy.x-b.x, b.z-enemy.z)
  if (!sentry) {
    if (b._turnAt <= game.time) {
      b._strafe *= -1
      b._turnAt = game.time + 1.1 + random(game)*1.9
    }
    const forward = distance > 12 ? 2.4 : distance < 5 ? -1.8 : 0
    const side = b._strafe * (distance > 12 ? .6 : 1.3)
    move(b, (Math.sin(yaw)*forward + Math.cos(yaw)*side)*dt,
      (-Math.cos(yaw)*forward + Math.sin(yaw)*side)*dt)
  }
  b.yaw = Math.atan2(enemy.x-b.x, b.z-enemy.z)
  b.pitch = Math.atan2(-.38, Math.max(1,dist(enemy,b)))
  if (game.time < b._fireAt || (!enemy._advanced && game.time < 15)) return
  b._fireAt = game.time + 1.25 + random(game)*.7
  // Deliberate misses are real rays. Cover and other players still matter.
  const error = random(game) < .68 ? .16 : 1.25
  const offset = (random(game) < .5 ? -1 : 1) * Math.atan2(error, Math.max(1,distance))
  shoot(game, b, b.yaw + offset, b.pitch)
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
