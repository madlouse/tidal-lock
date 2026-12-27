import test from 'node:test'
import assert from 'node:assert/strict'
import * as T from 'three'
import { BLOCKS } from '../src/map.js'
import { gantry } from '../src/gantry.js'
import { rigging } from '../src/rigging.js'
import { angleAt, releaseAt } from '../src/cases.js'
import { markings } from '../src/freight.js'
import { visibleTriangles, launchFaces, sunFaces, portView } from '../src/static-faces.js'

test('each pressed container has its own code and a valid check digit',()=>{
  const rows=BLOCKS.filter(b=>b.type==='container').reduce((n,b)=>n+Math.round(b.h/3.05),0)
  const ids=new Set(),codes=new Set()
  const values=[10,12,13,14,15,16,17,18,19,20,21,23,24,25,26,27,28,29,30,31,32,34,35,36,37,38]
  assert.equal(rows,36,'review the slot count in the stencil atlas if the map grows')
  for(let i=0;i<rows;i++){
    const {owner,id,check}=markings(i)
    const label=owner+id
    assert.match(label,/^[A-Z]{3}U[0-9]{6}$/)
    const total=Array.from(label).reduce((v,c,j)=>v+(j<4?values[c.charCodeAt(0)-65]:+c)*2**j,0)
    assert.equal(check,total%11%10)
    ids.add(id)
    codes.add(owner)
  }
  assert.equal(codes.size,3)
  assert.equal(ids.size,rows)
})

test('case hinge accelerates and brakes without clipping the first or final pose',()=>{
  for(const rate of [24,30,60,120]){
    const step=1/rate
    assert.equal(releaseAt(.04,null),0)
    assert.ok(releaseAt(.07,0)<-.6 && !angleAt(.07,0))
    assert.ok(!releaseAt(.3,0))
    let a=0,pin=0
    for(let i=0;i<rate;i++){
      const next=releaseAt(i*step,0)
      assert.ok(next<=0 && Math.abs(next-pin)<.55)
      pin=next
      const angle=angleAt(i*step,0)
      assert.ok(angle<=a && Math.abs(a-angle)<.432)
      a=angle
    }
    assert.equal(a,-1.86)
    assert.ok(Math.abs(angleAt(step,0))<.115)
    assert.ok(Math.abs(angleAt(.416-step,0)+1.86)<.115)
  }
})

test('camera index updates leave off-camera shadow casters available',()=>{
  const g=new T.BoxGeometry(3,3.05,12).translate(0,1.525,-10)
  const original=g.index.array.slice()
  const mesh=new T.Mesh(g,new T.MeshLambertMaterial())
  const cam=new T.PerspectiveCamera(70,16/9,.025,480)
  mesh.castShadow=true
  const prepare=visibleTriangles(mesh)
  cam.position.set(0,1.64,0)
  for(let k=0;k<64;k++){
    cam.rotation.y=k*Math.PI/32
    cam.updateMatrixWorld()
    prepare(cam)
    const {start,count}=g.drawRange
    assert.equal(start,original.length)
    if(k===0)assert.equal(count,6)
    if(k===32)assert.equal(count,0)
    mesh.onBeforeShadow()
    assert.deepEqual(g.drawRange,{start:0,count:original.length})
    assert.deepEqual(g.index.array.slice(0,original.length),original)
    mesh.onAfterShadow()
    assert.deepEqual(g.drawRange,{start,count})
  }
})


test('static shadow range cannot affect the camera, the sea or another light',()=>{
  const mesh=new T.Mesh(new T.BoxGeometry(4,3,12),new T.MeshStandardMaterial())
  const sun=new T.DirectionalLight()
  sun.position.set(8,10,13)
  sun.updateMatrixWorld()
  const s=sun.shadow,eye=s.camera
  Object.assign(eye,{left:-61,right:61,top:61,bottom:-61,near:1,far:147})
  eye.updateProjectionMatrix()
  s.mapSize.setScalar(2048)
  s.updateMatrices(sun)
  const g=mesh.geometry,original=g.index.array.slice()
  g.clearGroups()
  sunFaces(mesh,sun)
  const full={start:0,count:original.length}
  assert.deepEqual(g.drawRange,full)
  assert.deepEqual(g.index.array.slice(0,original.length),original)
  const shadow=(light=eye,side=T.BackSide)=>{
    const gl={getParameter:()=>4}
    mesh.onBeforeShadow({getContext:()=>gl},mesh,null,light,g,{side})
    const range=g.drawRange
    mesh.onAfterShadow()
    assert.deepEqual(g.drawRange,full)
    return range
  }
  const range=shadow()
  assert.deepEqual(range,{start:original.length,count:18})
  // The three sides pointing away from the light cast the shadow.
  const n=g.attributes.normal
  const wanted=original.filter(i=>new T.Vector3().fromBufferAttribute(n,i).dot(sun.position)<0)
  assert.deepEqual(g.index.array.slice(range.start),wanted)
  assert.deepEqual(shadow(eye,T.DoubleSide),full)
  assert.deepEqual(shadow(eye.clone()),full)
  mesh.position.z=.1
  mesh.updateMatrixWorld()
  assert.deepEqual(shadow(),full)
  mesh.position.z=0
  mesh.updateMatrixWorld()
  assert.deepEqual(shadow(),range)
  s.mapSize.setScalar(1024)
  assert.deepEqual(shadow(),full)
  s.mapSize.setScalar(2048)
  sun.position.x*=-1
  sun.updateMatrixWorld()
  s.updateMatrices(sun)
  assert.deepEqual(shadow(),full)
})

test('a shadow map with low precision retains the complete geometry',()=>{
  const g=new T.BoxGeometry(2,1,1)
  const mesh=new T.Mesh(g,new T.MeshBasicMaterial())
  const sun=new T.DirectionalLight()
  sun.position.set(3,2,1)
  sun.updateMatrixWorld()
  sun.shadow.updateMatrices(sun)
  const original=g.index.count
  sunFaces(mesh,sun)
  assert.ok(g.index.count>original)
  mesh.onBeforeShadow({getContext:()=>({getParameter:()=>2})},mesh,null,sun.shadow.camera,g,{side:T.BackSide})
  assert.deepEqual(g.drawRange,{start:0,count:original})
  mesh.onAfterShadow()
})

// A mixed sequence of visible stretches separated by large offscreen
// gaps. Keep their order. Shadows and reflected views need all of them.
test('the main port draw skips only offscreen blocks and preserves the static index',()=>{
  const eye=new T.PerspectiveCamera(70,16/9,.025,480)
  const g=new T.BufferGeometry(),pos=[],index=[]
  // 12 islands exercise replacement of earlier gaps within the draw cap.
  for(let i=0;i<12;i++){
    for(const x of [46,0]){
      const n=pos.length/3
      pos.push(x-1,0,-10,x+1,1,-10,x,0,-11)
      const blocks=x?12+i:1
      for(let f=0;f<256*blocks;f++)index.push(n,n+1,n+2)
    }
  }
  g.setAttribute('position',new T.Float32BufferAttribute(pos,3))
  g.setIndex(index)
  const m=new T.Mesh(g,new T.MeshLambertMaterial())
  const full=g.drawRange,indices=g.index,submitted=[]
  portView(m)
  let offscreen=false
  const renderer={getRenderTarget:()=>offscreen,
    renderBufferDirect(camera,scene,geo,mat,mesh,group){
      assert.equal(camera,eye)
      assert.equal(geo,g)
      assert.equal(mat,m.material)
      assert.equal(mesh,m)
      assert.equal(group,null)
      submitted.push({...g.drawRange})
    }}
  function view(){
    submitted.length=0
    eye.updateMatrixWorld()
    m.updateMatrixWorld()
    const args=[renderer,null,eye,g,m.material,null]
    m.onBeforeRender(...args)
    renderer.renderBufferDirect(eye,null,g,m.material,m,null)
    m.onAfterRender(...args)
    assert.equal(g.drawRange,full)
    assert.equal(g.index,indices)
    assert.equal(g.index.version,0)
    let end=0
    for(const {start,count} of submitted){
      assert.ok(start>=end && start%3===0)
      assert.ok(count>=0 && (count===Infinity || count%3===0))
      end=start+count
    }
    assert.ok(submitted.length<=8)
    return submitted
  }
  assert.equal(view().length,8)
  assert.equal(submitted[0].start,256*12*3)
  assert.equal(submitted.at(-1).count,256*3)
  for(const angle of [0,.43,1.2,-1.3,Math.PI,0]){
    eye.rotation.y=angle
    const ranges=view()
    const clip=new T.Matrix4().multiplyMatrices(eye.projectionMatrix,eye.matrixWorldInverse)
    const frustum=new T.Frustum().setFromProjectionMatrix(clip)
    for(let i=0;i<index.length;i+=3*256){
      const v=new T.Vector3().fromBufferAttribute(g.attributes.position,index[i])
      if(frustum.containsPoint(v))assert.ok(ranges.some(r=>r.start<=i&&i+3*256<=r.start+r.count))
    }
  }
  offscreen=true
  assert.deepEqual(view(),[full])
  offscreen=false
  eye.rotation.y=Math.PI
  assert.deepEqual(view(),[{start:0,count:0}])
  m.rotation.y=Math.PI
  assert.equal(view().length,8)
  m.material.wireframe=true
  assert.deepEqual(view(),[full])
  m.material.wireframe=false
  m.material.transparent=true
  assert.deepEqual(view(),[full])
  assert.deepEqual(Array.from(g.index.array),index)
})

test('paired stays keep the same pins in both quality modes and sample the current viewport',()=>{
  const pins=[]
  for(const low of [true,false]){
    const lines=rigging()
    gantry({box(){},add(){}},-24,-54,-.15,0xb94729,low,false,lines)
    const {material:m,geometry:g}=lines.build()
    const {position,other,diameter}=g.attributes
    assert.equal(g.index.count,position.count/4*6)
    const stays=[]
    const at=(a,i)=>new T.Vector3().fromBufferAttribute(a,i)
    for(let i=0;i<position.count;i+=4){
      const a=at(position,i),b=at(position,i+2)
      assert.ok(a.distanceTo(b)>.01)
      assert.ok(a.equals(at(position,i+1)) && a.equals(at(other,i+2)))
      assert.ok(b.equals(at(position,i+3)) && b.equals(at(other,i+1)))
      assert.equal(diameter.getX(i),-diameter.getX(i+1))
      assert.equal(diameter.getX(i),-diameter.getX(i+2))
      if(a.y>34 && b.y<20)stays.push([a,b])
    }
    assert.equal(stays.length,16)
    pins.push(stays)
    for(const [w,h] of [[1600,900],[256,144],[328,640]]){
      m.onBeforeRender({getCurrentViewport:v=>v.set(0,0,w,h)})
      assert.deepEqual(m.uniforms.halfViewport.value.toArray(),[w*.5,h*.5])
    }
    assert.ok(m.depthTest && !m.depthWrite && m.transparent && m.forceSinglePass)
    m.dispose()
    g.dispose()
  }
  assert.deepEqual(pins[0],pins[1])
})

test('only small, single-sample camera views omit subpixel fittings on shared pilot boats',()=>{
  // At depth 2 this 90 degree frustum maps 4 world units to 100 pixels.
  const points=[]
  function vertex(u,v,d=2){points.push((u-50)*d/50,(v-50)*d/50,-d)}
  vertex(1,1);vertex(7,1);vertex(1,7)                       // visible
  vertex(11.1,9);vertex(11.2,9);vertex(11.1,19)             // between centres
  vertex(12.5,9);vertex(12.53,9);vertex(12.5,19)            // hits the centre
  vertex(23,2.6);vertex(30,2.6);vertex(23,2.8)               // misses vertically
  vertex(23,2.52);vertex(30,2.52);vertex(23,2.56)            // rounding margin
  vertex(20,18);vertex(20,43);vertex(40,18)                  // back
  vertex(-20,5);vertex(-6,5);vertex(-11,8)                   // outside
  vertex(3,7,.5);vertex(3,10);vertex(7,8)                    // close to camera
  const total=points.length/3,indices=Array.from({length:total},(_,i)=>i)
  function setUp(antialias=false,bits=4){
    const g=new T.BufferGeometry()
    g.setAttribute('position',new T.Float32BufferAttribute(points,3))
    g.setIndex(indices)
    const {submit,restore}=launchFaces(g)
    const mesh=new T.Mesh(g)
    const renderer={
      getContext:()=>({getContextAttributes:()=>({antialias}),getParameter:()=>bits}),
      getRenderTarget:()=>null,getCurrentViewport:rect=>rect.set(0,0,100,100)
    }
    function draw(camera=new T.PerspectiveCamera(90,1,.1,100),options={},object=mesh){
      submit.call(object,{...renderer,...options},null,camera)
      const {start,count}=g.drawRange
      const used=Array.from(g.index.array.subarray(start,start+count))
      restore()
      assert.deepEqual(g.drawRange,{start:total,count:total})
      assert.deepEqual(Array.from(g.index.array.subarray(total)),indices)
      return used
    }
    return {draw,mesh}
  }
  const {draw,mesh}=setUp()
  const subset=[0,1,2,6,7,8,12,13,14,21,22,23]
  assert.deepEqual(draw(),subset)
  assert.deepEqual(draw(new T.OrthographicCamera()),indices)
  assert.deepEqual(draw(undefined,{getRenderTarget:()=>({})}),indices)
  assert.deepEqual(draw(undefined,{getCurrentViewport:r=>r.set(0,0,769,768)}),indices)
  assert.deepEqual(setUp(true).draw(),indices)
  assert.deepEqual(setUp(false,3).draw(),indices)
  const other=mesh.clone()
  other.position.z=3
  other.updateMatrixWorld()
  assert.deepEqual(draw(undefined,{},other),indices)
  assert.deepEqual(draw(),subset)
})
