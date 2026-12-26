import * as T from 'three'

// Shared grain at several *world* scales. A single road-sized texture alone
// cannot retain detail next to the player's feet. The directional response
// below also runs on devices without a dynamic shadow buffer.
const inputs=`
  varying vec3 harborPos;
  varying vec3 harborNormal;
`
const fetchNoise=`
  uniform sampler2D grainField;
  float sampleGrain(vec2 p) {return texture2D(grainField,p/256.).r;}
  float grit(vec2 p) {
    return .45*sampleGrain(p)+.29*sampleGrain(p*2.3)+.16*sampleGrain(p*5.13)+.10*sampleGrain(p*10.6);
  }
`
const road=`
  vec2 ground=harborPos.xz;
  float rough=sampleGrain(ground*152.);
  float broad=grit(ground*2.7);
  float wet=smoothstep(.57,.661,broad+.035*rough);
  float cracks=smoothstep(.67,.83,grit(ground*vec2(88.,28.)));
  diffuseColor.rgb*=.57+.39*broad+.52*rough-.33*cracks;
  diffuseColor.rgb=mix(diffuseColor.rgb,diffuseColor.rgb*vec3(.43,.51,.64),wet);
  vec3 V=normalize(cameraPosition-harborPos);
  vec3 R=reflect(-V,normalize(vec3((rough-.5)*.04,1.,(broad-.5)*.12)));
  float shine=pow(max(0.,dot(R,normalize(vec3(-37.,32.,-53.)))),34.);
  float rim=pow(1.-max(.0,V.y),3.);
  totalEmissiveRadiance+=(vec3(.21,.31,.37)*rim+vec3(.77,.51,.31)*shine)*
    (.036*rough+.34*wet)*(.45+rough*.75);
`
const metal=`
  vec3 n=abs(normalize(harborNormal));
  vec2 uvw=vec2(harborPos.x*n.z+harborPos.z*n.x+harborPos.x*n.y,
    harborPos.y+harborPos.z*n.y);
  float micro=sampleGrain(uvw*144.);
  float cloud=grit(uvw*3.);
  float streak=grit(uvw*vec2(67.,1.8));
  float chipped=smoothstep(.643,.781,streak+.31*(micro-.5)+.29*(cloud-.5));
  float salt=smoothstep(.54,.83,cloud+micro*.1);
  float splash=1.-smoothstep(.025,1.17,harborPos.y+.3*(streak-.5));
  vec3 paint=diffuseColor.rgb*(.61+micro*.30+streak*.32+cloud*.17);
  paint=mix(paint,vec3(.25,.089,.041),chipped*.62);
  paint=mix(paint,vec3(.44,.44,.365),salt*.21);
  paint*=1.-splash*.48;
  diffuseColor.rgb=paint;
  vec3 eyed=normalize(cameraPosition-harborPos);
  float edge=pow(1.-abs(dot(eyed,normalize(harborNormal))),4.);
  totalEmissiveRadiance+=vec3(.023,.032,.046)*edge*(.4+cloud*.8);
`
const sea=`
  vec2 water=harborPos.xz;
  float wave=grit(water*vec2(.51,6.));
  float small=sampleGrain(water*vec2(2.7,26.));
  vec3 normalW=normalize(vec3(.26*(wave-.5),1.,.21*(small-.5)));
  vec3 refl=reflect(normalize(harborPos-cameraPosition),normalW);
  float shine=pow(max(0.,dot(refl,normalize(vec3(-37.,32.,-53.)))),24.);
  diffuseColor.rgb*=.36+wave*.74+small*.23;
  totalEmissiveRadiance+=vec3(.091,.149,.185)*smoothstep(.13,.83,wave)
    +vec3(.95,.71,.45)*shine*wave;
`

export function dockMaterial(surface, noise, config, lights) {
  if (lights) return lightDock(surface,noise,config,lights)
  const mat=new T.MeshLambertMaterial(config)
  const code={road,metal,sea}[surface]
  mat.customProgramCacheKey=()=>surface
  mat.onBeforeCompile=s=>{
    s.uniforms.grainField={value:noise}
    s.vertexShader=inputs+s.vertexShader.replace('#include <begin_vertex>',`
      #include <begin_vertex>
      harborPos=(modelMatrix*vec4(position,1.)).xyz;
      harborNormal=mat3(modelMatrix)*normal;
    `)
    s.fragmentShader=inputs+fetchNoise+s.fragmentShader.replace(
      '#include <color_fragment>','#include <color_fragment>\n'+code
    )
  }
  return mat
}

// Precompute diffuse response per vertex on the shadowless path. These are
// the same light colors and directions as the full Lambert pass. The texture
// carries weathering. World-space sampling keeps adjacent panels continuous.
function lightDock(surface,noise,config,[hemi,sun,bounce]) {
  const energy=(light,color=light.color)=>({value:color.clone().multiplyScalar(light.intensity/Math.PI)})
  const direction=light=>({value:light.position.clone().normalize()})
  const mat=new T.MeshBasicMaterial(config)
  const wear=surface==='metal'?`
    vec2 uvw=vec2(dot(harborPos,abs(harborNormal.zyx)*vec3(1.,0.,1.)+vec3(abs(harborNormal.y),0.,0.)),
      harborPos.y+harborPos.z*abs(harborNormal.y));
    float salt=texture2D(grainField,uvw*vec2(.182,.009)).r;
    float u=texture2D(grainField,uvw*.027).r;
    float chip=smoothstep(.77,.98,salt*.73+u*.27);
    diffuseColor.rgb*=.69+.28*salt+.32*u;
    diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.23,.075,.034),chip*.44);
    diffuseColor.rgb*=.58+.42*smoothstep(.02,1.24,harborPos.y);
  `:surface==='road'?`
    vec2 uvw=harborPos.xz;
    float stain=texture2D(grainField,uvw*.023).r;
    float micro=texture2D(grainField,uvw*.47).r;
    float wet=smoothstep(.69,.85,stain*.8+.2*micro);
    diffuseColor.rgb*=.64+.28*stain+.52*micro-.39*wet;
    float flatness=1.-smoothstep(0.,.59,normalize(cameraPosition-harborPos).y);
    diffuseColor.rgb+=vec3(.084,.131,.166)*wet*flatness;
  `:`
    float wave=texture2D(grainField,harborPos.xz*vec2(.007,.091)).r;
    diffuseColor.rgb*=.61+.78*wave;
  `
  mat.customProgramCacheKey=()=>surface+'-static'
  mat.onBeforeCompile=s=>{
    Object.assign(s.uniforms,{
      grainField:{value:noise},skyLight:energy(hemi),groundLight:energy(hemi,hemi.groundColor),
      keyLight:energy(sun),fillLight:energy(bounce),keyDir:direction(sun),fillDir:direction(bounce),
    })
    const vary=inputs+'varying vec3 irradiance;\n'
    s.vertexShader=vary+`
      uniform vec3 skyLight,groundLight,keyLight,fillLight,keyDir,fillDir;
    `+s.vertexShader.replace('#include <begin_vertex>',`
      #include <begin_vertex>
      harborPos=(modelMatrix*vec4(position,1.)).xyz;
      vec3 n=normalize(mat3(modelMatrix)*normal);
      harborNormal=n;
      irradiance=mix(groundLight,skyLight,n.y*.5+.5)+keyLight*max(dot(n,keyDir),0.)+fillLight*max(dot(n,fillDir),0.);
    `)
    s.fragmentShader=vary+'uniform sampler2D grainField;\n'+s.fragmentShader.replace(
      '#include <color_fragment>','#include <color_fragment>\n'+wear+'\ndiffuseColor.rgb*=irradiance;'
    )
  }
  return mat
}
