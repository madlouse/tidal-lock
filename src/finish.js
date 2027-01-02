import * as T from 'three'
import { optionalWeather } from './weather.js'

// One optional, local pack. An unresponsive texture host cannot hold the
// room clock. Never cache a pending promise or share mutable GPU resources.
const side=256,width=336,header='QUAYv001'
const paintAt=header.length+width*side*4,tileBytes=side*side*4
const normalAt=paintAt+tileBytes
// The 2x2 and 1x1 mip levels still need one complete 16-byte BC5 block.
const glowAt=normalAt+87408,volumeAt=glowAt+512*144
const packSize=volumeAt+128*128*16
let saved
function valid(bytes){
  return bytes?.byteLength===packSize &&
    String.fromCharCode(...new Uint8Array(bytes,0,header.length))===header
}

export async function loadFinish(signal){
  if(signal?.aborted || !globalThis.DecompressionStream)return null
  if(saved)return saved
  return optionalWeather(async request=>{
    try{
      const r=await fetch(new URL('./quay.bin',import.meta.url),{signal:request})
      if(!r.ok || request.aborted)return null
      const stream=r.body.pipeThrough(new DecompressionStream('gzip'))
      const bytes=await new Response(stream).arrayBuffer()
      if(!valid(bytes) || request.aborted)return null
      return saved=bytes
    }catch{return null}
  },signal)
}

// RGTC is optional on mobile. Expand the same BC5 endpoints into RG8
// on those adapters. The GPU then builds the matching filtered mip chain.
function expand(blocks){
  const bytes=new Uint8Array(side*side*2)
  const table=new Uint8Array(8)
  let i=0
  for(let y=0;y<side;y+=4)for(let x=0;x<side;x+=4)for(let c=0;c<2;c++){
    const a=blocks[i++],b=blocks[i++]
    table[0]=a
    table[1]=b
    // The encoder always chooses the high endpoint first. On constant
    // blocks the sole index is zero.
    for(let k=1;k<=6;k++)table[k+1]=Math.round(((7-k)*a+k*b)/7)
    for(let j=0;j<4;j+=2){
      let indices=blocks[i++]|(blocks[i++]<<8)|(blocks[i++]<<16)
      for(let k=0;k<8;k++,indices>>>=3)bytes[((y+j+(k>>2))*side+x+k%4)*2+c]=table[indices&7]
    }
  }
  return new T.DataTexture(bytes,side,side,T.RGFormat)
}

function normalTile(bytes,compressed){
  if(!compressed)return expand(new Uint8Array(bytes,normalAt,side*side))
  const levels=[]
  let offset=normalAt
  for(let n=side;n>=1;n/=2){
    const size=Math.max(16,n*n)
    levels.push({data:new Uint8Array(bytes,offset,size),width:n,height:n})
    offset+=size
  }
  return new T.CompressedTexture(levels,side,side,T.RED_GREEN_RGTC2_Format)
}

export function portFinish(bytes,gl){
  if(!valid(bytes))return null
  const light=new T.DataTexture(new Uint32Array(bytes,header.length,width*side),width,side,T.RGBFormat,T.UnsignedInt5999Type)
  light.mapping=T.CubeUVReflectionMapping
  light.minFilter=light.magFilter=T.LinearFilter
  light.needsUpdate=true
  const paint=new T.DataTexture(new Uint8Array(bytes,paintAt,tileBytes),side,side)
  const normal=normalTile(bytes,gl.getExtension('EXT_texture_compression_rgtc'))
  for(const tile of [paint,normal]){
    tile.magFilter=T.LinearFilter
    tile.minFilter=T.LinearMipmapLinearFilter
    tile.generateMipmaps=!tile.isCompressedTexture
    tile.wrapS=tile.wrapT=T.RepeatWrapping
    tile.needsUpdate=true
  }
  const glow=new T.DataTexture(new Uint8Array(bytes,glowAt,512*144),512,144,T.RedFormat)
  glow.wrapS=T.RepeatWrapping
  const visibility=new T.Data3DTexture(new Uint8Array(bytes,volumeAt),128,128,16)
  visibility.format=T.RedFormat
  for(const texture of [visibility,glow]){
    texture.minFilter=texture.magFilter=T.LinearFilter
    texture.needsUpdate=true
  }
  return {light,paint,normal,glow,visibility,dispose(){
    for(const texture of [light,paint,normal,glow,visibility])texture.dispose()
  }}
}
