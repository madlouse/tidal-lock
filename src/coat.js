import { BOUNDS } from './map.js'

// Faces keep their original atlas (sRGB labels and stencils). A second,
// metric UV carries worn paint, not the digits or the actor's team dye.
const coatInputs=`
  uniform sampler2D coatingMap, coatingNormal;
  vec3 bentNormal(vec3 n, vec3 position, vec2 st, vec2 slope) {
    // Cotangent frame on the final, transformed face. Panel axes are
    // expressed in metres, including the moving hinge and rotating latch.
    vec3 across=cross(dFdy(position),n), along=cross(n,dFdx(position));
    vec2 dx=dFdx(st),dy=dFdy(st);
    vec3 u=across*dx.x+along*dy.x;
    vec3 v=across*dx.y+along*dy.y;
    float m=max(dot(u,u),dot(v,v));
    return normalize(n+(u*slope.x+v*slope.y)*inversesqrt(max(m,1.e-25)));
  }
`

// Integrate the part of a view ray that crosses sunlit air. The port
// shafts are stationary, so trilinear filtering is enough. No frame
// jitter, screen history or bleed through the edges of a weapon.
const mist=`
  uniform highp sampler3D sunVolume;
  vec3 airLight(vec3 radiance,vec3 delta){
    float path=length(delta);
    if(path<2.)return radiance;
    vec3 dir=delta/path;
    float mu=clamp(dot(dir,normalize(vec3(-37.,21.,-53.))),-1.,1.);
    float phase=.209/pow(1.36-1.2*mu,1.5);
    float lengthM=min(27.,path);
    vec3 stride=dir*(lengthM/6.);
    vec3 p=cameraPosition+.5*stride;
    float exposure=0.;
    for(int k=0;k<6;k++){
      vec3 uvw=vec3(p.xz/${(BOUNDS*2).toFixed(1)}+.5,p.y*.125);
      exposure+=texture(sunVolume,uvw).r;
      p+=stride;
    }
    float haze=1.-exp(-.00178*lengthM*smoothstep(2.,11.,path));
    vec3 incoming=vec3(.103,.179,.216)+vec3(.704,.372,.151)*phase*exposure/6.;
    return mix(radiance,incoming,haze);
  }
`

// Tone-map only lit objects. UI, team lights, optics and the existing
// display-referred sky do not pass through the film curve a second time.
export const film=`
  vec3 film=max(outgoingLight,vec3(0.));
  float y=dot(film,vec3(.2126,.7152,.0722));
  // Cool shade, neutral midtones and a continuous shoulder above diffuse white.
  film*=mix(vec3(.892,.972,1.04),vec3(1.026,1.004,.967),smoothstep(.004,.25,y));
  float peak=max(film.r,max(film.g,film.b));
  float high=max(0.,peak-.57);
  float white=.57+high/(1.+high/.43);
  film*=min(1.,white/max(peak,.0001));
  outgoingLight=mix(film,vec3(dot(film,vec3(.2126,.7152,.0722))),.24*high/(high+.61));
`

export function coatMaterial(material,finish){
  material.envMap=finish.light
  material.envMapIntensity=1.36
  material.defines={...material.defines,QUAY_LIGHT:1}
}

export function shadeCoat(shader,finish,{gear=false,studio=false,view=false}={}){
  shader.uniforms.coatingMap={value:finish.paint}
  shader.uniforms.coatingNormal={value:finish.normal}
  const air=!studio&&!view
  if(air)shader.uniforms.sunVolume={value:finish.visibility}
  const grade=studio?'':gear?'if(kind!=6. && kind!=10. && !lens){'+film+'}':film
  const incoming='airLight(outgoingLight,-vViewPosition*mat3(viewMatrix))'
  // Match fieldDye's contrast protection when an entire silhouette is
  // only a few pixels wide. Preserve the colour of illuminated arm bands.
  const scatter=!air?'':gear?
    'if(kind!=6. && kind!=10.)outgoingLight=mix('+incoming+',outgoingLight,.72*smoothstep(.011,.056,vViewPosition.z*pixelAngle));':
    'outgoingLight='+incoming+';'
  shader.fragmentShader=coatInputs+(air?mist:'')+shader.fragmentShader
    .replace('#include <lights_fragment_maps>',`
      // The hemispherical light previously supplied all indirect diffuse.
      irradiance*=.43;
      #include <lights_fragment_maps>
    `)
    .replace('#include <aomap_fragment>',`
      #include <aomap_fragment>
      reflectedLight.indirectDiffuse*=cavity;
      reflectedLight.indirectSpecular*=computeSpecularOcclusion(
        saturate(dot(geometryNormal,geometryViewDir)),cavity,material.roughness);
    `)
    .replace('#include <opaque_fragment>',scatter+grade+'\n#include <opaque_fragment>')
}

// A powder-coated case with a rubber boot, exposed hardware and foam.
// Round the shading normals without changing the boxes used for contact.
export const caseCoat=`
  vec2 face=coating.xy*panel.xy*.5;
  vec2 inset=panel.xy*.5-abs(face);
  vec2 footprint=max(fwidth(face),vec2(.00001));
  vec2 curve=1.-smoothstep(vec2(.0),vec2(panel.w)+footprint*.37,inset);
  curve*=1.-smoothstep(vec2(.9),vec2(2.9),footprint/panel.w);
  vec2 st=face*3.15+panel.xy*8.2;
  vec4 layer=texture2D(coatingMap,st);
  vec2 relief=2.*texture2D(coatingNormal,st).rg-1.;
  float scratched=layer.b;
  float rub=max(curve.x,curve.y)*smoothstep(.62,.91,layer.a+.35*layer.b);
  // Don't compare interpolated identifiers with an exact float constant.
  float kind=floor(panel.z+.5);
  bool latch=kind==1.,rubber=kind==2.,foam=kind==3.||kind==4.;
  bool printed=kind==5.;
  float chip=clamp(.53*scratched+.39*rub,0.,1.);
  vec3 paint=diffuseColor.rgb*mix(.94,layer.a*1.12,.71);
  float cavity=layer.r;
  if(foam||rubber||printed){
    metalnessFactor=0.;
    roughnessFactor=(foam?.92:printed?.67:.76-.13*rub)+.14*(layer.g-.54);
    // Foam and printed cloth take their colour from the lining and label
    // atlas. Powder-coat scratches would show through the woven tape.
    diffuseColor.rgb*=.96+.074*layer.g;
    relief*=foam?.09:.19;
    if(rubber)diffuseColor.rgb+=vec3(.018)*rub;
    if(foam)cavity=.78;
    if(kind==4.){
      // The lining pattern, straps and ink use the same UV as caseAtlas.
      vec2 p=(.5+.5*coating.xy*vec2(1.,-1.))*vec2(760.,495.);
      vec2 pitch=vec2(39.,40.);
      vec2 q=(p-47.)/pitch;
      vec2 d=(q-clamp(floor(q+.5),vec2(0.),vec2(17.,10.)))*pitch/21.;
      float mask=smoothstep(18.,23.,min(abs(p.x-143.5),abs(p.x-616.5)));
      mask*=smoothstep(0.,5.,length(max(abs(p-vec2(377.5,86.))-vec2(121.5,32.),vec2(0.))));
      float pad=max(0.,1.-dot(d,d));
      relief+=d*vec2(1.,-1.)*mask*pad*.97;
      cavity+=mask*(.29*pad-.14);
    }
  }else{
    // A zinc tab reflects the sky even on an undamaged face. Scuffing
    // enamel exposes a dielectric primer first and only then bare metal.
    vec3 zinc=vec3(.48,.51,.53);
    vec3 exposed=mix(zinc,vec3(.68,.48,.245),float(diffuseColor.r>diffuseColor.b*1.5));
    // Brushed clasps sweep through the sun in less than a tenth of a
    // second. Keep a broad lobe on the face, polish just the curved rim.
    metalnessFactor=latch?.91:smoothstep(.34,.81,chip);
    float edge=max(curve.x,curve.y);
    roughnessFactor=latch?clamp(.628+.23*(layer.g-.54)-.155*edge,.45,.76):
      clamp(layer.g-.045-.096*chip,.34,.82);
    diffuseColor.rgb=latch?mix(paint,exposed,.79):mix(paint,zinc*.79,chip);
  }
  // Broad contact under the lid's raised plate and the rubber runners.
  // The face coordinates turn with the lid. The cleats underneath it
  // must not leave their shadow floating on the tray when it opens.
  if(panel.x>1.30 && panel.y>.83){
    vec2 rim=abs(face)-vec2(.38,.265);
    float ledge=exp(-length(max(rim,vec2(0.)))*49.);
    float strap=exp(-max(0.,abs(abs(face.x)-.54)-.069)*38.);
    cavity*=1.-.61*max(ledge,strap);
  }
  vec2 bevel=sign(face)*curve*.91;
  normal=bentNormal(normal,-vViewPosition,face,bevel+relief*.87);
`
