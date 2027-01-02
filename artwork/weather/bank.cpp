// Offline authoring tool. Integrate a three-dimensional stratocumulus
// field once for the three-minute crossing. The runtime can sample the
// same incident radiance for the sky, glass, wet concrete and waves.
#include <algorithm>
#include <cmath>
#include <cstdio>
#include <cstdint>
#include <cstdlib>
#include <vector>
#include <cstring>
extern "C" size_t WebPEncodeRGB(const uint8_t*,int,int,int,float,uint8_t**);
extern "C" void WebPFree(void*);

using std::min;
using std::max;
struct V{float x,y,z;};
constexpr float pi=3.14159265359f;
V operator+(V p,V q){return {p.x+q.x,p.y+q.y,p.z+q.z};}
V operator-(V p,V q){return {p.x-q.x,p.y-q.y,p.z-q.z};}
V operator*(V p,V q){return {p.x*q.x,p.y*q.y,p.z*q.z};}
V operator*(V p,float s){return {p.x*s,p.y*s,p.z*s};}
float dot(V p,V q){return p.x*q.x+p.y*q.y+p.z*q.z;}
V norm(V p){return p*(1/std::sqrt(dot(p,p)));}
template<typename T> T mix(T p,T q,float a){return p+(q-p)*a;}
float sat(float t){return min(1.f,max(0.f,t));}
float S(float a,float b,float n){float x=sat((n-a)/(b-a));return x*x*(3-2*x);}
constexpr V white={1,1,1};
const V sun=norm({-37,21,-53});
constexpr V wind={1,.9f,.75f};

// Three-dimensional lattice noise, wrapped so every octave remains
// continuous when the panoramic camera crosses its seam.
constexpr int L=64;
static float basis[L*L*L];
float noise(V p){
  float x=std::floor(p.x),y=std::floor(p.y),z=std::floor(p.z);
  float a=p.x-x,b=p.y-y,c=p.z-z;
  int i=int(x)&(L-1),j=int(y)&(L-1),k=int(z)&(L-1);
  int u=(i+1)&(L-1),v=(j+1)&(L-1),w=(k+1)&(L-1);
  a*=a*(3-2*a);b*=b*(3-2*b);c*=c*(3-2*c);
  auto row=[&](int Y,int Z){
    int start=(Z*L+Y)*L;
    return mix(basis[start+i],basis[start+u],a);
  };
  return mix(mix(row(j,k),row(v,k),b),mix(row(j,w),row(v,w),b),c);
}
V rotate(V a){
  return {.8f*a.x-.6f*a.z,.48f*a.x+.6f*a.y+.64f*a.z,
     .36f*a.x-.8f*a.y+.48f*a.z};
}
V origin={-4.2f,4.7f,2.4f};
float density(V p,bool shadow){
  // Unit = one km. An opening between the two banks exposes the sun.
  if(p.y<1.34f || p.y>3.53f)return 0;
  V q=p*wind+origin;
  float bank=noise(q*.51f)*.48f+noise(q*.19f)*.52f;
  float hole=dot(p-sun*6.4f,p-sun*6.4f);
  float base=1.51f+.15f*bank+.13f*noise(rotate(q)*1.18f);
  float h=(p.y-base)*.87f;
  float d=.276f+bank*.86f-.64f*(1-S(.14f,5.3f,hole))
    -.86f*(1-S(-.1f,.26f,h))-.76f*S(.5f,1.48f,h);
  if(d<-.79f)return 0;
  V t=q*1.43f;
  d+=.43f*noise(t);
  if(d<-.42f)return 0;
  t=rotate(t)*2.14f;
  d+=.228f*noise(t);
  if(d<-.23f)return 0;
  t=rotate(t)*2.06f;
  d+=.126f*noise(t);
  if(!shadow){
    t=rotate(t)*2.12f;d+=.075f*noise(t);
    t=rotate(t)*2.1f;d+=.043f*noise(t);
    t=rotate(t)*2.03f;d+=.022f*noise(t);
  }
  return S(-.062f,.57f,d);
}
float shadow(V p){
  float sum=0,d=.043f;
  for(int j=0;j<7 && sum<1.34f;j++){
    sum+=density(p+sun*(d*.5f),true)*d;
    p=p+sun*d;
    d*=1.61f;
  }
  return sum;
}
float hash(uint32_t x){
  x^=x>>16;x*=0x7feb352d;x^=x>>15;x*=0x846ca68b;x^=x>>16;
  return float(x>>8)*(1.f/16777216.f);
}
V sample(V d,float jitter){
  float mu=dot(d,sun),a=max(0.f,mu);
  float warm=std::pow(a,5.f),sunlight=std::exp((mu-1)*31.f);
  V haze=mix(V{.19f,.29f,.313f},V{.824f,.464f,.224f},warm);
  V clear=mix(haze,V{.021f,.076f,.117f},S(-.12f,.64f,d.y));
  clear=clear+V{1,.441f,.21f}*(1.24f*sunlight+2.95f*std::exp((a-1)*220));
  V c={0,0,0};
  float tr=1;
  if(d.y>.052f){
    // Preserve angular detail in the forward scattering lobe and in
    // the shadow below the cloud shelf.
    float step=.056f+.061f*(1-S(.12f,.48f,d.y));
    float t=1.34f/d.y+jitter*step,end=min(26.f,3.53f/d.y);
    float phase=.56f+.4f*a+1.72f*std::exp((mu-1)*11.f)+2.6f*sunlight;
    for(;t<end && tr>.005f;t+=step){
      V p=d*t;
      float f=density(p,false);
      if(f<=0)continue;
      float cover=1-std::exp(-f*step*7.4f);
      float occlusion=shadow(p);
      float beam=std::exp(-occlusion*8.2f)*.71f+.27f*std::exp(-occlusion*1.55f);
      V lit=V{1,.555f,.266f}*(phase*beam*(1.04f-.31f*f));
      V ambient=mix(V{.009f,.029f,.042f},V{.27f,.364f,.44f},S(1.3f,3.42f,p.y));
      lit=lit+ambient*(.92f-.48f*f+.27f*std::exp(-occlusion*3.2f));
      float fog=std::exp(-t*.032f);
      c=c+mix(haze,lit,fog)*(tr*cover);
      tr*=1-cover;
    }
  }
  // Sunlight under the bank, integrated in the lower, hazy air.
  // A distant opening remains visible from a wider range of directions
  // than the source itself. Rays shorten as the camera looks upward.
  float scatter=0;
  if(mu>.45f && d.y<.57f){
    for(int i=0;i<9;i++){
      V p=d*((i+jitter)*.61f);
      V q=p+sun*((1.93f-p.y)/sun.y);
      float light=1-density(q,true);
      float passing=1-density(q+sun*.98f,true);
      scatter+=light*passing*(1-.06f*i);
    }
    scatter*=.16f*(1-S(.33f,.57f,d.y))*S(.45f,.94f,mu);
  }
  V sky=mix(haze,c+clear*tr,S(.06f,.174f,d.y));
  return sky+V{1,.506f,.213f}*(scatter*(.035f+.18f*sunlight));
}

uint8_t encode(float x,float dith){
  x=x<.77f?x:.77f+.23f*(1-std::exp((.77f-x)/.23f));
  float v=x>.0031308f?1.055f*std::pow(x,1/2.4f)-.055f:x*12.92f;
  return uint8_t(std::clamp(v*255.f+dith,0.f,255.f));
}
int main(int argc,char **argv){
  const bool linear=argc==6 && !std::strcmp(argv[5],"--linear");
  if(!linear && argc!=5)return 2;
  int w=std::atoi(argv[1]),samples=std::atoi(argv[2]);
  int h=9*w/32;
  for(int i=0;i<L*L*L;i++)basis[i]=2*hash(i+1204)-1;
  int seed=std::atoi(argv[3]);
  origin=origin+V{hash(seed*3),hash(seed*3+1),hash(seed*3+2)}*14.f;
  std::vector<uint8_t> out(w*h*3);
  // A smaller, unclipped sky for the offline reflection probe. Keep
  // the original, display-referred panorama byte-for-byte independent.
  std::vector<V> lamp(linear?w*h:0);
  #pragma omp parallel for schedule(dynamic,4)
  for(int j=0;j<h;j++)for(int i=0;i<w;i++){
    int k=j*w+i;
    float pitch=pi/2-(j+.5f)/h*(pi*.5f+.105f);
    float yaw=((i+.5f)/w-.5f)*(2*pi);
    V d={std::sin(yaw)*std::cos(pitch),std::sin(pitch),-std::cos(yaw)*std::cos(pitch)};
    V c={};
    for(int n=0;n<samples;n++)c=c+sample(d,(hash(31*k+n)+n)/samples);
    c=c*(1.f/samples);
    if(linear){lamp[k]=c;continue;}
    float dith=hash(17*k+3);
    out[k*3]=encode(c.x,dith);out[k*3+1]=encode(c.y,dith);out[k*3+2]=encode(c.z,dith);
  }
  if(linear){
    static_assert(sizeof(V)==3*sizeof(float));
    FILE *file=std::fopen(argv[4],"wb");
    if(!file || std::fwrite(lamp.data(),sizeof(V),lamp.size(),file)!=lamp.size())return 4;
    return std::fclose(file);
  }
  uint8_t *encoded=nullptr;
  size_t bytes=WebPEncodeRGB(out.data(),w,h,w*3,94.f,&encoded);
  if(!bytes)return 3;
  FILE *file=std::fopen(argv[4],"wb");
  if(!file || std::fwrite(encoded,1,bytes,file)!=bytes || std::fclose(file))return 4;
  WebPFree(encoded);
  return 0;
}
