// Offline only. Capture the same empty harbour that the sights see, before
// display encoding. Filter once, not at every deployment or weapon change.
import * as T from 'three'
import { createLevel } from '../../src/level.js'
import { PORT_EYE } from '../../src/kit/surface.js'

export async function filterSky(){
  const rgb=new Float32Array(await (await fetch('/sky.rgb')).arrayBuffer())
  const width=512,height=144
  if(rgb.length!==width*height*3)throw Error('Expected the linear cloud bank')
  const rgba=new Uint16Array(width*height*4)
  for(let i=0;i<width*height;i++){
    for(let c=0;c<3;c++)rgba[i*4+c]=T.DataUtils.toHalfFloat(rgb[i*3+c])
    rgba[i*4+3]=T.DataUtils.toHalfFloat(1)
  }
  const bank=new T.DataTexture(rgba,width,height,T.RGBAFormat,T.HalfFloatType)
  bank.generateMipmaps=true
  bank.minFilter=T.LinearMipmapLinearFilter
  bank.magFilter=T.LinearFilter
  bank.wrapS=T.RepeatWrapping
  bank.needsUpdate=true
  const renderer=new T.WebGLRenderer()
  const gl=renderer.getContext()
  if(!gl.getExtension('EXT_color_buffer_float'))throw Error('Cannot bake a half-float cube')
  const scene=new T.Scene()
  const port=createLevel(scene,true)
  port.update(0,new Set(),-1)
  const light=new T.WebGLCubeRenderTarget(64,{type:T.HalfFloatType})
  const probe=new T.CubeCamera(.15,360,light)
  probe.position.set(...PORT_EYE)
  const generator=new T.PMREMGenerator(renderer)
  let filtered
  try{
    const sky=scene.getObjectByName('Cloud bank').material.uniforms
    sky.hasBank.value=true
    sky.overcast.value=bank
    probe.update(renderer,scene)
    filtered=generator.fromCubemap(light.texture)
    const {width:w,height:h}=filtered
    // RGB9_E5 is filterable in core WebGL 2. The smallest PMREM lobes share
    // the bottom strip of the cube atlas (Three r180).
    const data=new Uint16Array(w*h*4)
    renderer.readRenderTargetPixels(filtered,0,0,w,h,data)
    if(gl.getError()!==gl.NO_ERROR)throw Error('Error reading the HDR environment')
    const values=new Uint32Array(w*h)
    let peak=0
    for(let i=0;i<values.length;i++){
      const [r,g,b]=[0,1,2].map(c=>Math.max(0,T.DataUtils.fromHalfFloat(data[4*i+c])))
      const high=Math.max(r,g,b)
      if(!Number.isFinite(high)||high>65408)throw Error('Invalid harbour radiance')
      peak=Math.max(peak,high)
      let e=Math.max(0,Math.floor(Math.log2(high))+16),scale=2**(24-e)
      if(Math.round(high*scale)===512){e++;scale/=2}
      values[i]=Math.round(r*scale)|(Math.round(g*scale)<<9)|(Math.round(b*scale)<<18)|(e<<27)
    }
    const bytes=new Uint8Array(values.buffer)
    let blob=''
    for(let i=0;i<bytes.length;i+=8192)blob+=String.fromCharCode(...bytes.subarray(i,i+8192))
    return {w,h,peak,blob:btoa(blob)}
  }finally{
    filtered?.dispose()
    generator.dispose()
    light.dispose()
    port.dispose()
    bank.dispose()
    renderer.dispose()
  }
}
