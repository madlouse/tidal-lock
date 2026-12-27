import source from './raster.wasm?url&inline'

// Each viewer or match owns its memory. Refresh outstanding views after
// growing the heap, and upload a mesh at most once for this renderer.
export async function rasterBuffers(onGrow){
  const buffer=source.startsWith('data:')?
    Uint8Array.from(atob(source.slice(source.indexOf(',')+1)),c=>c.charCodeAt(0)):
    await fetch(source).then(r=>r.arrayBuffer())
  const {instance}=await WebAssembly.instantiate(buffer)
  const wasm=instance.exports
  const arena=wasm.memory
  let cursor=wasm.base()
  let data=arena.buffer
  const buffers=new WeakMap()
  const table=(slot,size,Type)=>new Type(arena.buffer,wasm.address(slot),size)
  function alloc(size){
    const ptr=cursor
    cursor+=(size+15)&~15
    if(cursor>data.byteLength){
      arena.grow(Math.max(64,Math.ceil((cursor-data.byteLength)/65536)))
      data=arena.buffer
      onGrow?.()
    }
    return ptr
  }

  const forward=table(3,4096,Uint32Array),inverse=table(4,256,Float32Array)
  for(let i=0;i<4096;i++){
    const n=i/4095
    forward[i]=Math.round(255*(n<.0031308?n*12.92:1.055*n**(1/2.4)-.055))
  }
  for(let i=0;i<256;i++){
    const n=i/255
    inverse[i]=n<.04045?n/12.92:((n+.055)/1.055)**2.4
  }

  function attributes(geo){
    if(buffers.has(geo))return buffers.get(geo)
    const {position:p,normal:n,color:c,uv,stone}=geo.attributes
    const v=p.count, count=geo.index.count
    if(v>184000)throw Error('Software mesh exceeds vertex capacity')
    const ptr=alloc(v*48+count*4)
    const index=ptr+v*48
    new Uint32Array(data,index,count).set(geo.index.array)
    const a=new Float32Array(data,ptr,v*12)
    for(let i=0,w=0;i<v;i++,w+=12){
      a[w]=p.getX(i);a[w+1]=p.getY(i);a[w+2]=p.getZ(i)
      a[w+3]=n.getX(i);a[w+4]=n.getY(i);a[w+5]=n.getZ(i)
      a[w+6]=c?c.getX(i):1;a[w+7]=c?c.getY(i):1;a[w+8]=c?c.getZ(i):1
      a[w+9]=uv?uv.getX(i):0;a[w+10]=uv?uv.getY(i):0
      a[w+11]=stone?stone.getX(i):0
    }
    const geometry={ptr,index,v,count}
    buffers.set(geo,geometry)
    return geometry
  }

  return {wasm,table,alloc,attributes}
}
