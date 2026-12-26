import { headlands, launch, shoreMaterial } from './shore.js'
import { dockMaterial } from './dock-surface.js'
import * as T from 'three'
import { BLOCKS, CACHES, EXITS, EXIT_RADIUS, BOUNDS } from './map.js'

const PI = Math.PI, TAU = PI * 2
const up = new T.Vector3(0, 1, 0)
export const SUN = new T.Vector3(-37,32,-53)
const unitBox = new T.BoxGeometry(), plane = new T.PlaneGeometry()
const pole = new T.CylinderGeometry(.5, .5, 1, 10)
const iron = 0x273944, trim = 0xc8c6b5, safety = 0xeea538

// One indexed draw per material. Baking fixed transforms once avoids thousands
// of tiny instance transforms on drivers with limited instancing support.
class Batch {
  shapes = new Map()

  add(source, color, x, y, z, w, h, d, rotation) {
    if (!this.shapes.has(source)) this.shapes.set(source, [])
    const transform = new T.Matrix4().compose(pos.set(x,y,z), rotation || identity, size.set(w,h,d))
    this.shapes.get(source).push({ transform, color })
  }

  box(x, y, z, w, h, d, color, yaw = 0) {
    this.add(unitBox, color, x, y, z, w, h, d, turn.setFromAxisAngle(up, yaw))
  }

  beam(a, b, diameter, color) {
    const dir = new T.Vector3().subVectors(b, a)
    const length = dir.length()
    this.add(unitBox, color, (a.x+b.x)/2, (a.y+b.y)/2, (a.z+b.z)/2,
      diameter, length, diameter, turn.setFromUnitVectors(up, dir.normalize()))
  }

  mesh(material) {
    let count = 0, indices = 0
    for (const [g,pieces] of this.shapes) {
      count += g.attributes.position.count*pieces.length
      indices += g.index.count*pieces.length
    }
    const g = new T.BufferGeometry()
    const attr = (name,n) => {
      const buffer = new T.BufferAttribute(new Float32Array(count*n),n)
      g.setAttribute(name,buffer)
      return buffer
    }
    const p = attr('position',3), n = attr('normal',3), c = attr('color',3)
    const stone = material.userData.coast ? attr('stone',1) : null
    const tex = material.map ? attr('uv',2) : null
    const idx = count>65535 ? new Uint32Array(indices) : new Uint16Array(indices)
    const normalMatrix = new T.Matrix3(), v = new T.Vector3()
    let base = 0, next = 0
    for (const [shape, pieces] of this.shapes) {
      const {position,normal,uv,color:tones} = shape.attributes
      for (const {transform,color} of pieces) {
        normalMatrix.getNormalMatrix(transform)
        tint.set(color)
        for (let i=0; i<position.count; i++) {
          v.fromBufferAttribute(position,i).applyMatrix4(transform)
          p.setXYZ(base+i,v.x,v.y,v.z)
          v.fromBufferAttribute(normal,i).applyNormalMatrix(normalMatrix)
          n.setXYZ(base+i,v.x,v.y,v.z)
          if(tones)c.setXYZ(base+i,tint.r*tones.getX(i),tint.g*tones.getY(i),tint.b*tones.getZ(i))
          else c.setXYZ(base+i,tint.r,tint.g,tint.b)
          if (stone) stone.setX(base+i,shape.userData.rock?1:0)
          if (tex) tex.setXY(base+i,uv.getX(i),uv.getY(i))
        }
        for (const i of shape.index.array) idx[next++] = i+base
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

function weather(c, size, rand) {
  const g = c.createLinearGradient(0, 0, 0, size)
  for (const [at, color] of [[0,'#dbd5d0'], [.1,'#ffffff'], [.75,'#f8f6f3'], [1,'#b4aea7']])
    g.addColorStop(at, color)
  c.fillStyle = g
  c.fillRect(0, 0, size, size)
  c.fillStyle = '#755c4026'
  for (let i=0; i<700; i++) {
    const x=rand()*size, y=rand()*size
    c.fillRect(x, y, rand()*3, rand()*6)
    if (i<125) c.fillRect(x, rand()>.5 ? 0 : size, rand()*4, (rand()-.5)*130)
  }
}

function freightLabel(c, s, rand) {
  c.fillStyle = '#f5f6ed'
  c.font = '900 italic 142px sans-serif'
  c.fillText('T / L', 12, 196)
  c.font = 'bold 39px monospace'
  c.fillText('PORT  LOGISTICS', 20, 256)
  c.fillRect(22, 279, 354, 6)
  c.font = 'bold 24px monospace'
  c.fillText('TLU 980461  4  |  22 G1', 20, 322)
  for (let i=0; i<39; i++) c.fillRect(24+i*6, 342, 1+rand()*4, 32)
  for (let i=0; i<2700; i++) c.clearRect(rand()*s, rand()*s, rand()*9, rand()*4)
}

function pavement(c, size, rand, low) {
  // The full apron is a single map. Contact shading lives in this texture,
  // so even devices without a shadow buffer keep the base of each stack legible.
  c.fillStyle = '#778081'
  c.fillRect(0, 0, size, size)
  const m = size / (BOUNDS*2)
  c.translate(size/2, size/2)
  c.scale(m,m)
  for (let x=-42; x<42; x+=6) for (let z=-42; z<42; z+=6) {
    c.fillStyle = 'rgba(50,52,48,' + rand()*.13 + ')'
    c.fillRect(x,z,6,6)
    c.strokeStyle = '#2727256b'
    c.lineWidth = .044
    c.strokeRect(x,z,6,6)
    c.strokeStyle = '#fcf2dd69'
    c.strokeRect(x+.065,z+.065,5.88,5.88)
  }
  for (let i=0; i<9500; i++) {
    c.fillStyle = i%2 ? '#3b37321b' : '#f9eace1b'
    c.fillRect(rand()*84-42,rand()*84-42,rand()*.65,rand()*.11)
  }
  for (const x of [-39,-31,-17,0,17,31,39]) {
    c.fillStyle = '#2927230e'
    for (let i=0; i<23; i++) {
      const offset=rand()*1.45-.75, z=rand()*80-42, length=rand()*38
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
      c.fillRect(x+.26,0,.045,31)
      c.fillStyle = white
      for (let z=.5; z<31; z+=4) c.fillRect(x*.91,z,.11,1.35)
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
    c.fillRect(-41,-41,.24,82)
    c.fillRect(-41,-41,82,.24)
    c.restore()
  }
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

function container(batch, labels, block, tier, index, low) {
  const {x,z,w,d} = block
  const yaw = w>d ? PI/2 : 0
  const length = Math.max(w,d)
  const top = tier*3.05
  const base = tier ? [0xd09848,0x34667a,0x96482d,0xb8b7a9][index%4] : block.color
  const color = new T.Color(base).lerp(new T.Color(0x49606a),.19).multiplyScalar(.74)
  const deep = new T.Color(color).multiplyScalar(.49)
  const light = new T.Color(color).multiplyScalar(1.14)
  const box = (a,b,c,s,t,u,tone) => batch.box(x+(yaw?c:a), top+b, z+(yaw?-a:c),s,t,u,tone,yaw)
  box(0,1.525,0,2.84,3.01,length-.16,color)
  for (const side of [-1,1]) {
    for (const height of [.095,2.95]) box(side*1.44,height,0,.11,.17,length,deep)
    for (let i=.45; i<length-.25; i+=low?.68:.44) box(side*1.439,1.52,i-length/2,.065,2.72,low?.33:.205,light)
    const depth = (length/2-.075)*side
    if(!low)for(const u of [-.72,.72]) {
      box(u,1.52,depth+.013*side,1.33,2.76,.036,color)
      for(const h of [.51,1.18,1.87,2.54])
        box(u,h,depth+.033*side,1.19,.44,.045,light)
    }
    for (const a of [-1.4,1.4]) for(const h of [.12,2.93]) {
      box(a,h,depth,.19,.22,.18,0x344047)
      if(!low)box(a,h,depth+.094*side,.097,.072,.009,0x101818)
      if(!low)box(a+Math.sign(a)*.099,h,depth,.012,.078,.084,0x101818)
    }
    for (const a of [-1.4,1.4]) box(a,1.52,depth,.19,3.04,.16,deep)
    for (const height of [.085,2.96]) box(0,height,depth,2.82,.16,.16,deep)
    box(0,1.52,depth,.04,2.8,.1,iron)
    for (const a of [-1.18,-.22,.22,1.18]) {
      box(a,1.52,depth+.05*side,.047,2.75,.075,0x9ba3a1)
      for (const h of low?[1.35]:[.37,1.35,2.64]) box(a,h,depth+.083*side,.12,.07,.056,iron)
    }
    for (const a of [-.39,.39]) box(a,1.25,depth+.092*side,.39,.06,.048,trim)
    box(.86*side,.79,depth+.045*side,.41,.24,.03,safety)
    box(-.6*side,2.52,depth+.045*side,.53,.26,.03,0xd6d3bf)
    const angle = yaw+side*PI/2
    labels.add(plane,0xffffff,x+Math.sin(angle)*1.487,top+1.76,z+Math.cos(angle)*1.487,
      3.65,2.67,1,turn.setFromAxisAngle(up,angle))
    labels.add(plane,0xffffff,x+(yaw?depth+.081*side:0),top+2,z+(yaw?0:depth+.081*side),
      1.04,.96,1,turn.setFromAxisAngle(up,yaw+(side===1?0:PI)))
  }
}

function barricade(batch, {x,z,w,h,d,color}) {
  batch.box(x,h/2,z,w,h,d,color)
  batch.box(x,h-.16,z,w+.01,.24,d+.01,iron)
  for (let i=-Math.max(w,d)/2+.35; i<Math.max(w,d)/2; i+=.67) {
    if (w>d) batch.box(x+i,h-.16,z,.29,.24,d+.019,safety)
    else batch.box(x,h-.16,z+i,w+.019,.24,.29,safety)
  }
}

// Project layered, seamless value noise onto a high cloud deck.
// Moving the camera translates the ground, not the celestial dome.
function sky() {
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
    uniforms: { clouds: {value: noise} },
    vertexShader: `
      varying vec3 dir;
      void main() {
        dir = position;
        gl_Position = (projectionMatrix * vec4(mat3(viewMatrix) * dir,1.)).xyww;
      }
    `,
    fragmentShader: `
      varying vec3 dir;
      uniform sampler2D clouds;
      void main() {
        vec3 d=normalize(dir);
        vec3 sunDir=normalize(vec3(-37.,32.,-53.));
        float sun=max(0.,dot(d,sunDir));
        float above=smoothstep(-.09,.74,d.y);
        vec3 horizon=vec3(.65,.739,.76)+vec3(.18,.09,.014)*sun;
        vec3 col=mix(horizon,vec3(.034,.162,.281),above);
        vec2 p=d.xz*.024/max(.031,d.y+.013);
        float f=texture2D(clouds,p).r*.47+texture2D(clouds,p*2.1).r*.24
          +texture2D(clouds,p*4.3).r*.15+texture2D(clouds,p*8.7).r*.09
          +texture2D(clouds,p*17.1).r*.05;
        float height=smoothstep(.035,.17,d.y);
        float density=smoothstep(.39,.68,f)*height;
        vec3 cloud=mix(vec3(.91,.93,.95),vec3(.225,.295,.325),smoothstep(.51,.8,f));
        cloud+=vec3(.5,.203,.06)*pow(sun,11.)*(1.-f);
        col=mix(col,cloud,density);
        col+=vec3(1.,.675,.337)*(.28*pow(sun,9.)+.77*pow(sun,77.)
           +1.36*pow(sun,659.)+step(.99974,sun))*(1.-density*.75);
        gl_FragColor=vec4(col,1.);
        #include <colorspace_fragment>
      }
    `
  })
  const dome = new T.Mesh(new T.SphereGeometry(1,16,8), material)
  dome.frustumCulled = false
  dome.renderOrder = 5
  return { dome, noise }
}

function crane(batch,x,z,yaw,paint) {
  const project = (a,b,c) => new T.Vector3(x+Math.cos(yaw)*a+Math.sin(yaw)*c,b,
    z-Math.sin(yaw)*a+Math.cos(yaw)*c)
  const box = (a,b,c,s,t,u,tone) => {
    const p = project(a,b,c)
    batch.box(p.x,p.y,p.z,s,t,u,tone,yaw)
  }
  const beam = (a,b,d,tone) => batch.beam(project(...a),project(...b),d,tone)
  box(0,-1.4,0,25,2,14,0x596366)
  for (const k of [-1,1]) {
    for (const i of [-1,1]) {
      box(9*i,.8,k*4,3.8,2.8,1.8,iron)
      beam([9*i,1,k*4],[5*i,20,k*3],1.35,paint)
      beam([5*i,20,k*3],[i*1.8,34,k*1.8],.85,paint)
      beam([i*1.8,34,k*1.8],[i<0?-15:30,21,k*2],.12,iron)
      beam([i*1.8,34,k*1.8],[i<0?-10:21,21,k*2],.095,iron)
    }
    box(7.5,19,k*2,48,1.25,.84,paint)
    box(7.5,21.4,k*2,48,.6,.63,paint)
    for (let i=-16; i<31; i+=2)
      beam([i,19.35,k*2],[i+2,21.4,k*2],.27,paint)
  }
  box(0,34,0,4.5,1.65,4.2,paint)
  box(0,35.35,0,1.2,1.3,1.2,safety)
  box(0,20,0,11,2.2,6.9,paint)
  box(-11,23.8,0,8,4,5.75,trim)
  box(-10,24.6,0,6.2,1.55,5.8,iron)
  box(-11,26,0,8.2,.42,6,paint)
  box(8,17,2,3,2.6,3,trim)
  box(8,17.4,2,3.1,1.3,3.1,0x345870)
  box(21,18,0,4,.9,5,iron)
  for (const side of [-1,1]) box(21+side*1.55,14,0,.085,8,.085,iron)
  box(21,10,0,5,.7,2.5,safety)
  box(21,9,0,.32,2,.32,iron)
  box(21.3,8,0,.96,.3,.32,iron)
}

function coast(batch,low) {
  headlands(batch,low,randomStream(358))
  for (const sign of [1,-1]) {
    for (let i=-42; i<=42; i+=3) {
      batch.box(42.28*sign,.45,i,.12,.93,.12,iron)
      batch.box(i,.45,42.28*sign,.12,.93,.12,iron)
    }
    for (const h of [.42,.88]) {
      batch.box(42.28*sign,h,0,.085,.085,84.6,h>.8?safety:iron)
      batch.box(0,h,42.28*sign,84.6,.085,.085,h>.8?safety:iron)
    }
    for (const i of [-1,1]) {
      batch.box(42.6*sign,6,28*i,.24,12,.24,iron)
      batch.box(42.6*sign,12,28*i,.95,1.7,3.6,iron)
      for (const j of [-1,1]) {
        batch.box(42.1*sign,12,28*i+j*.83,.035,1.3,1.4,trim)
      }
    }
    crane(batch,-24*sign,-54*sign,sign===1?-.15:PI-.15,0xce5629)
    crane(batch,55*sign,2*sign,sign*PI*.5,0xdc8f27)
  }
}

function lootCase(batch, {x,z}, lidMaterial) {
  const side = z>0?1:-1
  const lid = new Batch()
  batch.box(x,.32,z,1.25,.58,.77,0x35434a)
  batch.box(x,.605,z,1.14,.013,.67,0x0d1114)
  batch.box(x,.13,z,1.32,.16,.82,iron)
  for (const sign of [-1,1]) {
    batch.box(x+sign*.55,.34,z,.14,.57,.84,0x192226)
    for(const dir of [-1,1]) {
      for (const h of [.086,.515]) {
        batch.box(x+sign*.565,h,z+dir*.365,.21,.145,.13,0x344149)
        batch.box(x+sign*.568,h,z+dir*.436,.053,.047,.023,0x91958c)
      }
      batch.box(x+dir*.347,.334,z+sign*.387,.095,.348,.043,0x213135)
      batch.box(x+dir*.347,.433,z+sign*.421,.111,.127,.045,0x777b76)
      batch.box(x+dir*.347,.419,z+sign*.455,.059,.078,.037,0x28363a)
      lid.box(dir*.34,.054,.398+sign*.411,.115,.07,.04,0x222a30)
      lid.box(dir*.31,.197,.389+sign*.19,.26,.021,.06,0xd36c1e)
    }
    batch.box(x,.37,z+sign*.391,.36,.12,.038,0x151a1e)
    batch.box(x,.37,z+sign*.412,.26,.07,.025,0xc6bda8)
    batch.box(x,.53,z+sign*.392,1.08,.07,.03,0xf18c16)
    batch.box(x+sign*.637,.38,z,.047,.2,.47,0xe57821)
    lid.box(sign*.54,.1,.4,.137,.22,.87,0x283035)
    lid.box(sign*.54,-.04,.84,.16,.26,.06,0xe3b879)
    lid.box(sign*.54,-.06,.877,.094,.09,.02,iron)
  }
  lid.box(0,.095,.4,1.31,.19,.834,0xff870a)
  lid.box(0,.198,.4,.76,.034,.53,0xffae16)
  for (const t of [-1,0,1])
    lid.box(t*.14,.218,.4,.076,.015,.31,iron,-.32)
  lid.box(0,.1,.822,.36,.073,.028,0xfff89a)
  lid.box(0,.002,.4,1.14,.018,.72,iron)
  const mesh = lid.mesh(lidMaterial)
  mesh.position.set(x,.61,z-side*.4)
  mesh.rotation.order = 'YXZ'
  mesh.rotation.y = side===1 ? 0 : PI
  mesh.receiveShadow = true
  return mesh
}

function exitBeacon({x,z}) {
  const signal = new T.Group()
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
  const arrow = chevrons.mesh(new T.MeshBasicMaterial({ fog:false }))
  signal.add(arrow)
  return { signal, arrow, ring }
}

export function createLevel(scene, low=false, software=false) {
  const root = new T.Group()
  const previousFog = scene.fog
  const {dome,noise} = sky()
  root.add(dome)
  scene.add(root)
  scene.fog = new T.Fog(0xa9bec4,19,140)
  const sun = new T.DirectionalLight(0xffd6ac,3.22)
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
  const dock=(surface,config)=>dockMaterial(surface,noise,config,low?[hemi,sun,bounce]:null)
  const floor = new T.Mesh(new T.PlaneGeometry(84,84),
    dock('road',{map:painted(low ? 1024 : 2048,pavement,low)}))
  floor.rotation.x = -PI/2
  floor.receiveShadow = true
  const sea = new T.Mesh(new T.PlaneGeometry(350,350),dock('sea',{color:0x254b5c}))
  sea.rotation.x = -PI/2
  sea.position.y = -1.05
  root.add(floor,sea)

  const cargo = new Batch(), labels = new Batch(), horizon = new Batch(), cases = new Batch()
  BLOCKS.forEach((block,index)=>{
    if (block.type==='wall') barricade(cargo,block)
    else for (let i=0; i<Math.round(block.h/3.05); i++) container(cargo,labels,block,i,index,low)
  })
  coast(horizon,low)
  const plain = shoreMaterial(noise)
  const holds = cargo.mesh(dock('metal',{map:painted(256,weather,low)}))
  holds.castShadow = holds.receiveShadow = true
  const stamps = labels.mesh(new T.MeshLambertMaterial({
    map:painted(512,freightLabel,low),alphaTest:.42
  }))
  stamps.receiveShadow = true
  root.add(holds, stamps, horizon.mesh(plain))
  const ferry=launch(new Batch(),noise)
  const boats=[ferry,ferry.clone()]
  for(const [i,boat] of boats.entries()) {
    const sign=i===0?1:-1
    boat.position.set(-sign*4.03,-1.05,-sign*49.6)
    boat.rotation.y=(i===0?0:PI)-.315
    boat.name='Pilot boat'
    root.add(boat)
  }
  const crate=dock('metal')
  const lids = CACHES.map(cache => lootCase(cases,cache,crate))
  const boxes = cases.mesh(crate)
  boxes.castShadow = boxes.receiveShadow = true
  root.add(boxes,...lids)
  const exits = EXITS.map(exitBeacon)
  for (const exit of exits) root.add(exit.signal)

  if(software)root.traverse(o=>{
    if(o.material?.map)o.material.map.anisotropy=1
  })
  const opens = lids.map(()=>null)
  return {
    separateBackdrop(layer) {
      // Lids and exit beacons still animate even when the camera is steady.
      for (const child of root.children) {
        if (child.isLight) child.layers.enable(layer)
        else if (child.isMesh && !lids.includes(child) && !boats.includes(child)) child.layers.set(layer)
      }
    },
    animateShadows() {
      // Software uses the static pier map plus projected character shadows.
      // Hardware renders the moving casters in the sun pass as well.
      sun.shadow.autoUpdate=!low && !software
      sun.shadow.normalBias=.022
    },
    update(seconds, opened, activeExitIndex) {
      for(const [i,boat] of boats.entries()) {
        const t=seconds*1.47+i*PI
        boat.position.y=-1.05+.071*Math.sin(t)
        boat.rotation.z=.012*Math.sin(t+.56)
      }
      lids.forEach((lid,i)=>{
        if (opened.has(i)) {
          opens[i] ??= seconds
          const progress = Math.min(1,Math.max(0,(seconds-opens[i])*4))
          lid.rotation.x = -1.86*(1-(1-progress)**3)
        } else {
          lid.rotation.x = 0
          opens[i] = null
        }
      })
      exits.forEach(({signal,arrow,ring},i)=>{
        signal.visible = activeExitIndex==null || i===activeExitIndex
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
      sun.shadow.dispose()
    }
  }
}
