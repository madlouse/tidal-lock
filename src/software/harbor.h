// Chart colors, weathering and waterline in world coordinates.
static v3 harborColor(const Face *f,v3 p,v3 ray,float u,float v,float depth){
  v3 c=f->base,normal=f->n;
  float stone=f->stone,radius=0;
  int type=f->type;
  float range=depth*(258/fy);
  if(f->map && u>=0){
    float alpha=1;
    float scale=type==ROAD?range*range*.018f:
      type==CASE?range*.66f:range*.344f;
    int mip=(scale>1.5f)+(scale>3.f)+(scale>6.f)+(scale>12.f)+(scale>24.f)+(scale>48.f);
    v3 albedo=sample(f->map,f->size,u,v,mip,type==ROAD?NIL:&alpha);
    if(type==ROAD)c*=albedo;
    else c=mix(c,albedo*(type==METAL?.73f:.86f),.91f*alpha);
  }
  if(type==METAL){
    float x=p.x*(absf(normal.z)+absf(normal.y))+p.z*absf(normal.x);
    float y=p.y+p.z*absf(normal.y);
    float patch=.5f+(grain(x*.0221f,y*.0221f)-.5f)*(1-.73f*smooth(8,65,range));
    float salt=depth>12?.5f:.5f+(grain(x*.191f,y*.0068f)-.5f)*(1-smooth(1,12,depth));
    c*=.69f+salt*.24f+patch*.35f;
    // Beyond 12 m salt is 0.5. Even the highest patch value
    // gives 0.635, below the first exposed chip at 0.77.
    if(depth<=12.f){
      float chip=smooth(.77f,.98f,salt*.73f+patch*.27f);
      c=mix(c,V(.23f,.075f,.034f),chip*.51f);
    }
    float h=absf(p.y-3.05f*floor32(p.y*(1.f/3.05f)+.5f));
    if(h<.243f)c*=.58f+.42f*smooth(.012f,.243f,h);
    if(p.y<.83f)c*=.62f+.38f*smooth(.02f,.83f,p.y);
  }else if(type==ROAD){
    float stain=.5f+(grain(p.x*.023f,p.z*.023f)-.5f)*(1.f-smooth(4,16,range)*.85f);
    float grit=depth>5?.5f:.5f+(grain(p.x*.47f,p.z*.47f)-.5f)*.49f;
    float wet=smooth(.69f,.85f,stain*.8f+grit*.2f);
    c*=.64f+.28f*stain+.52f*grit-.39f*wet;
    if(wet>0)c+=V(.084f,.131f,.166f)*(wet*(1-smooth(0,.59f,-unit(ray).y)));
  }else if(type==CASE){
    c*=.96f+.05f*(grain(p.x*.632f,p.y*.372f)-.5f);
  }else if(type==COAST){
    int rock=stone>.5f && stone<1.5f;
    float x=(p.x*.732f+p.z*.861f)/256.f,y=(p.y+.154f*p.x-.167f*p.z)/256.f;
    if(rock){
      // Keep the headland grain attached as the surface turns. A fixed
      // planar projection stretches into stripes on the opposite bank.
      radius=sqrtf32(p.x*p.x+p.z*p.z);
      float scale=(55.f+.887f*p.y+.534f*radius)/(__builtin_fmaxf(radius,1.f)*256.f);
      x=p.x*scale;y=p.z*scale;
      float cut=grain(x*1.66f,y*1.66f);
      x+=.12f*cut/256;y-=.16f*cut/256;
    }
    float chips=rock?grain(x*6.1f,y*6.1f):grain(x*10.4f,y*10.4f);
    float stains=rock?grain(x*3.7f,y*1.4f):grain(x*4.35f,y*.78f);
    if(rock){
      float bed=grain(x*.34f,y*1.36f),seam=grain(x*1.73f,y*3.8f);
      float crag=smooth(.32f,.79f,.36f*seam+.32f*chips+.32f*stains);
      float moss=smooth(.36f,.65f,grain(p.x*.001914f,p.z*.001914f)+.12f*stains-.067f*p.y);
      float shoulder=smooth(.45f,9.7f,p.y);
      float talus=smooth(.32f,.72f,.3f*chips+.34f*stains+.36f*grain(x*1.93f,y*1.93f));
      float flank=smooth(104,121,radius)*(1-smooth(148,162,radius));
      float lip=clamp(dot(normal,sun))*(.54f+.84f*crag)*(1-.56f*flank);
      float outcrop=smooth(.54f,.96f,grain(x*.39f,y*.39f)+.44f*grain(x*.93f,y*.93f)+.19f*seam);
      float ridge=smooth(62,179,radius)*shoulder*outcrop*(.17f+.58f*crag);
      c=mix(c,V(.031f,.062f,.038f),moss*.68f);
      c*=.35f+.43f*bed+.38f*chips+.19f*stains;
      c*=.49f+.68f*crag+.14f*bed;
      c=mix(c,V(.217f,.184f,.146f),(.057f+.34f*lip)*shoulder*(.31f+.54f*crag));
      c+=V(.094f,.11f,.115f)*ridge;
      c*=.792f+.45f*talus;
      c+=V(.023f,.032f,.026f)*talus*(.44f+.56f*outcrop);
      c+=V(.073f,.059f,.034f)*ridge*(.46f+lip);
      c*=mix(V(1,1,1),V(.493f,.667f,.69f),flank*smooth(5,13,p.y));
      c*=.37f+.63f*smooth(-.47f,.33f,p.y-.38f*stains);
      c+=V(.067f,.082f,.083f)*(1-smooth(0,.24f,absf(p.y+.57f+.17f*chips)));
    }else if(stone>12.5f && stone<13.5f){
      // Broken mortar and salt along the footing of the beacon.
      float a=p.x<0?-1.f:1.f;
      float q=angle(p.x-14*a,p.z+65*a),course=p.y*2.55f;
      float joint=q*1.61f+.5f*floor32(course);
      float seam=smooth(.44f,.51f,absf(course-floor32(course)-.5f))+
        smooth(.47f,.49f,absf(joint-floor32(joint)-.5f));
      float tide=smooth(.45f,.77f,.64f*grain(q*44/256,p.y*1.4f/256)+.36f*stains);
      c*=.904f-.119f*seam+.246f*chips-.256f*tide;
      c*=.55f+.45f*smooth(5.72f,7.342f,p.y-.3f*chips);
    }else if(stone>11.5f && stone<12.5f){
      // Exposed blocks at the base of the light. Resolve the large
      // weathered ledges even at the lower sample density.
      float a=(absf(normal.y)>.63f || absf(normal.z)>.61f?p.x:p.z)/256;
      float b=(absf(normal.y)>.63f?p.z:p.y)/256;
      float l=.83f*a-.56f*b,m=.56f*a+.83f*b;
      float scab=grain(l*8.3f,m*8.3f),grit=grain(l*13.7f,m*13.7f);
      float salt=grain(a*6.21f,b*9.78f);
      float band=(p.y+.295f*p.x-.18f*p.z+.338f*grain(p.x*.95f/256,p.z*.95f/256))/256;
      float seam=grain(.71f*(p.x+p.z)/256,band*4.61f);
      float bed=grain(.327f*(p.z-p.x)/256,band*1.17f);
      float split=1.59f*band*256+.71f*bed;
      float cut=1-smooth(0,.089f,absf(split-floor32(split)-.5f));
      float wet=smooth(-1.13f,-.29f,p.y-.28f*grit);
      float fleck=smooth(.56f,.795f,.32f*salt+.42f*grit+.26f*chips);
      float rake=smooth(-.58f,.79f,dot(normal,V(-.58f,.71f,-.39f)));
      float ledge=smooth(.12f,.74f,normal.y+.33f*(scab-.5f));
      c*=V(.92f,.96f,1)*(.245f+1.28f*(.54f*bed+.43f*seam+.25f*scab));
      c*=(.19f+.68f*scab+.68f*grit+.21f*fleck)*(1-.55f*cut)*(.42f+.84f*rake);
      c=mix(c,V(.21f,.207f,.166f),fleck*ledge*.27f);
      c*=V(.57f,.77f,.84f)+V(.26f,.12f,.13f)*ledge;
      c*=.27f+.73f*wet;
      c+=V(.064f,.083f,.091f)*ledge*(.148f+.41f*fleck+.219f*salt)
        +V(.122f,.083f,.035f)*rake*fleck*ledge;
    }else if(stone>10.5f && stone<11.5f){
      float a=p.x<0?-1.f:1.f;
      v3 f=unit(V(p.x-a*14,0,p.z+a*65));
      float d=clamp(dot(unit(V(-ray.x,0,-ray.z)),f));
      c+=V(1,.64f,.31f)*(.035f+sq(p8(d))*(2.04f+2.f*(1-smooth(0,.62f,absf(p.y-19.88f)))));
    }else if(stone>1.5f){
      if(stone<4.5f)c*=stone<3.5f?2.4f:1.94f;
      else {
        c*=.72f+.32f*chips+.26f*stains;
        float polished=stone>=6.5f && stone<7.5f;
        float rim=p4(clamp(1-absf(dot(unit(ray),normal))));
        c+=V(.045f,.076f,.088f)*(.33f+.6f*polished)*rim;
      }
    }else{
      if(c.z>c.x*1.98f && c.y>c.x*1.62f)c*=.3f+smooth(.15f,.81f,stains)+smooth(.5f,1.f,1.f/sqrtf32(dot(ray,ray)));
      float stain=smooth(.41f,.84f,.4f*stains+.35f*chips+.25f*grain(x,y));
      c*=.79f+.31f*chips+.18f*stains;
      c=mix(c,V(.085f,.046f,.029f),stain*.32f);
    }
  }
  // Static irradiance is evaluated once per face.
  float blend=smooth(17,139,depth);
  if(type==COAST){
    float dist=sqrtf32(dot(ray,ray))*depth,rock=stone>.5f && stone<1.5f;
    float bank=1-smooth(.2f,18,p.y);
    float light=clamp(dot(unit(ray),sun));
    float path=__builtin_fmaxf(0,dist-12)*(1+.17f*bank);
    float upper=rock*smooth(1.6f,21,p.y)*smooth(52,138,dist);
    float haze=1.f/(1.f+path*(.0076f+.0016f*rock-.00455f*upper)*.125f);
    float shadow=p8(haze);
    float mist=.005f*bank+.151f*bank*smooth(21,59,dist)*rock;
    v3 air=mix(V(.117f,.191f,.225f),V(.676f,.414f,.199f),p4(light)*sq(light)*light*.79f);
    v3 fogged=mix(c,air,1-(1-mist)*(shadow*.98f+.02f))
      +V(.68f,.29f,.11f)*p32(light)*p8(light)*p4(light)*light*(1-shadow)*.73f;
    if(rock){
      float spur=smooth(86,150,radius),shelf=smooth(151,182,radius);
      fogged+=V(-.045f,-.021f,.002f)*spur*(1-.61f*shelf)*(.73f+.27f*bank);
      v3 across=mix(V(.094f,.144f,.177f),V(.358f,.261f,.183f),p4(light)*sq(light)*light);
      fogged=mix(fogged,across,spur*(.19f+.17f*shelf));
      if(shelf>0){
        float x=(.824f*p.x-.578f*p.z)/256,y=(.831f*p.z+.579f*p.x)/256;
        float plume=grain(x*.043f+.004f*p.y/256,y*.043f+.004f*p.y/256);
        float torn=grain(x*.134f+.042f*p.y/256,y*.134f+.042f*p.y/256)-.5f;
        float floorFog=19.5f+5.7f*plume+2.78f*torn;
        float rolloff=1-smooth(.67f,3.88f,absf(p.y-floorFog-.012f*x*256));
        float cloud=shelf*rolloff*smooth(.34f,.80f,plume+.4f*torn);
        fogged+=V(.017f,.022f,.019f)*shelf*(.7f+.3f*plume);
        fogged=mix(fogged,mix(V(.36f,.454f,.49f),V(.789f,.592f,.341f),p4(light)*sq(light)*light),.365f*cloud);
      }
    }
    return fogged;
  }
  return depth>17.f?mix(c,fog,blend):c;
}
