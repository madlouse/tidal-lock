import { BufferAttribute } from 'three'
import { rasterBuffers } from './buffers.js'

// Only software adapters run this worker. Retain the geometry here throughout
// the inspection so each turn needs only camera, light and joint transforms.
async function open({parts,probe,fabric}){
  const {wasm,table,alloc,attributes}=await rasterBuffers()
  const meshes=parts.map(({arrays,index})=>{
    const decoded={}
    for(const [name,array,size,unit] of arrays)
      decoded[name]=new BufferAttribute(array,size,unit)
    return attributes({attributes:decoded,index:{array:index,count:index.length}})
  })
  const limit=1920,bytes=limit*limit*4,pixels=alloc(2*bytes)
  const u=table(0,96,Float32Array)
  table(6,256*256*4,Uint8Array).set(fabric)
  table(7,6*64*64*4,Uint8Array).set(probe)
  return ({width,height,uniforms,pose,kind})=>{
    if(width>limit || height>limit)throw Error('Studio image exceeds viewport')
    u.set(uniforms)
    wasm.inspect(width,height,pixels,pixels+bytes)
    const draw=()=>{
      for(const [key,matrix] of pose){
        const {ptr,v,index,count}=meshes[key]
        u.set(matrix,32)
        wasm.draw(kind,ptr,v,index,count,0,0)
      }
    }
    draw()
    wasm.finishDepth()
    draw()
    return new Uint8Array(wasm.memory.buffer,pixels,4*width*height).slice()
  }
}

let render
self.onmessage=async({data})=>{
  try{
    if(data.parts)render=await open(data)
    const pixels=render(data)
    self.postMessage(pixels,[pixels.buffer])
  }catch(error){
    self.postMessage({error:error.message})
  }
}
