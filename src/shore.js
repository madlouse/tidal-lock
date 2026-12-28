import * as T from 'three'
import { skySample } from './weather.js'
import { buildLaunch, pilotMark } from './launch.js'

const {cos,sin,PI}=Math
const tau=PI*2
const V=(x,y,z)=>new T.Vector3(x,y,z)
const steel=0x283940,iron=0x162931,ivory=0xb3b4a5,red=0xbc4934
const strut=new T.CylinderGeometry(.5,.5,1,16)
const deck=new T.CylinderGeometry(.5,.5,1,32)
const up=V(0,1,0)

// Low promontories around the inlet leave shipping channels to the north
// and south. A second, taller layer is well behind them. Smooth the
// silhouettes over a metre and put the rock detail in the surface instead.
function range(far,low,rand) {
  const count=low?(far?826:527):(far?1516:1277)
  const strata=low?6:11
  const rows=far?Math.ceil(strata/2):strata
  const positions=[],colors=[],index=[]
  const moss=new T.Color(0x2c453e),granite=new T.Color(0x777367)
  const shade=new T.Color(0x182c34),color=new T.Color()
  function ridge(a){
    const land=far?.53+.22*cos(4*a+.4)+.17*sin(7*a+1.4)+.09*sin(11*a+1.8)
      :.44+.3*cos(5*a+.89)+.2*sin(9*a-.57)+.1*sin(14*a)
    const rock=.48*cos(23*a+1.35)+.32*sin(41*a)+.15*cos(79*a)+.07*sin(124*a)
    const channel=Math.min(1,(far?.69:0)+Math.abs(Math.cos(a+.095))*2.43)
    return ((far?49:19)*land+rock*(far?4.7:1.93))*channel
  }
  // Keep a fixed random sample budget per preset. Each column
  // has one notch and one height sample per row except its buried edge.
  // Changing skyline density must not move the lighthouse footings.
  const size=far?(low?413:827):count
  const values=Float32Array.from({length:size},()=>rand()-.5)
  const noise=Float32Array.from({length:size*strata},()=>rand()-.5)
  for(let i=0;i<count;i++){
    const a=tau*i/count+(far?.942:0)
    const foot=(far?158:83)+9.7*sin(5*a+.77)+4.3*cos(11*a)+1.79*sin(37*a)
    const u=Math.floor(i*size/count)
    const notch=values[u]+values[(u+1)%size]*.8+values[(u+size-1)%size]*.8
    for(let j=0;j<=rows;j++){
      const t=j/rows
      const theta=a+.045*t+.018*sin(13*a)*t+.009*cos(12*a-5*t)
      const ramp=1-Math.pow(1-Math.min(.999,t*1.09),1.36)
      const crest=ridge(theta+.013*sin(4*a+3*t))
      const fract=.43*sin(34*a+2*t)+.26*cos(57*a-4*t)+.14*sin(123*a+3*t)
      const nick=.158*sin(181*a+3*t)+.092*sin(397*a-3*t)+.058*sin(739*a+sin(187*a))
      const y=j===rows?-4:-2.28+ramp*crest+noise[i*rows+j]*(far?.23:.27)+notch*(far?.16:.26)+fract*(far?2:1)+nick
      const r=foot+(far?51:26)*t+1.5*fract+1.19*cos(23*a+3*t)+notch*.72
      positions.push(cos(a)*r,y,sin(a)*r)
      const exposed=Math.min(1,Math.max(0,.44+.37*sin(29*a+3*t)+.33*notch+fract*.4))
      color.copy(moss).lerp(granite,exposed).lerp(shade,.21+.16*cos(13*a+t))
        .multiplyScalar(Math.max(.32,.61+.51*t+.28*fract+.22*notch))
      if(y<.15)color.multiplyScalar(.64)
      colors.push(color.r,color.g,color.b)
      if(j<rows){
        const p=i*(rows+1)+j,q=((i+1)%count)*(rows+1)+j
        index.push(p,q,p+1,p+1,q,q+1)
      }
    }
  }
  return ridgeMesh(positions,colors,index)
}

function ridgeMesh(positions,colors,index){
  const shape=new T.BufferGeometry()
  shape.setAttribute('position',new T.Float32BufferAttribute(positions,3))
  shape.setAttribute('color',new T.Float32BufferAttribute(colors,3))
  shape.setIndex(index)
  shape.computeVertexNormals()
  shape.userData.rock=true
  return shape
}

// One nearer spur on each side of the channel, below the main range.
// Carry the same fault lines across the top and down the scree fans.
function spurs(low) {
  const count=low?580:1856,rows=3
  const positions=[],colors=[],indices=[]
  const slope=new T.Color(0x233835),cut=new T.Color(0x75756a),tone=new T.Color()
  for(let i=0;i<count;i++)for(let j=0;j<=rows;j++){
    const t=j===rows?1.03:j/(rows-.72),a=i*tau/count
    const valley=a+.012*sin(13*a-t*3)+.019*t
    const ledge=.5+.24*cos(5*valley+1.8)+.18*sin(9*valley)+.12*sin(14*valley+.6)
    const rib=.84*cos(31*a-3*t)+.32*sin(63*a+3*t)+.15*sin(161*a-t)+.091*cos(237*a+4*t)
    const ramp=1-(1-Math.min(t,1))**1.47
    const crest=cos(6*a-.86)+.33*sin(13*a+1.84)
    const r=117+9.1*cos(5*a+.4)+3.7*sin(8*a)+1.73*crest+20*t-2.12*rib
    // Offset overlapping shoulders at different scales. Only the upper
    // edge needs frequencies that will still register through the scope.
    const g=a+.014*cos(11*a)+.0035*sin(43*a+2.44*t)
    const spine=.108*cos(219*g-.73*t)+.238*sin(123*g-2*t)+.23*sin(63*g+.53*t)
      +.077*sin(342*g+4.43*t)+.059*cos(537*g+sin(49*a)*1.9)+.071*sin(811*a+2.16*t)
    const shoulder=sin(a)**8*8.76*sin(cos(a)*9.34+.34)+spine
    const teeth=sin(473*a+sin(122*a)*2.4+1.3*t)*.046+.094*cos(791*a+7.36*t)
    const crown=Math.max(.001,Math.sin(127*a-.12)+.19)
    const y=j===rows?-3.44:-1.98+teeth+(.116+.074*sin(52*a))*crown+ramp*Math.max(.5,6.14+13.7*ledge+3.19*crest+rib*1.38+shoulder)
    const az=a+.0046*cos(8.41*t+18*a)+.0012*sin(63*a-12.55*t)+.00047*sin(715*a)
    positions.push(cos(az)*r,y,sin(az)*r)
    const rock=Math.max(0,Math.min(.81,.27*rib+.11*cos(17*a+6*t)+.19*t))
    tone.copy(slope).lerp(cut,rock).multiplyScalar(.51+.24*t+.13*rib)
    colors.push(tone.r,tone.g,tone.b)
    if(j<rows){
      const p=i*(rows+1)+j,q=((i+1)%count)*(rows+1)+j
      indices.push(p,q,p+1,p+1,q,q+1)
    }
  }
  return ridgeMesh(positions,colors,indices)
}

// The landing faces the pier. The same centre line cuts the stairwell
// out of the rock bed and locates each tread and its fence post.
const start=3.29,finish=13.91,drift=.404
const grade=r=>5.615-(r-start)/(finish-start)*5.473

function access(batch,x,z,sign,low){
  const yaw=Math.atan(-drift)+(sign>0?0:PI)
  const c=cos(yaw),s=sin(yaw)
  const point=(r,d,h)=>V(x-drift*(r-start)*sign+c*d,h,z+r*sign-s*d)
  const box=(r,d,h,w,t,length,color,id=9)=>{
    const p=point(r,d,h)
    batch.box(p.x,h,p.z,w,t,length,color,yaw,id)
  }
  const beam=(a,b,w,color)=>batch.beam(a,b,w,color)
  const steps=30,step=(finish-start)/steps
  for(let i=0;i<=steps;i++){
    const r=start+i*step,h=grade(r)
    box(r,0,h-.496,1.471,.992,.435,0x77766c)
    box(r+.167,0,h-.043,1.512,.074,.093,i%5?0x999688:0xcda051,8)
  }
  for(const side of [-1,1]){
    const offset=.695*side
    const end=point(start,offset,6.538)
    // Keep a handhold up to the curved gallery.
    beam(end,V(x+.596*sign*side,6.48,z+sign*3.369),.052,steel)
    for(let k=0;k<=steps;k+=5){
      const r=start+k*step,h=grade(r)
      beam(point(r,offset,h-.161),point(r,offset,h+.925),.055,steel)
      box(r,offset,h+.062,.13,.152,.128,iron,8)
      if(k===steps)break
      for(const y of low?[.925]:[.492,.925]){
        const next=r+step*5
        beam(point(r,offset,h+y),point(next,offset,grade(next)+y),.049,y>.6?0xb38645:steel)
      }
    }
    beam(point(start,offset,5.254),point(finish,offset,-.184),.237,0x4c524c)
    beam(point(finish+.104,side*1.53,-2.05),point(finish+.104,side*1.53,.052),.349,steel)
    beam(point(finish+2.069,side*1.53,-2.05),point(finish+2.069,side*1.53,.072),.349,steel)
    box(finish+1.96,side*1.513,.147,.243,.463,.31,iron,5)
    box(finish+1.96,side*1.513,.363,.322,.063,.411,0xda9a32,8)
  }
  box(finish+1.071,0,-.08,3.717,.388,2.607,0x696963)
  box(finish+2.24,0,-.091,3.822,.307,.112,iron,8)
  for(let k=-1;k<=1;k++)box(finish+2.313,k*1.13,-.563,.305,1.342,.201,0x171e21,5)
}

// A solid fractured bed reaches below the lowest waterline. Displaced
// bedding planes give the skyline long outcrops and short eroded ledges.
function island(batch,x,z,sign,low,rand){
  const g=new T.BufferGeometry()
  const n=low?50:96
  const positions=[],colors=[],index=[]
  const smooth=T.MathUtils.smoothstep
  const knots=Float32Array.from({length:4096},()=>rand()-.5)
  function field(u,v){
    const i=Math.floor(u),j=Math.floor(v)
    u-=i
    v-=j
    const at=(a,b)=>knots[(a&63)+((b&63)<<6)]
    return (at(i,j)*(1-u)+at(i+1,j)*u)*(1-v)+(at(i,j+1)*(1-u)+at(i+1,j+1)*u)*v
  }
  function height(a,b){
    const u=a*.868,v=b*(.972+.085*sign)
    const t=Math.hypot(u-.82*cos(b*.56),v+.78*sin(a*.357))
    const crest=field(u*.215+3.38,v*.234)
    const ridge=field(u*.421,v*.46+7)
    const crestline=cos(u*1.07+v*.77+ridge*.743)
    const cleft=Math.abs(field(u*1.22,v*1.06+.67))
    const stone=.64*field(u*.83,v*.97)+.224*field(u*2.2,v*2.14)
    const fault=1.-smooth(cleft,0,.167)
    const scale=smooth(t,1.7,5)
    const base=5.06-.426* Math.max(0,t-2.29)-.12*t
    const edge=smooth(t,10.32,14.3)
    const face=crest*2.46+ridge*1.19+.26*crestline-.326*fault+stone
    const shelf=.23*Math.tanh(4*sin(base*4.24+.58*u+face*2.6))
    const h=Math.min(5.21,base+scale*(face+shelf))-edge*2.27
    const r=b*sign
    const open=1-smooth(Math.abs(a+sign*drift*(r-start)),low?1.48:1.123,low?1.941:1.631)
    return h+smooth(r,2.79,3.289)*open*Math.min(0,grade(r)-.39-h)
  }
  for(let j=0;j<=n;j++)for(let i=0;i<=n;i++){
    const u=((i+(rand()-.5)*.41)/n-.5)*33.8
    const v=((j+(rand()-.5)*.41)/n-.5)*31.7
    const h=height(u,v)
    const y=(i===0 || j===0 || i===n || j===n)?-3.22:h
    positions.push(u,y,v)
    const tint=.85+.52*field(u*.316,v*.291)+.39*field(v*1.58,u*1.17)
    const occluded=(height(u-.65,v)+height(u,v-.65)+height(u+.65,v)+height(u,v+.65))*.25-y
    const light=tint*(.4+.73*smooth(-occluded,-.41,.17))
    colors.push(light*1.034,light,light*(.933+.16*field(u,v)))
    if(j<n && i<n){
      const a=i+(n+1)*j,b=a+1,c=a+1+n,d=c+1
      if(rand()<.5)index.push(a,c,b,c,d,b)
      else index.push(a,c,d,a,d,b)
    }
  }
  g.setAttribute('position',new T.Float32BufferAttribute(positions,3))
  g.setAttribute('color',new T.Float32BufferAttribute(colors,3))
  g.setIndex(index)
  g.computeVertexNormals()
  batch.add(g,0x696962,x,0,z,1,1,1,null,12)
  access(batch,x,z,sign,low)
}

function lighthouse(batch,sign,low,rand) {
  const x=sign*14,z=-sign*65
  const disk=(y,w,h,color,coat=0)=>batch.add(deck,color,x,y,z,w,h,w,null,coat)
  const beam=(a,b,w,color)=>batch.beam(a,b,w,color)
  const point=(angle,r,y)=>V(x+r*cos(angle),y,z+r*sin(angle))
  const arc=(r,h,d,n,color)=>{
    for(let i=0;i<n;i++)beam(point(tau*i/n,r,h),point(tau*(i+1)/n,r,h),d,color)
  }
  island(batch,x,z,sign,low,rand)
  disk(4.1,7.1,2.6,0x797974)
  disk(5.45,7.26,.33,0x8e8e82,9)
  disk(5.26,7.24,.072,steel)
  for(let j=0;j<16;j++){
    const a=j*tau/16
    beam(point(a,3.45,4.425),point(a,3.53,5.29),.268,0x66665c)
  }
  const radius=h=>2.51-(h-5.5)*.061
  const blue=0x20577a
  const bands=sign>0?[[6.3,10.9,ivory],[10.9,13.68,red],[13.68,17.62,ivory]]:
    [[6.3,9.16,ivory],[9.16,10.94,blue],[10.94,13.09,ivory],[13.09,14.87,blue],[14.87,17.62,ivory]]
  for(const [a,b,c] of [[5.5,6.3,0x78776a],...bands]){
    const g=new T.CylinderGeometry(radius(b),radius(a),b-a,26)
    batch.add(g,c,x,(a+b)*.5,z,1,1,1,null,13)
    disk(a,2*radius(a)+.068,.064,c)
  }
  for(let i=0;i<6;i++){
    const h=7.5+i*1.79,a=i*.97+sign*1.17
    const win=point(a,radius(h),h)
    batch.box(win.x,win.y,win.z,.17,.89,.45,iron,-a)
    batch.box(win.x,h-.44,win.z,.23,.09,.62,ivory,-a)
  }
  const door=(u,h,d,w,t,l,c,id=8)=>batch.box(x+u*sign,h,z+d*sign,w,t,l,c,0,id)
  door(0,6.66,2.454,1.198,2.216,.192,iron)
  door(0,6.693,2.588,.98,2.013,.089,0x92412a)
  for(const k of [-1,1]){
    door(k*.562,6.689,2.624,.084,2.212,.12,ivory)
    door(k*.168,7.253,2.654,.291,.401,.042,0x25383a)
    door(k*.379,7.106,2.652,.041,.893,.025,steel)
    door(k*.189,6.173,2.641,.346,.816,.034,0x833820)
  }
  door(-.353,6.598,2.706,.216,.066,.154,0xffe19b,7)
  door(0,7.813,2.63,1.347,.133,.413,steel)
  door(0,7.752,2.752,.43,.113,.109,0xffdb90,4)
  door(0,5.655,2.742,1.269,.107,.331,0x86775d,9)
  disk(17.8,4.01,.49,steel)
  disk(18.09,5.02,.26,iron)
  for(let i=0;i<14;i++) {
    const a=tau*i/14
    beam(point(a,2.4,18.15),point(a,2.4,19.18),.057,steel)
    if(i%2)beam(point(a,1.67,17.24),point(a,2.4,18.05),.108,steel)
  }
  arc(2.4,19.18,.069,14,steel)
  arc(2.4,18.72,.04,14,steel)
  disk(18.58,3.16,.8,steel)
  disk(19.94,2.89,2.01,0xffd888,11)
  arc(1.47,19.9,.041,14,steel)
  arc(1.47,20.79,.08,14,steel)
  for(let i=0;i<10;i++){
    const a=tau*i/10
    beam(point(a,1.45,18.88),point(a,1.45,20.96),.091,iron)
  }
  disk(20.98,3.56,.23,steel)
  batch.add(new T.CylinderGeometry(.36,1.76,1.33,24),sign>0?red:blue,x,21.69,z,1,1,1)
  disk(22.55,.58,.47,steel)
  disk(23.37,.099,1.57,iron)
  for(let i=1;i<18;i++){
    const a=sign*PI/2+tau*i/18
    beam(point(a,3.42,5.57),point(a,3.42,6.48),.048,iron)
    if(i!==17)beam(point(a,3.42,6.48),point(a+tau/18,3.42,6.48),.056,iron)
    else for(const k of [-1,1])beam(point(sign*PI/2+k*tau/18,3.42,6.48),
      V(x-.596*sign*k,6.48,z+sign*3.369),.056,iron)
  }
}

export function headlands(batch,low,rand) {
  for(const far of [true,false])batch.add(range(far,low,rand),0xffffff,0,0,0,1,1,1)
  batch.add(spurs(low),0xffffff,0,0,0,1,1,1)
  for(const sign of [1,-1]){
    batch.nextSection()
    lighthouse(batch,sign,low,rand)
  }
}

export function launch(batch,noise,bank,low){
  const mat=shoreMaterial(noise,bank)
  const mark=pilotMark()
  mat.userData.pilot=mark
  mat.addEventListener('dispose',()=>mark.dispose())
  return buildLaunch(batch,mat,low)
}

// Rock and harbor steel share one indexed draw and the sky's noise map.
// Folded strata, stony outcrops and tidal staining are in world units.
export function shoreMaterial(noise,bank) {
  const mat=new T.MeshLambertMaterial({fog:false})
  mat.userData.coast=true
  mat.onBeforeCompile=shader=>{
    const vars='varying vec3 coastWorld; varying vec3 coastNormal; varying vec3 modelPoint; varying vec3 hullRay; varying float shore;\n'
    shader.vertexShader=vars+'attribute float stone;\n'+shader.vertexShader.replace(
      '#include <begin_vertex>','#include <begin_vertex>\ncoastWorld=(modelMatrix*vec4(position,1.)).xyz; coastNormal=mat3(modelMatrix)*normal; modelPoint=position; hullRay=transpose(mat3(modelMatrix))*(coastWorld-cameraPosition); shore=stone;')
    shader.uniforms.bedrock={value:noise}
    shader.uniforms.pilotMark={value:mat.userData.pilot||null}
    shader.uniforms.overcast={value:bank}
    shader.uniforms.hasBank={value:!!bank?.image}
    shader.fragmentShader=vars+`
        ${skySample}
        uniform sampler2D bedrock;
        uniform sampler2D pilotMark;
        float grain(vec2 p){return texture2D(bedrock,p/256.).r;}
      `+shader.fragmentShader.replace('#include <color_fragment>',`
        #include <color_fragment>
        vec3 c=coastWorld;
        if(cameraPosition.y< -1.1 && c.y< -1.056)discard;
        vec3 N=normalize(coastNormal),V=normalize(cameraPosition-c);
        vec3 solar=normalize(vec3(-37.,21.,-53.));
        float salt=smoothstep(-1.12,-.48,c.y);
        float horizon=pow(max(.0,1.-abs(dot(V,N))),4.);
        vec3 ref=reflect(-V,N);
        float glint=max(.0,dot(ref,solar));
        #ifndef PILOT_ONLY
        if(shore>.5 && shore<1.5){
          // A radial projection with elevation as the second axis
          // keeps the scale of a single ledge constant around the inlet.
          float radius=length(c.xz);
          vec2 radial=c.xz/radius;
          // Give shallow shelves a consistent texture density too. The
          // climb flattens at the crest, where a projection based on
          // height alone would smear the last strip of scree.
          vec2 base=radial*(55.+.887*c.y+.534*radius);
          vec2 q=base+vec2(.12,-.16)*grain(base*1.66)
            +vec2(.13,-.07)*grain(c.xz*2.4);
          float chips=grain(q*8.6);
          float stains=grain(q*vec2(3.7,1.4));
          float beds=grain(q*vec2(.72,.39))*.43+grain(q*vec2(1.73,3.8))*.33
            +.16*grain(q*vec2(.95,11.14))+.08*chips;
          float vein=smoothstep(.57,.77,beds+.12*(stains-.5));
          float splits=smoothstep(.15,.43,stains*.71+.29*chips);
          float moss=smoothstep(.36,.65,grain(c.xz*.49)+.12*stains-.067*c.y);
          diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.054,.096,.059),moss*.83);
          float fault=grain(q*vec2(2.13,10.42));
          float bed=grain(q*vec2(.34,1.36));
          float ledge=smoothstep(.27,.79,N.y+.67*(chips-.5));
          float crag=smoothstep(.32,.79,.38*fault+.32*chips+.31*stains);
          diffuseColor.rgb*=.13+.65*beds+.51*chips+.21*stains;
          diffuseColor.rgb*=.47+.69*crag+.15*bed;
          diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.022,.05,.037),.74*ledge*smoothstep(.32,.71,bed+.28*chips));
          diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.26,.24,.20),vein*.31);
          diffuseColor.rgb*=.46+.61*splits;
          diffuseColor.rgb*=.37+.63*smoothstep(-.47,.33,c.y-.38*stains);
          float spray=1.-smoothstep(.0,.24,abs(c.y+.57+.17*chips));
          diffuseColor.rgb+=vec3(.067,.082,.083)*spray;
          // Exposed rock catches the sun in broken planes above the
          // dark scrub. Keep the long contours visible in the sea haze.
          float distanceBand=smoothstep(51.,113.,radius);
          float gull=grain(base*.39)+.44*grain(base*.93);
          vec3 worn=vColor.rgb*(.35+.21*bed+.24*vein);
          diffuseColor.rgb=mix(diffuseColor.rgb,worn,.41+.22*smoothstep(85.,160.,radius));
          vec2 spurs=radial*(59.+1.27*c.y+.43*radius)+vec2(gull*.82,0.63*stains);
          float gullies=grain(spurs*.218)+.355*grain(spurs*.638);
          float face=smoothstep(.38,.97,gullies+.15*chips+.21*N.y);
          float shoulder=smoothstep(.45,9.7,c.y);
          float flank=smoothstep(104.,121.,radius)*(1.-smoothstep(148.,162.,radius));
          float lip=pow(max(0.,dot(N,solar)),.82)*(1.-.55*flank)*(.54+.84*crag);
          diffuseColor.rgb*=mix(1.,.51+.72*face+.29*lip,distanceBand);
          diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.348,.289,.22),distanceBand*shoulder*face*(.026+.33*lip));
          // Pale scarps break through cool brush. The ridges carry
          // more reflected skylight than the hollows between them.
          float ridge=smoothstep(62.,179.,radius);
          vec2 swale=vec2(c.x*.235-c.z*.088-.072*c.y,c.y*.283+.06*c.x+.084*c.z);
          swale+=vec2(.21+.69*grain(swale*1.24),.23*stains);
          float outcrop=smoothstep(.5,.80,grain(swale*.53)*.51+.33*grain(swale*1.09)+.16*bed);
          float scar=smoothstep(.24,.81,.31*fault+.42*chips+.27*crag);
          outcrop=mix(outcrop,smoothstep(.54,.96,gull+.19*fault),.57);
          float talus=smoothstep(.32,.72,.24*grain(q*6.1)+.34*grain(q*3.5)+.38*grain(base*1.93));
          float shelf=ridge*shoulder*outcrop*scar*(.57+.43*face);
          diffuseColor.rgb+=vec3(.094,.11,.115)*shelf;
          diffuseColor.rgb*=.66+.77*talus;
          totalEmissiveRadiance+=vec3(.023,.032,.026)*talus*(.44+.56*outcrop);
          float crown=flank*smoothstep(5.,13.,c.y);
          diffuseColor.rgb*=mix(vec3(1.),vec3(.483,.656,.689),crown);
          totalEmissiveRadiance+=vec3(.073,.059,.034)*shelf*(.57+lip);
          totalEmissiveRadiance+=vec3(.032,.052,.062)*horizon*(1.-salt)*(.5+fault);
          totalEmissiveRadiance+=vec3(.040,.031,.018)*distanceBand*face*shoulder*lip;
        }else{
        #endif
        vec2 q=vec2(modelPoint.x*.732+modelPoint.z*.861,
          modelPoint.y+.154*modelPoint.x-.167*modelPoint.z);
        q.x+=.56*sin(modelPoint.z*.54+modelPoint.x*.15+modelPoint.y*.11)+.19*grain(modelPoint.yz*.97);
        q.y+=.97*grain(modelPoint.xz*.77)+.66*grain(modelPoint.xy*.98)+.25*grain(modelPoint.zy*2.23);
        float chips=grain(q*10.4);
        float stains=grain(q*vec2(4.35,.78));
        if(shore>1.5 && shore<2.5){
          // Look through the wheelhouse at the opposite reveal. Move
          // the reflected sky across the pane independently of the fittings.
          vec3 ray=normalize(hullRay);
          vec3 boxDir=(step(.0,ray)*2.-1.)*max(abs(ray),vec3(.00001));
          vec3 t=(mix(vec3(-2.73,2.199,-1.197),vec3(2.128,3.322,1.197),step(0.,boxDir))-modelPoint)/boxDir;
          float distCabin=min(t.z,min(t.x,t.y));
          vec3 cabin=modelPoint+distCabin*ray;
          float windows=smoothstep(2.32,2.45,cabin.y)*(1.-smoothstep(3.09,3.22,cabin.y));
          float ribs=abs(fract((cabin.x+2.52)*.924)-.5);
          windows*=1.-smoothstep(.421,.49,ribs);
          float blind=1.-smoothstep(2.27,2.49,modelPoint.y);
          float drops=grain(q*125.);
          float runoff=smoothstep(.64,.79,grain(q*vec2(137.,2.))*.62+.38*drops);
          // The warm sky picks out the higher panes. A low reflection
          // remains below the horizon instead of a solid black band.
          float cloud=grain(ref.xz*vec2(3.6,2.2)+vec2(3.3,6.1)*ref.y);
          float strip=smoothstep(.095,.415,ref.y+.184*(cloud-.5)+.126*(modelPoint.y-2.39));
          vec3 reflected=skyColor(normalize(vec3(ref.x,.071+abs(ref.y)*.71,ref.z)));
          float sheen=1.-smoothstep(2.34,3.159,modelPoint.y+.11*(drops-.5));
          float pane=.095+.16*(1.-sheen)+.27*horizon+.132*strip;
          float beamline=.038*windows*(1.-blind);
          diffuseColor.rgb*=.29;
          totalEmissiveRadiance+=vec3(.77,.941,1.)*(reflected*pane+vec3(beamline)+.035*runoff)
            +vec3(.039,.049,.055)*strip+pow(glint,175.)*vec3(1.,.71,.36);
        }else if(shore>=2.5 && shore<4.5){
          totalEmissiveRadiance+=diffuseColor.rgb*(shore<3.5?1.72:.95)*(.72+.34*abs(dot(N,V)));
        }else if(shore>=4.5 && shore<5.5){
          float wetRubber=1.-smoothstep(-.82,-.31,c.y+.19*(stains-.5));
          float worn=grain(q*vec2(4.2,35.7));
          diffuseColor.rgb*=(.79+.35*chips+.32*stains+.22*worn)*(1.-.51*wetRubber);
          totalEmissiveRadiance+=vec3(.05,.066,.07)*horizon+
            vec3(.155,.106,.059)*pow(glint,24.)+vec3(.08,.117,.138)*wetRubber*(.33+worn)*(.4+horizon);
        #ifndef PILOT_ONLY
        }else if(shore>13.5){
          // Darkened laminated glass on the suspended operating cabin.
          vec2 glassUV=abs(N.x)>.678?c.zy:c.xy;
          float slanted=grain(glassUV*vec2(3.27,.89));
          float salt=smoothstep(.61,.82,grain(glassUV*vec2(68.,4.16))*.578+.422*slanted);
          float clear=smoothstep(14.75,15.609,c.y);
          float skyward=clamp(.468+.501*ref.y,.0,1.);
          vec3 pane=skyColor(normalize(vec3(ref.x,.061+.74*abs(ref.y),ref.z)));
          vec3 lamination=mix(vec3(.081,.128,.14),vec3(.439,.63,.695),skyward);
          float above=smoothstep(16.178,16.766,c.y);
          diffuseColor.rgb*=.246+.31*clear;
          totalEmissiveRadiance+=pane*lamination*(.435+.171*slanted+.25*horizon-.132*above)
            +vec3(.09,.113,.108)*salt*(.243+.389*skyward)
            +vec3(.967,.625,.307)*pow(glint,47.)*.52;
        }else if(shore>12.5){
          float q=atan(c.x-14.*sign(c.x),c.z+65.*sign(c.x));
          float row=abs(fract(c.y*2.55)-.5);
          float mortar=smoothstep(.44,.51,row);
          float joint=abs(fract(q*1.61+.5*floor(c.y*2.55))-.5);
          mortar+=smoothstep(.47,.49,joint);
          float stain=smoothstep(.45,.77,grain(vec2(q*44.,c.y*1.4))*.64+.36*stains);
          diffuseColor.rgb*=.904-.119*mortar+.246*grain(vec2(q*27.,c.y*17.))-.256*stain;
          diffuseColor.rgb*=.55+.45*smoothstep(5.72,7.342,c.y-.3*chips);
        }else if(shore>11.5){
          // Joint sets in the rock face run across neighbouring blocks.
          // Independently rotated facet grain makes the edge of each
          // fragment readable even on the side turned away from the sun.
          vec2 cut=abs(N.y)>.63?c.xz:abs(N.z)>.61?c.xy:c.zy;
          vec2 stone=mat2(.83,.56,-.56,.83)*cut;
          float sand=grain(stone*25.);
          float saltRock=grain(cut*51.);
          float scab=grain(stone*8.3);
          float flakes=smoothstep(.18,.84,.33*scab+.42*sand+.25*saltRock);
          float quartz=grain(cut*vec2(4.88,7.8));
          float band=c.y+.295*c.x-.18*c.z+.338*grain(c.xz*.95)+.065*(quartz-.5);
          float seam=grain(vec2(.71*(c.x+c.z),band*4.61));
          float bed=grain(vec2(.327*(c.z-c.x),band*1.17));
          float split=abs(fract(1.59*band+.71*bed)-.5);
          float layer=1.-smoothstep(.0,.056,split);
          float cleft=abs(grain(stone*1.84)+.11*(sand-.5)-.396);
          float crack=1.-smoothstep(.0,.061,cleft);
          float rough=grain(stone*17.71);
          float porous=clamp(.45*quartz+.75*flakes+.43*rough-.24,0.,1.);
          float fleck=smoothstep(.56,.795,.32*quartz+.42*rough+.26*saltRock);
          vec3 faceN=normalize(cross(dFdx(c),dFdy(c)));
          float rake=smoothstep(-.58,.79,dot(normalize(mix(N,faceN,.51)),normalize(vec3(-.68,.83,-.46))));
          float ledge=smoothstep(.12,.735,N.y+.33*(scab-.5));
          float wet=smoothstep(-1.13,-.29,c.y-.28*rough);
          float shade=.54*bed+.43*seam+.25*flakes;
          diffuseColor.rgb*=vec3(.92,.96,1.)*(.245+1.28*shade);
          diffuseColor.rgb*=.19+1.36*porous+.21*fleck;
          diffuseColor.rgb*=1.-.55*layer-.36*crack;
          diffuseColor.rgb*=.42+.84*rake;
          diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.264,.225,.179),fleck*ledge*.32);
          diffuseColor.rgb*=.27+.73*wet;
          float lichen=smoothstep(.69,.86,grain(cut*.791)+.181*(rough-.41))*ledge;
          diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.19,.132,.031),lichen*.57*wet);
          float exposed=smoothstep(.05,.712,N.y-.41*(rough-.51));
          totalEmissiveRadiance+=vec3(.064,.083,.091)*exposed*(.088+.58*fleck+.209*saltRock);
          totalEmissiveRadiance+=vec3(.49,.31,.122)*rake*fleck*exposed*.27;
          totalEmissiveRadiance+=vec3(.356,.228,.121)*pow(glint,43.)*(.66-.42*wet);
        }else if(shore>10.5 && shore<11.5){
          vec3 ray=normalize(vec3(c.x-14.*sign(c.x),0.,c.z+65.*sign(c.x)));
          float sector=pow(max(.0,dot(normalize(V.xz),ray.xz)),15.);
          float prism=.25+.75*smoothstep(.0,.18,abs(fract(c.y*8.)-.46));
          float bright=exp(-4.18*abs(c.y-19.88));
          totalEmissiveRadiance+=vec3(1.,.64,.31)*
            (.035+sector*(.31+1.5*prism+3.*bright));
          diffuseColor.rgb*=.21+.51*sector;
        }else if(shore>8.5 && shore<9.5){
          vec2 slab=abs(N.y)>.5?c.xz:vec2(.856*c.x-.991*c.z,c.y);
          float mass=grain(slab*.57);
          float soot=grain(vec2(14.*(slab.x-slab.y),1.75*c.y));
          float crack=smoothstep(.62,.86,grain(slab*53.)+.12*mass);
          float aggregate=.4*grain(slab*18.)+.27*grain(slab*82.)+.33*chips;
          float deposits=smoothstep(.59,.79,.7*soot+.3*grain(slab*63.));
          float wash=smoothstep(-1.01,-.31,c.y+.31*aggregate-.24*soot);
          diffuseColor.rgb*=.27+.31*mass+.72*aggregate+.26*soot;
          diffuseColor.rgb*=.38+.62*wash;
          diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.23,.223,.201),crack*.46);
          diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.089,.036,.018),deposits*.41);
          totalEmissiveRadiance+=vec3(.053,.092,.098)*horizon*(1.-.69*aggregate);
        }else if(shore>7.5 && shore<8.5){
          float grime=grain(q*vec2(4.,1.37));
          float grit=grain(q*68.);
          float pock=grain((c.xz+vec2(.57,-.43)*c.y)*31.);
          float flake=smoothstep(.665,.769,.15*grime+.28*chips+.26*pock+.31*grit);
          float base=smoothstep(-.07,.18,c.y);
          float wear=.84+.25*grit+.21*pock-.17*stains;
          diffuseColor.rgb*=wear*(.56+.44*base);
          diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.105,.05,.023),flake*.85);
          totalEmissiveRadiance+=vec3(.074,.122,.148)*horizon*(1.-.387*flake)
            +vec3(.692,.445,.216)*pow(glint,63.);
        #endif
        }else if(shore>=5.5){
          if(shore>9.5 && abs(modelPoint.z)>1.244){
            vec2 uv=vec2((sign(modelPoint.z)*modelPoint.x+.17)*.556,(modelPoint.y-1.785)*2.34)+.5;
            float south=step(0.,c.z);
            float band=abs(modelPoint.x-1.355-.34*(modelPoint.y-1.73));
            float chevrons=1.-smoothstep(.038,.055,abs(band-.113));
            diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.75,.668,.494),south*chevrons*.91);
            if(all(greaterThan(uv,vec2(.0))) && all(lessThan(uv,vec2(1.)))){
              uv.y=(16.+160.*uv.y+192.*(1.-south))/384.;
              vec4 mark=texture2D(pilotMark,uv);
              diffuseColor.rgb=mix(diffuseColor.rgb,mark.rgb,mark.a*.975);
            }
          }
          float wet=1.-smoothstep(-.71,-.1,c.y);
          float drip=grain(q*vec2(31.,.95));
          float grit=grain(q*139.);
          float damage=smoothstep(.59,.87,stains*.26+grit*.34+drip*.4);
          float cabin=smoothstep(.34,.88,c.y)*(.91+.09*smoothstep(1.04,1.36,c.y));
          float light=.64+grit*.16+drip*.15+stains*.24;
          diffuseColor.rgb*=light*mix(.78,1.,cabin)*(.99-.49*wet);
          diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.162,.05,.019),damage*.74);
          float polished=float(shore>6.5 && shore<7.5);
          float deck=smoothstep(1.32,1.67,modelPoint.y);
          float rail=abs(modelPoint.y-1.531);
          float rim=1.-.28*exp(-rail*23.);
          if(shore>9.5)diffuseColor.rgb*=.58+.42*deck;
          if(shore<6.5){
            diffuseColor.rgb*=rim;
            // Contact shadow just under a hanging fender and the rain
            // tracks running down from the lower rubbing strake.
            if(modelPoint.y<1.89 && abs(modelPoint.z)>1.08){
              float bow=step(2.65,modelPoint.x);
              float pos=modelPoint.x;
              float x=pos< -3.7?-4.27:pos< -2.39?-3.1:pos< -.04?-1.67:pos<2.65?1.6:3.75;
              float y=pos< -3.7?.867:pos< -2.39?.989:pos< -.04?.818:pos<2.65?1.017:1.165;
              float gap=length(modelPoint.xy-vec2(x,y));
              float behind=(1.-smoothstep(.38,.654,gap))*(.48+.52*smoothstep(.07,.32,gap));
              float below=(1.-smoothstep(.49,1.11,modelPoint.y-.21*bow));
              float run=smoothstep(.59,.847,grain(vec2(pos*13.6,modelPoint.y*1.021))*.81+.19*grit);
              diffuseColor.rgb*=1.-.539*behind;
              diffuseColor.rgb*=1.-below*run*.318;
            }
          }
          totalEmissiveRadiance+=vec3(.045,.076,.088)*(.33+.56*wet+.6*polished)*horizon;
          totalEmissiveRadiance+=vec3(.55,.312,.146)*pow(glint,68.)*(.38+.65*wet+.54*polished);
        #ifndef PILOT_ONLY
        }else{
          if(diffuseColor.b>diffuseColor.r*1.98 && diffuseColor.g>diffuseColor.r*1.62) {
            float glass=grain(c.xy*vec2(1.7,.8))*.65+grain(c.zy*vec2(2.,.6))*.35;
            float shine=.3+smoothstep(.15,.81,glass)+smoothstep(.5,1.,abs(normalize(vViewPosition).z));
            diffuseColor.rgb*=shine;
          }
          float stain=smoothstep(.41,.84,.4*stains+.35*chips+.25*grain(q*.99));
          diffuseColor.rgb*=.79+.31*chips+.18*stains;
          diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.085,.046,.029),stain*.32);
        }
        #endif
        }
      `).replace('#include <colorspace_fragment>',`
        // Apply haze in linear light on both the canvas and the cached surface.
        float dist=length(vViewPosition);
        float bank=1.-smoothstep(.2,18.,c.y);
        float beam=pow(max(.0,dot(-V,solar)),7.);
        float path=max(0.,dist-12.)*(1.+.17*bank);
        float rock=float(shore>.5 && shore<1.5);
        float clear=rock*smoothstep(1.6,21.,c.y)*smoothstep(52.,138.,dist);
        float shadow=exp(-path*(.0076+.0016*rock-.00455*clear));
        vec3 seaFog=mix(vec3(.117,.191,.225),vec3(.676,.414,.199),beam*.79);
        float mist=.005*bank+.151*bank*smoothstep(21.,59.,dist)*float(shore>.5 && shore<1.5);
        vec3 fogged=mix(gl_FragColor.rgb,seaFog,1.-(1.-mist)*(shadow*.98+.02));
        fogged+=vec3(.68,.29,.11)*pow(max(0.,dot(-V,solar)),45.)*(1.-shadow)*.73;
        // Cooler, darker flanks at the mouth of the inlet. Broad
        // streamers of low cloud cross the high saddles in the distance.
        #ifndef PILOT_ONLY
        if(rock>.5){
          float depthBand=smoothstep(86.,150.,length(c.xz));
          float shelf=smoothstep(151.,182.,length(c.xz));
          vec2 acres=vec2(c.x*.824-c.z*.578,c.z*.831+c.x*.579);
          float plume=grain(acres*.043+.004*c.y);
          float torn=grain(acres*.134+.042*c.y)-.5;
          float wisp=grain(acres*.413-.095*c.y)-.5;
          float floorFog=19.5+5.7*plume+2.78*torn+2.1*wisp;
          float rolloff=1.-smoothstep(.67,3.88,abs(c.y-floorFog-.012*acres.x));
          float cloud=shelf*rolloff*smoothstep(.34,.80,plume+.4*torn+.21*wisp);
          vec3 scatter=mix(vec3(.36,.454,.49),vec3(.789,.592,.341),beam);
          fogged+=depthBand*vec3(-.045,-.021,.002)*(1.-.61*shelf)*(.73+.27*bank);
          fogged+=vec3(.017,.022,.019)*shelf*(.7+.3*plume);
          fogged=mix(fogged,mix(vec3(.094,.144,.177),vec3(.358,.261,.183),beam),
            depthBand*(.19+.17*shelf));
          fogged=mix(fogged,scatter,.365*cloud);
        }
        #endif
        gl_FragColor.rgb=fogged;
        #include <colorspace_fragment>
      `)
  }
  return mat
}
