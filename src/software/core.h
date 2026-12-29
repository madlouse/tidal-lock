// Rendering only. The C module sees mesh attributes and matrices. It has
// no simulation state, clocks, network or file access.
typedef unsigned char byte;
typedef unsigned int word;
typedef unsigned char bytes4 __attribute__((ext_vector_type(4)));
typedef unsigned int u4 __attribute__((ext_vector_type(4)));
typedef float v3 __attribute__((ext_vector_type(3)));
typedef float v4 __attribute__((ext_vector_type(4)));
#define V(X,Y,Z) ((v3){X,Y,Z})
#define EX(n) __attribute__((export_name(#n)))
#define INLINE static inline __attribute__((always_inline))
#define NIL ((void*)0)
#define MARGIN 16
#define LIMIT (768+2*MARGIN)
#define VERTICES 184000
#define PIXELS (LIMIT*LIMIT)
enum {METAL=1,CASE,COAST,ROAD,PLAYER=6,SENTRY,RUSH,SNIPER,HELD};

static float uniforms[96], frameDepth[PIXELS];
static word frameColor[PIXELS],srgb[4096],harbor[6*64*64];
static float *zbuffer=frameDepth;
static word *pixels=frameColor;
static int inFigure;
static int inspecting;
static float linear[256];
static byte clouds[256*256];
static word fibres[65536+21845];
static word overcast[2048*576];
static int mipReady;
static int width,height;
static float sx,sy,fx,fy,close,far;
static v3 eye,right,up,back,fog,flash;
static float lightPower,focus;
static v3 pupil,tint;
static int material;
static word *paint;
static int side;
extern byte __heap_base;
EX(base) word base(void){return (word)&__heap_base;}
EX(address) word address(int slot){
  switch(slot){
    case 0:return (word)uniforms;
    // Attribute uploads may grow the heap while a guard owns the drawing
    // pointers. JS always presents the full frame, never a temporary tile.
    case 1:return (word)(inFigure?frameColor:pixels);
    case 2:return (word)(inFigure?frameDepth:zbuffer);
    case 3:return (word)srgb;
    case 4:return (word)linear;
    case 5:return (word)clouds;
    case 6:return (word)fibres;
    case 7:return (word)harbor;
    case 8:return (word)overcast;
    default:return 0;
  }
}
INLINE float clamp(float x){return x<0.f?0.f:x<1.f?x:1.f;}
INLINE float smooth(float lo,float hi,float t){
  t=clamp((t-lo)/(hi-lo));
  return t*t*(3.f-2.f*t);
}
INLINE float dot(v3 a,v3 b){return a.x*b.x+a.y*b.y+a.z*b.z;}
INLINE float absf(float x){return __builtin_fabsf(x);}
INLINE float sqrtf32(float x){return __builtin_sqrtf(x);}
INLINE float sq(float x){return x*x;}
INLINE float p4(float x){return sq(sq(x));}
INLINE float p8(float x){return sq(p4(x));}
INLINE float p32(float x){return p4(p8(x));}
INLINE float floor32(float x){return __builtin_floorf(x);}
INLINE v3 unit(v3 a){return a*(1.f/sqrtf32(dot(a,a)+1.e-20f));}
INLINE v3 mix(v3 a,v3 b,float t){return a+(b-a)*t;}
INLINE v3 read3(const float *src){return V(src[0],src[1],src[2]);}
INLINE v3 unorm(word x){return V(linear[x&255],linear[(x>>8)&255],linear[(x>>16)&255]);}
INLINE word channel(float c){return c>=1?255:c<=0?0:srgb[(int)(c*4095.f+.5f)];}
INLINE word encode(v3 a){return 0xff000000u|channel(a.x)|(channel(a.y)<<8)|(channel(a.z)<<16);}
INLINE v3 direction(float x,float y){
  return right*((x-sx)/fx)+up*((y-sy)/fy)-back;
}
INLINE word pair(word a,word b,word t){
  word mask=0xff00ff;
  return (((a&mask)*(256-t)+(b&mask)*t)>>8&mask)|
    ((((a>>8)&mask)*(256-t)+((b>>8)&mask)*t)&~mask);
}
INLINE float grain(float u,float v){
  float x=u*256.f-.5f,y=v*256.f-.5f;
  int i=(int)floor32(x),j=(int)floor32(y);
  float dx=x-i,dy=y-j;
  int a=(j&255)<<8,b=((j+1)&255)<<8;
  int c=i&255,d=(i+1)&255;
  return ((clouds[a+c]*(1-dx)+clouds[a+d]*dx)*(1-dy)+
          (clouds[b+c]*(1-dx)+clouds[b+d]*dx)*dy)*(1.f/255.f);
}
// The opaque dock and sight use sRGB paint. Grain and thread maps are linear.
INLINE v3 sample(const word *p,int s,float u,float v,int level,float *alpha){
  while(level-->0 && s>2){p+=s*s;s>>=1;}
  float x=__builtin_fminf(s-1.f,__builtin_fmaxf(0.f,u*s-.5f));
  float y=__builtin_fminf(s-1.f,__builtin_fmaxf(0.f,(1.f-v)*s-.5f));
  int i=(int)x,j=(int)y,k=j*s+i;
  int a=i<s-1?1:0,b=j<s-1?s:0;
  word m=p[k],n=p[k+a],o=p[k+b],q=p[k+b+a];
  word dx=(word)((x-i)*256.f+.5f),dy=(word)((y-j)*256.f+.5f);
  word rgb=pair(pair(m,n,dx),pair(o,q,dx),dy);
  if(alpha)*alpha=(rgb>>24)*(1.f/255.f);
  return unorm(rgb);
}
static void yarnLevels(void){
  int offset=0;
  for(int n=256;n>=2;n>>=1){
    word *base=fibres+offset,*next=base+n*n;
    for(int y=0;y<n;y+=2)for(int x=0;x<n;x+=2){
      word *p=base+y*n+x;
      word m=0xff00ff;
      word a=(p[0]&m)+(p[1]&m)+(p[n]&m)+(p[n+1]&m);
      word b=((p[0]>>8)&m)+((p[1]>>8)&m)+((p[n]>>8)&m)+((p[n+1]>>8)&m);
      *next++=((a+0x20002)>>2&m)|(((b+0x20002)<<6)&~m);
    }
    offset+=n*n;
  }
  mipReady=1;
}
INLINE v4 yarn(float a,float b,int lod){
  int n=256>>lod;
  const word *p=fibres+(65536-n*n)*4/3;
  const float x=a*n-.5f,y=b*n-.5f;
  int i=(int)floor32(x),j=(int)floor32(y);
  int l=i&(n-1),r=(i+1)&(n-1),t=(j&(n-1))*n,d=((j+1)&(n-1))*n;
  word dx=(word)((x-i)*256.f+.5f),dy=(word)((y-j)*256.f+.5f);
  word tap=pair(pair(p[t+l],p[t+r],dx),pair(p[d+l],p[d+r],dx),dy);
  u4 bits=__builtin_convertvector((bytes4)tap,u4);
  return __builtin_convertvector(bits,v4)*(1.f/255.f);
}
