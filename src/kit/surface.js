import * as T from 'three'

// Tileable thread, salt bloom, broad mottling and fine scratches. The shader
// samples in the local space of each part so the grain follows moving hands.
export function fabricMap() {
  const size=256, count=size*size
  const noise=new Float32Array(count), pixels=new Uint8Array(count*4)
  let seed=215
  for(let i=0;i<count;i++) {
    seed=(Math.imul(seed,1664525)+1013904223)>>>0
    noise[i]=seed/4294967296
  }
  const sample=(x,y,mask)=>noise[((y&mask)<<8)+(x&mask)]
  function octave(x,y,n) {
    const scale=n/size
    const u=x*scale, v=y*scale, a=Math.floor(u), b=Math.floor(v)
    const dx=u-a, dy=v-b
    const top=sample(a,b,n-1)*(1-dx)+sample(a+1,b,n-1)*dx
    return top*(1-dy)+(sample(a,b+1,n-1)*(1-dx)+sample(a+1,b+1,n-1)*dx)*dy
  }
  for(let y=0;y<size;y++)for(let x=0;x<size;x++) {
    const i=y*size+x
    const stain=.42*octave(x,y,8)+.3*octave(y,x,16)+.17*octave(x,y,32)+.11*noise[i]
    const thread=Math.sin((x+y)*Math.PI*.5)*Math.cos((x-y)*Math.PI*.25)
    pixels[4*i]=Math.max(0,Math.min(255,127+(stain-.5)*422))
    pixels[4*i+1]=127+thread*89+(noise[i]-.5)*68
    pixels[4*i+2]=noise[i]*255
    pixels[4*i+3]=255*(.68*octave(x,y*8,32)+.32*octave(x*2,y,64))
  }
  const map=new T.DataTexture(pixels,size,size)
  map.wrapS=map.wrapT=T.RepeatWrapping
  map.generateMipmaps=true
  map.magFilter=T.LinearFilter
  map.minFilter=T.LinearMipmapLinearFilter
  map.needsUpdate=true
  return map
}

const interfaceGLSL = `
  varying vec3 localSurface;
  varying vec3 localNormal;
  varying vec2 fabric;
`

const finish = `
  float kind=floor(fabric.x*16.);
  bool woven=kind<1.5 || kind==6. || kind==8. || kind==9.;
  bool leather=kind==12.;
  bool lens=kind==5. || kind==11.;
  bool alloy=kind==3. || kind==4. || kind==7.;
  vec3 w=abs(localNormal);
  w*=w; w*=w; w/=max(.001,w.x+w.y+w.z);
  vec3 p=localSurface*4.3;
  vec4 tex=texture2D(fibres,p.yz)*w.x+texture2D(fibres,p.xz)*w.y+texture2D(fibres,p.xy)*w.z;
  if(kind==6.) diffuseColor.rgb*=teamColor;
  if(kind==9. || kind==7.) {
    vec3 dapple=texture2D(fibres,vec2(p.x+p.z*.6,p.y)*.23).rgb;
    float pattern=.65*smoothstep(.36,.41,dapple.r+tex.r*.23)+.28*smoothstep(.6,.68,tex.r);
    diffuseColor.rgb*=mix(vec3(.73,.78,.82),vec3(1.4,1.33,1.2),pattern);
    if(kind==9.) diffuseColor.rgb*=uniformColor;
  }
  if(kind==8.) {
    vec2 warp=(localSurface.xy+localSurface.zz*.48)*392.;
    float threads=sin(warp.x+warp.y)*sin(warp.x-warp.y);
    float fade=1.-smoothstep(.25,1.7,fwidth(threads));
    diffuseColor.rgb*=1.+.59*threads*fade;
  }
  vec2 cut=(localSurface.xy+localSurface.zy*vec2(.73,.35)+vec2(0.,localSurface.z*.51));
  vec4 micro=texture2D(fibres,cut*10.2);
  float quilt=woven?.45:.14;
  float grain=(tex.b-.5)*.19+(tex.r-.5)*.54+(micro.b-.5)*quilt;
  float scrape=(tex.a-.5)*.81+(tex.r-.5)*.67+(micro.a-.5)*.31;
  float wear=smoothstep(.45,.72,scrape+.39*fabric.y);
  float thread=tex.g-.5;
  if (woven) {
    diffuseColor.rgb*=1.+grain+thread*.46;
    // The weave darkens in the hollows. Warp and weft catch the grazing light.
    diffuseColor.rgb*=.86+.31*tex.a;
    if (kind==8.) diffuseColor.rgb*=vec3(.66,.68,.72);
    diffuseColor.rgb+=vec3(.055,.04,.024)*smoothstep(.51,.9,tex.r)*tex.b;
  } else if (!lens) {
    diffuseColor.rgb*=1.+grain*.74;
    diffuseColor.rgb+=vec3(.24,.25,.23)*wear*(alloy?.39:.06);
  }
  if(woven && kind!=6.) {
    float weather=smoothstep(.48,.79,tex.r)*smoothstep(.55,.76,micro.a);
    diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.28,.21,.12),.23*weather);
  }
  // Dye, grit and hand wear vary with the individual panel. Weave and
  // crazing use the same coordinates as the relief, including at distance.
  float threadWear=smoothstep(.29,.72,tex.b*.47+tex.a*.28+tex.r*.39);
  if (leather) {
    float grainSide=sin(41.*p.z+4.3*tex.a+3.*tex.r);
    diffuseColor.rgb*=.82+.35*grainSide*.39+.28*threadWear;
    diffuseColor.rgb+=vec3(.077,.072,.053)*pow(threadWear,4.)*(.47+fabric.y);
  }
  if(kind==9. || kind==1.) {
    float salt=smoothstep(.49,.82,.61*tex.a+.29*tex.g+.29*micro.b);
    diffuseColor.rgb*=.82+.27*threadWear;
    diffuseColor.rgb+=vec3(.045,.036,.026)*salt*threadWear;
  }
  if(kind==6.) {
    // Keep the armband legible at distance, roughen the edges up close.
    float salt=smoothstep(.34,.71,.42*tex.a+.49*tex.r+.23*micro.r);
    float grit=smoothstep(.49,.82,.44*micro.b+.35*tex.a+.35*tex.r);
    diffuseColor.rgb*=1.-.34*salt-.33*grit;
    diffuseColor.rgb+=vec3(.10,.061,.026)*pow(threadWear,6.);
    totalEmissiveRadiance+=diffuseColor.rgb*.14;
  }
  if(kind==10.) totalEmissiveRadiance+=diffuseColor.rgb*1.1;
  if(kind==5.) diffuseColor.rgb*=visorColor;
  metalnessFactor=lens?.75:kind==4.?.76:alloy?.42:.015;
  roughnessFactor=lens?.15:clamp((alloy?.4:leather?.56:woven?.77:.66)
    -grain*.24-wear*.26-(leather?.12:.04)*threadWear,.21,.94);
`

const relief = `
  // The surface gradient gives the thread and the worn coating a different
  // normal response. Fade by projected footprint before it shimmers at range.
  float bump=woven?thread*.56+(tex.r-.5)*.79+(micro.b-.5)*.24:
             (tex.r-.5)*.49+wear*.43+(tex.a-.5)*.13+(micro.b-.5)*.17;
  if(leather) bump=.91*(tex.a-.5)+.66*(micro.b-.5);
  if(kind==9. || kind==6. || kind==1.) bump+=.41*threadWear+.33*(tex.g-.5);
  vec3 tx=dFdx(-vViewPosition),ty=dFdy(-vViewPosition);
  vec3 a=cross(ty,normal),b=cross(normal,tx);
  float det=dot(tx,a);
  vec3 grad=sign(det)*(dFdx(bump)*a+dFdy(bump)*b);
  if(!lens && abs(det)>1.e-14) {
    normal=normalize(abs(det)*normal-(woven?.00027:leather?.00014:.000034)*grad);
  }
`

const reflection = `
  vec3 eye=normalize(vViewPosition);
  vec3 r=inverseTransformDirection(reflect(-eye,normal),viewMatrix);
  float rim=pow(max(0.,1.-clamp(dot(eye,normal),0.,1.)),3.);
  vec3 horizon=mix(vec3(.082,.062,.049),vec3(.52,.72,.9),smoothstep(-.31,.43,r.y));
  vec3 env=horizon+vec3(1.,.66,.41)*pow(max(dot(r,normalize(vec3(-.65,.31,.68))),0.),21.)*1.6;
  if(lens) {
    // A single environment probe taken at the pier, reused by every visor.
    // This is scene radiance, not a texture painted on the eyes.
    vec3 port=textureLod(harbor,r,.42).rgb;
    float glint=pow(max(dot(r,normalize(vec3(-.52,.31,-.74))),0.),140.);
    vec3 tint=kind==5.?visorColor:vec3(.054,.127,.18);
    vec3 reflected=pow(max(port,vec3(.001)),vec3(1.32));
    vec3 spec=tint*mix(reflected,vec3(dot(reflected,vec3(.32,.55,.13))),.42);
    outgoingLight=outgoingLight*.32+spec*(.99+rim*.65)+glint*vec3(1.,.75,.43);
    outgoingLight+=vec3(.52,.7,.93)*rim*.34+spec*grain*.14;
  } else {
    vec3 soft=textureLod(harbor,r,3.35).rgb;
    outgoingLight+=env*((alloy?.012:.004)+rim*(woven?.066:.121));
    outgoingLight+=soft*(alloy?.087:.005)*(.68+wear+rim);
    // A warm rim only along the side facing the late afternoon sun.
    vec3 worldNormal=inverseTransformDirection(normal,viewMatrix);
    vec3 light=normalize(vec3(-37.,32.,-53.));
    float edge=pow(1.-clamp(dot(eye,normal),0.,1.),2.);
    float soak=pow(max(.0,dot(light,worldNormal)),1.2);
    outgoingLight+=vec3(.28,.132,.044)*edge*soak*(woven?.65:1.);
    if(woven && kind!=6.) outgoingLight*=.73;
    if(alloy) outgoingLight*=.92;

  }
`

export function capturePort(renderer,scene,low=false) {
  const target=new T.WebGLCubeRenderTarget(low?64:192,{
    generateMipmaps:true,minFilter:T.LinearMipmapLinearFilter
  })
  const probe=new T.CubeCamera(.15,360,target)
  probe.position.set(-1,1.72,25)
  probe.update(renderer,scene)
  return target
}

export function finishMaterial(map,{human=false,view=false,probe}={}) {
  const mat=new T.MeshStandardMaterial({vertexColors:true,fog:!view})
  mat.userData.view=view
  // When shouldering, retain the view from the other eye in the focal area.
  // Use the opaque depth pass so the glass, dot and tracer render afterwards.
  const focus={value:0}
  if(view) {
    mat.blending=T.CustomBlending
    mat.blendSrc=T.SrcAlphaFactor
    mat.blendDst=T.OneMinusSrcAlphaFactor
    mat.defines={...mat.defines,VIEW_GUN:1}
    mat.userData.focus=focus
  }
  mat.onBeforeCompile=shader=>{
    shader.uniforms.focusThrough=focus
    shader.uniforms.harbor={value:probe?.texture||null}
    shader.uniforms.fibres={value:map}
    shader.uniforms.teamColor={value:new T.Color(human?0xff811d:0xff3133)}
    shader.uniforms.uniformColor={value:human?new T.Vector3(.79,.87,.9):new T.Vector3(1.38,1.3,1.21)}
    shader.uniforms.visorColor={value:human?new T.Vector3(1,.39,.077):new T.Vector3(.35,.75,.95)}
    shader.vertexShader=interfaceGLSL+shader.vertexShader.replace('#include <begin_vertex>',`
      #include <begin_vertex>
      localSurface=position;
      localNormal=normal;
      fabric=uv;
    `)
    shader.fragmentShader=interfaceGLSL+`
      uniform float focusThrough;
      uniform sampler2D fibres;
      uniform samplerCube harbor;
      uniform vec3 teamColor,uniformColor,visorColor;
    `+shader.fragmentShader.replace('#include <clipping_planes_fragment>',`
        #include <clipping_planes_fragment>
        #ifdef VIEW_GUN
          if (focusThrough>0.) {
            float offset=length(vViewPosition.xy)/max(.001,abs(vViewPosition.z));
            diffuseColor.a*=mix(1.,smoothstep(.022,.154,offset),focusThrough);
          }
        #endif
      `).replace('#include <metalnessmap_fragment>',
        '#include <metalnessmap_fragment>\n'+finish)
      .replace('#include <normal_fragment_maps>','#include <normal_fragment_maps>\n'+relief)
      .replace('#include <opaque_fragment>',reflection+'\n#include <opaque_fragment>')
  }
  return mat
}
