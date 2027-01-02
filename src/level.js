import { cargoCover, screenActors } from './cover.js'
import { barricade, freight, freightAtlas } from './freight.js'
import { rigging } from './rigging.js'
import { gantry } from './gantry.js'
import { quay, mooring } from './quayside.js'
import { traffic, fractures } from './paving.js'
import { puddles } from './apron.js'
import { ocean } from './ocean.js'
import { skyTexture, skySample } from './weather.js'
import { visibleTriangles, launchFaces, sunFaces, sunView, portView } from './static-faces.js'
import { headlands, launch, shoreMaterial } from './shore.js'
import { caseAtlas, caseUV, caseFinish } from './supply.js'
import { angleAt, drawCase, PIN_Y, PIN_Z, releaseAt } from './cases.js'
import { dockMaterial } from './dock-surface.js'
import * as T from 'three'
import { BLOCKS, CACHES, EXITS, EXIT_RADIUS, BOUNDS } from './map.js'

const PI = Math.PI, TAU = PI * 2
const up = new T.Vector3(0, 1, 0)
export const SUN = new T.Vector3(-37,21,-53)
const unitBox = new T.BoxGeometry()

// Bake fixed transforms into indexed meshes grouped by material. Large
// meshes can skip long runs of indices that fall outside the player view.
class Batch {
  shapes = new Map()
  section = 0
  nextSection(){this.section++}

  add(source, color, x, y, z, w, h, d, rotation, surface=0) {
    if (!this.shapes.has(source)) this.shapes.set(source, [])
    const transform = new T.Matrix4().compose(pos.set(x,y,z), rotation || identity, size.set(w,h,d))
    this.shapes.get(source).push({ transform, color, surface, section:this.section })
  }

  box(x, y, z, w, h, d, color, yaw = 0, surface=0) {
    this.add(unitBox, color, x, y, z, w, h, d, turn.setFromAxisAngle(up, yaw), surface)
  }

  beam(a, b, diameter, color) {
    const dir = new T.Vector3().subVectors(b, a)
    const length = dir.length()
    this.add(unitBox, color, (a.x+b.x)/2, (a.y+b.y)/2, (a.z+b.z)/2,
      diameter, length, diameter, turn.setFromUnitVectors(up, dir.normalize()))
  }

  mesh(material, groupBySection=false) {
    // A cargo door, its paint and its hardware share one range. Only
    // the index order changes. Keep the order of overlapping faces in
    // each section, and the original order for the reflection proxies
    // and the CPU renderer, which filter their own index buffers.
    const offsets=groupBySection?new Uint32Array(this.section+2):null
    let count = 0, indices = 0
    for (const [g,pieces] of this.shapes) {
      count += g.attributes.position.count*pieces.length
      indices += g.index.count*pieces.length
      if(offsets)for(const piece of pieces)offsets[piece.section+1]+=g.index.count
    }
    if(offsets)for(let i=1;i<offsets.length;i++)offsets[i]+=offsets[i-1]
    const g = new T.BufferGeometry()
    const attr = (name,n) => {
      const buffer = new T.BufferAttribute(new Float32Array(count*n),n)
      g.setAttribute(name,buffer)
      return buffer
    }
    const p = attr('position',3), n = attr('normal',3), c = attr('color',3)
    const stone = material.userData.coast ? attr('stone',1) : null
    const tex = material.map ? attr('uv',2) : null
    const finish = tex ? attr('finish',3) : null
    const panel = material.userData.supply && material.isMeshStandardMaterial ? attr('panelData',4) : null
    const idx = count>65535 ? new Uint32Array(indices) : new Uint16Array(indices)
    const normalMatrix = new T.Matrix3(), v = new T.Vector3()
    let base = 0, next = 0
    for (const [shape, pieces] of this.shapes) {
      const {position,normal,uv,color:tones} = shape.attributes
      for (const {transform,color,surface,section} of pieces) {
        normalMatrix.getNormalMatrix(transform)
        if(panel)size.setFromMatrixScale(transform)
        tint.set(color)
        for (let i=0; i<position.count; i++) {
          v.fromBufferAttribute(position,i).applyMatrix4(transform)
          p.setXYZ(base+i,v.x,v.y,v.z)
          v.fromBufferAttribute(normal,i).applyNormalMatrix(normalMatrix)
          n.setXYZ(base+i,v.x,v.y,v.z)
          if(tones)c.setXYZ(base+i,tint.r*tones.getX(i),tint.g*tones.getY(i),tint.b*tones.getZ(i))
          else c.setXYZ(base+i,tint.r,tint.g,tint.b)
          if (stone) stone.setX(base+i,shape.userData.rock?1:surface)
          if(material.userData.supply){
            const a=uv.getX(i),b=uv.getY(i)
            const patch=caseUV(color,normal.getX(i),normal.getY(i),normal.getZ(i))
            finish.setXYZ(base+i,a*2-1,b*2-1,color===0x91958c||color===0x777b76?1:0)
            if(panel){
              const w=normal.getX(i)?size.z:size.x,h=normal.getY(i)?size.z:size.y
              panel.setXYZW(base+i,w,h,caseFinish(color,normal.getY(i)),Math.min(.012,.3*Math.min(size.x,size.y,size.z)))
            }
            if(patch){
              const [x,y,w,h]=patch
              tex.setXY(base+i,(x+a*w)/1536,1-(y+(1-b)*h)/1536)
            }else tex.setXY(base+i,-1,-1)
          }else if(tex){
            const pressed=shape.userData.pressed
            finish.setXYZ(base+i,surface.kind||0,surface.side||0,pressed?position.getX(i):5)
            if(pressed||shape.userData.skin)tex.setXY(base+i,uv.getX(i),uv.getY(i))
            else if(surface.decal){
              const [x,y,w,h]=surface.decal
              tex.setXY(base+i,(x+uv.getX(i)*w)/2048,1-(y+(1-uv.getY(i))*h)/2048)
            }else tex.setXY(base+i,-1,-1)
          }
        }
        if(offsets)next=offsets[section]
        for (const i of shape.index.array) idx[next++] = i+base
        if(offsets)offsets[section]=next
        base+=position.count
      }
    }
    material.vertexColors=true
    g.setIndex(new T.BufferAttribute(idx,1))
    return new T.Mesh(g,material)
  }
}

const identity = new T.Quaternion(), turn = new T.Quaternion()
const pos = new T.Vector3(), size = new T.Vector3(), tint = new T.Color()

function randomStream(seed) {
  return () => {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0
    return seed / 4294967296
  }
}

function paintSurface() {
  return typeof document!=='undefined' ? document.createElement('canvas') : new OffscreenCanvas(1,1)
}

function painted(size, draw, low) {
  const canvas = paintSurface()
  canvas.width = canvas.height = size
  draw(canvas.getContext('2d'), size, randomStream(83), low)
  const map = new T.CanvasTexture(canvas)
  map.colorSpace = T.SRGBColorSpace
  map.anisotropy = low ? 1 : 5
  return map
}

function pavement(c, size, rand, low) {
  // The full apron is a single map. Contact shading lives in this texture,
  // so even devices without a shadow buffer keep the base of each stack legible.
  c.fillStyle = '#737978'
  c.fillRect(0, 0, size, size)
  const m = size / (BOUNDS*2)
  c.translate(size/2, size/2)
  c.scale(m,m)
  for (let x=-BOUNDS; x<BOUNDS; x+=6) for (let z=-BOUNDS; z<BOUNDS; z+=6) {
    c.fillStyle = 'rgba(50,52,48,' + rand()*.13 + ')'
    c.fillRect(x,z,6,6)
    c.strokeStyle = low?'#27272562':'#27272536'
    c.lineWidth = low?.029:.019
    c.strokeRect(x,z,6,6)
    c.strokeStyle = '#fcf2dd42'
    c.strokeRect(x+.037,z+.037,5.924,5.924)
  }
  for (let i=0; i<9500; i++) {
    c.fillStyle = i%2 ? '#3b37321b' : '#f9eace1b'
    c.fillRect((2*rand()-1)*BOUNDS,(2*rand()-1)*BOUNDS,rand()*.65,rand()*.11)
  }
  for (const x of [-39,-31,-17,0,17,31,39]) {
    c.fillStyle = '#2927230e'
    for (let i=0; i<23; i++) {
      const offset=rand()*1.45-.75, z=rand()*(2*BOUNDS-4)-BOUNDS, length=rand()*38
      for (const side of [-1,1]) c.fillRect(x+offset+side*1.25,z,.19,length)
    }
  }
  const white = '#fffbddd1', gold = '#e2a13b'
  for (const side of [-1,1]) {
    c.save()
    if (side < 0) c.rotate(PI)
    for (const x of [-3.63,3.48]) {
      c.fillStyle = gold
      c.fillRect(x,0,.15,31)
      c.fillRect(x<0?-3.37:3.325,0,.045,31)
      c.fillStyle = white
      for (let z=.5; z<31; z+=4) c.fillRect(x<0?-3.23:3.12,z,.11,1.35)
    }
    c.fillStyle = white
    for (const z of [3,15,25]) {
      c.fillRect(-.2,z,.4,1.55)
      c.beginPath()
      c.moveTo(-.83,z+.1); c.lineTo(.83,z+.1); c.lineTo(0,z-1.1)
      c.fill()
    }
    for (const x of [-9,9]) {
      c.fillStyle = white
      c.fillRect(x-4,31,8,.2)
      for (let i=-4; i<4; i++) {
        c.beginPath()
        c.moveTo(x+i,31.25); c.lineTo(x+i+.4,31.25)
        c.lineTo(x+i+1.4,32.25); c.lineTo(x+i+1,32.25)
        c.fill()
      }
    }
    c.fillStyle = gold
    const edge=BOUNDS-1
    c.fillRect(-edge,-edge,.24,edge*2)
    c.fillRect(-edge,-edge,edge*2,.24)
    // Broken stripes mark the outer return lane.
    for(let z=-edge;z<edge-2;z+=5)c.fillRect(edge-1.3,z,.12,2)
    c.restore()
  }
  traffic(c,rand)
  fractures(c,rand)
  for (const {x,z} of EXITS) {
    c.fillStyle = '#29454e99'
    c.strokeStyle = white
    c.lineWidth = .13
    c.setLineDash([1.5,.47])
    c.beginPath(); c.arc(x,z,3,0,TAU); c.fill(); c.stroke()
    c.fillStyle = white
    c.fillRect(x-1,z-1,2,.24); c.fillRect(x-1,z+.76,2,.24)
    c.fillRect(x-.12,z-1,.24,2)
  }
  const footprints = [...BLOCKS,...CACHES.map(a=>({...a,w:1.25,d:.8,h:.76}))]
  if (low) {
    // Project each prism along the sunlight onto the pavement. A single fill
    // prevents overlapping silhouettes from darkening a shared patch twice.
    c.beginPath()
    for (const {x,z,w,d,h} of footprints) {
      const dx=-h*SUN.x/SUN.y, dz=-h*SUN.z/SUN.y
      const left=x-w/2, right=x+w/2, near=z-d/2, far=z+d/2
      c.moveTo(left,near)
      c.lineTo(left,far)
      c.lineTo(left+dx,far+dz)
      c.lineTo(right+dx,far+dz)
      c.lineTo(right+dx,near+dz)
      c.lineTo(right,near)
      c.closePath()
    }
    c.fillStyle = '#061a2b7e'
    c.fill()
  }
  for (const {x,z,w,d} of footprints) {
    for (let i=1; i<=7; i++) {
      const t=.014*i*i
      c.fillStyle = '#13131829'
      c.fillRect(x-w/2-t,z-d/2-t,w+2*t,d+2*t)
    }
  }
  // A tiled grain layer avoids reading the entire 2048px apron back from GPU.
  const grain = paintSurface()
  grain.width = grain.height = 256
  const paint = grain.getContext('2d')
  const pixels = paint.createImageData(256,256)
  for (let i=0; i<pixels.data.length; i+=4) {
    pixels.data[i]=pixels.data[i+1]=pixels.data[i+2]=rand()*255
    pixels.data[i+3]=31
  }
  paint.putImageData(pixels,0,0)
  c.resetTransform()
  c.fillStyle = c.createPattern(grain,'repeat')
  c.fillRect(0,0,size,size)
}

// The lighting volume is fixed in direction, even when the observer moves.
function sky(image,finish) {
  const bank=skyTexture(image)
  const random = randomStream(644)
  const bytes = Uint8Array.from({ length: 256*256 }, () => random()*256)
  const noise = new T.DataTexture(bytes,256,256,T.RedFormat)
  noise.wrapS = noise.wrapT = T.RepeatWrapping
  noise.magFilter = T.LinearFilter
  noise.minFilter = T.LinearMipmapLinearFilter
  noise.generateMipmaps = true
  noise.needsUpdate = true
  const material = new T.ShaderMaterial({
    side: T.BackSide, depthWrite: false,
    uniforms: { overcast:{value:bank}, hasBank:{value:!!image}, cloudBloom:{value:finish?.glow} },
    vertexShader: `
      varying vec3 dir;
      void main() {
        dir = position;
        gl_Position = (projectionMatrix * vec4(mat3(viewMatrix) * dir,1.)).xyww;
      }
    `,
    fragmentShader: `
      varying vec3 dir;
      ${skySample}
      uniform sampler2D cloudBloom;
      void main() {
        vec3 ray=normalize(dir);
        vec3 color=skyColor(ray);
        ${finish && image?`
          vec2 uv=vec2(atan(ray.x,-ray.z)*.15915494309+.5,
            (1.5707963268-asin(clamp(ray.y,-1.,1.)))/1.6757963268);
          float glow=texture2D(cloudBloom,uv).r;
          color+=vec3(.186,.118,.067)*glow;
        `:''}
        gl_FragColor=vec4(color,1.);
        #include <colorspace_fragment>
      }
    `
  })
  const dome = new T.Mesh(new T.SphereGeometry(1,16,8), material)
  dome.name='Cloud bank'
  dome.frustumCulled = false
  dome.renderOrder = 5
  return { dome, noise, bank }
}

function coast(batch,low) {
  const lines=rigging()
  headlands(batch,low,randomStream(358))
  quay(batch,low)
  for(const sign of [1,-1]){
    batch.nextSection()
    gantry(batch,-24*sign,-(BOUNDS+12)*sign,sign===1?-.15:PI-.15,sign===1?0xb94729:0xb45532,low,false,lines)
    batch.nextSection()
    gantry(batch,(BOUNDS+13)*sign,2*sign,-sign*PI*.5,sign===1?0xc7862f:0x416870,low,true,lines)
  }
  return lines.build()
}

function lootCase(batch, {x,z}, lidMaterial,id) {
  const side = z>0?1:-1
  const lid = new Batch(), latch = new Batch()
  drawCase(batch,lid,latch,x,z,id)
  const mesh = lid.mesh(lidMaterial)
  const clasps = latch.mesh(lidMaterial)
  clasps.position.set(0,PIN_Y,PIN_Z)
  clasps.name = 'Releases'
  clasps.receiveShadow = true
  mesh.add(clasps)
  mesh.position.set(x,.61,z-side*.4)
  mesh.rotation.order = 'YXZ'
  mesh.rotation.y = side===1 ? 0 : PI
  mesh.receiveShadow = true
  return {lid:mesh,clasps}
}

function exitBeacon({x,z}) {
  const signal = new T.Group()
  signal.userData.navigation=true
  signal.position.set(x,.025,z)
  const ring = new T.Mesh(new T.RingGeometry(EXIT_RADIUS-.21,EXIT_RADIUS,64),
    new T.MeshBasicMaterial({ color: 0x44ffac, side: T.DoubleSide }))
  ring.rotation.x = -PI/2
  signal.add(ring)
  const glow = new T.Mesh(new T.CylinderGeometry(EXIT_RADIUS,EXIT_RADIUS,2.35,48,1,true),
    new T.ShaderMaterial({
      side: T.DoubleSide, transparent: true, depthWrite: false,
      vertexShader: `
        varying vec2 tex;
        void main() {
          tex = uv;
          gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.);
        }
      `,
      fragmentShader: `
        varying vec2 tex;
        void main() {
          float alpha=pow(1.-tex.y,3.)*(.5+step(.975,fract(tex.x*32.))*.49);
          gl_FragColor = vec4(.025,1.,.51,alpha);
          #include <colorspace_fragment>
        }
      `
    }))
  signal.add(glow)
  const chevrons = new Batch()
  for (const k of [-1,1]) for (const h of [0,.72]) {
    chevrons.beam(new T.Vector3(0,h,0),new T.Vector3(k*.95,h+.51,0),.23,0x32ff99)
  }
  const arrow = chevrons.mesh(new T.MeshBasicMaterial({ fog:false, transparent:true, depthWrite:false }))
  signal.add(arrow)
  return { signal, arrow, ring }
}

export function createLevel(scene, low=false, software=false, image=null, crisp=false, finish=null) {
  const root = new T.Group()
  const previousFog = scene.fog
  const {dome,noise,bank} = sky(image,finish)
  root.add(dome)
  scene.add(root)
  scene.fog = new T.Fog(0x789396,17,139)
  const sun = new T.DirectionalLight(0xffc287,3.77)
  sun.position.copy(SUN)
  sun.castShadow = true
  Object.assign(sun.shadow.camera, { left:-61, right:61, top:61, bottom:-61, near:1, far:147 })
  sun.shadow.camera.updateProjectionMatrix()
  sun.shadow.mapSize.setScalar(software?1024:2048)
  sun.shadow.normalBias = .035
  sun.shadow.bias = -.00028
  sun.shadow.autoUpdate = false
  sun.shadow.needsUpdate = true
  const bounce=new T.DirectionalLight(0xc4e9ff,.89)
  bounce.position.set(18,21,32)
  const hemi=new T.HemisphereLight(0xbddbec,0xa4a39c,1.38)
  root.add(hemi,bounce,sun)

  // The static light rig lets the light renderer shade flat dock panels at
  // their vertices. High quality also accounts for the static shadow map.
  const wet=puddles(bank,low,software)
  const dock=(surface,config)=>dockMaterial(surface,noise,config,low?[hemi,sun,bounce]:null,wet.uniforms,software,finish)
  const sheet=low?(crisp?1536:1024):2048
  const floor = new T.Mesh(new T.PlaneGeometry(2*BOUNDS,2*BOUNDS),
    dock('road',{map:painted(sheet,pavement,low)}))
  floor.rotation.x = -PI/2
  floor.receiveShadow = true
  const water=ocean(bank,low),sea=water.mesh
  root.add(floor,sea)

  // The mirrored yard exceeds the software renderer's 184k vertices per
  // mesh. Keep each block intact and share the atlas across both halves.
  const yard = software && low ? [new Batch(), new Batch()] : [new Batch()]
  const horizon = new Batch(), cases = new Batch()
  let serial=0
  BLOCKS.forEach((block,index)=>{
    const cargo=yard[Math.floor(index*yard.length/BLOCKS.length)]
    cargo.nextSection()
    if (block.type==='wall') barricade(cargo,block,low)
    else for (let i=0; i<Math.round(block.h/3.05); i++) freight(cargo,block,i,serial++,low)
  })
  const stays=coast(horizon,low)
  wet.connect(floor,dome,horizon,new Batch(),SUN)
  const plain = shoreMaterial(noise,bank)
  const enamel = dock('enamel',{map:painted(sheet,freightAtlas,low)})
  const holds = yard.map((batch,index)=>{
    const mesh=batch.mesh(enamel,!software)
    mesh.name=index?'Freight mirror':'Freight'
    mesh.castShadow=mesh.receiveShadow=true
    if(software && low)mesh.renderOrder=-3
    return mesh
  })
  const far=horizon.mesh(plain,!software)
  far.name='Shore'
  far.castShadow=far.receiveShadow=!low
  root.add(...holds,far,stays)
  if(software && low)far.renderOrder=3
  const ferry=launch(new Batch(),noise,bank,low)
  const boats=[ferry,ferry.clone()]
  for(const [i,boat] of boats.entries()) {
    const sign=i===0?1:-1
    boat.position.set(-sign*4.03,-1.05,-sign*(BOUNDS+7.6))
    boat.rotation.y=(i===0?0:PI)-.315
    boat.receiveShadow=boat.castShadow=!low
    boat.name='Pilot boat'
    root.add(boat)
  }
  if(software && low){
    const {submit,restore}=launchFaces(ferry.geometry)
    for(const boat of boats){
      boat.onBeforeRender=submit
      boat.onAfterRender=restore
    }
  }
  // The launch and the moving lines share their steel finish. Compile
  // terrain branches only on the pass that actually draws the shore.
  if(software && low)ferry.material.defines={...ferry.material.defines,PILOT_ONLY:1}
  const lines=mooring(boats,software && low?ferry.material:plain,low)
  root.add(lines.mesh)
  water.connect([dome,far,stays,lines.mesh,...boats],[hemi,bounce,sun],software?far:null)
  const crate=dock('metal',{map:painted(low&&!crisp?768:1536,caseAtlas,low)})
  crate.userData.supply=true
  const caches = CACHES.map((cache,id) => lootCase(cases,cache,crate,id))
  const lids = caches.map(cache => cache.lid)
  const boxes = cases.mesh(crate)
  boxes.name='Supply cases'
  boxes.castShadow = boxes.receiveShadow = true
  root.add(boxes,...lids)
  const exits = EXITS.map(exitBeacon)
  for (const exit of exits) root.add(exit.signal)

  if(software)root.traverse(o=>{
    if(o.material?.map)o.material.map.anisotropy=1
  })
  if(software && low){
    dome.material.userData.skyNoise=noise
    for(const o of [...holds,far,boxes,floor])o.userData.fixed=true
  }
  if(!software && !low){
    sun.updateWorldMatrix(true,false)
    sun.shadow.updateMatrices(sun)
    for(const mesh of [...holds,far,boxes])sunFaces(mesh,sun)
  }
  if(!software){
    for(const mesh of holds)portView(mesh)
    portView(far)
  }
  let cull
  const releaseSun=(!low && !software)?sunView(scene,sun,BOUNDS,cargoCover(BLOCKS)):null
  const screen=software?null:screenActors(scene,BLOCKS,low?null:sun)
  const opens = lids.map(()=>null)
  return {
    prepareWater(renderer,raster){
      root.updateMatrixWorld()
      water.prepare(renderer,raster && (()=>raster(far)))
    },
    restoreWater:water.restore,
    reflectActors(list){wet.actors(list);screen?.actors(list)},
    prepare(camera){
      if(!software)return
      cull??=[...holds,far,boxes].map(visibleTriangles)
      for(const submit of cull)submit(camera)
    },
    separateBackdrop(layer) {
      if(software)cull??=[...holds,far,boxes].map(visibleTriangles)
      // Lids and exit beacons still animate even when the camera is steady.
      for (const child of root.children) {
        if (child.isLight) child.layers.enable(layer)
        else if (child.isMesh && child!==sea && child!==stays && child!==lines.mesh && !lids.includes(child) && !boats.includes(child)) child.layers.set(layer)
      }
    },
    animateShadows() {
      // Software uses the static pier map plus projected character shadows.
      // Hardware renders the moving casters in the sun pass as well.
      sun.shadow.autoUpdate=!low && !software
      sun.shadow.normalBias=.022
    },
    update(seconds, opened, activeExitIndex, openedAt, throughGlass=0, player, fall=0) {
      water.update(seconds)
      for(const [i,boat] of boats.entries()) {
        const t=seconds*1.47+i*PI
        boat.position.y=-1.05+.071*Math.sin(t)
        boat.rotation.z=.012*Math.sin(t+.56)
      }
      lines.update()
      caches.forEach(({lid,clasps},i)=>{
        if(openedAt?.[i]!=null)opens[i]=openedAt[i]
        else if(opened.has(i))opens[i] ??= seconds
        else opens[i]=null
        const angle=angleAt(seconds,opens[i])
        // Most of a closed lid's footprint is already in the fixed case
        // shadow. Add a moving caster once the tray is uncovered.
        if(finish && angle!==lid.rotation.x){
          lid.castShadow=angle!==0
          sun.shadow.needsUpdate=true
        }
        lid.rotation.x=angle
        clasps.rotation.x=releaseAt(seconds,opens[i])
      })
      exits.forEach(({signal,arrow,ring},i)=>{
        signal.visible = activeExitIndex==null || i===activeExitIndex
        // Fade the overhead signal before its projection runs behind the
        // timer. The physical boundary and the distance cue remain visible.
        const distance=player?Math.hypot(player.x-signal.position.x,player.z-signal.position.z):Infinity
        const opacity=(1-throughGlass)*T.MathUtils.smoothstep(distance,12,18)*(1-T.MathUtils.smoothstep(fall,0,.29))
        arrow.visible = opacity>0
        arrow.material.opacity = opacity
        arrow.position.y = 6.2+.16*Math.sin(seconds*3.5)
        // Pulse the light, never the boundary used by the simulation.
        ring.material.color.g = .88+.12*Math.cos(seconds*4)
      })
    },
    dispose() {
      scene.remove(root)
      scene.fog = previousFog
      const materials = new Set(), geometries = new Set()
      root.traverse(obj=>{
        if (obj.geometry) geometries.add(obj.geometry)
        if (obj.material) materials.add(obj.material)
      })
      for (const geometry of geometries) geometry.dispose()
      for (const material of materials) {
        material.map?.dispose()
        material.dispose()
      }
      noise.dispose()
      finish?.dispose()
      water.dispose()
      wet.dispose()
      bank.dispose()
      image?.close()
      screen?.dispose()
      releaseSun?.()
      sun.shadow.dispose()
    }
  }
}
