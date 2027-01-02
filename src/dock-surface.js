import * as T from 'three'
import { caseCoat, coatMaterial, shadeCoat } from './coat.js'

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
const rain=`
  uniform bool wetPreview, wetHaze;
  uniform sampler2D wetMirror, wetSky, gravel;
  uniform mat4 wetProjection;
  vec3 dampLight(vec3 pos,vec3 direction,vec2 slope,float blur){
    vec3 over=vec3(.34,.417,.47);
    if(wetHaze){
      vec2 sampleDir=vec2(atan(direction.x,-direction.z)*.1591549431+.5,
        (1.57079633-asin(clamp(direction.y,.04,1.)))/1.67579633);
      over=textureLod(wetSky,sampleDir,4.5+blur).rgb;
    }
    if(!wetPreview)return over*.68;
    vec4 s=wetProjection*vec4(pos,1.);
    vec2 uv=s.xy/max(.001,s.w)*.5+.5;
    vec3 tilt=mat3(viewMatrix)*vec3(slope.x,0.,slope.y);
    vec2 distort=vec2(.24*tilt.x,tilt.z+.21*tilt.y);
    vec2 nearSide=min(uv,vec2(1.)-uv);
    float valid=smoothstep(.0,.05,min(nearSide.x,nearSide.y));
    return mix(over,textureLod(wetMirror,uv+distort,blur).rgb,valid);
  }
`
const road=`
  vec2 ground=harborPos.xz;
  vec3 V=normalize(cameraPosition-harborPos);
  vec4 gritMap=texture2D(gravel,ground*.478);
  float rough=gritMap.a;
  float fine=gritMap.r;
  float grain=grit(ground*17.);
  float drift=grit(ground*vec2(.59,.77));
  float cracks=sampleGrain(ground*vec2(6.3,122.));
  float basin=grit(ground*vec2(2.6,3.3)+.47*drift);
  float track=abs(abs(ground.x+.24*(drift-.5))-1.294);
  float sweep=1.-smoothstep(.08,.279,track);
  // Water collects in narrow seams and depressions left by traffic.
  // Keep some dry islands between the two wheel ruts.
  vec2 slab=abs(mod(ground+.014*(rough-.5)+3.,6.)-3.);
  float joint=min(slab.x,slab.y);
  float broken=grit(ground*vec2(3.56,.68)+.23*basin);
  float channel=(1.-smoothstep(.007,.074+.205*basin,joint))*
    smoothstep(.266,.776,drift*.54+basin*.46);
  float rut=1.-smoothstep(.032,.39,track);
  float stripWear=smoothstep(.155,.82,broken+.16*grain);
  float damp=drift*.487+.281*basin+.143*grain+.089*broken;
  damp+=.078*channel+.074*rut*stripWear-.015*sweep*(1.-broken);
  float wet=smoothstep(.548,.595,damp+.027*rough);
  float depth=smoothstep(.573,.647,damp+.013*fine);
  float aggregate=smoothstep(.71,.94,.62*rough+.42*fine+.14*grain);
  float fleck=smoothstep(.76,.91,cracks+grain*.17);

  // Restore a crisp silhouette to the long painted lines near one's feet.
  // Broad strokes remain readable when the shader is minified.
  vec2 width=max(fwidth(ground),vec2(.001));
  float lane=abs(ground.x);
  float oxide=1.-smoothstep(.06,.079,width.x);
  float yellow=smoothstep(.04,.177,diffuseColor.r-diffuseColor.b);
  float pale=smoothstep(.214,.51,diffuseColor.g);
  float painted=max(yellow,pale);
  float worn=smoothstep(.642,.757,grain+.208*(rough-.5)+.25*(basin-.5)+.11*sweep);
  float rim=1.-smoothstep(.073-width.x,.074+width.x,abs(lane-3.555+.018*(grain-.5)));
  rim+=1.-smoothstep(.022-width.x,.023+width.x,abs(lane-3.348+.015*(grain-.5)));
  rim*=1.-smoothstep(30.97,31.02,abs(ground.y));
  vec3 hue=vec3(.687,.366,.056)*(.67+.48*grain);
  float stripe=step(3.248,lane)*step(lane,3.754)*step(abs(ground.y),31.14);
  vec3 bare=vec3(.148,.166,.171)*(.84+.31*grain);
  diffuseColor.rgb=mix(diffuseColor.rgb,bare,painted*worn);
  diffuseColor.rgb=mix(diffuseColor.rgb,mix(bare,hue,rim*(1.-worn)),
    stripe*oxide*max(yellow,.77*rim));
  float contact=smoothstep(.007,.053,dot(diffuseColor.rgb,vec3(.25,.63,.12)));
  float gap=1.-smoothstep(.004,.014+fwidth(joint)*.64,joint);
  gap*=1.-smoothstep(.021,.132,fwidth(joint));
  vec2 bumps=gritMap.gb-.502;
  diffuseColor.rgb*=.06+.27*grain+.31*rough+.96*fine+.23*cracks+.31*aggregate-.28*fleck;
  diffuseColor.rgb*=1.-.505*gap;
  diffuseColor.rgb*=mix(vec3(1.),vec3(.263,.324,.39),wet);
  diffuseColor.rgb*=.78+.401*basin-.073*sweep;
  #ifndef QUAY_LIGHT
    diffuseColor.rgb*=1.-dot(bumps,vec2(.22,.52))*(1.-.78*wet);
  #endif
  vec2 slope=bumps*mix(.196,.01,wet)+(vec2(rough,grain)-.5)*mix(.104,.013,wet)
     +(vec2(basin,drift)-.5)*mix(.21,.038,depth);
  vec3 R=reflect(-V,normalize(vec3(slope.x,1.,slope.y)));
  vec3 light=dampLight(harborPos,R,slope,mix(3.45,.79,depth));
  #ifdef QUAY_LIGHT
    // Use the local reflected buildings and moving silhouettes in place
    // of the static probe in deep puddles. The BRDF supplies Fresnel.
    vec3 poolLight=light;
    normal=normalize(mat3(viewMatrix)*vec3(slope.x,1.,slope.y));
    roughnessFactor=mix(clamp(.7+rough*.24-.14*painted,.54,.94),.36-.14*depth,wet);
    metalnessFactor=0.;
    float cavity=(.61+.39*contact)*(1.-.7*gap)*(1.-.15*fleck);
  #else
    float f=pow(1.-clamp(V.y,.0,1.),4.);
    float stain=(.018+.075*f)*(.78+.5*rough);
    float pool=(.136+.696*f)*(.8+.232*depth);
    float key=max(.0,dot(R,normalize(vec3(-37.,21.,-53.))));
    float broadHighlight=pow(key,26.);
    light+=vec3(.881,.619,.331)*broadHighlight*(.17+.31*wet)*clamp(light.r*4.,.0,1.);
    totalEmissiveRadiance+=light*mix(stain,pool,wet)*(.41+.59*contact)*(1.-.62*gap);
  #endif
`
const metal=`
  vec2 local=coating.xy;
  float fillet=min(1.-abs(local.x),1.-abs(local.y));
  float edge=1.-smoothstep(.0,.041,fillet);
  float grain=sampleGrain(local*vec2(120.,91.));
  float wear=sampleGrain(local*vec2(21.,47.));
  float scratch=sampleGrain(local*vec2(5.,124.));
  float nick=smoothstep(.928,1.058,scratch+.155*grain+.151*edge+.13*(wear-.5));
  vec3 n=normalize(harborNormal);
  vec3 eye=normalize(cameraPosition-harborPos);
  vec3 reflection=reflect(-eye,n);
  float rim=pow(1.-clamp(dot(eye,n),.0,1.),3.);
  float env=smoothstep(-.3,.64,reflection.y);
  vec3 paint=diffuseColor.rgb*(.74+.28*grain+.24*wear);
  paint=mix(paint,vec3(.119,.097,.073),nick*.72);
  float radius=clamp(.013+fwidth(fillet)*.53,.014,.046);
  float bevel=(1.-smoothstep(.0,radius,fillet))*(1.-smoothstep(.087,.237,fwidth(fillet)));
  float shade=clamp(dot(normalize(vec3(local,1.)),vec3(-.61,.68,.5)),0.,1.);
  diffuseColor.rgb=paint*(1.-bevel*.63);
  vec3 sky=mix(vec3(.023,.029,.032),vec3(.117,.153,.174),env);
  float glow=(.044+.47*rim+.61*coating.z)*(1.-nick)*(.56+grain*.89);
  totalEmissiveRadiance+=sky*glow+vec3(.103,.106,.103)*shade*bevel;
`
// The same brush follows the folds. The brighter metal of rubbed
// fasteners is specular, while paint abrades on the rails and castings.
const enamel=`
  vec3 N=normalize(harborNormal);
  vec3 V=normalize(cameraPosition-harborPos);
  vec2 panel=vec2(mix(harborPos.x,harborPos.z,coating.y),harborPos.y);
  panel.x+=mix(harborPos.z,harborPos.x,coating.y)*.23;
  float steel=1.-step(.5,abs(coating.x-2.));
  float seal=1.-step(-.5,coating.x);
  float post=1.-step(.5,abs(coating.x-1.));
  float casting=1.-step(.5,abs(coating.x-3.));
  float h=mod(harborPos.y,3.05);
  float rim=1.-smoothstep(.18,.5,min(h,3.05-h));
  float micro=sampleGrain(panel*146.);
  float dust=sampleGrain(panel*24.);
  float beds=grit(panel*vec2(4.3,2.7));
  float streak=grit(panel*vec2(59.4,1.29));
  float scar=sampleGrain(panel*vec2(4.,167.));
  float rust=streak+.17*(micro-.5)+.33*(dust-.5)+.38*(beds-.5);
  rust+=.059*rim+.055*post+.125*casting-.108*steel;
  float spots=smoothstep(.801,.929,rust);
  float run=smoothstep(.715,.91,rust);
  float gouge=smoothstep(.903,1.,scar+.23*(beds-.5)+.045*rim);
  float splash=1.-smoothstep(.05,.93,harborPos.y+.42*(beds-.5));
  vec3 paint=diffuseColor.rgb*(.48+micro*.24+streak*.39+beds*.32+.12*dust);
  paint=mix(paint,vec3(.18,.063,.021),run*.57);
  paint=mix(paint,vec3(.058,.033,.019),max(gouge,spots));
  paint=mix(paint,vec3(.37,.38,.342),smoothstep(.69,.999,beds+.074*streak)*.2);
  paint*=1.-splash*.43;
  paint*=.537+.463*smoothstep(.012,.261,min(h,3.05-h));
  float uBar=abs(coating.z);
  float bar=min(abs(uBar-.143),abs(uBar-1.14));
  float grip=1.-smoothstep(.035,.117,abs(h-.981));
  // The paint is fretted where a lever swings, in a shallow arc
  // about the vertical bar. Wear is interrupted by surviving enamel.
  float forged=1.-smoothstep(.138,.205,diffuseColor.g);
  float hardware=steel*forged;
  float radius=length(vec2(bar,h-.981));
  float rub=1.-smoothstep(.009,.024,abs(radius-.335+.012*(dust-.5)));
  float arc=step(uBar,1.21)*smoothstep(.164,.31,bar)*rub;
  float scab=arc*smoothstep(.19,.71,grit(panel*vec2(28.,6.))+.16*micro);
  float drain=(1.-smoothstep(.004,.067,abs(bar-.016+.013*(dust-.5))))*
    (.46+.54*smoothstep(.33,.74,beds))*step(uBar,1.25);
  float groove=exp(-15.*abs(h-.952))+.75*exp(-7.*abs(h-.206))+
    .57*exp(-9.*abs(h-2.75))+.62*exp(-11.*abs(h-1.52));
  paint=mix(paint,vec3(.171,.062,.023),clamp(drain*groove*1.76,0.,.79));
  paint=mix(paint,vec3(.209,.167,.13),scab*.47);
  paint=mix(paint,vec3(.046,.035,.026),scab*smoothstep(.5,.79,micro));
  paint*=1.-hardware*(.17+.47*streak);
  paint*=1.-casting*(.28+.46*forged);
  float ao=min(smoothstep(.006,.112,bar),1.-grip*(1.-smoothstep(.365,.46,bar))*.84);
  diffuseColor.rgb=mix(paint*(.479+.521*ao),diffuseColor.rgb,seal);
  float cement=step(3.5,coating.x);
  if(cement>0.){
    vec2 form=panel+harborPos.zz*abs(N.y);
    float grains=sampleGrain(form*84.);
    float cones=smoothstep(.76,.94,grains+micro*.17);
    float pits=smoothstep(.78,.907,grains*.6+dust*.22+beds*.34+micro*.08);
    float runoff=smoothstep(.54,.88,streak*1.3*beds+.39*streak+.04*splash);
    float lip=smoothstep(1.457,1.491,h)-smoothstep(1.725,1.75,h);
    vec3 stone=diffuseColor.rgb*(.45+.29*micro+.46*grains+.29*beds+.095*streak);
    stone*=1.-.46*splash-.25*runoff;
    diffuseColor.rgb=mix(stone,vec3(.28,.248,.201)*(.6+grains*.8),lip*pits);
    diffuseColor.rgb*=1.-.42*cones;
  }
  #ifdef QUAY_LIGHT
  // Metric axes on a corrugated face or a door. Distinguish scoured
  // shafts from primer, painted rails, door rubber and porous barriers.
  vec2 face=abs(N.y)>.75?harborPos.xz:vec2(abs(N.x)>abs(N.z)?harborPos.z:harborPos.x,harborPos.y);
  vec2 st=face*1.064+.31*vec2(panel.x,0.);
  vec4 layer=texture2D(coatingMap,st);
  vec2 relief=2.*texture2D(coatingNormal,st).rg-1.;
  float zinc=steel*(1.-forged);
  float lip=smoothstep(.018,.084,abs(N.y))*(1.-smoothstep(.83,.985,abs(N.y)));
  float abrasion=clamp(scab+.29*casting+.21*post+.31*lip+.18*rim,0.,1.);
  float nick=layer.b*mix(.036,.73,abrasion);
  float oxide=max(run,max(gouge,spots));
  float barrier=max(seal,cement);
  metalnessFactor=(1.-barrier)*(1.-oxide)*max(.91*zinc+.18*hardware,smoothstep(.23,.79,nick));
  roughnessFactor=mix(clamp(.284+.58*layer.g+.14*oxide-.27*zinc-.116*nick+.08*splash,.29,.868),
    .781+.11*cement,barrier);
  vec3 pigment=diffuseColor.rgb*(.71+.347*layer.a);
  vec3 worn=mix(pigment,vec3(.45,.47,.46),max(nick,metalnessFactor*.77));
  diffuseColor.rgb=mix(worn,pigment,barrier);
  float cavity=layer.r*(.6+.4*ao)*(1.-.25*casting-.2*hardware-.14*splash);
  normal=bentNormal(normal,-vViewPosition,face,relief*(.87+.56*cement-.45*zinc));
  #else
  vec3 R=reflect(-V,N);
  float shine=pow(max(0.,dot(R,normalize(vec3(-37.,21.,-53.)))),29.);
  float high=smoothstep(-.04,.51,R.y+.13*(micro-.5));
  float edge=pow(clamp(1.-dot(V,N),0.,1.),4.);
  vec3 sky=mix(vec3(.012,.021,.029),vec3(.086,.119,.15),high);
  // Oily keepers and recessed corners stay dark. The exposed
  // shafts show a narrower reflection along either side of the bar.
  float lead=1.-.68*hardware-.81*casting;
  vec3 sheen=sky*(.14+.85*edge+steel*1.18)*lead;
  sheen+=vec3(1.,.63,.37)*shine*(.13+.5*steel)*lead;
  sheen+=vec3(.063,.054,.031)*steel*(1.-forged)*pow(max(0.,1.-abs(dot(N,V))),1.32);
  totalEmissiveRadiance+=sheen*(1.-run)*(.47+micro*.37+beds*.45)*(1.-seal)*(1.-.82*cement);
  #endif
`
function stamps(shader,surface) {
  if(surface==='road')return
  const coat='varying vec3 coating;\n'
  shader.vertexShader=coat+'attribute vec3 finish;\n'+shader.vertexShader.replace(
    '#include <begin_vertex>','#include <begin_vertex>\n coating=finish;'
  )
  shader.fragmentShader=coat+shader.fragmentShader.replace('#include <map_fragment>',`
    vec4 decal=texture2D(map,vMapUv);
  `).replace('#include <color_fragment>',`
    #include <color_fragment>
    if(vMapUv.x>=0.)diffuseColor.rgb=mix(diffuseColor.rgb,decal.rgb,.95*decal.a);
  `)
}

export function dockMaterial(surface,noise,config,lights,wet,software,finish) {
  if (lights) return lightDock(surface,noise,config,lights,wet,software)
  const mat=finish?new T.MeshStandardMaterial(config):new T.MeshLambertMaterial(config)
  if(finish)coatMaterial(mat,finish)
  const code={road,metal:finish?caseCoat:metal,enamel}[surface]
  mat.customProgramCacheKey=()=>surface+(finish?'-brdf':'')
  mat.onBeforeCompile=s=>{
    stamps(s,surface)
    if(finish && surface==='metal'){
      const face='varying vec4 panel;\n'
      s.vertexShader=face+'attribute vec4 panelData;\n'+s.vertexShader.replace(
        '#include <begin_vertex>','#include <begin_vertex>\n panel=panelData;'
      )
      s.fragmentShader=face+s.fragmentShader
    }
    s.uniforms.grainField={value:noise}
    if(surface==='road')Object.assign(s.uniforms,wet)
    s.vertexShader=inputs+s.vertexShader.replace('#include <begin_vertex>',`
      #include <begin_vertex>
      harborPos=(modelMatrix*vec4(position,1.)).xyz;
      harborNormal=mat3(modelMatrix)*normal;
    `)
    const slot=finish?'#include <normal_fragment_maps>':'#include <color_fragment>'
    s.fragmentShader=inputs+fetchNoise+(surface==='road'?rain:'')+s.fragmentShader.replace(slot,slot+'\n'+code)
    if(!finish)return
    shadeCoat(s,finish)
    if(surface==='road')s.fragmentShader=s.fragmentShader.replace(
      '#include <lights_fragment_end>',`
        radiance=mix(radiance,poolLight*1.44,wet*.95);
        #include <lights_fragment_end>
      `)
  }
  return mat
}

// Precompute diffuse response per vertex on the shadowless path. These are
// the same light colors and directions as the full Lambert pass. The texture
// carries weathering. World-space sampling keeps adjacent panels continuous.
function lightDock(surface,noise,config,[hemi,sun,bounce],wet,software) {
  const energy=(light,color=light.color)=>({value:color.clone().multiplyScalar(light.intensity/Math.PI)})
  const direction=light=>({value:light.position.clone().normalize()})
  const mat=new T.MeshBasicMaterial(config)
  if(software)mat.userData.software=surface
  const wear=surface==='metal'?`
    vec2 local=coating.xy;
    float edge=1.-smoothstep(.0,.04,min(1.-abs(local.x),1.-abs(local.y)));
    float grain=sampleGrain(local*vec2(120.,91.));
    diffuseColor.rgb*=.78+.36*grain;
    diffuseColor.rgb+=vec3(.054,.061,.067)*(edge+.54*coating.z);
  `:surface==='enamel'?`
    vec2 uvw=vec2(mix(harborPos.x,harborPos.z,coating.y),harborPos.y);
    float salt=sampleGrain(uvw*vec2(49.,1.74));
    float u=sampleGrain(uvw*5.66);
    float chip=smoothstep(.8,.99,salt*.73+u*.27);
    diffuseColor.rgb*=.71+.28*salt+.32*u;
    diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.23,.075,.034),chip*.51);
    diffuseColor.rgb*=.62+.38*smoothstep(.02,.83,harborPos.y);
    float h=mod(harborPos.y,3.05);
    diffuseColor.rgb*=.58+.42*smoothstep(.012,.243,min(h,3.05-h));
  `:`
    vec2 uvw=harborPos.xz;
    float stain=texture2D(grainField,uvw*.023).r;
    float micro=texture2D(grainField,uvw*.47).r;
    float wet=smoothstep(.69,.85,stain*.8+.2*micro);
    diffuseColor.rgb*=.64+.28*stain+.52*micro-.39*wet;
    float flatness=1.-smoothstep(0.,.59,normalize(cameraPosition-harborPos).y);
    diffuseColor.rgb+=vec3(.084,.131,.166)*wet*flatness;
  `
  mat.customProgramCacheKey=()=>surface+'-static'
  mat.onBeforeCompile=s=>{
    stamps(s,surface)
    Object.assign(s.uniforms,{
      grainField:{value:noise},skyLight:energy(hemi),groundLight:energy(hemi,hemi.groundColor),
      keyLight:energy(sun),fillLight:energy(bounce),keyDir:direction(sun),fillDir:direction(bounce),
    })
    if(surface==='road'&&!software)Object.assign(s.uniforms,wet)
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
    const puddles=surface==='road'&&!software
    const tail=puddles?'vec3 totalEmissiveRadiance=vec3(.0);'+road+
      'diffuseColor.rgb=diffuseColor.rgb*irradiance+totalEmissiveRadiance;':
      wear+'\ndiffuseColor.rgb*=irradiance;'
    s.fragmentShader=vary+fetchNoise+(puddles?rain:'')+s.fragmentShader.replace(
      '#include <color_fragment>','#include <color_fragment>\n'+tail
    )
  }
  return mat
}
