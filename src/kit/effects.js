import * as T from 'three'

const UP = new T.Vector3(0, 1, 0)

// The same radial falloff gives the guards contact shadows and the flash
// its bright core. No external image, canvas or asset server is needed.
export function radialMap() {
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

// A bounded pool for bright short tracers, sparks and muzzle light. All
// streaks share one instanced draw. No physics or damage is decided here.
export function effects(world, map) {
  const glowMat = new T.SpriteMaterial({
    map, color: 0xffad38, blending: T.AdditiveBlending, depthWrite: false, fog: false,
  })
  const flares = Array.from({length: 8}, () => {
    const sprite = new T.Sprite(glowMat)
    world.add(sprite)
    sprite.visible = false
    return sprite
  })
  const casingMaterial=new T.MeshStandardMaterial({color:0xbf9048,roughness:.41,metalness:.56})
  const brass=new T.CylinderGeometry(.0046,.005,.024,8)
  const cases=Array.from({length:8},()=>{
    const mesh=new T.Mesh(brass,casingMaterial)
    mesh.visible=false
    world.add(mesh)
    return {mesh,v:new T.Vector3(),age:0}
  })
  const smoke=Array.from({length:6},()=>{
    const puff=new T.Sprite(new T.SpriteMaterial({map,color:0xe4e1d5,transparent:true,depthWrite:false}))
    puff.visible=false
    world.add(puff)
    return {puff,age:0}
  })
  const rotation=new T.Quaternion()
  let nextCase=0,nextCloud=0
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
    flare.userData.diameter = local ? .079 - ads * .060 : .43
    muzzle.getWorldQuaternion(rotation)
    const shell=cases[nextCase++%cases.length]
    const scale=local?.32:1
    shell.age=.39
    shell.mesh.scale.setScalar(local?.61*scale:scale)
    muzzle.parent.localToWorld(shell.mesh.position.set(.038,-.064,-.04))
    shell.v.set(1.61,1.55+Math.random()*.32,.27).multiplyScalar(scale).applyQuaternion(rotation)
    const cloud=smoke[nextCloud++%smoke.length]
    cloud.puff.position.copy(origin)
    cloud.size=scale
    cloud.age=.42
    for(let i=0;i<(local && ads>.7?3:5);i++){
      const a=i*Math.PI*.4+Math.random()*.27
      offset.set(Math.cos(a)*.041, Math.sin(a)*.027,-.064-Math.random()*.11)
        .applyQuaternion(rotation).multiplyScalar(scale)
      line(origin,offset,0xffbf56,(local&&ads>.7?.0038:.008)*scale,.054,false)
    }
    const end = new T.Vector3(e.x, e.y, e.z)
    dir.subVectors(end, origin)
    const length = dir.length()
    if (length > 1) {
      // Leave the near-camera part of the ray clear of the sight.
      offset.copy(origin).addScaledVector(dir, Math.min(.45, .85 / length))
      line(offset, dir.subVectors(end, offset), 0xffc25e, local && ads>.7?.004:.009, .056, false)
    }
    if (length < 90 && length > .7 && e.y > -.1) {
      for (let i = 0; i < (e.damage ? 10 : 5); i++) {
        dir.set(Math.random() - .5, Math.random() - .25, Math.random() - .5)
        dir.multiplyScalar(.98)
        line(end, dir, i % 3 ? 0xffb43e : 0xfff3c5, .011, .09 + Math.random() * .12, true)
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
    for(const obj of cases) {
      obj.mesh.visible=obj.age>0
      if(!obj.mesh.visible)continue
      obj.mesh.position.addScaledVector(obj.v,Math.min(dt,.065))
      obj.v.y-=dt*9.81*obj.mesh.scale.y
      obj.mesh.rotation.set(obj.age*13,obj.age*7,obj.age*21)
      obj.age-=dt
    }
    for(const obj of smoke) {
      obj.puff.visible=obj.age>0
      if(!obj.puff.visible)continue
      obj.puff.scale.setScalar((.19+(.42-obj.age)*1.33)*obj.size)
      obj.puff.material.opacity=obj.age*.44
      obj.puff.position.y+=dt*.36*obj.size
      obj.puff.position.x+=dt*.09*obj.size
      obj.age-=dt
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
