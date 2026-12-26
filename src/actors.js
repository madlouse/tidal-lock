import * as T from 'three'
import { guard, rifle } from './models.js'

const { sin, cos, PI } = Math
const smooth = T.MathUtils.smoothstep
const lerp = T.MathUtils.lerp
const UP = new T.Vector3(0, 1, 0)

// The same radial falloff gives the guards contact shadows and the flash
// its bright core. No external image, canvas or asset server is needed.
function radialMap() {
  const size = 64, bytes = new Uint8Array(size * size * 4).fill(255)
  for (let i = 0; i < size * size; i++) {
    const u = (i % size + 0.5) / 32 - 1, v = (Math.floor(i / size) + 0.5) / 32 - 1
    bytes[i * 4 + 3] = 255 * Math.max(0, 1 - u*u - v*v) ** 2
  }
  const texture = new T.DataTexture(bytes, size, size)
  texture.magFilter = texture.minFilter = T.LinearFilter
  texture.needsUpdate = true
  return texture
}

function viewWeapon(camera, low) {
  const material = low ? new T.MeshLambertMaterial({
    vertexColors: true, fog: false,
  }) : new T.MeshPhongMaterial({
    vertexColors: true, specular: 0x555b60, shininess: 32, fog: false,
  })
  material.userData.low = low
  const gun = rifle(material)
  // A short, proportionally scaled viewmodel avoids poking through cover
  // at the player's .36 m collision limit. The sight itself is open.
  const mount = new T.Group()
  mount.scale.setScalar(.30)
  mount.add(gun.root)
  camera.add(mount)

  const glass = new T.Mesh(new T.CircleGeometry(46, 8, PI / 8), new T.MeshBasicMaterial({
    color: 0x41c9d6, transparent: true, opacity: .105, depthWrite: false, fog: false,
  }))
  glass.position.set(0, 126, 10)
  gun.root.add(glass)
  const dotMaterial = new T.MeshBasicMaterial({
    vertexColors: true, depthTest: false, depthWrite: false, fog: false, transparent: true,
  })
  const dotShape = new T.CircleGeometry(.00059, 16)
  const colors = new Float32Array(dotShape.attributes.position.count * 3)
  colors.set([1, .64, .23])
  for (let i = 1; i < colors.length / 3; i++) colors.set([.31, .002, 0], i * 3)
  dotShape.setAttribute('color', new T.BufferAttribute(colors, 3))
  const dot = new T.Mesh(dotShape, dotMaterial)
  const rim = new T.Mesh(new T.RingGeometry(.00039, .00059, 16),
    new T.MeshBasicMaterial({color: 0x180908, depthTest: false, depthWrite: false, fog: false, transparent: true}))
  rim.renderOrder = 11
  dot.add(rim)
  dot.renderOrder = 10
  dot.position.z = -.074
  camera.add(dot)

  let kick = 0, stride = 0, pace = 0
  function update(dt, t, p, ads, shot) {
    kick = shot ? 1 : kick * Math.exp(-dt * 31)
    pace = T.MathUtils.damp(pace, p.moving ? p.sprint ? 1.6 : 1 : 0, 14, dt)
    stride += dt * 10 * Math.max(.65, pace)
    const r = p.reload ? 1 - p.reload / 1.6 : 0
    const reload = smooth(r, 0, .2) - smooth(r, .77, 1)
    const lower = Math.max(p.heal ? Math.min(1, p.heal * 4, (2-p.heal)*4) : 0, sin(p.search * PI))
    const zoom = ads * (1 - reload) * (1 - lower)
    const loose = 1 - zoom
    const bob = loose * (sin(2 * t) * .002 + pace * .008 * sin(stride * 2))
    const side = Math.min(1, camera.aspect * .94)
    const recoil = kick * (1 - zoom * .84)
    gun.root.position.set(
      loose * (.165 * side + .014 * pace * cos(stride)) + reload * .015,
      -.126 - loose * .106 + bob - lower * .24 + reload * .038,
      -.38 + loose * .073 + recoil * .034 - reload * .11,
    )
    gun.root.rotation.set(
      loose * .165 + recoil * .062 - lower * .34 + reload * .28,
      loose * .19 * side + reload * .29,
      -loose * .055 + reload * .92 + bob * 1.4, 'YXZ',
    )
    dot.visible = zoom > .9

    // Support hand leaves the fore-end, draws the magazine out, reseats
    // it and returns. Timing follows the authoritative reload countdown.
    const grab = smooth(r, .03, .22) - smooth(r, .72, .93)
    const pull = smooth(r, .24, .44) - smooth(r, .49, .69)
    gun.mag.position.set(-pull * 30, -pull * 278, -pull * 37)
    gun.left.position.set(-45, lerp(-27, -98, grab), lerp(-282, -98, grab)).add(gun.mag.position)
  }
  return { mount, muzzle: gun.muzzle, dot, update }
}

function fighter(model, shadowMat, pickupMat) {
  const root = model.clone()
  const [body, arms, left, right] = root.children
  const shadow = new T.Mesh(new T.PlaneGeometry(1, 1), shadowMat)
  shadow.rotation.order = 'YXZ'
  shadow.rotation.x = -PI / 2
  const pickup = new T.Mesh(new T.OctahedronGeometry(.088), pickupMat)
  let walk = 0, stride = 0, hit = 0, kick = 0, fall = 0

  function update(dt, t, a) {
    root.visible = shadow.visible = !a.status || a.status === 'alive' || a.status === 'dead'
    const dead = a.hp <= 0
    fall = dead ? Math.min(1, fall + dt * 2.35) : 0
    const prone = smooth(fall, 0, 1)
    const moving = a.moving && !dead
    walk = T.MathUtils.damp(walk, moving ? 1 : 0, 18, dt)
    stride += dt * (a.sprint ? 16 : a.status ? 11 : 7)
    hit *= Math.exp(-dt * 12)
    kick *= Math.exp(-dt * 30)
    const bob = walk * (1 - Math.cos(stride * 2)) * 16
    const lean = .84 * sin(prone * PI / 2)
    const ground = .30 * prone - .05 * sin(PI * prone) ** .7
    root.position.set(a.x + sin(a.yaw) * lean, ground, a.z - cos(a.yaw) * lean)
    root.rotation.set(prone * PI / 2 + hit * .047 * (1 - prone), -a.yaw, 0, 'YXZ')
    body.position.y = -bob
    const raise = a.reload || a.heal || (a.id >= 2 && a.target == null) ? -.24 : 0
    arms.rotation.x = (a.pitch + raise) * (1 - prone) + kick * .057 - prone * .45
    arms.position.set(0, 1384 - bob, kick * 43)
    function pose(leg, dir) {
      const swing = walk * Math.max(0, cos(stride) * dir)
      const thigh = .12 + walk * sin(stride) * dir * .32 + dir * .04 + .25 * swing
      const bend = -.265 - 1.04 * swing
      const shin = thigh + bend
      // Project the knee and rounded boot onto world Y. Plant one sole
      // while the trailing leg bends and clears the ground on its swing.
      const reach = 396*cos(thigh) - 30*sin(thigh) + 440*cos(shin)
        - 43*sin(shin) + 126*Math.abs(sin(shin))
      leg.position.y = lerp(reach*cos(.055) + 55*sin(.055) + 29 + 68*swing, 862, prone)
      leg.rotation.x = lerp(thigh, -.176 + dir * .048, prone)
      leg.rotation.z = dir * (.055 + .19 * prone)
      leg.children[0].rotation.x = lerp(bend, -.17, prone)
    }
    pose(left, -1)
    pose(right, 1)
    shadow.position.set(a.x, .019, a.z)
    shadow.scale.set(1.17 + prone * .16, .89 + prone * 1.76, 1)
    shadow.rotation.y = -a.yaw
    pickup.visible = fall === 1 && a.id >= 2 && !a.looted
    pickup.position.set(a.x, .79 + .06 * sin(t * 4), a.z)
    pickup.rotation.y = t * 3
  }
  return {
    root, shadow, pickup, muzzle: arms.children[0], update,
    fire() { kick = 1 }, impact() { hit = 1 },
  }
}

// A bounded pool for bright short tracers, sparks and muzzle light. All
// streaks share one instanced draw. No physics or damage is decided here.
function effects(world, map) {
  const glowMat = new T.SpriteMaterial({
    map, color: 0xffad38, blending: T.AdditiveBlending, depthWrite: false, fog: false,
  })
  const flares = Array.from({length: 8}, () => {
    const sprite = new T.Sprite(glowMat)
    world.add(sprite)
    sprite.visible = false
    return sprite
  })
  const rays = new T.InstancedMesh(new T.CylinderGeometry(.6, 1, 1, 4),
    new T.MeshBasicMaterial({ transparent: true, depthWrite: false, blending: T.AdditiveBlending }), 112)
  rays.frustumCulled = false
  rays.instanceMatrix.setUsage(T.DynamicDrawUsage)
  world.add(rays)
  const records = Array.from({length: rays.count}, () => ({
    ttl: 0, start: new T.Vector3(), delta: new T.Vector3(), color: new T.Color(),
  }))
  const scratch = new T.Object3D(), dir = new T.Vector3(), offset = new T.Vector3()
  let next = 0
  function line(start, delta, color, size, duration, spark) {
    const entry = records[next++ % records.length]
    entry.start.copy(start)
    entry.delta.copy(delta)
    entry.size = size
    entry.ttl = entry.duration = duration
    entry.spark = spark
    entry.color.set(color)
  }
  function fire(e, muzzle, local, ads) {
    const flare = flares[e.who]
    const origin = muzzle.getWorldPosition(flare.position)
    flare.userData.ttl = .055
    flare.userData.diameter = local ? .095 - ads * .06 : .95
    const end = new T.Vector3(e.x, e.y, e.z)
    dir.subVectors(end, origin)
    const length = dir.length()
    if (length > 1) {
      // Leave the near-camera part of the ray clear of the sight.
      offset.copy(origin).addScaledVector(dir, Math.min(.45, .85 / length))
      line(offset, dir.subVectors(end, offset), 0xffc25e, .012, .056, false)
    }
    if (length < 90 && length > .7 && e.y > -.1) {
      for (let i = 0; i < (e.damage ? 10 : 5); i++) {
        dir.set(Math.random() - .5, Math.random() - .25, Math.random() - .5)
        dir.multiplyScalar(.98)
        line(end, dir, i % 3 ? 0xffb43e : 0xfff3c5, .024, .09 + Math.random() * .12, true)
      }
    }
  }
  function update(dt) {
    for (const sprite of flares) {
      const data = sprite.userData
      sprite.visible = data.ttl > 0
      if (sprite.visible) {
        sprite.scale.setScalar(data.diameter * data.ttl / .055)
        data.ttl -= dt
      }
    }
    let count = 0
    for (const ray of records) {
      if (ray.ttl <= 0) continue
      const t = 1 - ray.ttl / ray.duration, radius = ray.size * (1 - t)
      scratch.position.copy(ray.start).addScaledVector(ray.delta, ray.spark ? t : .5)
      if (ray.spark) scratch.position.y -= t*t * .15
      scratch.quaternion.setFromUnitVectors(UP, dir.copy(ray.delta).normalize())
      scratch.scale.set(radius, ray.delta.length() * (ray.spark ? .3 : 1), radius)
      scratch.updateMatrix()
      rays.setMatrixAt(count, scratch.matrix)
      rays.setColorAt(count++, ray.color)
      ray.ttl -= dt
    }
    rays.count = count
    rays.visible = count > 0
    if (count) rays.instanceMatrix.needsUpdate = rays.instanceColor.needsUpdate = true
  }
  return { update, fire }
}

export function createActors(scene, camera, { low = false } = {}) {
  const world = new T.Group()
  scene.add(world)
  const gun = viewWeapon(camera, low)
  const map = radialMap()
  const fx = effects(world, map)
  const fabric = new T.MeshLambertMaterial({ vertexColors: true })
  fabric.userData.low = low
  const shadow = new T.MeshBasicMaterial({
    color: 0x0d1820, transparent: true, map, depthWrite: false, opacity: .65,
  })
  const pickup = new T.MeshBasicMaterial({ color: 0xffc347, wireframe: true })
  const models = [], instances = []
  function update(dt, state, playerIndex, ads, events = []) {
    const self = state.players[playerIndex]
    let localShot = false
    for (const a of [...state.players, ...state.bots]) {
      if (a.id === playerIndex || instances[a.id]) continue
      const human = a.id < 2, kind = Number(human)
      models[kind] ??= guard(fabric, human)
      const unit = instances[a.id] = fighter(models[kind], shadow, pickup)
      world.add(unit.root, unit.shadow, unit.pickup)
    }
    for (const e of events) {
      if (e.type !== 'shot') continue
      if (e.who === playerIndex) localShot = true
      else instances[e.who]?.fire()
      instances[e.target]?.impact()
    }
    gun.update(dt, state.time, self, ads, localShot)
    for (const a of state.players) instances[a.id]?.update(dt, state.time, a)
    for (const a of state.bots) instances[a.id].update(dt, state.time, a)
    for (const e of events) {
      if (e.type !== 'shot') continue
      const local = e.who === playerIndex
      fx.fire(e, local ? gun.muzzle : instances[e.who].muzzle, local, ads)
    }
    fx.update(dt)
  }
  function dispose() {
    const resources = new Set([map, fabric, shadow, pickup])
    for (const node of [world, gun.mount, gun.dot]) {
      node.removeFromParent()
      node.traverse(object => {
        if (object.geometry && !object.isSprite) resources.add(object.geometry)
        if (object.material) resources.add(object.material)
        if (object.isInstancedMesh) resources.add(object)
      })
    }
    for (const resource of resources) resource.dispose()
  }
  return { update, dispose }
}
