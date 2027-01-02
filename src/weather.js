import * as T from 'three'

// A local panorama holds the light integrated through the distant bank.
// ImageBitmap can be decoded in both the UI thread and an OffscreenCanvas
// worker. Separate bitmaps let each view dispose its own backing storage.
const local={}
async function panorama(cache,signal){
  const saved=cache.bank
  try{
    let bytes=saved
    if(!bytes){
      const r=await fetch(new URL('./bank.webp',import.meta.url),{signal})
      if(!r.ok)return null
      bytes=await r.blob()
    }
    if(signal.aborted)return null
    const image=await createImageBitmap(bytes,{colorSpaceConversion:'none',premultiplyAlpha:'none'})
    if(signal.aborted){
      image.close()
      return null
    }
    cache.bank=bytes
    return image
  }catch{
    if(!signal.aborted && saved && cache.bank===saved)delete cache.bank
    return null
  }
}

// The analytic horizon is always available. Bound the entire optional
// request, including a slow body or a decode that cannot be interrupted.
export async function optionalWeather(load,signal){
  if(signal?.aborted)return null
  const request=new AbortController()
  const cancel=()=>request.abort()
  const timeout=setTimeout(cancel,750)
  signal?.addEventListener('abort',cancel,{once:true})
  try{
    const stopped=new Promise(resolve=>request.signal.addEventListener('abort',()=>resolve(null),{once:true}))
    return await Promise.race([load(request.signal),stopped])
  }finally{
    clearTimeout(timeout)
    signal?.removeEventListener('abort',cancel)
  }
}

export function loadWeather(cache=local,signal){
  return optionalWeather(s=>panorama(cache,s),signal)
}

export const skySample=`
  uniform sampler2D overcast;
  uniform bool hasBank;
  vec3 skyColor(vec3 d){
    float sun=clamp(dot(d,normalize(vec3(-37.,21.,-53.))),0.,1.);
    vec3 haze=mix(vec3(.19,.29,.313),vec3(.824,.464,.224),pow(sun,5.));
    vec3 col=mix(haze,vec3(.021,.076,.117),smoothstep(.0,.64,d.y));
    if(hasBank){
      // Compute derivatives before wrapping azimuth. This keeps the mip
      // footprint on the short side of the seam when looking back south.
      float u=atan(d.x,-d.z)*.15915494309+.5;
      float v=(1.5707963268-asin(clamp(d.y,-1.,1.)))/1.6757963268;
      vec2 dx=dFdx(vec2(u,v)),dy=dFdy(vec2(u,v));
      dx.x-=floor(dx.x+.5);
      dy.x-=floor(dy.x+.5);
      col=textureGrad(overcast,vec2(u,v),dx,dy).rgb;
    }else col+=vec3(1.,.53,.23)*pow(sun,36.);
    return col;
  }
`

export function skyTexture(image){
  const tex=new T.Texture(image)
  tex.colorSpace=T.SRGBColorSpace
  tex.flipY=false
  tex.wrapS=T.RepeatWrapping
  if(image)tex.needsUpdate=true
  return tex
}
