import * as T from 'three'
import { CACHES } from '../map.js'
import { angleAt, PIN_Y, PIN_Z, releaseAt } from '../cases.js'

const clamp=x=>Math.min(1,Math.max(0,x))

// Generate small reusable envelopes once. Flame has an incandescent centre,
// separate hot lobes and a colder outer veil. Dust reuses a neutral plume.
function brush(size,paint){
  const pixels=new Uint8ClampedArray(size*size*4)
  for(let y=0;y<size;y++)for(let x=0;x<size;x++){
    const u=(x+.5)*2/size-1,v=(y+.5)*2/size-1
    const a=Math.atan2(v,u),r=Math.hypot(u,v)
    const grain=.5+.17*Math.sin(23*u+2*Math.cos(v*7))+.16*Math.cos(24*v+1.4*Math.sin(9*u))+
      .12*Math.sin(49*u+62*v+Math.cos(15*u)*3)+.07*Math.cos(87*v-65*u)
    const rgba=paint(a,r,grain,u,v)
    pixels.set(rgba,(y*size+x)*4)
  }
  const map=new T.DataTexture(new Uint8Array(pixels.buffer),size,size)
  map.magFilter=T.LinearFilter
  map.minFilter=T.LinearMipMapLinearFilter
  map.generateMipmaps=true
  map.needsUpdate=true
  return map
}

export function ignition(){
  // Hot gas has an irregular boundary. The pressure wave breaks the
  // bright rim into fingers with cooler gaps between them.
  return brush(160,(a,r,n,u,v)=>{
    const puff=.55+.18*Math.sin(11*u-2*v+Math.sin(v*11))+
      .16*Math.cos(14*v+5*u+Math.sin(15*u))+.14*Math.sin(38*u+23*v)
    const curl=.054*Math.cos(7*a+2*r)+.12*(n-.5)+.133*(puff-.5)
    const edge=r+curl+.043*Math.sin(a*4+n*3)
    const jets=clamp(.31+.41*Math.cos(5*a-.8*Math.sin(a*3)+r*1.4)+.28*Math.sin(8*a-2*n))
    const radius=.175+.207*puff+.257*jets+.05*Math.sin(a*11+r*21)
    const core=Math.exp(-r*r*48)
    const flame=clamp((radius-edge)*4.1)**1.28
    const fringe=clamp(1-edge/(.69+jets*.37))**1.9
    const gas=clamp(.87*flame+core+.27*fringe)
    const veil=(1-clamp(r))**2.2*(.51+n)
    const alpha=(core+.39*gas+.27*fringe+.27*veil)*(1-clamp((r-.75)*4))
    return [255,22+87*gas+128*core+20*n,5+33*gas*gas+192*core,255*alpha]
  })
}

export function plume(){
  return brush(96,(a,r,n,u,v)=>{
    const w=.8+.11*Math.sin(8*a+r*5)+.09*Math.cos(a*3-.95)
    const cloud=clamp((w-r)*1.65)
    const curl=.55+.45*Math.cos(31*r+4*n+u*14+v*11)
    const light=185+60*n+24*curl
    return [light,light,light,cloud*(117*n+118*curl+53)]
  })
}

function crater(){
  return brush(64,(a,r,n)=>{
    const d=r*(1.15+.2*Math.sin(a*7)+.15*Math.cos(a*13)+.08*Math.cos(a*22))
    const lip=clamp(1-9*Math.abs(.35-d))
    const falloff=clamp((.87-d)*2.5)
    const value=4+lip*(33+141*n+43*Math.sin(a))+29*n*clamp((d-.38)*3)
    return [value,value*.97,value*.94,255*falloff]
  })
}

// A bounded ring, mounted just above the collision plane. No hit mark in
// midair, on a moving character or on the HUD. Oldest mark is reused first.
export function scars(world) {
  const mesh=new T.InstancedMesh(new T.PlaneGeometry(1,1),new T.MeshBasicMaterial({
    map:crater(),transparent:true,depthWrite:false,polygonOffset:true,polygonOffsetFactor:-1,
    polygonOffsetUnits:-1,color:0xbab8b5,
  }),48)
  mesh.name='Surface marks'
  mesh.frustumCulled=false
  mesh.count=0
  mesh.visible=false
  mesh.renderOrder=1
  world.add(mesh)
  const piece=new T.Object3D(),normal=new T.Vector3(),front=new T.Vector3(0,0,1)
  const pivot=new T.Matrix4(),toWorld=new T.Matrix4(),local=new T.Matrix4()
  const hinges=new Map()
  const catchPivot=new T.Matrix4()
  function hinge(caseId,angle,latch){
    const {x,z}=CACHES[caseId],side=z>0?1:-1
    // This is the YXZ lid transform of level.js. A mark attached at any
    // intermediate angle remains on the same point of the rising panel.
    pivot.makeRotationFromEuler(new T.Euler(angle,side>0?0:Math.PI,0,'YXZ'))
      .setPosition(x,.61,z-side*.4)
    if(latch!=null)pivot.multiply(catchPivot.makeRotationX(latch).setPosition(0,PIN_Y,PIN_Z))
    return pivot
  }
  let index=0
  function place(e){
    if(!(e.nx||e.ny||e.nz))return
    normal.set(e.nx,e.ny,e.nz)
    piece.position.set(e.x,e.y,e.z).addScaledVector(normal,e.caseId!=null?.002:e.hit==='ground'?.006:.021)
    piece.quaternion.setFromUnitVectors(front,normal)
    piece.rotateZ(index*2.4)
    const width=(e.weapon==='sr'?.179:e.weapon==='smg'?.103:.127)*(e.hit==='steel'?1:1.34)
    piece.scale.set(width,width,1)
    piece.updateMatrix()
    const slot=index++%48
    hinges.delete(slot)
    if(e.lid){
      local.copy(hinge(e.caseId,e.angle,e.latch)).invert().multiply(piece.matrix)
      hinges.set(slot,{id:e.caseId,angle:e.angle,latch:e.latch,transform:local.clone()})
    }
    mesh.setMatrixAt(slot,piece.matrix)
    mesh.instanceMatrix.needsUpdate=true
    mesh.count=Math.min(index,48)
    mesh.visible=true
  }
  place.mesh=mesh
  place.follow=state=>{
    for(const [slot,entry] of hinges){
      const opened=state.openedAt?.[entry.id]
      const angle=angleAt(state.time,opened)
      const latch=entry.latch==null?undefined:releaseAt(state.time,opened)
      if(angle===entry.angle && latch===entry.latch)continue
      entry.angle=angle
      entry.latch=latch
      toWorld.multiplyMatrices(hinge(entry.id,angle,latch),entry.transform)
      mesh.setMatrixAt(slot,toWorld)
      mesh.instanceMatrix.needsUpdate=true
    }
  }
  return place
}
