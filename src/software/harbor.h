// Chart colors, weathering and waterline in world coordinates.
static v3 harborColor(const Face *f,v3 p,v3 ray,float u,float v,float depth){
  v3 c=f->base,normal=f->n;
  float stone=f->stone;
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
    float chip=smooth(.77f,.98f,salt*.73f+patch*.27f);
    c*=.69f+salt*.24f+patch*.35f;
    c=mix(c,V(.23f,.075f,.034f),chip*.51f);
    c*=.62f+.38f*smooth(.02f,.83f,p.y);
  }else if(type==ROAD){
    float stain=.5f+(grain(p.x*.023f,p.z*.023f)-.5f)*(1.f-smooth(4,16,range)*.85f);
    float grit=depth>5?.5f:.5f+(grain(p.x*.47f,p.z*.47f)-.5f)*.49f;
    float wet=smooth(.69f,.85f,stain*.8f+grit*.2f);
    c*=.64f+.28f*stain+.52f*grit-.39f*wet;
    c+=V(.084f,.131f,.166f)*(wet*(1-smooth(0,.59f,-unit(ray).y)));
  }else if(type==CASE){
    c*=.96f+.05f*(grain(p.x*.632f,p.y*.372f)-.5f);
  }else if(type==COAST){
    float x=(p.x*.732f+p.z*.861f)/256.f,y=(p.y+.154f*p.x-.167f*p.z)/256.f;
    float chips=grain(x*10.4f,y*10.4f);
    float stains=grain(x*4.35f,y*.78f);
    if(stone>.5f && stone<1.5f){
      float beds=grain(x*.72f,y*.39f)*.43f+grain(x*1.73f,y*3.8f)*.33f+
        .16f*grain(x*.95f,y*11.14f)+.08f*chips;
      float vein=smooth(.57f,.77f,beds+.12f*(stains-.5f));
      float moss=smooth(.36f,.65f,grain(p.x*.001914f,p.z*.001914f)+.12f*stains-.067f*p.y);
      c=mix(c,V(.054f,.096f,.059f),moss*.83f);
      c*=.39f+beds*.47f+chips*.41f+stains*.18f;
      c=mix(c,V(.26f,.24f,.20f),vein*.62f);
      c*=.46f+.61f*smooth(.15f,.43f,stains*.71f+.29f*chips);
      c*=.37f+.63f*smooth(-.47f,.33f,p.y-.38f*stains);
      c+=V(.067f,.082f,.083f)*(1-smooth(0,.24f,absf(p.y+.57f+.17f*chips)));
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
      float radius=sqrtf32(p.x*p.x+p.z*p.z);
      float spur=smooth(86,150,radius),shelf=smooth(151,182,radius);
      if(spur>0){
        // Sample broad rock beds with the same world-space orientation
        // and cool the near ridge after integrating the haze, as in shore.js.
        float g=(p.x*.93f+p.z*.35f-.325f*p.y)/256;
        float h=(p.z*.97f-p.x*.515f-.63f*p.y)/256;
        float bed=grain(g*.218f,h*.218f)+.355f*grain(g*.638f,h*.638f);
        float lip=clamp(dot(normal,sun));
        float relief=smooth(.38f,.97f,bed+.21f*normal.y)*smooth(.45f,9.7f,p.y);
        fogged+=V(.039f,.033f,.022f)*spur*relief*(.47f+lip);
        fogged+=V(-.045f,-.021f,.002f)*spur*(1-.61f*shelf)*(.73f+.27f*bank);
      }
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
  return mix(c,fog,blend);
}
