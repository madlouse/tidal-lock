import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { gunzipSync, gzipSync } from 'node:zlib'
import * as T from 'three'
import { loadFinish, portFinish } from '../src/finish.js'
import { caseFinish } from '../src/supply.js'
import { BOUNDS } from '../src/map.js'
import { SUN } from '../src/level.js'
import { portShade } from '../src/kit/shadow.js'
import { finishMaterial } from '../src/kit/surface.js'
import { spentCases } from '../src/kit/brass.js'

const archive=readFileSync(new URL('../src/quay.bin',import.meta.url))
const bytes=new Uint8Array(gunzipSync(archive)).buffer
const fallback={getExtension:()=>null}
const native={getExtension:name=>name==='EXT_texture_compression_rgtc'?{}:null}

test('the port HDR probe, cloud bloom and solar visibility agree on the light direction',()=>{
  const {light,glow,visibility,dispose}=portFinish(bytes,fallback)
  assert.equal(light.mapping,T.CubeUVReflectionMapping)
  assert.equal(light.type,T.UnsignedInt5999Type)
  assert.equal(light.colorSpace,T.NoColorSpace)
  // Read the -Z face of the sharpest PMREM lobe, excluding its 1px gutter.
  const sun=SUN.clone().normalize()
  const x=128+Math.floor(32-31*sun.x/sun.z),y=64+Math.floor(32-31*sun.y/sun.z)
  function rgb(x,y){
    const v=light.image.data[y*light.image.width+x]
    return [0,9,18].map(i=>((v>>>i)&511)*2**((v>>>27)-24))
  }
  const [r,g,b]=rgb(x,y)
  assert.ok(r>1 && r>g && g>b && r>rgb(319-x,y)[0]*3)
  const u=Math.floor(512*(.5+Math.atan2(sun.x,-sun.z)/(Math.PI*2)))
  const v=Math.floor(144*Math.acos(sun.y)/(Math.PI/2+.105))
  assert.ok(glow.image.data[v*512+u]>100 && !glow.image.data[v*512+u+256])
  const {width,height,depth,data}=visibility.image
  let lit=0,dark=0
  for(let k=0;k<depth;k+=3)for(let j=0;j<height;j+=7)for(let i=0;i<width;i+=5){
    const x=BOUNDS*((2*i+1)/width-1),z=BOUNDS*((2*j+1)/height-1)
    const value=data[(k*height+j)*width+i]
    assert.equal(value,Math.round(255*(1-portShade(x,(k+.5)*8/depth,z))))
    if(value===255)lit++
    if(value===0)dark++
  }
  assert.ok(lit>0 && dark>0)
  dispose()
})

test('hardware BC5 and RG8 fallback share a linear coating, with cavities and relief along worn cuts',()=>{
  const a=portFinish(bytes,native),b=portFinish(bytes,fallback)
  assert.equal(a.normal.format,T.RED_GREEN_RGTC2_Format)
  assert.equal(b.normal.format,T.RGFormat)
  assert.equal(b.normal.generateMipmaps,true)
  assert.deepEqual(a.normal.mipmaps.map(t=>t.width),[256,128,64,32,16,8,4,2,1])
  for(const mip of a.normal.mipmaps)assert.equal(mip.data.byteLength,Math.max(16,mip.width*mip.height))
  for(const map of [a.normal,b.normal,a.paint]){
    assert.equal(map.colorSpace,T.NoColorSpace)
    assert.equal(map.minFilter,T.LinearMipmapLinearFilter)
    assert.equal(map.wrapS,T.RepeatWrapping)
    assert.equal(map.wrapT,T.RepeatWrapping)
  }
  const {data:p}=a.paint.image,{data:n}=b.normal.image
  const whole={count:0,ao:0,slope:0},cut={...whole}
  let hi=0,lo=255
  for(let i=0;i<p.length;i+=4){
    const sample=p[i+2]>128?cut:whole
    sample.count++
    sample.ao+=p[i]
    sample.slope+=Math.hypot(n[i/2]-127.5,n[i/2+1]-127.5)
    hi=Math.max(hi,p[i+1])
    lo=Math.min(lo,p[i+1])
  }
  assert.ok(cut.count>0 && cut.count<whole.count/10 && hi-lo>50)
  assert.ok(cut.ao/cut.count<whole.ao/whole.count)
  assert.ok(cut.slope/cut.count>whole.slope/whole.count)
  assert.notEqual(a.light,b.light)
  const released=new Set()
  for(const t of [a,b])for(const key of ['normal','glow','light','visibility','paint'])
    t[key].addEventListener('dispose',e=>released.add(e.target))
  a.dispose()
  assert.equal(released.size,5)
  b.dispose()
  assert.equal(released.size,10)
})

test('the underside lining is separate from iron, and equipment and cases reuse the level light',()=>{
  const port=portFinish(bytes,fallback)
  assert.notEqual(caseFinish(0x273944,-1),caseFinish(0x273944,1))
  assert.notEqual(caseFinish(0x273944,-1),caseFinish(0xe3b879,0))
  assert.notEqual(caseFinish(0xfff89a,0),caseFinish(0xff870a,0))
  for(const options of [{view:true},{studio:true},{role:'marksman'}]){
    const m=finishMaterial(null,{...options,finish:port})
    assert.equal(m.envMap,port.light)
    m.dispose()
  }
  const {material,shapes}=spentCases(port)
  assert.equal(material.envMap,port.light)
  material.map.dispose()
  material.dispose()
  for(const g of Object.values(shapes))g.dispose()
  port.dispose()
})

test('corrupt, obsolete, stalled and cancelled surface packs can recover without poisoning another view',async t=>{
  let called=0,signal,fetch
  t.mock.method(globalThis,'fetch',(_,options)=>{
    called++
    signal=options.signal
    return fetch()
  })
  assert.equal(await loadFinish(AbortSignal.abort()),null)
  assert.equal(called,0)
  const stale=new Uint8Array(bytes.slice(0))
  stale[7]++
  for(const payload of [null,archive.subarray(0,88),gzipSync(stale),gzipSync('truncated')]){
    fetch=()=>new Response(payload,{status:payload?200:404})
    assert.equal(await loadFinish(),null)
  }
  assert.equal(portFinish(stale.buffer,native),null)
  assert.equal(portFinish(null,native),null)
  fetch=()=>new Promise(()=>{})
  const ctrl=new AbortController()
  const canceled=loadFinish(ctrl.signal)
  ctrl.abort()
  assert.equal(await canceled,null)
  assert.ok(signal.aborted)
  t.mock.timers.enable({apis:['setTimeout']})
  const slow=loadFinish()
  t.mock.timers.tick(750)
  assert.equal(await slow,null)
  assert.ok(signal.aborted)
  t.mock.timers.reset()
  fetch=()=>new Response(archive)
  const result=await loadFinish()
  assert.deepEqual(result,bytes)
  assert.equal(await loadFinish(),result)
  assert.equal(await loadFinish(AbortSignal.abort()),null)
  assert.equal(called,7)
})
