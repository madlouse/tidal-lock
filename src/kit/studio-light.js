import * as T from 'three'
import { loadWeather } from '../weather.js'

// The studio always looks at the same unoccupied quay at time zero.
// These are the linear pixels read from the six render-target faces.
// Keep their order and vertical orientation when uploading the cube.
export async function studioLight(){
  const width=192,size=width*width*4
  try{
    const inflater=new DecompressionStream('gzip')
    const r=await fetch(new URL('./studio.bin',import.meta.url))
    if(!r.ok)throw Error('Missing studio probe')
    const bytes=await new Response(r.body.pipeThrough(inflater)).arrayBuffer()
    if(bytes.byteLength!==size*6)throw Error('Truncated studio probe')
    const images=Array.from({length:6},(_,i)=>
      new T.DataTexture(new Uint8Array(bytes,i*size,size),width,width))
    const texture=new T.CubeTexture(images)
    texture.needsUpdate=true
    return {probe:{width,texture,dispose:()=>texture.dispose()}}
  }catch{
    // On older browsers or after a failed fetch, render the same view locally.
    return {sky:await loadWeather()}
  }
}
