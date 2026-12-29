// The CPU adapter reuses only static color and inverse depth.
// Verify the actual shipped module with a clipped sloped wall and moving lid.
import test from 'node:test'
import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'

const source=new URL('../src/software/raster.wasm',import.meta.url)
const model=[1,0,0,0,0,1,0,0,0,0,1,0,0,0,0,1]
async function surface(pages=1){
  const {instance}=await WebAssembly.instantiate(await readFile(source))
  const cpu=instance.exports
  cpu.memory.grow(pages)
  const floats=(address,n)=>new Float32Array(cpu.memory.buffer,address,n)
  const uniforms=floats(cpu.address(0),64)
  uniforms.set(model,32)
  uniforms.set([1,1,1],48)
  const size=96
  const depth=floats(cpu.address(2),size*size)
  const indices=cpu.base()+4*12*4
  new Uint32Array(cpu.memory.buffer,indices,6).set([0,1,2,0,2,3])
  const vertex=floats(cpu.base(),4*12)
  function begin(yaw=0,dx=0,lens=1,w=size,h=size,near=.025){
    const c=Math.cos(yaw),s=Math.sin(yaw)
    uniforms.set([c,0,s,0,0,1,0,0,-s,0,c,0,dx,0,0,1,lens,lens,near,480])
    cpu.begin(w,h)
  }
  function draw(z=4,slope=.22,half=8){
    const points=[[-1,-1],[1,-1],[1,1],[-1,1]]
    for(const [i,[a,b]] of points.entries()){
      const x=a*half,y=b*half
      vertex.set([x,y,-z+x*slope,0,0,1,1,1,1,0,0,0],i*12)
    }
    cpu.draw(2,cpu.base(),4,indices,6,0,0)
  }
  function save(){
    begin()
    cpu.expand()
    draw()
    cpu.storeDock()
  }
  return {cpu,begin,draw,save,depth,size,vertex,indices}
}

test('conservative static batches preserve an aperture one pixel wide',async()=>{
  const {cpu,begin,depth,size,vertex,indices}=await surface(4)
  const base=cpu.base()+1024
  // Same input, except for padding to activate static run culling. Repeat
  // the trailing pair of quads across the boundary at 72 indices.
  const blocked=new Float32Array(cpu.memory.buffer,base,4000*12)
  const order=new Uint32Array(cpu.memory.buffer,base+blocked.byteLength,84)
  function quad(dst,off,l,r,z,y=1){
    for(const [i,[x,h]] of [[l,-y],[r,-y],[r,y],[l,y]].entries())
      dst.set([x,h,-z,0,0,1,.2,.4,.8,0,0,0],(off+i)*12)
  }
  quad(blocked,0,-8,8,4,8)
  quad(blocked,4,-.4,.4,3,.4)
  for(let i=0;i<order.length;i+=6){
    const n=i>=72?4:0
    order.set([n,n+1,n+2,n,n+2,n+3],i)
  }
  function sample(count,column,opening,yaw,shift){
    begin(yaw,shift)
    const x=column*4/size-2
    if(opening!==null){
      for(const [l,r] of [[-7,x],[x+opening*4/size,7]]){
        quad(vertex,0,l,r,2,6)
        cpu.draw(2,cpu.base(),4,indices,6,0,0)
      }
    }
    cpu.draw(2,base,count,order.byteOffset,order.length,0,0)
    cpu.background()
    return depth.slice()
  }
  for(const column of [0,2,25,48,73,95]){
    for(const opening of [null,0,1,5]){
      for(const [yaw,shift] of [[0,0],[.022,0],[-.041,.001],[.39,-.28]]){
        const args=[column,opening,yaw,shift]
        const result=sample(4000,...args)
        const reference=sample(8,...args)
        // The optimized transforms can round inverse depth one ULP
        // differently. No extra cleared pixel or surface swap is allowed.
        let error=0
        for(let i=0;i<result.length;i++)error=Math.max(error,Math.abs(result[i]-reference[i]))
        assert.ok(error<1e-7,JSON.stringify({args,error}))
        if(!yaw && opening===1){
          const row=result.subarray(size*size/2,size*size/2+size)
          assert.equal(row.filter(r=>r<.499).length,1)
          assert.ok(Math.abs(row[column]-(column===48?1/3:1/4))<1e-6)
        }
      }
    }
  }
})

test('recoil uses the same ray depth as a new raster, without retaining a moving lid',async()=>{
  const {cpu,begin,draw,save,depth,size}=await surface()
  const angle=.022
  begin(angle)
  draw()
  cpu.background()
  const exact=depth.slice()
  save()
  const first=depth.slice()
  draw(2,0,.46)
  const center=(size/2)*(size+1)
  assert.ok(Math.abs(depth[center]-.5)<1e-6)
  for(const yaw of [angle,-.03,angle,0,angle]){
    begin(yaw)
    assert.equal(cpu.restoreDock(0),1)
    if(!yaw)assert.deepEqual(depth,first)
    if(yaw===angle){
      let difference=0
      for(let i=0;i<depth.length;i++)difference=Math.max(difference,Math.abs(depth[i]-exact[i]))
      assert.ok(difference<1e-5,'inverse depth diverged by '+difference)
    }
    draw(1.5,0,.6)
  }
  begin(angle)
  assert.equal(cpu.restoreDock(1),0,'settled on a new view')
  draw()
  cpu.background()
  assert.deepEqual(depth,exact)
})

test('a new eye, viewport, magnification or turn beyond the collar requires a new projection',async()=>{
  const {cpu,begin,draw,save,depth,size}=await surface()
  for(const args of [[0,.001],[0,0,2],[0,0,1,size,size-1],[.53],[Math.PI]]){
    save()
    begin(...args)
    assert.equal(cpu.restoreDock(0),0)
  }
  begin()
  draw(.5,.73)
  cpu.background()
  assert.ok(depth.every(x=>Number.isFinite(x) && x>=0 && x<=40.001))
  assert.ok(depth.some(x=>x>1))
  begin()
  assert.equal(cpu.restoreDock(0),0,'the earlier view was overwritten')
  assert.throws(()=>cpu.begin(2048,size),WebAssembly.RuntimeError)
})

test('late dock colour leaves opaque actors intact and precedes the sight blend',async()=>{
  const {cpu,begin,draw,depth,size,vertex,indices}=await surface()
  const memory=cpu.memory.buffer
  const pixel=new Uint32Array(memory,cpu.address(1),size*size)
  const toColor=new Uint32Array(memory,cpu.address(3),4096)
  const toLinear=new Float32Array(memory,cpu.address(4),256)
  const uniforms=new Float32Array(memory,cpu.address(0),64)
  for(let i=0;i<4096;i++)toColor[i]=Math.round(i*255/4095)
  for(let i=0;i<256;i++)toLinear[i]=i/255
  function quad(kind,z,l,r,color){
    for(const [i,[x,y]] of [[l,-1],[r,-1],[r,1],[l,1]].entries()){
      vertex.set([x*z,y*z,-z,0,0,1,...color,.15625,.32,0],i*12)
    }
    cpu.draw(kind,cpu.base(),4,indices,6,0,0)
  }
  function render(early,focus,hole,offset){
    begin()
    draw(5,.18)
    if(early)cpu.resolveDock()
    quad(7,2,-.89,offset,[.83,.04,.03])
    cpu.skyline()
    uniforms.set([focus,0,0,hole],51)
    quad(10,1,-.38,.8,[.03,.04,.93])
    cpu.resolveDock()
    return {color:pixel.slice(),depth:depth.slice()}
  }
  for(const offset of [-.14,.19])for(const focus of [0,.55,1])for(const hole of [0,.087]){
    const expected=render(true,focus,hole,offset)
    const actual=render(false,focus,hole,offset)
    const mid=(size/2)*(size+1)
    assert.ok(new Set(actual.color).size>=3)
    assert.equal(actual.depth[mid-32],.5)
    assert.ok(actual.depth[mid+44]<.31)
    if(!hole)assert.equal(actual.depth[mid],1)
    else if(offset>0)assert.equal(actual.depth[mid],.5)
    else assert.ok(actual.depth[mid]<.31)
    assert.deepEqual(actual.depth,expected.depth)
    assert.deepEqual(actual.color,expected.color)
  }
})

test('guard coverage resolves once against the pier and survives fresh and cached occlusion',async()=>{
  const {cpu,begin,depth,size,vertex,indices}=await surface()
  const memory=cpu.memory.buffer
  const rgb=new Uint32Array(memory,cpu.address(1),size*size)
  const encode=new Uint32Array(memory,cpu.address(3),4096)
  const decode=new Float32Array(memory,cpu.address(4),256)
  for(let i=0;i<4096;i++)encode[i]=Math.round(i*255/4095)
  for(let i=0;i<256;i++)decode[i]=i/255
  function quad(kind,z,l,r,y0,y1,color){
    for(const [i,[x,y]] of [[l,y0],[r,y0],[r,y1],[l,y1]].entries()){
      vertex.set([(x/48-1)*z,(y/48-1)*z,-z,0,0,1,...color,.15625,.32,0],i*12)
    }
    cpu.draw(kind,cpu.base(),4,indices,6,0,0)
  }
  const mid=48*size
  function dock(){
    quad(2,8,-64,160,-64,160,[.07,.24,.93])
    quad(2,2,-64,43,-64,160,[.02,.82,.44])
  }
  function render(cached,offset,role=7){
    begin()
    if(cached)assert.equal(cpu.restoreDock(1),1)
    else dock()
    // The edge of the foreground dock is x=43. One exposed
    // column, one pinhole or a coplanar surface must keep the draw.
    assert.equal(cpu.behindCover(21,30,22,38,3.6),1)
    assert.equal(cpu.behindCover(21,30,23,38,3.6),0)
    assert.equal(cpu.behindCover(21,30,22,38,2),0)
    const pixel=39+54*size,old=depth[pixel]
    depth[pixel]=0
    assert.equal(cpu.behindCover(21,30,22,38,3.6),0)
    depth[pixel]=old
    assert.equal(cpu.beginFigure(19,22,55,52),1)
    assert.equal(cpu.behindCover(0,0,8,8,3.6),0)
    assert.equal(cpu.beginFigure(0,0,8,8),0)
    quad(role,4,23,offset,26,68,[.98,.02,.03])
    cpu.endFigure()
    // The next draw is at the normal resolution and can be in front.
    quad(6,1,68,89,31,58,[.35,.35,.35])
    cpu.background()
    return {color:rgb.slice(),depth:depth.slice()}
  }
  begin()
  for(const args of [[0,0,113,12],[0,0,12,0],[-1,4,10,10],[95,92,8,8],[0,7,9,90]]){
    assert.equal(cpu.beginFigure(...args),0)
    assert.equal(cpu.behindCover(...args,3.6),0)
  }
  dock()
  cpu.background()
  const back=rgb.slice(),z=depth.slice()
  const half=render(false,55.5)
  const full=render(false,56)
  const probe=mid+55
  assert.notEqual(full.color[probe],back[probe])
  for(const shift of [0,8,16]){
    const channel=p=>(p[probe]>>>shift)&255
    assert.ok(Math.abs(channel(half.color)-.5*(channel(back)+channel(full.color)))<=1)
  }
  for(let y=0;y<size;y++)for(let x=0;x<size;x++){
    const i=y*size+x
    if(x>=68 && x<89 && y>=31 && y<58)assert.ok(Math.abs(half.depth[i]-1)<1e-6)
    else if(x>=43 && x<=55 && y>=26 && y<68)assert.ok(Math.abs(half.depth[i]-.25)<1e-6)
    else {
      assert.equal(half.depth[i],z[i])
      assert.equal(half.color[i],back[i])
    }
  }
  begin()
  cpu.expand()
  dock()
  cpu.storeDock()
  assert.deepEqual(render(true,55.5),half)
  const hidden=render(true,42,8)
  assert.equal(hidden.color[probe],back[probe])
  assert.equal(hidden.depth[probe],z[probe])
  assert.deepEqual(render(true,55.5),half)
  begin()
  assert.equal(cpu.beginFigure(2,3,10,12),1)
  assert.throws(()=>quad(2,6,0,24,0,24,[1,1,1]),WebAssembly.RuntimeError)
})

test('inspection resolves the nearest kit, respects view offsets and leaves game buffers intact',async()=>{
  // The studio can exceed the 800 px gameplay collar in both directions.
  const w=1920,h=1024,bytes=w*h*4
  const {cpu,begin,vertex,indices}=await surface(1+Math.ceil(2*bytes/65536))
  const old=[cpu.address(1),cpu.address(2)]
  const image=cpu.base()+1024,memory=cpu.memory.buffer
  const color=new Uint32Array(memory,image,w*h)
  const depth=new Float32Array(memory,image+bytes,w*h)
  const u=new Float32Array(memory,cpu.address(0),96)
  const gamma=new Uint32Array(memory,cpu.address(3),4096)
  for(let i=0;i<4096;i++)gamma[i]=Math.round(255*Math.sqrt(i/4095))
  begin()
  u[28]=.5
  u[29]=-.25
  u[30]=1
  u.fill(1,64,70)
  const panel=(z,blue=0)=>{
    for(const [k,[x,y]] of [[-1,-1],[1,-1],[1,1],[-1,1]].entries())
      vertex.set([x*.4,y*.4,-z,0,0,1,1-blue,.02,blue,.16,0,0],12*k)
    cpu.draw(6,cpu.base(),4,indices,6,0,0)
  }
  const center=h*.625*w+w*.25
  cpu.inspect(w,h,image,image+bytes)
  panel(2)
  panel(4,1)
  assert.equal(color[center],0,'depth pass emitted colour')
  assert.equal(depth[center],.5)
  cpu.finishDepth()
  panel(4,1)
  assert.equal(color[center],0,'far object showing through the near object')
  panel(2)
  assert.equal(color[center]>>>24,255)
  assert.ok((color[center]&255)>(color[center]>>16&255))
  assert.equal(color[h*.5*w+w*.5],0,'background must be transparent')
  cpu.inspect(w,h,image,image+bytes)
  assert.equal(color[center],0)
  assert.equal(depth[center],0)
  assert.throws(()=>cpu.draw(2,cpu.base(),4,indices,6,0,0),WebAssembly.RuntimeError)
  assert.throws(()=>cpu.inspect(2049,1,image,image+bytes),WebAssembly.RuntimeError)
  begin()
  assert.deepEqual([cpu.address(1),cpu.address(2)],old)
})

test('stack shade changes only the held key light, preserving depth and local flash',async()=>{
  const {cpu,begin,depth,size,vertex,indices}=await surface()
  const memory=cpu.memory.buffer
  const pixel=new Uint32Array(memory,cpu.address(1),size*size)
  const toColor=new Uint32Array(memory,cpu.address(3),4096)
  const u=new Float32Array(memory,cpu.address(0),64)
  for(let i=0;i<4096;i++)toColor[i]=Math.round(i*255/4095)
  for(const [i,[x,y]] of [[-1,-1],[1,-1],[1,1],[-1,1]].entries()){
    vertex.set([x,y,-1,0,1,0,.48,.44,.4,.15625,.32,0],i*12)
  }
  const mid=size/2*(size+1)
  function sample(kind,shade,power=0){
    u.set([0,2,-1,power],20)
    u[55]=shade
    begin()
    cpu.draw(kind,cpu.base(),4,indices,6,0,0)
    assert.equal(depth[mid],1)
    return pixel[mid]&255
  }
  const sun=sample(10,0),under=sample(10,.689)
  assert.ok(sun>under && under>0)
  assert.ok(sample(10,.689,2)>under)
  assert.equal(sample(6,0),sample(6,.689))
})

test('clipping a lit kit across the eye plane preserves both sides of the diagonal',async()=>{
  const {cpu,begin,vertex,indices,size}=await surface(2)
  const memory=cpu.memory.buffer,area=size*size
  const table=new Uint32Array(memory,cpu.address(3),4096)
  for(let i=0;i<table.length;i++)table[i]=Math.round(i*255/4095)
  const u=new Float32Array(memory,cpu.address(0),96)
  u[30]=1
  u.fill(1,64,70)
  const image=cpu.base()+1024
  // Both triangles cross the default near plane. Shrink only that plane
  // for the reference. Lighting at the surviving samples must be continuous.
  function paint(near,studio,kind){
    begin(0,0,1,size,size,near)
    if(studio)cpu.inspect(size,size,image,image+area*4)
    const draw=()=>cpu.draw(kind,cpu.base(),4,indices,6,0,0)
    if(studio){draw();cpu.finishDepth()}
    draw()
    const color=new Uint32Array(memory,cpu.address(1),area)
    const depth=new Float32Array(memory,cpu.address(2),area)
    return {color:color.slice(),depth:depth.slice()}
  }
  for(const [studio,kind] of [[false,7],[false,10],[true,6]]){
    for(const [i,[x,y]] of [[-1,-1],[1,-1],[1,1],[-1,1]].entries()){
      const z=x<0?.0125:.0375
      vertex.set([.8*x*z,.8*y*z,-z,-.5*x,.6*y,1,.5+.3*x,.4-.3*y,.32,.16,.2,0],i*12)
    }
    const reference=paint(.005,studio,kind)
    const clipped=paint(.025,studio,kind)
    let visible=0,removed=0,delta=0
    const colors=new Set()
    for(let i=0;i<area;i++){
      if(!clipped.depth[i]){
        if(reference.depth[i])removed++
        continue
      }
      visible++
      assert.ok(Math.abs(clipped.depth[i]-reference.depth[i])<.0001)
      const word=clipped.color[i]
      colors.add(word)
      assert.equal(word>>>24,255)
      for(const n of [0,8,16])
        delta=Math.max(delta,Math.abs((word>>>n&255)-(reference.color[i]>>>n&255)))
    }
    assert.ok(visible>1100 && removed>4000 && colors.size>40)
    assert.ok(delta<=1,'lighting changed by '+delta+' codes on material '+kind)
  }
})

test('opaque equipment with heavy overlap matches drawing each triangle separately',async()=>{
  const {cpu,begin,size,depth}=await surface()
  const memory=cpu.memory.buffer
  const u=new Float32Array(memory,cpu.address(0),96)
  const color=new Uint32Array(memory,cpu.address(1),size*size)
  const table=new Uint32Array(memory,cpu.address(3),4096)
  for(let i=0;i<table.length;i++)table[i]=Math.round(i*255/4095)
  const points=[],indices=[]
  // The rear face fills the screen. Two equal depths compete in the
  // middle. The front strip crosses the near plane, then the eye.
  for(const [z0,z1,half,r] of [[4,4,1.1,.2],[3,1,.99,.8],[3,1,.99,.4],
    [.012,.04,.72,.3],[.1,-.006,.36,.6]]){
    const base=points.length/12
    for(const [x,y] of [[-1,-1],[1,-1],[1,1],[-1,1]]){
      const z=x<0?z0:z1
      points.push(x*half*Math.abs(z),y*half*Math.abs(z),-z,0,.7,.7,r,.5,1-r,.16,.4,0)
    }
    for(const i of [0,1,2,0,2,3])indices.push(base+i)
  }
  new Float32Array(memory,cpu.base(),points.length).set(points)
  const start=cpu.base()+points.length*4
  new Uint32Array(memory,start,indices.length).set(indices)
  function render(step,kind,hole){
    begin()
    color.fill(0)
    u[54]=hole
    for(let i=0;i<indices.length;i+=step)
      cpu.draw(kind,cpu.base(),points.length/12,start+i*4,step,0,0)
    assert.ok(depth.every(v=>Number.isFinite(v) && v>=0))
    assert.ok(new Set(color).size>=4)
    return {color:color.slice(),depth:depth.slice()}
  }
  for(const [kind,hole] of [[6,0],[10,0],[10,.165]]){
    assert.deepEqual(render(indices.length,kind,hole),render(3,kind,hole))
  }
})

test('software edge pass softens corners once without smearing linework or modifying depth',async()=>{
  const {cpu,begin,depth,size}=await surface()
  begin()
  const cells=size*size
  const px=new Uint32Array(cpu.memory.buffer,cpu.address(1),cells)
  const dark=0xff101010,light=0xffeeeeee
  const pos=(x,y)=>y*size+x
  for(let y=0;y<size;y++)for(let x=0;x<size;x++){
    px[pos(x,y)]=(x<24||y<32||x===64)?light:dark
    depth[pos(x,y)]=(x+y)/2048
  }
  const original=px.slice(),z=depth.slice()
  cpu.edges()
  const corner=pos(24,32),out=px.slice()
  assert.ok(out[corner]>dark && out[corner]<light)
  assert.equal(out[corner]>>>24,255)
  for(let i=0;i<cells;i++)if(i!==corner && i!==pos(63,32) && i!==pos(65,32))assert.equal(out[i],original[i],String(i))
  assert.deepEqual(depth,z)
  px.set(original)
  cpu.edges()
  assert.deepEqual(px,out)
  // Mirror across both axes so neither scan direction can bias the result.
  px.set(original.reverse())
  cpu.edges()
  assert.deepEqual(px,out.reverse())
})

// Compare the shipped SIMD module with an independent per-channel version.
// The last group can have any number of valid lanes on a phone rotation.
test('edge blending is bit exact across every tail width and leaves padding untouched',async()=>{
  const {cpu,begin}=await surface()
  let seed=5803
  const random=()=>seed=(Math.imul(seed,1664525)+1013904223)>>>0
  function blend(a,b,t){
    let pixel=0
    for(const bit of [0,8,16,24]){
      const value=((a>>>bit&255)*(256-t)+(b>>>bit&255)*t)>>>8
      pixel|=value<<bit
    }
    return pixel>>>0
  }
  const light=p=>(p&255)+2*((p>>>8)&255)+(p>>>16&255)
  for(const width of [3,4,5,6,7,8,9,10,11,12,13,15,16,31,129,389,568,640,767,768,777,800]){
    const height=width%11+7,count=width*height
    begin(0,0,1,width,height)
    const px=new Uint32Array(cpu.memory.buffer,cpu.address(1),count+16)
    const depth=new Uint32Array(cpu.memory.buffer,cpu.address(2),count+16)
    for(let i=0;i<px.length;i++){
      px[i]=random()|0xff000000
      depth[i]=random()
    }
    const z=depth.slice(),expected=px.slice()
    const axis=(n,offset)=>{
      const l=light(px[n])
      const lo=light(px[n-offset])-l,hi=light(px[n+offset])-l
      const a=Math.abs(lo),b=Math.abs(hi)
      if(Math.max(a,b)<=Math.max(Math.min(a,b)*2,74))return
      return a>b?[px[n-offset],lo]:[px[n+offset],hi]
    }
    if(width>=4)for(let y=1;y<height-1;y++)for(let x=1;x<width-1;x++){
      const i=y*width+x
      const a=axis(i,1),b=axis(i,width)
      if(!a || !b || Math.sign(a[1])!==Math.sign(b[1]))continue
      const k=Math.min(Math.abs(a[1]),Math.abs(b[1]))
      expected[i]=blend(px[i],blend(a[0],b[0],128),Math.min(56,Math.floor((k-56)/2)))
    }
    cpu.edges()
    assert.equal(px.findIndex((p,i)=>p!==expected[i]),-1,'colour at width '+width)
    assert.equal(depth.findIndex((d,i)=>d!==z[i]),-1,'depth at width '+width)
  }
})

test('the mirror clips submerged fragments before depth and preserves the main recoil cache',async()=>{
  const {cpu,begin,draw,save,depth,size}=await surface(10)
  const memory=cpu.memory.buffer
  const uniform=new Float32Array(memory,cpu.address(0),64)
  const base=cpu.base()+1024,indices=base+8*48
  const points=new Float32Array(memory,base,8*12)
  // Eye 2.1 m under the deck. Two overlapping walls at z=-2 and -6.
  // A ray just above the waterline on the far wall is still under
  // water on the near wall. A depth-only clip would lose the far wall.
  for(const [i,d] of [2,6].entries()){
    for(const [j,[x,y]] of [[-1,-1],[1,-1],[1,1],[-1,1]].entries()){
      points.set([x*10,y*10,-d,0,0,1,.2,.4,.3,0,0,0],(4*i+j)*12)
    }
  }
  new Uint32Array(memory,indices,12).set([0,1,2,0,2,3,4,5,6,4,6,7])
  const color=indices+128,z=color+4*256*256
  const pixels=new Uint32Array(memory,color,256*256),mirror=new Float32Array(memory,z,256*256)
  const main=cpu.address(1),mainZ=cpu.address(2)
  const frame=new Uint32Array(memory,main,size*size)
  const turn=.021
  begin(turn)
  draw()
  cpu.background()
  const exact=depth.slice()
  save()
  const principal=depth.slice(),before=frame.slice()
  uniform[13]=-2.1
  for(const [w,h] of [[256,144],[73,93],[144,256],[73,93]]){
    pixels.fill(21)
    mirror.fill(31)
    cpu.reflectCoast(w,h,color,z,base,8,indices,12)
    assert.equal(cpu.address(1),main)
    assert.equal(cpu.address(2),mainZ)
    assert.deepEqual(frame,before)
    assert.deepEqual(depth,principal)
    for(let y=0;y<h;y++){
      const ray=2*(y+.5)/h-1
      const want=2*ray>1.044 ? .5 : 6*ray>1.044 ? 1/6 : 0
      for(let x=0;x<w;x++){
        const i=y*w+x
        assert.ok(Math.abs(mirror[i]-want)<1e-6)
        assert.equal(pixels[i]>>>24,want ? 255 : 0)
      }
    }
    assert.equal(pixels[w*h],21)
    assert.equal(mirror[w*h],31)
  }
  begin(turn)
  assert.equal(cpu.restoreDock(0),1)
  for(let i=0;i<depth.length;i++)assert.ok(Math.abs(depth[i]-exact[i])<1e-5)
  assert.throws(()=>cpu.reflectCoast(256,257,color,z,base,8,indices,12),WebAssembly.RuntimeError)
})

test('a heap growth inside a distant guard draw keeps the full scene bound for presentation',async()=>{
  const {cpu,begin,draw,size}=await surface()
  begin()
  draw()
  cpu.background()
  const main=cpu.address(1),mainZ=cpu.address(2)
  const before=new Uint32Array(cpu.memory.buffer,main,size*size).slice()
  const depth=new Float32Array(cpu.memory.buffer,mainZ,size*size).slice()
  assert.equal(cpu.beginFigure(11,20,42,59),1)
  cpu.memory.grow(1)
  // This is when buffers.js calls the view refresh, before endFigure.
  const color=new Uint32Array(cpu.memory.buffer,cpu.address(1),size*size)
  const z=new Float32Array(cpu.memory.buffer,cpu.address(2),size*size)
  cpu.endFigure()
  assert.equal(color.byteOffset,main)
  assert.equal(z.byteOffset,mainZ)
  assert.deepEqual(color,before)
  assert.deepEqual(z,depth)
})
