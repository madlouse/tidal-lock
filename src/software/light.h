// Same key, bounce, hemi, dye and surface coordinates as the low detail
// shaders. Keep radiance linear until the final transfer to the canvas.
static const v3 sun={-.5444121f,.3089906f,-.7798335f};
static const v3 fill={.4255664f,.4964941f,.7565625f};
static const v3 white={1,1,1};
static const v3 uniformsRGB[]={{.79f,.87f,.9f},{1.38f,1.3f,1.21f},{.58f,.73f,.88f},
  {2.02f,1.47f,.72f},{.79f,.87f,.9f}};
static const v3 visorRGB[]={{1,.39f,.077f},{.35f,.75f,.95f},{.18f,.8f,.78f},
  {1,.23f,.085f},{1,.39f,.077f}};
INLINE v3 portSample(v3 r,int filtered){
  float x=absf(r.x),y=absf(r.y),z=absf(r.z),u,v;
  int face;
  if(x>=y && x>=z){
    face=r.x<0;
    u=(face?r.z:-r.z)/x;
    v=-r.y/x;
  }else if(y>=z){
    face=2+(r.y<0);
    u=r.x/y;
    v=(face==2?r.z:-r.z)/y;
  }else{
    face=4+(r.z<0);
    u=(face==4?r.x:-r.x)/z;
    v=-r.y/z;
  }
  float a=clamp(u*.5f+.5f)*63.f,b=clamp(v*.5f+.5f)*63.f;
  word value;
  if(filtered){
    int i=(int)a,j=(int)b,k=4096*face+64*j+i;
    int du=i<63,dv=j<63?64:0;
    word dx=(word)((a-i)*256.f+.5f),dy=(word)((b-j)*256.f+.5f);
    value=pair(pair(harbor[k],harbor[k+du],dx),pair(harbor[k+dv],harbor[k+du+dv],dx),dy);
  }else{
    int i=(int)(a+.5f),j=(int)(b+.5f);
    value=harbor[4096*face+64*j+i];
  }
  return V((float)(value&255),(float)((value>>8)&255),(float)((value>>16)&255))*(1.f/255.f);
}
static v3 cube(v3 r){return portSample(r,0);}
INLINE v3 irradiance(v3 n){
  float y=n.y*.5f+.5f;
  return mix(V(.163f,.161f,.146f),V(.224f,.311f,.368f),y)
    +V(1.2000f,.6474f,.2907f)*clamp(dot(n,sun))+V(.157f,.231f,.283f)*clamp(dot(n,fill));
}
// Cloud radiance is preintegrated. Approximate atan2 on the octant,
// then wrap the panorama at the same meridian on both ends.
INLINE float angle(float x,float y){
  float a=absf(x),b=absf(y);
  float z=__builtin_fminf(a,b)/(__builtin_fmaxf(a,b)+1.e-20f);
  float t=z*z;
  float p=z*(((((.0208351f*t-.085133f)*t+.180141f)*t-.3302995f)*t+.999866f));
  if(a>b)p=1.570796327f-p;
  if(y<0)p=3.141592654f-p;
  return x<0?-p:p;
}
static word sky(v3 d){
  float u=angle(d.x,-d.z)*325.949323f+1023.5f;
  float v=angle(sqrtf32(d.x*d.x+d.z*d.z),d.y)*343.7172f-.5f;
  v=__builtin_fminf(574.999f,__builtin_fmaxf(0.f,v));
  int i=(int)floor32(u),j=(int)v,k=j*2048;
  word a=(i&2047)+k,b=((i+1)&2047)+k;
  word sx=(word)((u-i)*256.f),sy=(word)((v-j)*256.f);
  return pair(pair(overcast[a],overcast[b],sx),
              pair(overcast[a+2048],overcast[b+2048],sx),sy);
}

INLINE void lightKit(v3 p,v3 n,int kind,v3 *color,v3 *high){
  int cloth=kind<=1 || kind==6 || kind==8 || kind==9;
  int alloy=kind==3 || kind==4 || kind==7;
  v3 v=unit(eye-p);
  v3 reflection=2*dot(v,n)*n-v;
  if(kind==5 || kind==11){
    *color=(kind==5?visorRGB[material-PLAYER]:V(.054f,.127f,.18f))*(cube(reflection)+.07f);
    *high=V(0,0,0);return;
  }
  float key=material==HELD?1-uniforms[55]:1;
  float direct=clamp(dot(n,sun))*key,a=clamp(dot(unit(v+sun),n));
  float shine=(alloy?p32(a):p8(a))*key;
  float edge=1-clamp(dot(v,n)),rim=edge*edge*edge;
  v3 diffuse=mix(V(.165f,.16f,.15f),V(.23f,.31f,.38f),n.y*.5f+.5f)+V(1.025f,.692f,.426f)*direct+V(.157f,.231f,.283f)*clamp(dot(n,fill));
  if(lightPower>0){
    v3 q=flash-p;
    float r=__builtin_fmaxf(.0009f,dot(q,q));
    float heat=__builtin_fmaxf(0,dot(n,q))*lightPower/(3.14159f*r*sqrtf32(r));
    diffuse+=V(1,.376f,.065f)*__builtin_fminf(5,heat);
  }
  *color*=diffuse*(alloy?.65f:cloth && kind!=6?.948f:1.f);
  float beam=clamp(dot(reflection,sun));
  *high=V(1,.76f,.54f)*(shine*(alloy?.169f:.012f)+rim*direct*.18f)
    +V(.59f,.73f,.86f)*(rim*(cloth?.036f:.051f)+(alloy?.006f:.002f))
    +V(1,.72f,.42f)*((alloy?.177f:.083f)*p8(beam)*beam*key)
    +V(1,.61f,.31f)*((.029f+.14f*rim)*direct);
  if(material==HELD && alloy){
    float upper=smooth(-.36f,.90f,n.y);
    float band=smooth(-.08f,.61f,reflection.y);
    float glaze=p8(clamp(dot(reflection,V(.437f,.467f,.765f))));
    float roll=(.003f+.041f*band+.032f*glaze)*(.26f+.74f*upper);
    *color*=.86f+.21f*upper;
    *high+=V(.37f,.63f,.96f)*(roll*(.32f+.3f*uniforms[55]));
    *high+=V(.015f,.019f,.024f)*clamp(.36f+edge)*(.13f+.76f*upper);
  }
}
// Only the inspection light rig reads the close-range coating. In the
// game the compiler removes this branch and the extra material outputs.
typedef struct {v4 tex,micro;float grain,thread,wear;int lod;} Coating;
INLINE v3 weave(v3 c,v3 high,v3 local,v3 norm,int kind,float wear,float z,Coating *coat){
  if(kind==5 || kind==11)return c;
  int cloth=kind<=1 || kind==6 || kind==8 || kind==9;
  v3 p=local*4.3f;
  v3 w=norm*norm;w*=w;
  w*=1.f/(w.x+w.y+w.z+.00001f);
  // The original map is spaced in world metres on every piece.
  // Estimate its footprint in the two layers, always keeping the limbs
  // and the weapon in the same dye when switching shoulders or raising.
  float scale=z*(1101.f/fy);
  int lod=(scale>1.2f)+(scale>2.5f)+(scale>5.f)+(scale>10)+(scale>21)+(scale>43)+(scale>86);
  // Filter all visible axes. Skip only the projections whose total
  // contribution is below one code value, including either side of a seam.
  v4 tex=(v4){0};
  if(w.x>.0019f)tex+=yarn(p.y,p.z,lod)*w.x;
  if(w.y>.0019f)tex+=yarn(p.x,p.z,lod)*w.y;
  if(w.z>.0019f)tex+=yarn(p.x,p.y,lod)*w.z;
  v4 micro=yarn(10.2f*(local.x+.73f*local.z),10.2f*(local.y*1.35f+.51f*local.z),lod+1);
  if(kind==9 || kind==7){
    float dapple=yarn((p.x+p.z*.6f)*.23f,p.y*.23f,lod>1?lod-2:0).x;
    float dye=.81f*dapple+.19f*tex.x;
    float aa=.032f+.081f*smooth(.86f,22,scale);
    float pattern=.53f*smooth(.363f-aa,.363f+aa,dye)+.47f*smooth(.562f-aa,.562f+aa,dye);
    c*=mix(V(.52f,.60f,.69f),V(1.43f,1.28f,1.17f),pattern);
    if(kind==9){
      if(coat){
        float shade=smooth(.32f,.65f,.74f*dapple+.26f*tex.x);
        c*=uniformsRGB[material-PLAYER]*V(.78f,.63f,.513f)*mix(V(.71f,.72f,.75f),V(1.19f,1.19f,1.16f),shade);
      }else c*=.86f*uniformsRGB[material-PLAYER];
    }
  }
  float abrasions=(tex.z-.5f)*.19f+(tex.x-.5f)*.54f+(micro.z-.5f)*(cloth?.31f:.115f);
  float thread=smooth(.29f,.72f,tex.z*.47f+tex.w*.28f+tex.x*.39f);
  if(coat){
    coat->tex=tex;coat->micro=micro;coat->grain=abrasions;coat->thread=thread;coat->lod=lod;
    float cut=(tex.w-.5f)*.81f+(tex.x-.5f)*.67f+(micro.w-.5f)*.31f;
    coat->wear=smooth(.45f,.72f,cut+.39f*wear);
  }
  if(cloth){
    c*=(1+.74f*abrasions+(tex.y-.5f)*.26f)*(.86f+.31f*tex.w);
    if(kind==8)c*=V(.66f,.68f,.72f);
    // Texture weathering follows the diffuse surface response here.
    // Cap its energy on unlit folds, as in the standard material.
    c+=(coat?V(.035f,.022f,.012f):V(.021f,.014f,.009f))*smooth(.51f,.9f,tex.x)*tex.z;
    if(kind!=6)c=mix(c,coat?V(.28f,.21f,.12f):V(.072f,.058f,.039f),.23f*smooth(.50f,.79f,tex.x)*smooth(.58f,.76f,micro.w));
  }else{
    float scrape=(tex.w-.5f)*.81f+(tex.x-.5f)*.67f+(micro.w-.5f)*.31f;
    c*=1.f+((kind==3 || kind==4 || kind==7)?.265f:.56f)*abrasions;
    c+=(coat?V(.22f,.235f,.21f)*coat->wear:V(.092f,.096f,.10f)*smooth(.46f,.72f,scrape+.39f*wear))
      *((kind==3 || kind==4 || kind==7)?.223f:.047f);
  }
  if(kind==12){
    c*=.82f+.28f*thread;
    c+=(coat?V(.077f,.072f,.053f):V(.032f,.031f,.024f))*p4(thread)*(.47f+wear);
  }
  if(kind==1 || kind==9){
    c*=.82f+.27f*thread;
    c+=(coat?V(.045f,.036f,.026f):V(.017f,.013f,.011f))*smooth(.49f,.82f,.61f*tex.w+.29f*tex.y+.29f*micro.z)*thread;
  }
  if(kind==6){
    float salt=smooth(.34f,.71f,.42f*tex.w+.49f*tex.x+.23f*micro.x);
    float grit=smooth(.49f,.82f,.44f*micro.z+.35f*tex.w+.35f*tex.x);
    c*=material==PLAYER || material==HELD?V(1,.2195f,.0116f):V(1,.0307f,.0331f);
    c*=1-.34f*salt-.33f*grit;
    c=(c+V(.1f,.061f,.026f)*p4(thread)*sq(thread))*(coat?1.f:1.14f);
  }
  if(!coat && material==HELD){
    // Keep the wear attached to the moving stock. The compressed
    // viewmodel is 0.32 of its authored size. Fade the fine scratches
    // first while preserving the broad scuffs on the receiver.
    if(kind==3 || kind==4 || kind==7 || kind==2){
      v4 score=yarn(.163f*p.z+.062f*p.x+.051f*p.y,2.46f*p.y-2.29f*p.x+.012f*p.z,lod);
      float ridge=smooth(.106f,.64f,wear);
      float rub=smooth(.37f,.69f,.43f*tex.x+.32f*tex.w+.26f*score.x);
      float bare=smooth(.39f,.83f,score.w*.66f+tex.z*.34f);
      float pass=1.f-smooth(.55f,2.9f,scale);
      float nick=smooth(.674f,.842f,.59f*micro.x+.31f*score.w+.21f*tex.w)*pass;
      float loss=ridge*(.102f+.71f*rub+.28f*bare)*(.59f+.41f*pass);
      float fleck=smooth(.67f,.908f,rub*.39f+score.w*.64f+micro.z*.23f)*pass;
      float scratch=(.2f*nick+.3f*fleck)*(.25f+.75f*ridge);
      c*=.89f+.22f*rub+.43f*(score.w-.5f)*pass;
      float light=__builtin_fminf(.54f,.20f+dot(c,V(1.8f,1.8f,1.8f)));
      v3 worn=kind==2?V(.068f,.065f,.053f):V(.31f,.303f,.271f);
      c+=worn*((.269f*loss+.565f*scratch)*light);
    }else if(cloth || kind==12){
      c*=.771f+.43f*thread+.27f*(micro.w-.5f);
      c+=V(.016f,.014f,.011f)*smooth(.43f,.76f,tex.z)*thread;
    }
  }
  if(kind==10)c*=2.1f;
  return c+high*(cloth?.77f:.9f);
}
