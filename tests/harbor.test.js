import test from 'node:test'
import assert from 'node:assert/strict'
import * as T from 'three'
import { ocean } from '../src/ocean.js'
import { BLOCKS } from '../src/map.js'
import { headlands } from '../src/shore.js'
import { gantry } from '../src/gantry.js'
import { rigging } from '../src/rigging.js'
import { angleAt, releaseAt } from '../src/cases.js'
import { markings, serial } from '../src/freight.js'
import { visibleTriangles, launchFaces, sunFaces, sunView, portView } from '../src/static-faces.js'

test('each pressed container has its own code and a valid check digit',()=>{
  const rows=BLOCKS.filter(b=>b.type==='container').reduce((n,b)=>n+Math.round(b.h/3.05),0)
  const ids=new Set(),codes=new Set()
  const values=[10,12,13,14,15,16,17,18,19,20,21,23,24,25,26,27,28,29,30,31,32,34,35,36,37,38]
  assert.equal(rows,40,'review the slot count in the stencil atlas if the map grows')
  for(let i=0;i<rows;i++){
    const [x,y,w,h]=serial(i)
    assert.ok(x>=1320 && x+w<=2048 && y>=0 && y+h<=1152)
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
    assert.ok(submitted.length<=10)
    return submitted
  }
  assert.equal(view().length,10)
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
  assert.equal(view().length,10)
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

test('the shadow pass keeps offscreen threats that still shade visible ground',()=>{
  const scene=new T.Scene(),sun=new T.DirectionalLight(),eye=new T.PerspectiveCamera(54,1,.025,480)
  const initial=scene.onBeforeRender,area=sun.shadow.getFrustum(),original=area.intersectsObject
  const gpu={shadowMap:{type:T.PCFShadowMap,enabled:true}}
  const s=sun.shadow
  Object.assign(s.camera,{left:-61,right:61,bottom:-61,top:61,near:1,far:147})
  s.mapSize.setScalar(2048)
  s.camera.updateProjectionMatrix()
  sun.position.set(37,21,-53)
  sun.updateMatrixWorld()
  s.updateMatrices(sun)
  eye.position.y=1.6
  eye.updateMatrixWorld()
  const dispose=sunView(scene,sun,42)
  const gear=new T.Mesh(new T.BoxGeometry(.16,.19,.6),new T.MeshBasicMaterial())
  gear.geometry.computeBoundingSphere()
  const visible=(x,y,z)=>{
    gear.position.set(x,y,z)
    gear.updateMatrixWorld()
    return area.intersectsObject(gear)
  }
  const prepare=(target=null)=>scene.onBeforeRender(gpu,scene,eye,target)
  prepare()
  assert.equal(visible(0,.27,-6),true)
  assert.equal(visible(-20,1,-6),false)
  assert.ok(original.call(area,gear))
  assert.equal(visible(6,2,-10),true)
  const clip=new T.Frustum().setFromProjectionMatrix(
    new T.Matrix4().multiplyMatrices(eye.projectionMatrix,eye.matrixWorldInverse))
  assert.equal(clip.intersectsObject(gear),false)
  assert.ok(clip.containsPoint(new T.Vector3(6-2*37/21,0,-10+2*53/21)))
  // A second eye must not inherit the last view. Neither a probe nor
  // a wider kernel may use the PCF bounds used for the gameplay camera.
  eye.lookAt(-20,1,-6)
  eye.updateMatrixWorld()
  prepare()
  assert.equal(visible(-20,1,-6),true)
  eye.rotation.set(0,0,0)
  eye.updateMatrixWorld()
  prepare({})
  assert.equal(visible(-20,1,-6),true)
  s.radius=2
  prepare()
  assert.equal(visible(-20,1,-6),true)
  s.radius=1
  prepare()
  assert.equal(visible(-20,1,-6),false)
  // Here the entire projection to pier height is out of view. Its
  // continuation crosses the lens below the rim, close to a boat.
  const p=new T.Vector3(39.6,1,40)
  const receiver=p.clone().addScaledVector(sun.position,-2.4/21)
  eye.fov=16
  eye.position.set(33,1.6,41.6)
  eye.lookAt(receiver)
  eye.updateProjectionMatrix()
  eye.updateMatrixWorld()
  prepare()
  clip.setFromProjectionMatrix(new T.Matrix4().multiplyMatrices(eye.projectionMatrix,eye.matrixWorldInverse))
  assert.ok(clip.containsPoint(receiver))
  const padded=gear.geometry.boundingSphere.radius+.45
  const pavement=p.clone().addScaledVector(sun.position,-(1+padded)/21)
  assert.ok(clip.planes.some(plane=>Math.max(plane.distanceToPoint(p),plane.distanceToPoint(pavement)) < -padded))
  assert.equal(visible(p.x,p.y,p.z),true)
  assert.equal(visible(125,1,-40),false)
  dispose()
  assert.equal(scene.onBeforeRender,initial)
  assert.equal(area.intersectsObject,original)
  assert.equal(visible(-20,1,-6),true)
})

test('sun frustum never clips an actor with a visible receiver in a moving camera',()=>{
  const scene=new T.Scene(),light=new T.DirectionalLight()
  const view=new T.PerspectiveCamera(70,1,.025,480)
  const s=light.shadow,area=s.getFrustum(),original=area.intersectsObject
  const gpu={shadowMap:{type:T.PCFShadowMap,enabled:true}}
  Object.assign(s.camera,{left:-61,right:61,bottom:-61,top:61,near:1,far:147})
  s.mapSize.setScalar(2048)
  s.camera.updateProjectionMatrix()
  light.position.set(-37,21,-53)
  light.updateMatrixWorld()
  s.updateMatrices(light)
  const dispose=sunView(scene,light,42)
  const gear=new T.Mesh(new T.BoxGeometry(.14,.32,.69),new T.MeshBasicMaterial())
  gear.geometry.computeBoundingSphere()
  const receiver=new T.Vector3(),point=new T.Vector3(),areaSeen=new T.Frustum(),matrix=new T.Matrix4()
  let samples=0,retained=0,culled=0,edge=0
  for(let frame=0;frame<240;frame++){
    const t=frame/240*Math.PI*2
    view.position.set(Math.sin(t)*32,1.4,Math.cos(t*3)*34)
    view.rotation.set(-.41*Math.sin(3*t),-4*t,.088*Math.sin(7*t),'YXZ')
    view.aspect=[9/16,16/9,2.17,1][frame%4]
    view.fov=[70,16,60][frame%3]
    view.updateMatrixWorld()
    view.updateProjectionMatrix()
    areaSeen.setFromProjectionMatrix(matrix.multiplyMatrices(view.projectionMatrix,view.matrixWorldInverse))
    scene.onBeforeRender(gpu,scene,view,null)
    for(let i=0;i<96;i++){
      gear.rotation.set(i*.7,-t*i,i*.081)
      gear.position.set(41*Math.cos(i*7+3*t),.2+.19*(i%10),41*Math.sin(i*3-t))
      gear.updateMatrixWorld()
      if(!original.call(area,gear))continue
      samples++
      const kept=area.intersectsObject(gear)
      if(!kept)culled++
      point.set(.07,.16,.33).applyMatrix4(gear.matrixWorld)
      for(let drop=0;drop<=point.y+1.45;drop+=.25){
        receiver.copy(point).addScaledVector(light.position,-drop/21)
        if(receiver.y<0 && Math.max(Math.abs(receiver.x),Math.abs(receiver.z))<=42)continue
        if(areaSeen.containsPoint(receiver)){
          assert.ok(kept,'missing receiver at '+receiver.toArray())
          if(receiver.y<0)edge++
          retained++
        }
      }
    }
  }
  assert.ok(samples>16000 && culled>5000 && retained>3000 && edge>20)
  dispose()
})

test('the three headlands close the channel horizon within the triangle and random budgets',()=>{
  for(const low of [true,false]){
    let seed=358
    const rand=()=>((seed=(Math.imul(seed,1664525)+1013904223)>>>0)/4294967296)
    const rocks=[]
    headlands({nextSection(){},box(){},beam(){},add(geometry){
      if(geometry.userData.rock)rocks.push(geometry)
    }},low,rand)
    assert.equal(rocks.length,3)
    // The landings and stairs continue the stream that shapes the mountains.
    assert.equal(seed,low?3985960902:44388634)
    const budget=low?14760:57424
    assert.ok(rocks.reduce((n,g)=>n+g.index.count/3,0)<=budget)
    for(const g of rocks){
      const {position,color,normal}=g.attributes
      for(const a of [position,color,normal]){
        assert.equal(a.count,position.count)
        assert.ok(a.array.every(Number.isFinite))
      }
      const indices=g.index.array
      assert.ok(indices.every(i=>i<position.count))
      // The final strip must join column zero. Open rims are buried below sea level.
      const rows=indices.length/6
      const columns=position.count-rows
      const stride=position.count/columns
      assert.ok(Number.isInteger(stride) && stride>=4)
      assert.equal(indices.at(-5),stride-2)
      assert.equal(indices.at(-1),stride-1)
      for(let i=0;i<position.count;i+=stride){
        assert.ok(position.getY(i)<0)
        assert.ok(position.getY(i+stride-1)<0)
      }
    }
  }
})

test('diagonal slivers in the single-sample sun map keep all plausible pixel centres',()=>{
  // Here one world unit is exactly one shadow pixel.
  const sun=new T.DirectionalLight(),s=sun.shadow,eye=s.camera
  sun.position.set(0,0,20)
  sun.updateMatrixWorld()
  Object.assign(eye,{left:-32,right:32,bottom:-32,top:32,near:1,far:40})
  eye.updateProjectionMatrix()
  s.mapSize.setScalar(64)
  s.updateMatrices(sun)
  const pos=[],faces=[]
  function triangle(...points){
    faces.push(points)
    for(const [x,y] of points)pos.push(x-32,y-32,0)
  }
  // The first two boxes both cover (10.5,10.5). Only the second
  // triangle may cover that sample within the subpixel allowance.
  triangle([10.02,10.02],[10.02,10.65],[10.62,10.02])
  triangle([10.02,10.02],[10.02,10.93],[10.93,10.02])
  triangle([18,11],[18,13],[20,11])
  let seed=76
  const rand=()=>((seed=(Math.imul(1664525,seed)+1013904223)>>>0)/4294967296)
  for(let i=0;i<4000;i++){
    const x=2+rand()*58,y=2+rand()*58,d=.09+rand()*1.92
    const point=()=>[x+d*(rand()-.5),y+d*(rand()-.5)]
    triangle(point(),point(),point())
  }
  const g=new T.BufferGeometry()
  const mesh=new T.Mesh(g,new T.MeshBasicMaterial())
  g.setAttribute('position',new T.Float32BufferAttribute(pos,3))
  g.setIndex(Array.from({length:pos.length/3},(_,i)=>i))
  const main=g.index.count
  sunFaces(mesh,sun)
  const gl={getParameter:()=>4}
  function draw(){
    mesh.onBeforeShadow({getContext:()=>gl},mesh,null,eye,g,{side:T.BackSide})
    const {start,count}=g.drawRange
    mesh.onAfterShadow()
    assert.deepEqual(g.drawRange,{start:0,count:main})
    return new Set(Array.from(g.index.array.slice(start,start+count)).filter(i=>i%3===0).map(i=>i/3))
  }
  const subset=draw()
  assert.ok(!subset.has(0))
  assert.ok(subset.has(1))
  assert.ok(subset.has(2))
  assert.ok(subset.size<faces.length*.5)
  let covered=0,nearEdge=0
  const orient=([x,y],[u,v],[s,t])=>(u-x)*(t-y)-(v-y)*(s-x)
  for(const [i,tri] of faces.entries()){
    // Perturb each projected vertex independently. Use a direct
    // edge test at half-pixel centres, not the culler's slack test.
    for(let n=0;n<24;n++){
      const [a,b,c]=tri.map(pair=>pair.map(x=>n?x+(rand()-.5)*.178:x))
      if(orient(a,b,c)>=0)continue
      for(let j=Math.floor(a[1])-2;j<=Math.floor(a[1])+2;j++)
        for(let k=Math.floor(a[0])-2;k<=Math.floor(a[0])+2;k++){
          const p=[k+.5,j+.5]
          if(orient(a,b,p)>0||orient(b,c,p)>0||orient(c,a,p)>0)continue
          covered++
          if(n && tri.some((q,l)=>orient(q,tri[(l+1)%3],p)>0))nearEdge++
          assert.ok(subset.has(i),'missing face '+i)
        }
    }
  }
  assert.ok(covered>2000 && nearEdge>300)
  s.map={samples:4}
  assert.equal(draw().size,faces.length)
  g.dispose()
  mesh.material.dispose()
})

test('the two pilot boats keep their shadow when only its far end reaches the camera',()=>{
  const scene=new T.Scene(),sun=new T.DirectionalLight(),eye=new T.PerspectiveCamera(17,1.6,.025,480)
  const light=sun.shadow,frustum=light.getFrustum(),original=frustum.intersectsObject
  const gpu={shadowMap:{type:T.PCFShadowMap,enabled:true}}
  Object.assign(light.camera,{left:-61,right:61,bottom:-61,top:61,near:1,far:147})
  light.mapSize.setScalar(2048)
  light.camera.updateProjectionMatrix()
  sun.position.set(-37,21,-53)
  sun.updateMatrixWorld()
  light.updateMatrices(sun)
  const dispose=sunView(scene,sun,42)
  const hull=new T.BufferGeometry()
  hull.boundingSphere=new T.Sphere(new T.Vector3(.12435,2.6935,0),6.624)
  const boat=new T.Mesh(hull,new T.MeshLambertMaterial())
  const screen=new T.Frustum(),matrix=new T.Matrix4(),target=new T.Vector3()
  const point=new T.Vector3()
  let outside=0,hidden=0,lit=0
  for(const sign of [1,-1])for(let i=0;i<48;i++){
    const t=i*Math.PI/24
    boat.position.set(-sign*4.03,-1.05+.071*Math.sin(t),-sign*49.6)
    boat.rotation.set(0,(sign===1?0:Math.PI)-.315,.012*Math.sin(t+.56))
    boat.updateMatrixWorld()
    assert.ok(original.call(frustum,boat))
    eye.position.set(35*Math.sin(t),1.64,36*Math.cos(t))
    // Aim at the mast shadow on a hypothetical receiver just below
    // the water. A visible receiver must keep the whole caster.
    point.set(-.24,6.45,0).applyMatrix4(boat.matrixWorld)
    target.copy(point).addScaledVector(sun.position,-(point.y+1.22)/21)
    eye.lookAt(target)
    eye.updateMatrixWorld()
    screen.setFromProjectionMatrix(matrix.multiplyMatrices(eye.projectionMatrix,eye.matrixWorldInverse))
    assert.ok(screen.containsPoint(target))
    if(!screen.intersectsObject(boat))outside++
    scene.onBeforeRender(gpu,scene,eye,null)
    assert.equal(frustum.intersectsObject(boat),true)
    lit++
    eye.lookAt(eye.position.clone().multiplyScalar(2))
    eye.updateMatrixWorld()
    scene.onBeforeRender(gpu,scene,eye,null)
    if(!frustum.intersectsObject(boat))hidden++
    scene.onBeforeRender(gpu,scene,eye,{})
    assert.equal(frustum.intersectsObject(boat),true)
  }
  assert.ok(lit===96 && outside>10 && hidden>30)
  dispose()
  hull.dispose()
  boat.material.dispose()
})

test('the inlet prepares in its own target and returns to a full mirrored mesh on fallback',()=>{
  const bank=new T.Texture(),water=ocean(bank,true)
  const mesh=new T.Mesh(new T.BoxGeometry(1,2,3),new T.MeshBasicMaterial())
  const source=mesh.geometry.index.array,full=source.slice()
  water.connect([mesh],[],mesh)
  const panel=new T.Mesh(),prior=new T.WebGLRenderTarget(1,1)
  let active=prior,face=4,mip=1,fail=false,draws=0,released=0
  const records=[]
  const renderer={
    getDrawingBufferSize:s=>s.set(844,390),
    getRenderTarget:()=>active,getActiveCubeFace:()=>face,getActiveMipmapLevel:()=>mip,
    setRenderTarget:(target,f=0,m=0)=>{active=target;face=f;mip=m},
    clear(){},
    render(scene,eye){
      draws++
      assert.notEqual(active,prior)
      assert.equal(active.width,256)
      assert.equal(active.height,118)
      assert.ok(eye.position.y < -1)
      if(fail)throw Error('lost frame')
      const visible=scene.children.filter(n=>n.visible)
      assert.equal(visible.length,1)
      records.push(visible[0])
    }
  }
  const restored=()=>{
    assert.equal(active,prior)
    assert.equal(face,4)
    assert.equal(mip,1)
  }
  const eye=new T.PerspectiveCamera()
  function view(z,yaw=0){
    eye.position.set(0,1.6,z)
    eye.rotation.y=yaw
    eye.updateMatrixWorld()
    water.mesh.onBeforeRender(renderer,null,eye)
    restored()
    return water.mesh.material.uniforms.weight.value
  }
  water.prepare(renderer,()=>({panel,dispose(){released++}}))
  assert.equal(records[0],panel)
  restored()
  assert.equal(view(32),0)
  assert.equal(view(-25),0)
  assert.equal(draws,1)
  const gain=view(-25.1)
  assert.ok(gain>0 && gain<.001)
  assert.equal(records.at(-1),panel)
  assert.equal(view(36,Math.PI),1)
  assert.equal(records.at(-1),panel)
  fail=true
  assert.throws(()=>view(-33),/lost frame/)
  restored()
  fail=false
  water.restore()
  source.fill(0)
  assert.equal(view(-34),1)
  const copy=records.at(-1)
  assert.notEqual(copy,panel)
  assert.deepEqual(copy.geometry.index.array,full)
  assert.equal(view(0),0)
  assert.equal(draws,5)
  water.dispose()
  assert.equal(released,1)
  for(const item of [panel,mesh,water.mesh]){
    item.geometry.dispose()
    item.material.dispose()
  }
  prior.dispose()
  bank.dispose()
})
