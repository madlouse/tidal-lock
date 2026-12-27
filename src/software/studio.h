// Equipment viewer. Three directional lights and hemispheric fill come from
// the same light rig as the GPU view. Use the existing kit mesh, grain and
// reflection probe. In the game the less expensive vertex lights still apply.
static v3 film(v3 c){
  c*=uniforms[30]/.6f;
  v3 x=c.x*V(.59719f,.076f,.0284f)+c.y*V(.35458f,.90834f,.13383f)+c.z*V(.04823f,.01566f,.83777f);
  x=(x*(x+.0245786f)-.000090537f)/(x*(.983729f*x+.432951f)+.238081f);
  return x.x*V(1.60475f,-.10208f,-.00327f)+x.y*V(-.53108f,1.10813f,-.07276f)+x.z*V(-.07367f,-.00605f,1.07602f);
}
static v3 displayLight(v3 base,v3 normal,v3 local,v3 norm,int kind,float wear,float z,int x,int y){
  v3 n=unit(normal),v=unit(-direction(x+.5f,y+.5f));
  float nv=clamp(dot(n,v)),edge=sq(1-nv),rim=edge*(1-nv);
  v3 r=n*(2*nv)-v;
  if(kind==5 || kind==11){
    v3 tint=kind==5?visorRGB[material-PLAYER]:V(.054f,.127f,.18f);
    v3 port=portSample(r,1);
    v4 dirt=yarn(10.2f*(local.x+.73f*local.z),10.2f*(local.y*1.35f+.51f*local.z),z*1101.f/fy>1.84f?2:1);
    float salt=smooth(.64f,.82f,.51f*dirt.z+.18f*dirt.x+.28f*dirt.w);
    float shine=clamp(dot(r,V(-.5439f,.32425f,-.774f)));
    float glint=p4(p32(shine))*p8(shine)*p4(shine);
    v3 spec=tint*mix(port,white*dot(port,V(.32f,.55f,.13f)),.42f);
    float horizon=1-smooth(.04f,.46f,absf(r.y-.18f));
    float bloom=dot(spec,V(.31f,.54f,.15f));
    v3 c=base*tint*.052f+spec*((.72f+.28f*rim)*(1.04f+rim*.65f+.46f*horizon)/(1+1.29f*bloom))+V(.52f,.7f,.93f)*rim*.26f;
    c+=glint*V(.83f,.64f,.39f);
    float top=smooth(-.032f,.014f,local.y);
    if(kind==5)c=c*(.54f+.23f*top)*(1-.62f*smooth(-.005f,.019f,local.y))/(1+bloom*.86f)+
      portSample(unit(r+V(0,.19f,0)),1)*tint*(.09f+.14f*rim+.08f*top)+V(.78f,.854f,1)*rim*.036f+
      V(.41f,.38f,.3f)*.46f*salt*(.23f+bloom);
    return film(c);
  }
  int cloth=kind<=1 || kind==6 || kind==8 || kind==9;
  int alloy=kind==3 || kind==4 || kind==7;
  Coating coat;
  v3 dye=weave(base,V(0,0,0),local,norm,kind,wear,z,&coat);
  v4 grain=coat.tex,micro=coat.micro;
  float loss=0,nick=0,tool=0;
  float pitch=z/fy,neck=0;
  if(kind==1 || kind==9){
    float a=(local.x+.56f*local.z)*42.14f+grain.x*.054f;
    float b=(local.y-.28f*local.z)*42.14f+grain.x*.054f;
    float seam=__builtin_fminf(absf(a-floor32(a)-.5f),absf(b-floor32(b)-.5f));
    dye*=1-.177f*(1-smooth(.024f,.084f,seam))*(1-smooth(.037f,.36f,pitch*42.14f));
  }
  if(kind==8){
    float opening=sqrtf32(sq(local.x)+sq(local.z+.063f));
    neck=smooth(.438f,.533f,local.y)*(1-smooth(.071f,.161f,opening));
    dye*=1-.69f*smooth(.41f,.568f,local.y)*(1-smooth(.09f,.165f,opening));
    float t=dot(local,V(14,10,-8))+.081f*grain.x;
    float seam=absf(t-floor32(t)-.5f);
    dye*=1-.32f*(1-smooth(.042f,.139f,seam))-.19f*(1-smooth(.017f,.052f,absf(seam-.18f)));
  }
  if(kind==6){
    float bleach=smooth(.58f,.88f,grain.z*.27f+grain.x*.45f+micro.z*.33f);
    float ink=smooth(.565f,.73f,.55f*grain.x+.31f*grain.w+.14f*micro.z);
    float streak=smooth(.63f,.78f,.52f*grain.w+.19f*micro.w+.35f*grain.x);
    dye*=.86f-.53f*ink-.081f*bleach;
    dye*=mix(V(.89f,.72f,.75f),V(.38f,.36f,.414f),streak);
    dye=mix(dye,V(.081f,.062f,.047f),bleach*.45f);
  }
  if(kind==3){
    float scuff=.48f*grain.x+.24f*grain.w+.24f*micro.w+.11f*micro.z;
    float chip=smooth(.629f,.78f,scuff+coat.wear*.14f);
    float stain=smooth(.42f,.76f,.73f*grain.x+.27f*grain.w);
    dye=mix(dye,dye*(1-V(.13f,.19f,.264f)*stain)*(.804f+.087f*(grain.y-.5f))*(1-.82f*chip),smooth(.19f,.51f,dye.y));
  }
  if(alloy || kind==2){
    v3 p=local*4.3f;
    v4 score=yarn(.385f*p.z+.11f*p.x+.08f*p.y,1.83f*p.y-1.21f*p.x-.17f*p.z,coat.lod);
    float ridge=smooth(.106f,.64f,wear);
    float rub=smooth(.37f,.69f,.43f*grain.x+.32f*grain.w+.26f*score.x);
    float bare=smooth(.39f,.83f,score.w*.66f+grain.z*.34f);
    float pass=1-smooth(.0013f,.0074f,pitch);
    nick=smooth(.674f,.842f,.59f*micro.x+.31f*score.w+.21f*grain.w)*pass;
    tool=(score.w-.5f)*pass;
    loss=ridge*(.102f+.71f*rub+.28f*bare)*(.59f+.41f*pass);
    float fleck=smooth(.67f,.908f,rub*.39f+score.w*.64f+micro.z*.23f)*pass;
    float scratch=(.2f*nick+.3f*fleck)*(.25f+.75f*ridge);
    dye*=.87f+.28f*rub+.41f*tool;
    dye=mix(dye,kind==2?V(.068f,.065f,.053f):V(.31f,.319f,.294f),__builtin_fminf(loss*.237f+scratch,.82f));
  }
  // The full shader uses screen derivatives for bump relief. Approximate
  // these at the thread scale in model space and fade before undersampling.
  float relief=(cloth?.38f:kind==12?.33f:alloy?.084f:.11f)*(1-smooth(.0012f,.0048f,pitch));
  if(relief>0){
    v3 bump=V(grain.y-.5f,micro.z-.5f,grain.z-.5f);
    const float *m=uniforms+32;
    n=unit(n+(read3(m)*bump.x+read3(m+4)*bump.y+read3(m+8)*bump.z)*relief);
    nv=clamp(dot(n,v));edge=sq(1-nv);rim=edge*(1-nv);r=n*(2*nv)-v;
  }
  float metal=kind==4?.65f+loss*.15f:alloy?.26f+loss*.36f:.015f;
  v3 diffuse=dye*(1-metal),f0=mix(white*.04f,dye,metal);
  float rough=kind==4?.478f:alloy?.572f:kind==12?.59f:cloth?.78f:.68f;
  rough-=coat.grain*.18f+coat.wear*.138f+(kind==12?.10f:.034f)*coat.thread;
  rough=__builtin_fmaxf(kind==4?.367f:.411f,__builtin_fminf(.94f,rough));
  if(alloy)rough=__builtin_fmaxf(.314f,__builtin_fminf(.89f,rough-.098f*loss+.116f*tool+.068f*nick));
  float a2=p4(rough),a=1-a2;
  v3 radiance=mix(read3(uniforms+64),read3(uniforms+67),n.y*.5f+.5f)*diffuse;
  v3 spec={0};
  float gv=sqrtf32(nv*nv*a+a2);
  for(int i=70;i<=82;i+=6){
    v3 l=read3(uniforms+i),color=read3(uniforms+i+3);
    float nl=dot(n,l);
    if(nl<=0)continue;
    v3 half=unit(v+l);
    float nh=clamp(dot(n,half)),f=1-clamp(dot(v,half));
    v3 fresnel=mix(f0,white,p4(f)*f);
    float visibility=.5f/(nl*gv+nv*sqrtf32(nl*nl*a+a2)+1.e-6f);
    float ggx=a2/sq(1-a*nh*nh);
    radiance+=diffuse*color*nl;
    spec+=color*fresnel*(visibility*ggx*nl*.31830989f);
  }
  float peak=__builtin_fmaxf(spec.x,__builtin_fmaxf(spec.y,spec.z));
  v3 c=radiance*.31830989f+spec/(1.f+peak/(alloy?.38f:.11f));
  float soak=clamp(dot(n,sun)),wrap=.5f+.5f*dot(n,V(.925f,.366f,.118f));
  float sky=smooth(-.51f,.81f,n.y),lift=.57f+.65f*sky;
  v3 env=mix(V(.082f,.062f,.049f),V(.52f,.72f,.9f),smooth(-.31f,.43f,r.y));
  float arc=clamp(dot(r,sun));
  env+=V(1,.66f,.41f)*sq(p8(arc))*p4(arc)*arc*1.6f;
  c+=env*((alloy?.008f:.003f)+rim*(cloth?.055f:.096f));
  v3 soft=portSample(r,1);
  c+=soft*(alloy?.074f:.006f)*(.47f+coat.wear+rim);
  c+=V(.34f,.153f,.067f)*edge*soak*(cloth?.53f:1.f);
  if(cloth&&kind!=6)c*=.834f;
  if(kind<=1)c*=.81f;
  if(alloy){
    c+=clamp(.36f+wear)*arc*V(.031f,.014f,.006f);
    c=c*(.92f-.09f*tool)+soft*(loss*.063f+nick*.022f)+loss*env*.0098f;
  }
  c*=lift;
  if(kind==9||kind==1||kind==8)c*=.755f;
  if(kind==6)c=(c+dye*.044f*lift)*.65f;
  if(cloth)c+=V(.13f,.056f,.017f)*sq(.5f+.5f*dot(n,sun))*rim*lift;
  c+=dye*V(.196f,.309f,.423f)*sky*sqrtf32(sky);
  c+=V(.26f,.123f,.053f)*edge*sq(clamp(dot(n,V(-.944f,.274f,-.183f))));
  c+=dye*V(.84f,.955f,1.12f)*(.051f+.153f*wrap)*(1-.72f*soak)*(kind==6?.49f:1.f);
  if(kind==8)c*=1-.443f*neck;
  return film(c);
}
