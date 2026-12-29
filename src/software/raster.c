#include "core.h"
#include "light.h"
#include "studio.h"

// Clip against the eye plane before the divide. Work in bottom-up WebGL
// framebuffer coordinates, with samples at pixel centers.
typedef struct {
  float x,y,z,r;
  v3 local,n,c,lit;
  float u,v;
  // Panels use a stone mask. Actors keep a pointer into this draw's
  // immutable vertex stream until a sample needs lighting.
  union { float stone; const float *pending; };
  int mask;
} Vertex;
static Vertex work[VERTICES];

// Retain a surface reference until all opaque structures have been
// resolved. Overlapping stacks cost depth tests, not repeated texturing.
typedef struct {v3 base,n;word *map;int size,type;float stone,du,dv;} Face;
#include "harbor.h"
typedef struct {Face *face;float u,v;} Sample;
static Face visible[65000];
static Sample resolve[PIXELS];
static int faceCount,settled,frozen,cachedW,cachedH;
static int depthOnly,inFigure;
static float fieldFocal;
static word dockPixels[PIXELS];
static float dockDepth[PIXELS];
static Face *face(const Vertex *a,const Vertex *b,const Vertex *c){
  if(faceCount==65000)__builtin_trap();
  Face *out=visible+faceCount++;
  out->n=(a->n+b->n+c->n)*(1.f/3.f);
  out->base=(a->c+b->c+c->c)*(1.f/3.f)*irradiance(out->n);
  out->type=material;out->map=paint;out->size=side;out->stone=a->stone;
  return out;
}
INLINE word shadeDock(Face *f,int x,int y,float u,float v,float r){
  float z=1.f/r;
  v3 ray=direction(x+.5f,y+.5f);
  return encode(harborColor(f,eye+ray*z,ray,u,v,z));
}
static void applyDock(void){
  settled=1;
  cachedW=0;
  for(int y=0;y<height;y++)for(int x=0;x<width;x++){
    int k=y*width+x;
    if(!zbuffer[k])continue;
    Sample *source=resolve+k;
    Face *f=source->face;
    if(!f)continue;
    pixels[k]=shadeDock(f,x,y,source->u,source->v,zbuffer[k]);
    // Once the paint is resolved reuse these two floats to hold the
    // inverse depth gradient. This keeps contact shadows on the ground
    // when looking around without an extra pair of full-size buffers.
    source->u=f->du;
    source->v=f->dv;
  }
}

INLINE void project(Vertex *a){
  a->r=1.f/a->z;
  a->x=sx+fx*a->x*a->r;
  a->y=sy+fy*a->y*a->r;
  a->mask=(a->x<0?1:0)|(a->x>width?2:0)|(a->y<0?4:0)|
    (a->y>height?8:0)|(a->z>far?16:0);
}
INLINE float min3(float a,float b,float c){
  return __builtin_fminf(a,__builtin_fminf(b,c));
}
INLINE float max3(float a,float b,float c){
  return __builtin_fmaxf(a,__builtin_fmaxf(b,c));
}
static void lightVertex(Vertex *out){
  const float *p=out->pending;
  if(!p)return;
  out->pending=NIL;
  const float *m=uniforms+32;
  v3 normal=unit(read3(m)*p[3]+read3(m+4)*p[4]+read3(m+8)*p[5]);
  v3 world=out->lit;
  out->u=p[9];out->v=p[10];
  out->c=read3(p+6)*tint;
  out->local=read3(p);
  out->n=read3(p+3);
  if(inspecting)out->lit=normal;
  else{
    out->lit=V(0,0,0);
    lightKit(world,normal,(int)(p[9]*16),&out->c,&out->lit);
  }
}
INLINE v3 illuminate(Vertex *a,Vertex *b,Vertex *c,float o,float p,float q,float r,int viewer,int x,int y){
  float z=1.f/r;
  o*=z;p*=z;q*=z;
  v3 color=a->c*o+b->c*p+c->c*q;
  v3 norm=a->n*o+b->n*p+c->n*q;
  float u=a->u*o+b->u*p+c->u*q;
  float v=a->v*o+b->v*p+c->v*q;
  v3 local=a->local*o+b->local*p+c->local*q;
  v3 lit=a->lit*o+b->lit*p+c->lit*q;
  if(viewer)return displayLight(color,lit,local,norm,(int)(u*16),v,z,x,y);
  int part=(int)(u*16);
  color=weave(color,lit,local,norm,part,v,z,NIL);
  if(material>=SENTRY && material<=SNIPER){
    // Same projected fabric footprint as fieldDye in the WebGL path.
    float span=z/fieldFocal;
    float field=smooth(.011f,.063f,span);
    if(part==6){
      v3 red=color*1.58f+V(.392f,.015f,.006f);
      color=mix(color,V(clamp(red.x),__builtin_fminf(red.y,.17f),__builtin_fminf(red.z,.09f)),field);
    }else if(part==5){
      color=mix(color,color*1.17f+visorRGB[material-PLAYER]*.16f,field);
    }else color*=1.f-.39f*smooth(.028f,.102f,span);
  }
  if(material!=HELD){
    float mist=smooth(19,140,z);
    if(material>=SENTRY)mist*=1.f-.48f*smooth(.026f,.106f,z/fieldFocal);
    color=mix(color,fog,mist);
  }
  return color;
}
// For opaque layers the last depth winner shades once. Until resolve,
// a negative inverse depth marks pixels holding a sample index. Resolve
// before the transform, material or vertex storage can be reused.
#define LAYER_SAMPLES 8192
typedef struct {Vertex *a,*b,*c;float o,p,q;int at;} Fragment;
static Fragment layer[LAYER_SAMPLES];
static int deferKit,pendingCount;
static void finishLayer(void){
  for(int i=0;i<pendingCount;i++){
    Fragment h=layer[i];
    float r=-zbuffer[h.at];
    zbuffer[h.at]=r;
    pixels[h.at]=encode(illuminate(h.a,h.b,h.c,h.o,h.p,h.q,r,0,0,0));
  }
  pendingCount=0;
}
static void triangle(Vertex *a,Vertex *b,Vertex *c){
  if(a->mask & b->mask & c->mask)return;
  float ux=b->x-a->x,uy=b->y-a->y,vx=c->x-a->x,vy=c->y-a->y;
  float area=ux*vy-uy*vx;
  if(area<1.e-7f)return;
  // Many subpixel parts cover no sample centres along one axis.
  int xmin=(int)__builtin_ceilf(min3(a->x,b->x,c->x)-.5f);
  int xmax=(int)floor32(max3(a->x,b->x,c->x)-.5f);
  if(xmin<0)xmin=0;
  if(xmax>=width)xmax=width-1;
  if(xmin>xmax)return;
  int ymin=(int)__builtin_ceilf(min3(a->y,b->y,c->y)-.5f);
  int ymax=(int)floor32(max3(a->y,b->y,c->y)-.5f);
  if(ymin<0)ymin=0;
  if(ymax>=height)ymax=height-1;
  if(ymin>ymax)return;
  float inv=1.f/area;
  Face *fragment=NIL;
  float dx1=vy*inv,dy1=-vx*inv,dx2=-uy*inv,dy2=ux*inv;
  // Long thin panels and perspective-clipped barrel faces can cover
  // most of the viewport with their bounding box alone. Intersect each
  // scanline with the triangle before testing individual sample centers.
  const Vertex *top=a,*mid=b,*bottom=c,*swap;
  if(top->y>mid->y){swap=mid;mid=top;top=swap;}
  if(mid->y>bottom->y){swap=bottom;bottom=mid;mid=swap;}
  if(top->y>mid->y){swap=mid;mid=top;top=swap;}
  float line0=(bottom->x-top->x)/(bottom->y-top->y);
  float line1=(mid->x-top->x)/(mid->y-top->y+.00000001f);
  float line2=(bottom->x-mid->x)/(bottom->y-mid->y+.00000001f);
  int panel=material<PLAYER,lit=0;
  float baseR=a->r,ru=b->r-a->r,rv=c->r-a->r;
  for(int y=ymin;y<=ymax;y++){
    float ly=y+.5f-a->y;
    int first=xmin,last=xmax;
    if(xmax-xmin>5){
      float t=y+.5f;
      float x0=top->x+line0*(t-top->y);
      float x1=t<mid->y?top->x+line1*(t-top->y):bottom->x+line2*(t-bottom->y);
      int left=(int)__builtin_ceilf(__builtin_fminf(x0,x1)-.535f);
      int rightmost=(int)floor32(__builtin_fmaxf(x0,x1)-.465f);
      if(first<left)first=left;
      if(last>rightmost)last=rightmost;
    }
    if(panel){
      float cy=a->r+ly*(dy1*ru+dy2*rv),cx=dx1*ru+dx2*rv;
      for(int x=first;x<=last;x++){
        int at=y*width+x;
        float lx=x+.5f-a->x;
        // Skip fully obscured spans without evaluating attributes.
        if(cy+cx*lx<zbuffer[at]-.0002f)continue;
        float k1=lx*dx1+ly*dy1,k2=lx*dx2+ly*dy2;
        float k0=1-k1-k2;
        // Reject all three edges together. Keep the same tolerance
        // on the panel shared with its adjacent triangles.
        if((k0<-.000006f)|(k1<-.000006f)|(k2<-.000006f))continue;
        float o=baseR*k0,p=b->r*k1,q=c->r*k2;
        float r=o+p+q;
        if(r<=zbuffer[at] || r<1.f/far)continue;
        // Underwater eye. Discard submerged fragments before they can
        // occlude exposed stone on the other side of a quay.
        if(material==COAST && eye.y< -1.1f &&
           (eye.y+1.056f)*r+direction(x+.5f,y+.5f).y<0.f)continue;
        if(!fragment){
          fragment=face(a,b,c);
          fragment->du=cx;
          fragment->dv=dy1*ru+dy2*rv;
        }
        float u=(a->u*o+b->u*p+c->u*q)/r,v=(a->v*o+b->v*p+c->v*q)/r;
        if(frozen)pixels[at]=shadeDock(fragment,x,y,u,v,r);
        else resolve[at]=(Sample){fragment,u,v};
        zbuffer[at]=r;
      }
      continue;
    }
    for(int x=first;x<=last;x++){
      float lx=x+.5f-a->x;
      float k1=lx*dx1+ly*dy1,k2=lx*dx2+ly*dy2;
      float k0=1-k1-k2;
      if((k0<-.000006f)|(k1<-.000006f)|(k2<-.000006f))continue;
      int at=y*width+x;
      float o=a->r*k0,p=b->r*k1,q=c->r*k2;
      float r=o+p+q;
      if(inspecting && !depthOnly){
        if(r!=zbuffer[at] || pixels[at])continue;
      }else{
        if(r<=absf(zbuffer[at]) || r<1.f/far)continue;
        if(depthOnly){zbuffer[at]=r;continue;}
      }
      if(!lit){
        lightVertex(a);lightVertex(b);lightVertex(c);
        lit=1;
      }
      float alpha=1.f;
      if(material==HELD && (pupil.z>0 || focus>0)){
        float du=(x+.5f-sx)/fx,dv=(y+.5f-sy)/fy;
        if(pupil.z>0 && sq(du-pupil.x)+sq(dv-pupil.y)<sq(pupil.z))continue;
        if(focus>0)alpha=1.f+(smooth(.016f,.083f,sqrtf32(du*du+dv*dv))-1.f)*focus;
      }
      if(!settled)resolve[at].face=NIL;
      if(deferKit){
        if(zbuffer[at]>=0){
          if(pendingCount==LAYER_SAMPLES)finishLayer();
          pixels[at]=pendingCount++;
        }
        layer[pixels[at]]=(Fragment){a,b,c,o,p,q,at};
        zbuffer[at]=-r;
        continue;
      }
      v3 color=illuminate(a,b,c,o,p,q,r,inspecting,x,y);
      if(alpha<1.f)color=mix(unorm(pixels[at]),color,alpha);
      zbuffer[at]=r;
      pixels[at]=encode(color);
    }
  }
}
static void clipped(Vertex *a,Vertex *b,Vertex *c){
  // Camera coordinates are recovered for points already projected.
  // A near-plane cut interpolates the original lit vertices, including
  // those behind the camera. Resolve these before creating any new ones.
  if(material>=PLAYER && !depthOnly){
    lightVertex(a);lightVertex(b);lightVertex(c);
  }
  Vertex *input[4]={c,a,b,c};
  Vertex hit[2];
  int cuts=0,size=0;
  Vertex *output[4];
  for(int i=0;i<3;i++){
    Vertex *p=input[i],*q=input[i+1];
    int outside=p->z<close,next=q->z<close;
    if(outside!=next){
      Vertex *t=hit+cuts++;
      float f=(close-p->z)/(q->z-p->z);
      float x0=outside?p->x:(p->x-sx)*p->z/fx;
      float y0=outside?p->y:(p->y-sy)*p->z/fy;
      float x1=next?q->x:(q->x-sx)*q->z/fx;
      float y1=next?q->y:(q->y-sy)*q->z/fy;
      t->z=close;
      t->x=x0+(x1-x0)*f;
      t->y=y0+(y1-y0)*f;
      if(!depthOnly){
        t->n=mix(p->n,q->n,f);t->c=mix(p->c,q->c,f);
        t->u=p->u+(q->u-p->u)*f;t->v=p->v+(q->v-p->v)*f;
        if(material<PLAYER)t->stone=p->stone;
        else{
          t->local=mix(p->local,q->local,f);t->lit=mix(p->lit,q->lit,f);
          t->pending=NIL;
        }
      }
      project(t);output[size++]=t;
    }
    if(!next)output[size++]=q;
  }
  if(size>=3)triangle(output[0],output[1],output[2]);
  if(size==4)triangle(output[0],output[2],output[3]);
  if(pendingCount)finishLayer(); // cut vertices live on this stack
}

// The static batches follow construction order. Fence short runs of
// neighbouring faces with conservative boxes so a turn needn't transform
// every rivet in the port. Each run still uses the input triangle order.
#define RUN 72
typedef struct {v3 center,half;int lo,hi;} Bound;
static Bound bounds[4][4800];
static const float *pinned[4];
static void enclose(const float *data,int count,const word *indices,int size,int kind){
  if(pinned[kind]==data)return;
  if(size>4800*RUN)__builtin_trap();
  for(int j=0;j<size;j+=RUN){
    int end=j+RUN<size?j+RUN:size;
    v3 lo=V(1e8,1e8,1e8),hi=-lo;
    int start=count,last=0;
    for(int k=j;k<end;k++){
      int index=indices[k];
      if((word)index>=(word)count)__builtin_trap();
      v3 p=read3(data+12*index);
      lo=__builtin_elementwise_min(lo,p);hi=__builtin_elementwise_max(hi,p);
      if(index<start)start=index;
      if(index>last)last=index;
    }
    bounds[kind][j/RUN]=(Bound){.center=(lo+hi)*.5f,.half=(hi-lo)*.5f+.0002f,.lo=start,.hi=last};
  }
  pinned[kind]=data;
}
static void triangles(const word *indices,int size,int count){
  for(int j=0;j<size;j+=3){
    word i=indices[j],k=indices[j+1],l=indices[j+2];
    if(i>=(word)count || k>=(word)count || l>=(word)count)__builtin_trap();
    Vertex *a=work+i,*b=work+k,*c=work+l;
    if(a->mask & b->mask & c->mask)continue;
    if((a->mask|b->mask|c->mask)&32)clipped(a,b,c);
    else triangle(a,b,c);
  }
}
// A conservative test against pixels already written in front. A gap
// anywhere inside the projected box keeps every triangle in the run.
// Bound a perspective quotient with its nearest and farthest denominators.
static int covered(v3 center,v3 half){
  float z=-dot(center,back),depth=dot(half,__builtin_elementwise_abs(back));
  if(z-depth<=close)return 0;
  float front=1/(z-depth),rear=1/(z+depth);
  float x=dot(center,right),dx=dot(half,__builtin_elementwise_abs(right));
  float y=dot(center,up),dy=dot(half,__builtin_elementwise_abs(up));
  int l=(int)(sx+fx*(x-dx)*(x-dx<0?front:rear)-.001f);
  int r=(int)(sx+fx*(x+dx)*(x+dx>0?front:rear)+.001f);
  int a=(int)(sy+fy*(y-dy)*(y-dy<0?front:rear)-.001f);
  int b=(int)(sy+fy*(y+dy)*(y+dy>0?front:rear)+.001f);
  if(l<0)l=0;
  if(a<0)a=0;
  if(r>=width)r=width-1;
  if(b>=height)b=height-1;
  float edge=front*1.0006f+.00001f;
  for(int v=a;v<=b;v++){
    int at=v*width+l,end=v*width+r;
    for(;at<=end;at++)if(zbuffer[at]<edge)return 0;
  }
  return 1;
}
static void dock(const float *data,int count,const word *indices,int size,v3 origin,int kind){
  enclose(data,count,indices,size,kind);
  v3 plane[]={right*(fx/sx)-back,-right*(fx/sx)-back,up*(fy/sy)-back,-up*(fy/sy)-back};
  v3 amp[4];
  for(int i=0;i<4;i++)amp[i]=__builtin_elementwise_abs(plane[i]);
  for(int j=0;j<size;j+=RUN){
    Bound b=bounds[kind][j/RUN];
    v3 center=b.center+origin;
    int culled=0;
    for(int i=0;i<4;i++){
      if(dot(plane[i],center)+dot(amp[i],b.half)<0){culled=1;break;}
    }
    if(culled || covered(center,b.half))continue;
    for(int i=b.lo;i<=b.hi;i++){
      const float *p=data+12*i;
      Vertex *out=work+i;
      v3 rel=origin+read3(p);
      out->x=dot(right,rel);out->y=dot(up,rel);out->z=-dot(back,rel);
      if(out->z>=close)project(out);else out->mask=32;
      out->n=read3(p+3);out->c=read3(p+6)*tint;
      out->u=p[9];out->v=p[10];out->stone=p[11];
    }
    triangles(indices+j,j+RUN<size?RUN:size-j,count);
  }
}

static void viewport(int w,int h){
  width=w;height=h;
  faceCount=settled=frozen=inFigure=0;
  sx=.5f*w;sy=.5f*h;
  fx=uniforms[16]*sx;fy=uniforms[17]*sy;
  fieldFocal=fy;
  close=uniforms[18];far=uniforms[19];
  right=read3(uniforms);up=read3(uniforms+4);
  back=read3(uniforms+8);eye=read3(uniforms+12);
  flash=read3(uniforms+20);lightPower=uniforms[23];
  fog=read3(uniforms+24);
  __builtin_memset(zbuffer,0,w*h*sizeof(float));
}
EX(begin) void begin(int w,int h){
  if(w<=0 || h<=0 || w>LIMIT || h>LIMIT)__builtin_trap();
  inspecting=depthOnly=0;
  pixels=frameColor;zbuffer=frameDepth;
  viewport(w,h);
}
// The viewer has its own instance and allocates a full-size colour/depth
// pair on its heap. The match never reserves that extra framebuffer.
EX(inspect) void inspect(int w,int h,word *image,float *depth){
  if(w<=0 || h<=0 || w>2048 || h>2048)__builtin_trap();
  inspecting=depthOnly=1;
  pixels=image;zbuffer=depth;
  viewport(w,h);
  sx*=1.f-uniforms[28];sy*=1.f-uniforms[29];
  settled=1;
  __builtin_memset(pixels,0,w*h*sizeof(word));
}
// Avoid lighting the torso, vest and webbing under the arm and rifle.
// Both passes use identical triangle and depth arithmetic.
EX(finishDepth) void finishDepth(void){depthOnly=0;}
EX(draw) void draw(int kind,const float *data,int count,const word *indices,int size,
                   word *texture,int texSide){
  if(count>VERTICES || count<=0 || size<3 || size%3)__builtin_trap();
  if(inspecting && (kind<PLAYER || kind>SNIPER))__builtin_trap();
  if(inFigure && (kind<SENTRY || kind>SNIPER))__builtin_trap();
  // Keep the dock deferred through the actors and opaque equipment.
  // A transparent reticle must read the finished colour under every hit.
  if(kind==HELD && uniforms[51]>0 && !settled)applyDock();
  if(kind>=PLAYER && !mipReady)yarnLevels();
  material=kind;paint=texture;side=texSide;
  const float *m=uniforms+32;
  tint=read3(m+16);focus=m[19];pupil=read3(m+20);
  v3 ax=read3(m),ay=read3(m+4),az=read3(m+8),offset=read3(m+12);
  if(kind<PLAYER && ax.x==1 && ay.y==1 && az.z==1 &&
     !ax.y && !ax.z && !ay.x && !ay.z && !az.x && !az.y){
    if(kind>0 && kind<=3 && count>=4000){dock(data,count,indices,size,offset-eye,kind);return;}
    const v3 origin=offset-eye;
    for(int i=0;i<count;i++){
      const float *p=data+12*i;
      Vertex *out=work+i;
      v3 rel=origin+read3(p);
      out->x=dot(right,rel);out->y=dot(up,rel);out->z=-dot(back,rel);
      if(out->z>=close)project(out);else out->mask=32;
      out->n=read3(p+3);out->c=read3(p+6)*tint;
      out->u=p[9];out->v=p[10];out->stone=p[11];
    }
  }else for(int i=0;i<count;i++){
    const float *p=data+12*i;
    Vertex *out=work+i;
    v3 world=offset+ax*p[0]+ay*p[1]+az*p[2];
    v3 rel=world-eye;
    out->x=dot(right,rel);out->y=dot(up,rel);out->z=-dot(back,rel);
    if(out->z>=close)project(out);else out->mask=32;
    if(depthOnly)continue;
    if(kind>=PLAYER){
      out->pending=p;
      out->lit=world;
      continue;
    }
    out->n=unit(ax*p[3]+ay*p[4]+az*p[5]);
    out->u=p[9];out->v=p[10];out->stone=p[11];
    out->c=read3(p+6)*tint;
  }
  deferKit=!inspecting && kind>=PLAYER && !(kind==HELD && focus>0);
  triangles(indices,size,count);
  if(pendingCount)finishLayer();
}
// The mirror sees the same immutable shore mesh as the player's eye.
// Resolve directly into its own colour and depth attachments. The main
// camera's colour, depth and cached depth gradients must survive intact.
EX(reflectCoast) void reflectCoast(int w,int h,word *image,float *depth,
    const float *vertices,int count,const word *indices,int size){
  if(w<=0 || h<=0 || w>256 || h>256)__builtin_trap();
  inspecting=depthOnly=0;
  pixels=image;zbuffer=depth;
  viewport(w,h);
  __builtin_memset(pixels,0,w*h*sizeof(word));
  frozen=settled=1;
  draw(COAST,vertices,count,indices,size,NIL,0);
  pixels=frameColor;zbuffer=frameDepth;
}
// Small figures need more than one sample across an armband. Run the
// existing triangle and lighting code at twice the linear resolution
// only inside this actor's projected bounds. Initialise all four depths
// from the same opaque scene, without resolving the rest of the dock.
#define PATCH_SIDE 112
#define PATCH_CELLS (PATCH_SIDE*PATCH_SIDE*4)
static word detailRGB[PATCH_CELLS];
static float detailDepth[PATCH_CELLS];
static int patchX,patchY,sceneW,sceneH,wasSettled;
INLINE int fitsPatch(int x,int y,int w,int h){
  return !inspecting && pixels==frameColor && w>0 && h>0 && w<=PATCH_SIDE &&
    h<=PATCH_SIDE && x>=0 && y>=0 && x<=width-w && y<=height-h;
}
// The box encloses the entire posed figure, including equipment.
// Require an unbroken nearer surface before skipping even one triangle.
EX(behindCover) int behindCover(int x,int y,int w,int h,float nearest){
  if(!fitsPatch(x,y,w,h) || !(nearest>close && nearest<far))return 0;
  float limit=1.0006f/nearest+.00001f;
  for(int j=0;j<h;j++){
    const float *row=zbuffer+width*(y+j)+x;
    for(int i=0;i<w;i++)if(row[i]<limit)return 0;
  }
  return 1;
}
EX(beginFigure) int beginFigure(int x,int y,int w,int h){
  if(!fitsPatch(x,y,w,h))return 0;
  inFigure=1;
  patchX=x;patchY=y;sceneW=width;sceneH=height;wasSettled=settled;
  for(int j=0;j<h;j++){
    float *src=frameDepth+(y+j)*width+x,*p=detailDepth+4*j*w;
    for(int i=0;i<w;i++)p[2*i]=p[2*i+1]=src[i];
    __builtin_memcpy(p+2*w,p,2*w*sizeof(float));
  }
  __builtin_memset(detailRGB,0,4*w*h*sizeof(word));
  pixels=detailRGB;zbuffer=detailDepth;settled=1;
  width=w*2;height=h*2;sx=(sx-x)*2;sy=(sy-y)*2;fx*=2;fy*=2;
  return 1;
}
EX(endFigure) void endFigure(void){
  if(pixels!=detailRGB)__builtin_trap();
  inFigure=0;
  int w=width/2,h=height/2;
  width=sceneW;height=sceneH;sx=sx*.5f+patchX;sy=sy*.5f+patchY;fx*=.5f;fy*=.5f;
  pixels=frameColor;zbuffer=frameDepth;settled=wasSettled;
  for(int j=0;j<h;j++)for(int i=0;i<w;i++){
    int u=(2*j*w+i)*2;
    word a=detailRGB[u],b=detailRGB[u+1],c=detailRGB[u+2*w],d=detailRGB[u+2*w+1];
    if(!(a|b|c|d))continue;
    int x=patchX+i,y=patchY+j,at=y*width+x;
    float r=zbuffer[at];
    if(!a || !b || !c || !d){
      word backColor;
      if(!r)backColor=sky(direction(x+.5f,y+.5f));
      else if(!settled && resolve[at].face){
        Sample source=resolve[at];
        backColor=shadeDock(source.face,x,y,source.u,source.v,r);
      }else backColor=pixels[at];
      if(!a)a=backColor;
      if(!b)b=backColor;
      if(!c)c=backColor;
      if(!d)d=backColor;
    }
    if(!settled)resolve[at].face=NIL;
    // Resolve in linear light so a thin sunlit edge or strip of
    // reflective tape contributes its share of the pixel's energy.
    pixels[at]=a==b && b==c && c==d ? a :
      encode((unorm(a)+unorm(b)+unorm(c)+unorm(d))*.25f);
    zbuffer[at]=__builtin_fmaxf(max3(detailDepth[u],detailDepth[u+1],detailDepth[u+2*w]),
      detailDepth[u+2*w+1]);
  }
}

EX(skyline) void skyline(void){
  if(frozen)return;
  for(int y=0;y<height;y++){
    int k=y*width;
    for(int x=0;x<width;x++){
      if(zbuffer[k+x]!=0)continue;
      word l=sky(direction(x+.5f,y+.5f));
      pixels[k+x]=l;
      while(x+4<width && zbuffer[k+x+1]==0 && zbuffer[k+x+2]==0 &&
          zbuffer[k+x+3]==0 && zbuffer[k+x+4]==0){
        word r=sky(direction(x+4.5f,y+.5f));
        pixels[k+x+1]=pair(l,r,64);
        pixels[k+x+2]=pair(l,r,128);
        pixels[k+x+3]=pair(l,r,192);
        pixels[k+x+4]=r;
        l=r;x+=4;
      }
    }
  }
}
EX(resolveDock) void resolveDock(void){
  if(!settled)applyDock();
}
EX(background) void background(void){
  skyline();
  resolveDock();
}
// A stationary eye can rotate a little during recoil. Hold a collar
// of static geometry around the view. A new point of view invalidates
// this projection immediately. All moving meshes still run every frame.
static float cachedFX,cachedFY;
static v3 savedEye,savedX,savedY,savedZ;
EX(expand) void expand(void){
  if(width+2*MARGIN>LIMIT || height+2*MARGIN>LIMIT)__builtin_trap();
  sx+=MARGIN;sy+=MARGIN;width+=2*MARGIN;height+=2*MARGIN;
  __builtin_memset(zbuffer,0,width*height*sizeof(float));
}
static void center(void){
  for(int y=0;y<height;y++){
    int k=(y+MARGIN)*(width+2*MARGIN)+MARGIN;
    __builtin_memcpy(pixels+y*width,dockPixels+k,width*sizeof(word));
    __builtin_memcpy(zbuffer+y*width,dockDepth+k,width*sizeof(float));
  }
  frozen=settled=1;
}
EX(storeDock) void storeDock(void){
  background();
  __builtin_memcpy(dockPixels,pixels,width*height*sizeof(word));
  __builtin_memcpy(dockDepth,zbuffer,width*height*sizeof(float));
  sx-=MARGIN;sy-=MARGIN;width-=2*MARGIN;height-=2*MARGIN;
  savedEye=eye;savedX=right;savedY=up;savedZ=back;
  cachedW=width;cachedH=height;cachedFX=fx;cachedFY=fy;
  center();
}
INLINE int equal(v3 a,v3 b){return a.x==b.x && a.y==b.y && a.z==b.z;}
// Project a ray into the original view. One sample from that original,
// never from a previous interpolation, even during continuous rotation.
INLINE v3 projectRay(v3 d){
  return V(fx*dot(savedX,d),fy*dot(savedY,d),-dot(savedZ,d));
}
EX(restoreDock) int restoreDock(int steady){
  if(width!=cachedW || height!=cachedH || fx!=cachedFX || fy!=cachedFY ||
      !equal(eye,savedEye))return 0;
  if(equal(right,savedX) && equal(up,savedY) && equal(back,savedZ)){
    center();
    return 1;
  }
  // Return to a full raster as soon as the player settles on a new
  // angle. Resample during motion only. Never accumulate a soft frame.
  if(steady)return 0;
  int stride=width+2*MARGIN;
  float cx=sx+MARGIN-.5f,cy=sy+MARGIN-.5f;
  v3 base=projectRay(direction(.5f,.5f)),step=projectRay(right/fx),rise=projectRay(up/fy);
  for(int i=0;i<4;i++){
    v3 p=base+step*((i&1)?width-1.f:0.f)+rise*((i&2)?height-1.f:0.f);
    if(p.z<=0 || absf(p.x)>(cx-.5f)*p.z || absf(p.y)>(cy-.5f)*p.z)return 0;
  }
  for(int y=0;y<height;y++){
    v3 a=base+rise*(float)y;
    for(int x=0;x<width;x++){
      v3 p=a+step*(float)x;
      float inv=1.f/p.z;
      float u=cx+p.x*inv,v=cy+p.y*inv;
      int i=(int)u,j=(int)v;
      int k=y*width+x;
      int dx=(int)((u-i)*256.f+.5f),dy=(int)((v-j)*256.f+.5f);
      word *row=dockPixels+j*stride+i;
      pixels[k]=pair(pair(row[0],row[1],dx),pair(row[stride],row[stride+1],dx),dy);
      // Continue the nearest triangle's own plane to the new ray.
      // Never average a wall's depth with the sky behind its silhouette.
      int m=i+(dx>=128),n=j+(dy>=128),at=n*stride+m;
      float r=dockDepth[at];
      if(r>0){
        float d=(u-m)*resolve[at].u+(v-n)*resolve[at].v;
        if(absf(d)<.17f*r)r+=d;
      }
      zbuffer[k]=r*p.z;
    }
  }
  frozen=settled=1;
  return 1;
}

// Only blend high-contrast corners on the current frame. Use untouched
// neighbours, keeping linework and thin details sharp. Never filter depth.
#include <wasm_simd128.h>
typedef unsigned short shade;
INLINE int lightness(word a){
  return (int)((a&255)+((a>>7)&510)+((a>>16)&255));
}
INLINE void luma(const word *in,shade *out){
  int i=0;
  for(;i+8<=width;i+=8){
    v128_t a=wasm_v128_load(in+i),b=wasm_v128_load(in+i+4);
    v128_t rb=wasm_i8x16_shuffle(a,b,0,2,4,6,8,10,12,14,16,18,20,22,24,26,28,30);
    v128_t g=wasm_i8x16_shuffle(a,b,1,5,9,13,17,21,25,29,0,0,0,0,0,0,0,0);
    wasm_v128_store(out+i,wasm_i16x8_add(wasm_u16x8_extadd_pairwise_u8x16(rb),
      wasm_i16x8_shl(wasm_u16x8_extend_low_u8x16(g),1)));
  }
  for(;i<width;i++)out[i]=(shade)lightness(in[i]);
  // Tail lanes are masked off. Initialise the padding for narrow buffers.
  wasm_v128_store(out+width,wasm_i16x8_splat(0));
}
INLINE v128_t axisContrast(v128_t a,v128_t b,v128_t center){
  v128_t from=wasm_i16x8_abs(wasm_i16x8_sub(a,center));
  v128_t to=wasm_i16x8_abs(wasm_i16x8_sub(b,center));
  v128_t threshold=wasm_i16x8_max(wasm_i16x8_splat(74),
    wasm_i16x8_shl(wasm_i16x8_min(from,to),1));
  return wasm_i16x8_gt(wasm_i16x8_max(from,to),threshold);
}
INLINE int delta(int a,int b){int d=a-b;return d<0?-d:d;}
EX(edges) void edges(void){
  if(width<4||height<4||inspecting)return;
  word rows[2][LIMIT];
  shade values[3][LIMIT+8];
  shade *n=values[0],*m=values[1],*s=values[2];
  __builtin_memcpy(rows[0],pixels,width*sizeof(word));
  luma(pixels,n);
  luma(pixels+width,m);
  for(int y=1;y<height-1;y++){
    const word *north=rows[(y-1)&1],*south=pixels+(y+1)*width;
    word *line=pixels+y*width;
    const word *row=rows[y&1];
    __builtin_memcpy(rows[y&1],line,width*sizeof(word));
    luma(south,s);
    for(int i=1;i<width-1;i+=8){
      v128_t center=wasm_v128_load(m+i);
      v128_t across=axisContrast(wasm_v128_load(m+i-1),wasm_v128_load(m+i+1),center);
      v128_t down=axisContrast(wasm_v128_load(n+i),wasm_v128_load(s+i),center);
      word mask=wasm_i16x8_bitmask(wasm_v128_and(across,down));
      if(i+8>=width)mask&=(1u<<(width-1-i))-1;
      // Usually no qualifying corners in the group. Only compute blend
      // weights and read full colour for the marked lanes.
      for(;mask;mask&=mask-1){
        int x=i+__builtin_ctz(mask),c=m[x];
        int dl=delta(m[x-1],c),dr=delta(m[x+1],c),du=delta(n[x],c),dd=delta(s[x],c);
        int xx=dl>dr?dl:dr,yy=du>dd?du:dd;
        int j=x+(dl>dr?-1:1);
        if((m[j]<c)==((du>dd?n[x]:s[x])<c)){
          word other=pair(row[j],du>dd?north[x]:south[x],128);
          int a=xx<yy?xx:yy;
          line[x]=pair(row[x],other,a>168?56:((a-56)>>1));
        }
      }
    }
    shade *tmp=n;n=m;m=s;s=tmp;
  }
}
