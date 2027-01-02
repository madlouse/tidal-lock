import * as T from 'three'
import { coatMaterial,shadeCoat } from '../coat.js'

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

// Metres spanned by a sample at this depth. Leave full-size fabric
// and glass untouched. Fade the weave into the red tape and helmet
// reflections before the individual threads become subpixel noise.
const distanceDye=`
  vec3 fieldDye(vec3 rgb,float part,float span,vec3 visor){
    float farField=smoothstep(.011,.063,span);
    if(farField==0.)return rgb;
    if(part==6.){
      return mix(rgb,min(vec3(1.,.17,.09),rgb*1.58+vec3(.392,.015,.006)),farField);
    }
    if(part==5.)return mix(rgb,rgb*1.17+visor*.16,farField);
    float silhouette=smoothstep(.028,.102,span);
    return rgb*(1.-silhouette*.39);
  }
`

const interfaceGLSL = `
  uniform float pixelAngle;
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
    // Stencil boundaries soften as soon as the projected weave
    // gets too small. Large irregular shapes read at combat distance.
    float dye=.81*dapple.r+.19*tex.r;
    float aa=.014+min(.115,.53*fwidth(dye));
    float under=smoothstep(.363-aa,.363+aa,dye);
    float over=smoothstep(.562-aa,.562+aa,dye);
    float pattern=.53*under+.47*over;
    diffuseColor.rgb*=mix(vec3(.52,.6,.69),vec3(1.43,1.28,1.17),pattern);
    if(kind==9.) {
      // Dense, dyed ripstop in the sleeve and trouser panels. Keep the
      // broken edges wide enough to survive the middle LOD.
      diffuseColor.rgb*=uniformColor*vec3(.78,.63,.513);
      float shade=smoothstep(.32,.65,.74*dapple.r+.26*tex.r);
      diffuseColor.rgb*=mix(vec3(.71,.72,.75),vec3(1.19,1.19,1.16),shade);
    }
  }
  if(kind==8.) {
    vec2 warp=(localSurface.xy+localSurface.zz*.48)*392.;
    float threads=sin(warp.x+warp.y)*sin(warp.x-warp.y);
    float fade=1.-smoothstep(.65,2.88,max(fwidth(warp.x),fwidth(warp.y)));
    float weft=dot(localSurface,vec3(14.,10.,-8.))+.081*tex.r;
    float seam=abs(fract(weft)-.5);
    float taper=1.-smoothstep(.083,.416,fwidth(weft));
    float braid=(1.-smoothstep(.042,.139,seam))*.32+
           (1.-smoothstep(.017,.052,abs(seam-.18)))*.19;
    diffuseColor.rgb*=1.+.284*threads*fade-braid*taper;
    // The inner fold is occluded by the chin and headset, while
    // light can still rake the hem over the carrier.
    float opening=length(localSurface.xz+vec2(0.,.063));
    float neck=smoothstep(.41,.568,localSurface.y);
    diffuseColor.rgb*=1.-neck*.69*(1.-smoothstep(.09,.165,opening));
  }
  vec2 cut=(localSurface.xy+localSurface.zy*vec2(.73,.35)+vec2(0.,localSurface.z*.51));
  vec4 micro=texture2D(fibres,cut*10.2);
  // Keep chalk and stitching on the focal plane. The weave is
  // filtered by the mip chain, the broad construction remains visible.
  float nearPanel=1.-smoothstep(.009,.056,max(length(dFdx(localSurface)),length(dFdy(localSurface))));
  float quilt=woven?.31:.115;
  float grain=(tex.b-.5)*.19+(tex.r-.5)*.54+(micro.b-.5)*quilt;
  if(alloy || kind==2.)grain*=.48;
  float scrape=(tex.a-.5)*.81+(tex.r-.5)*.67+(micro.a-.5)*.31;
  float wear=smoothstep(.45,.72,scrape+.39*fabric.y);
  float thread=tex.g-.5;
  if (woven) {
    diffuseColor.rgb*=1.+grain*.74+thread*.26;
    // The weave darkens in the hollows. Warp and weft catch the grazing light.
    diffuseColor.rgb*=.86+.31*tex.a;
    if (kind==8.) diffuseColor.rgb*=vec3(.66,.68,.72);
    float dust=smoothstep(.51,.9,tex.r)*tex.b;
    diffuseColor.rgb+=vec3(.035,.022,.012)*dust;
    if(kind==9. || kind==1.){
      // Two scales of slubs with a few worn yarns left proud. Blend
      // into the cloth before the spacing approaches a pixel.
      vec2 seam=vec2(p.x+.56*p.z,p.y-.28*p.z)*9.8;
      vec2 edge=abs(fract(seam+tex.r*.054)-.5);
      float grid=1.-smoothstep(.024,.093,min(edge.x,edge.y));
      float fade=1.-smoothstep(.037,.36,max(fwidth(seam.x),fwidth(seam.y)));
      diffuseColor.rgb*=1.-.31*grid*fade;
    }
  } else if (!lens) {
    diffuseColor.rgb*=1.+grain*(alloy?.265:.56);
    diffuseColor.rgb+=vec3(.22,.235,.21)*wear*(alloy?.16:.043);
    // Chips in the pale enamel expose dark primer around the lip and
    // fasteners. They share coordinates with the baked bevel wear.
    float glaze=smoothstep(.19,.51,diffuseColor.g)*float(kind==3.);
    float scuff=.48*tex.r+.24*tex.a+.24*micro.a+.11*micro.b;
    float chipped=smoothstep(.629,.78,scuff+wear*.14);
    float stain=smoothstep(.42,.76,.73*tex.r+.27*tex.a);
    diffuseColor.rgb=mix(diffuseColor.rgb,diffuseColor.rgb*(1.-vec3(.13,.19,.264)*stain)*
      (.804+.087*thread)*(1.-.82*chipped*nearPanel),glaze);
  }
  if(woven && kind!=6.) {
    float weather=smoothstep(.5,.79,tex.r)*smoothstep(.58,.76,micro.a);
    diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.28,.21,.12),.23*weather);
  }
  // Dye, grit and hand wear vary with the individual panel. Weave and
  // crazing use the same coordinates as the relief, including at distance.
  float threadWear=smoothstep(.29,.72,tex.b*.47+tex.a*.28+tex.r*.39);
  if (leather) {
    float grainSide=sin(41.*p.z+4.3*tex.a+3.*tex.r);
    diffuseColor.rgb*=.865+.091*grainSide+.223*threadWear;
    diffuseColor.rgb+=vec3(.043,.039,.031)*pow(threadWear,5.)*(.47+fabric.y);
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
    vec2 warp=vec2(localSurface.y,dot(localSurface.xz,vec2(.743,.567)));
    float seam=fwidth(warp.x);
    float bleach=smoothstep(.58,.88,tex.b*.27+tex.r*.45+micro.b*.33);
    float yarn=sin(warp.x*619.+tex.r*4.)*(1.-smoothstep(.0005,.004,seam));
    float ink=smoothstep(.565,.73,.55*tex.r+.31*tex.a+.14*micro.b)*nearPanel;
    // The broadcast colour is left recognisable on distant sentries.
    float streak=smoothstep(.63,.78,.52*tex.a+.19*micro.a+.35*tex.r)*nearPanel;
    diffuseColor.rgb*=1.-.14*nearPanel-.53*ink-.116*yarn-.081*bleach;
    diffuseColor.rgb*=mix(vec3(.89,.72,.75),vec3(.38,.36,.414),streak);
    diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.081,.062,.047),bleach*.45*nearPanel);
    totalEmissiveRadiance+=diffuseColor.rgb*(.136-.092*nearPanel);
  }
  // Black oxide, anodised housings and painted rails lose their coating
  // on the bevel first. The marks stay local to the part as it cycles.
  float edgeLoss=0.,nick=0.,tooling=0.;
  if(alloy || kind==2.) {
    // Long shallow machining grooves run along the receiver. Vary
    // by face so a flat top doesn't inherit the side panel's pitch.
    #ifdef QUAY_LIGHT
      // Lay the tool marks across individual faces. Avoid diagonal
      // stripes across the back of the sight and every rail tooth.
      vec2 travel=vec2(.15*p.z+.24*p.x,.78*max(abs(localNormal.y),.24)*p.x+3.1*p.y+.42*p.z);
    #else
      vec2 travel=vec2(.113*p.z+.043*p.x+.028*p.y,1.56*p.y-1.44*p.x+.012*p.z);
    #endif
    vec4 score=texture2D(fibres,travel);
    float ridge=smoothstep(.106,.64,fabric.y);
    float rub=smoothstep(.37,.69,.51*tex.r+.22*tex.a+.27*score.r);
    float bare=smoothstep(.39,.83,score.a*.66+tex.b*.34);
    float pass=1.-smoothstep(.0013,.0074,max(length(dFdx(localSurface)),length(dFdy(localSurface))));
    nick=smoothstep(.674,.842,.59*micro.r+.31*score.a+.21*tex.a)*pass;
    tooling=(.36*score.a+.64*score.b-.5)*pass;
    edgeLoss=ridge*(.102+.71*rub+.28*bare)*(.59+.41*pass);
    float fleck=smoothstep(.67,.908,rub*.39+score.a*.64+micro.b*.23)*pass;
    float scratch=(.2*nick+.3*fleck)*(.25+.75*ridge);
    // Polished high spots pick up a thin cold line. The centres of the
    // broad panels keep their dye and the cloudy residue from the grip.
    diffuseColor.rgb*=.928+.145*rub+.218*tooling;
    vec3 substrate=kind==2.?vec3(.068,.065,.053):vec3(.31,.319,.294);
    #ifdef QUAY_LIGHT
    diffuseColor.rgb=mix(diffuseColor.rgb,substrate,clamp(edgeLoss*.155+scratch*.27,0.,.6)*nearPanel);
    #else
    diffuseColor.rgb=mix(diffuseColor.rgb,substrate,clamp(edgeLoss*.306+scratch*.72,0.,.82)*nearPanel);
    #endif
  }
  if(kind==10.) totalEmissiveRadiance+=diffuseColor.rgb*1.1;
  if(kind==5.) diffuseColor.rgb*=visorColor;
  // The painted receiver and shell are much wider lobes than polished
  // steel. Even scraped edges keep a floor on roughness at grazing angles.
  metalnessFactor=lens?.75:kind==4.?.65:alloy?.26:.015;
  if(alloy)metalnessFactor+=edgeLoss*(kind==4.?.15:.36);
  roughnessFactor=lens?.18:clamp((kind==4.?.49:alloy?.572:leather?.59:woven?.78:.68)
    -grain*.18-wear*.138-(leather?.10:.034)*threadWear,kind==4.?.367:.411,.94);
  if(alloy)roughnessFactor=clamp(roughnessFactor-.145*edgeLoss+.086*tooling+.056*nick,.314,.89);
`

const relief = `
  // The surface gradient gives the thread and the worn coating a different
  // normal response. Fade by projected footprint before it shimmers at range.
  float bump=woven?thread*.56+(tex.r-.5)*.79+(micro.b-.5)*.24:
             (tex.r-.5)*.49+wear*.43+(tex.a-.5)*.13+(micro.b-.5)*.17;
  if(alloy || kind==2.)bump=.226*bump+.133*tooling+.13*nick;
  if(leather) bump=.91*(tex.a-.5)+.66*(micro.b-.5);
  if(kind==9. || kind==6. || kind==1.) bump+=.41*threadWear+.33*(tex.g-.5);
  vec3 tx=dFdx(-vViewPosition),ty=dFdy(-vViewPosition);
  vec3 a=cross(ty,normal),b=cross(normal,tx);
  float det=dot(tx,a);
  vec3 grad=sign(det)*(dFdx(bump)*a+dFdy(bump)*b);
  if(!lens && abs(det)>1.e-14) {
    float strength=woven?.000231:leather?.000068:.000034;
    #ifdef VIEW_GUN
      // At grazing angles a single exposed thread can otherwise
      // alternate between sky and direct sun in adjacent pixels.
      if(woven)strength=.000116;
    #endif
    vec3 relief=grad*(strength/abs(det));
    if(woven || leather)relief*=inversesqrt(1.+6.75*dot(relief,relief));
    normal=normalize(normal-relief);
  }
  #ifdef QUAY_LIGHT
    // The grip, handguard, slide and sight have different local frames.
    // Follow the part, never the camera. Compute gradients before material
    // selection so even very thin milled rails have a defined footprint.
    vec3 axis=abs(localNormal);
    vec2 plane=axis.x>axis.y&&axis.x>axis.z?localSurface.zy:
        axis.y>axis.z?localSurface.xz:localSurface.xy;
    vec2 st=plane*6.28;
    vec4 coat=texture2D(coatingMap,st);
    vec2 slope=texture2D(coatingNormal,st).rg*2.-1.;
    vec3 cutNormal=bentNormal(normal,-vViewPosition,plane,slope*.39);
    float cavity=1.;
    if(alloy||kind==2.){
      // Helmet shell and rubber never turn metallic. Burnished oxide
      // exposes steel on the high points, not across the whole stock.
      float shoulder=clamp(.046+edgeLoss*1.29,0.,1.);
      float chip=nearPanel*clamp(coat.b*shoulder+.21*edgeLoss+.086*nick,0.,1.);
      bool steel=kind==4.;
      bool paint=kind==3.;
      float exposed=steel?.9:paint?smoothstep(.21,.72,chip):0.;
      metalnessFactor=exposed;
      roughnessFactor=clamp((steel?.361:paint?.491:.664)+.28*(coat.g-.537)
        -.118*chip+.042*tooling-.049*threadWear,steel?.26:.33,.87);
      vec3 cleaned=mix(diffuseColor.rgb,vec3(.485,.51,.524),chip*(paint||steel?.61:.035));
      if(steel)cleaned+=vec3(.067,.081,.084)*smoothstep(.014,.195,cleaned.g);
      diffuseColor.rgb=cleaned*mix(1.,.7+.38*coat.a,nearPanel);
      normal=normalize(mix(normal,cutNormal,nearPanel));
      cavity=coat.r;
    }
  #endif
`

const reflection = `
  vec3 eye=normalize(vViewPosition);
  vec3 r=inverseTransformDirection(reflect(-eye,normal),viewMatrix);
  float rim=pow(max(0.,1.-clamp(dot(eye,normal),0.,1.)),3.);
  if(lens) {
    // A single environment probe taken at the pier, reused by every visor.
    // This is scene radiance, not a texture painted on the eyes.
    vec3 port=textureLod(harbor,r,1.96).rgb;
    float glint=pow(max(dot(r,normalize(vec3(-.52,.31,-.74))),0.),140.);
    vec3 tint=kind==5.?visorColor:vec3(.054,.127,.18);
    vec3 reflected=pow(max(port,vec3(.001)),vec3(1.04));
    vec3 spec=tint*mix(reflected,vec3(dot(reflected,vec3(.32,.55,.13))),.42);
    float horizonGlow=1.-smoothstep(.04,.46,abs(r.y-.18));
    // An anti-glare coating leaves a dark, clean vista in the middle.
    // The reflected highlights and the thin outside roll stay luminous.
    float bloom=dot(spec,vec3(.31,.54,.15));
    float film=1.-smoothstep(.55,.78,tex.r*.64+micro.r*.36)*.22;
    spec*=film*(.72+.28*rim)/(1.+1.29*bloom);
    outgoingLight=outgoingLight*.215+spec*(1.04+rim*.65+.46*horizonGlow)+glint*vec3(.83,.64,.39);
    outgoingLight+=vec3(.52,.7,.93)*rim*.26+spec*grain*.11;
    if(kind==5.){
      // A smoked wrap has a dim second reflection in the coating. Let
      // the upper rim catch sky and keep the lower cutout in shadow.
      vec3 sky=textureLod(harbor,normalize(r+vec3(0.,.19,0.)),3.04).rgb;
      float top=smoothstep(-.032,.014,localSurface.y);
      float band=smoothstep(-.005,.019,localSurface.y);
      float salt=smoothstep(.71,.89,.51*micro.b+.31*tex.r+.28*micro.a);
      float nick=smoothstep(.71,.85,.65*micro.a+.34*micro.r+.11*tex.a);
      float speck=(.48*salt+.22*nick)*nearPanel;
      float shade=(.54+.23*top)*(1.-.62*band);
      outgoingLight=outgoingLight*shade/(1.+bloom*.86)+
        sky*tint*(.09+.14*rim+.08*top)+vec3(.41,.38,.3)*speck*(.23+bloom);
      outgoingLight+=vec3(.78,.854,1.)*rim*.036;
    }
  } else {
    #ifdef QUAY_LIGHT
    // The prefiltered harbour supplies both the broad reflection and
    // the grazing roll-off. Retain the fabric sheen and the role cues.
    if(kind==6.)outgoingLight+=diffuseColor.rgb*.092;
    #if !defined(VIEW_GUN) && !defined(STUDIO_RIG)
      // The woven pack and sleeves scatter light from the same diffuse
      // environment as the docks. Keep metal out of the diffuse lobe.
      if(woven||leather)outgoingLight+=diffuseColor.rgb*iblIrradiance*RECIPROCAL_PI*.82;
    #endif
    if(woven||leather){
      vec3 worldNormal=inverseTransformDirection(normal,viewMatrix);
      float grazing=max(0.,dot(worldNormal,normalize(vec3(-37.,21.,-53.))))*(1.-sunShade);
      outgoingLight+=vec3(.144,.071,.032)*rim*grazing;
    }
    #else
    vec3 horizon=mix(vec3(.082,.062,.049),vec3(.52,.72,.9),smoothstep(-.31,.43,r.y));
    vec3 env=horizon+vec3(1.,.66,.41)*pow(max(dot(r,normalize(vec3(-37.,21.,-53.))),0.),21.)*1.6*(1.-sunShade);
    vec3 soft=textureLod(harbor,r,3.35).rgb;
    outgoingLight+=env*((alloy?.008:.003)+rim*(woven?.055:.096));
    outgoingLight+=soft*(alloy?.074:.006)*(.47+wear+rim);
    // A warm rim only along the side facing the late afternoon sun.
    vec3 worldNormal=inverseTransformDirection(normal,viewMatrix);
    vec3 light=normalize(vec3(-37.,21.,-53.));
    float edge=pow(1.-clamp(dot(eye,normal),0.,1.),2.);
    float soak=pow(max(.0,dot(light,worldNormal)),1.2)*(1.-sunShade);
    float bevel=clamp(.36+fabric.y,0.,1.);
    vec3 border=vec3(.34,.153,.067)*edge*soak*(woven?.53:1.);
    #ifdef VIEW_GUN
      if(woven)border*=.73;
    #endif
    outgoingLight+=border;
    if(alloy)outgoingLight+=(1.-sunShade)*bevel*max(dot(r,light),0.)*vec3(.031,.014,.006);
    if(woven && kind!=6.)outgoingLight*=.834;
    if(kind==0. || kind==1.)outgoingLight*=1.-.19*nearPanel;
    if(alloy) {
      outgoingLight*=.92-.09*tooling;
      outgoingLight+=soft*(edgeLoss*.063+nick*.022)+edgeLoss*env*.0098;
    }
    #ifdef VIEW_GUN
      // Soft reflected light from above the quay follows the housing
      // through a turn. Keep grazing edges well below the reticle.
      float upper=smoothstep(-.36,.9,worldNormal.y);
      float band=smoothstep(-.08,.61,r.y);
      float glaze=pow(max(.0,dot(r,normalize(vec3(.44,.47,.77)))),9.);
      vec3 cool=vec3(.37,.63,.96);
      float luma=dot(outgoingLight,vec3(.219,.686,.095));
      if(alloy){
        float burnish=.54+edgeLoss*.71+.38*wear+.32*nick;
        float openSky=.26+.74*upper;
        float roll=(.003+.041*band+.032*glaze)*openSky;
        float rubbed=smoothstep(.46,.76,tex.a*.42+micro.r*.14+tex.r*.33+.17*micro.a);
        float sheen=(.1+.9*rubbed)*(.006+.025*edge)*(.31+upper);
        outgoingLight*=.683+.38*smoothstep(.006,.144,luma)+.071*upper;
        outgoingLight+=cool*(roll+.72*sheen)*(.44+.45*sunShade)*burnish;
        outgoingLight+=vec3(.015,.019,.024)*smoothstep(.48,.81,bevel)*(.13+.76*upper+.47*nick);
      }else{
        outgoingLight*=.855+.21*smoothstep(.006,.128,luma);
        outgoingLight+=cool*edge*(woven?.011:.018)*upper;
        outgoingLight+=diffuseColor.rgb*vec3(.018,.042,.08)*upper*(.71+sunShade);
      }
    #endif
    #ifndef VIEW_GUN
      // Skylight returned by the wet concrete and the painted siding.
      // Base it on each panel's albedo, to retain seams and baked cavities.
      float wrap=.5+.5*dot(worldNormal,normalize(vec3(.86,.34,.11)));
      // Cool diffuse fill from open sky falls away underneath the
      // helmet and plate carrier. Fibres catch steep, low sunlight.
      float sky=smoothstep(-.51,.81,worldNormal.y);
      float fromSky=pow(sky,1.4);
      float velvet=pow(max(dot(light,worldNormal)*.5+.5,0.),2.);
      float shadowLift=mix(.57,1.22,sky);
      outgoingLight*=shadowLift;
      if(kind==9. || kind==1. || kind==8.)outgoingLight*=.755;
      if(kind==6.)outgoingLight*=1.-.35*nearPanel;
      if(woven)outgoingLight+=vec3(.13,.056,.017)*velvet*rim*shadowLift;
      outgoingLight+=diffuseColor.rgb*vec3(.196,.309,.423)*fromSky;
      float keyEdge=max(.0,dot(worldNormal,normalize(vec3(-.93,.27,-.18))));
      outgoingLight+=vec3(.26,.123,.053)*edge*keyEdge*keyEdge;
      float bounce=(.051+.153*wrap)*(1.-.72*soak);
      outgoingLight+=diffuseColor.rgb*vec3(.84,.955,1.12)*bounce*(kind==6.?.49:1.);
      if(kind==8.){
        float rimShadow=smoothstep(.438,.533,localSurface.y)*
          (1.-smoothstep(.071,.161,length(localSurface.xz+vec2(0.,.063))));
        outgoingLight*=1.-rimShadow*.443;
      }
    #endif

    #endif
  }
  if(pixelAngle>0.)outgoingLight=fieldDye(outgoingLight,kind,vViewPosition.z*pixelAngle,visorColor);
`

// Open sight line down the quay, clear of the large lettering on the
// nearest container. Shared by the WebGL and software reflection probes.
export const PORT_EYE=[0,1.72,32]

export function capturePort(renderer,scene,low=false) {
  const target=new T.WebGLCubeRenderTarget(low?64:192,{
    generateMipmaps:true,minFilter:T.LinearMipmapLinearFilter
  })
  const probe=new T.CubeCamera(.15,360,target)
  probe.position.set(...PORT_EYE)
  // Capture only the pier. A navigation marker frozen in the probe
  // would appear as a second waypoint on moving visors and lenses.
  const markers=[]
  scene.traverse(o=>{
    if(o.userData.navigation && o.visible)markers.push(o)
  })
  for(const o of markers)o.visible=false
  try{probe.update(renderer,scene)}
  catch(error){target.dispose();throw error}
  finally{for(const o of markers)o.visible=true}
  return target
}

// A software rasterizer runs the full BRDF on the CPU. Use the static
// port lighting at the vertices and keep textured surfaces, glints,
// visor reflections and a real exit pupil in the sampled fragments.
function lightSurface(shader){
  const vary=interfaceGLSL+`
    varying vec3 reflected;
    varying vec3 highlight;
    varying vec3 viewDirection;
  `
  shader.vertexShader=vary+`
    uniform vec4 flash;
    uniform float sunShade;
  `+shader.vertexShader.replace('#include <begin_vertex>',`
    #include <begin_vertex>
    float kind=floor(uv.x*16.);
    bool cloth=kind<1.5 || kind==6. || kind==8. || kind==9.;
    bool alloy=kind==3. || kind==4. || kind==7.;
    bool glass=kind==5. || kind==11.;
    vec3 n=normalize(mat3(modelMatrix)*normal);
    vec3 p=(modelMatrix*vec4(position,1.)).xyz;
    vec3 v=normalize(cameraPosition-p);
    vec3 key=normalize(vec3(-37.,21.,-53.));
    vec3 fill=normalize(vec3(18.,21.,32.));
    float direct=max(0.,dot(n,key))*(1.-sunShade);
    vec3 diffuse=mix(vec3(.165,.16,.15),vec3(.23,.31,.38),n.y*.5+.5)
      +vec3(1.025,.692,.426)*direct+vec3(.157,.231,.283)*max(0.,dot(n,fill));
    float shine=pow(max(0.,dot(normalize(v+key),n)),alloy?32.:8.)*(1.-sunShade);
    float rim=1.-clamp(dot(v,n),0.,1.);
    rim=rim*rim*rim;
    if(flash.w>0.){
      vec3 d=flash.xyz-p;
      float r=max(.0009,dot(d,d));
      float glow=max(0.,dot(n,d)*inversesqrt(r))*flash.w/(3.14159*r);
      diffuse+=vec3(1.,.376,.065)*min(5.,glow);
    }
    vColor.rgb*=diffuse*(alloy?.65:cloth && kind!=6.?.948:1.);
    highlight=vec3(1.,.76,.54)*(shine*(alloy?.169:.012)+rim*direct*.18);
    highlight+=vec3(.59,.73,.86)*(rim*(cloth?.036:.051)+(alloy?.006:.002));
    float sunbow=max(0.,dot(reflect(-v,n),key));
    highlight+=vec3(1.,.72,.42)*(alloy?.177:.083)*pow(sunbow,9.)*(1.-sunShade);
    highlight+=vec3(1.,.61,.31)*(.029+.14*rim)*direct;
    if(glass)vColor.rgb=kind==5.?vec3(1.):vec3(.054,.127,.18);
    reflected=reflect(-v,n);
    localSurface=position;
    localNormal=normal;
    fabric=uv;
    viewDirection=(modelViewMatrix*vec4(position,1.)).xyz;
  `)
  shader.fragmentShader=distanceDye+vary+`
    uniform vec3 teamColor,uniformColor,visorColor;
    uniform float focusThrough;
    uniform vec3 exitPupil;
    uniform sampler2D fibres;
    uniform samplerCube harbor;
  `+shader.fragmentShader.replace('#include <color_fragment>',`
    #include <color_fragment>
    #ifdef VIEW_GUN
    vec2 ray=viewDirection.xy/max(.001,-viewDirection.z);
    if(exitPupil.z>0. && distance(ray,exitPupil.xy)<exitPupil.z)discard;
    if(focusThrough>0.)diffuseColor.a*=mix(1.,smoothstep(.016,.083,length(ray)),focusThrough);
    #endif
    vec3 totalEmissiveRadiance=vec3(0.);
    float metalnessFactor,roughnessFactor;
    ${finish}
    if(lens)diffuseColor.rgb*=textureLod(harbor,reflected,.42).rgb+vec3(.07);
    else diffuseColor.rgb+=highlight+totalEmissiveRadiance;
    if(pixelAngle>0.)diffuseColor.rgb=fieldDye(diffuseColor.rgb,kind,-viewDirection.z*pixelAngle,visorColor);
  `)
}

export function finishMaterial(map,{human=false,view=false,probe,role,cpu=false,flash,pixelAngle,finish:port,studio=false}={}) {
  const mat=cpu?new T.MeshBasicMaterial({vertexColors:true,fog:!view}):new T.MeshStandardMaterial({vertexColors:true,fog:!view})
  if(port && !cpu){
    coatMaterial(mat,port)
    // The studio has a dedicated fill and rim. Don't add the broad
    // outdoor fabric lobe on top of the softboxes.
    if(studio){
      mat.defines.STUDIO_RIG=1
      mat.envMapIntensity=.96
    }
  }
  mat.userData.view=view
  if(pixelAngle)mat.defines={...mat.defines,FIELD_DYE:1}
  if(cpu){
    mat.userData.software=view?'held':human?'player':role||'sentry'
    mat.userData.kit={map,flash,probe}
  }
  // When shouldering, retain the view from the other eye in the focal area.
  // Use the opaque depth pass so the glass, dot and tracer render afterwards.
  const focus={value:0},sunShade={value:0}
  const pupil={value:new T.Vector3()}
  if(view) {
    mat.blending=T.CustomBlending
    mat.blendSrc=T.SrcAlphaFactor
    mat.blendDst=T.OneMinusSrcAlphaFactor
    mat.defines={...mat.defines,VIEW_GUN:1}
    mat.userData.pier=probe?.texture
    mat.userData.focus=focus
    mat.userData.sunShade=sunShade
    mat.userData.pupil=pupil
  }
  mat.onBeforeCompile=shader=>{
    shader.uniforms.pixelAngle=pixelAngle||{value:0}
    if(pixelAngle){
      // Fade the port's linear fog over the last few visible samples.
      shader.fragmentShader=shader.fragmentShader.replace('#include <fog_fragment>',`
        #if defined(USE_FOG) && !defined(FOG_EXP2)
          float mist=smoothstep(fogNear,fogFar,vFogDepth);
          mist*=1.-.48*smoothstep(.026,.106,vFogDepth*pixelAngle);
          gl_FragColor.rgb=mix(gl_FragColor.rgb,fogColor,mist);
        #else
          #include <fog_fragment>
        #endif
      `)
    }
    shader.uniforms.focusThrough=focus
    shader.uniforms.sunShade=sunShade
    shader.uniforms.exitPupil=pupil
    shader.uniforms.harbor={value:probe?.texture||null}
    shader.uniforms.fibres={value:map}
    shader.uniforms.teamColor={value:new T.Color(human?0xff811d:0xff3133)}
    const [cloth,glass]=human ? [[.79,.87,.9],[1,.39,.077]]
      : role==='raider' ? [[.58,.73,.88],[.18,.8,.78]]
      : role==='marksman' ? [[2.02,1.47,.72],[1,.23,.085]]
      : [[1.38,1.3,1.21],[.35,.75,.95]]
    shader.uniforms.uniformColor={value:new T.Vector3(...cloth)}
    shader.uniforms.visorColor={value:new T.Vector3(...glass)}
    if(cpu){
      shader.uniforms.flash={value:flash}
      return lightSurface(shader)
    }
    shader.vertexShader=interfaceGLSL+shader.vertexShader.replace('#include <begin_vertex>',`
      #include <begin_vertex>
      localSurface=position;
      localNormal=normal;
      fabric=uv;
    `)
    const directional='getDirectionalLightInfo( directionalLight, directLight );'
    const lights=T.ShaderChunk.lights_fragment_begin.replace(directional,directional+`
      // Only the setting sun is blocked, not the fill or the firing light.
      directLight.color*=1.-sunShade*step(.98,dot(inverseTransformDirection(directLight.direction,viewMatrix),
                                            normalize(vec3(-37.,21.,-53.))));
    `)
    shader.fragmentShader=distanceDye+interfaceGLSL+`
      uniform float sunShade;
      uniform float focusThrough;
      uniform vec3 exitPupil;
      uniform sampler2D fibres;
      uniform samplerCube harbor;
      uniform vec3 teamColor,uniformColor,visorColor;
    `+shader.fragmentShader.replace('#include <clipping_planes_fragment>',`
        #include <clipping_planes_fragment>
        #ifdef VIEW_GUN
          // Trace the magnified scene through the moving rear aperture.
          // Its housing remains opaque and still writes normal depth.
          if (exitPupil.z>0. &&
              distance(-vViewPosition.xy/max(.001,vViewPosition.z),exitPupil.xy)<exitPupil.z)
            discard;
          if (focusThrough>0.) {
            float offset=length(vViewPosition.xy)/max(.001,abs(vViewPosition.z));
            diffuseColor.a*=mix(1.,smoothstep(.016,.083,offset),focusThrough);
          }
        #endif
      `).replace('#include <metalnessmap_fragment>',
        '#include <metalnessmap_fragment>\n'+finish)
      .replace('#include <normal_fragment_maps>','#include <normal_fragment_maps>\n'+relief)
      .replace('#include <lights_fragment_begin>',view?lights:'#include <lights_fragment_begin>')
      .replace('#include <lights_fragment_end>',`
        #include <lights_fragment_end>
        // Preserve the flash response while compressing the very short
        // reflections that a flat receiver can sweep through in one frame.
        if(!lens){
          vec3 specularLobe=reflectedLight.directSpecular;
          float peak=max(specularLobe.r,max(specularLobe.g,specularLobe.b));
          float ceiling=kind==3.||kind==7.?.245:.415;
          reflectedLight.directSpecular=specularLobe/(1.+peak/ceiling);
        }
      `)
      .replace('#include <opaque_fragment>',reflection+'\n#include <opaque_fragment>')
    if(port)shadeCoat(shader,port,{gear:true,studio,view})
  }
  return mat
}
