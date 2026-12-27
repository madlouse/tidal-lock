import * as T from 'three'

// A local panorama holds the light integrated through the distant bank.
// ImageBitmap can be decoded in both the UI thread and an OffscreenCanvas
// worker. Separate bitmaps let each view dispose its own backing storage.
export async function loadWeather(){
  try{
    const r=await fetch(new URL('./bank.webp',import.meta.url))
    if(!r.ok)throw Error('Sky response '+r.status)
    return await createImageBitmap(await r.blob(),{colorSpaceConversion:'none',premultiplyAlpha:'none'})
  }catch{
    // The analytic horizon is still available if WebP decoding is absent.
    return null
  }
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
