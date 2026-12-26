import * as T from 'three'

const {cos,sin,PI}=Math
const tau=PI*2
const V=(x,y,z)=>new T.Vector3(x,y,z)
const steel=0x283940,iron=0x162931,ivory=0xb3b4a5,red=0xbc4934
const strut=new T.CylinderGeometry(.5,.5,1,16)
const deck=new T.CylinderGeometry(.5,.5,1,32)
const up=V(0,1,0)

// Continuous ridgelines, with the far range visible through lower coastal
// saddles. Frequencies are integral so the last column closes at 2π.
function range(far,low,rand) {
  const count=low?368:616,rows=low?5:8
  const positions=[],colors=[],index=[]
  const moss=new T.Color(0x536458),granite=new T.Color(0x6d706b)
  const shade=new T.Color(0x35444a),color=new T.Color()
  const ridge=a=>{
    const spine=sin(3*a+1.5)+.74*sin(7*a)+.52*cos(15*a)+.35*sin(22*a+.67)
    const facets=.59*cos(37*a)+.35*sin(59*a)+.2*cos(113*a)+.11*sin(163*a)
    return Math.max(1.4,(far?21:10)+spine*(far?5.7:3.9)+facets*2.15)
  }
  for(let i=0;i<count;i++) {
    const a=tau*i/count+(far?.942:0)
    const foot=(far?95:72)+6.3*sin(5*a+.77)+4.3*cos(11*a)+2*rand()
    for(let j=0;j<=rows;j++){
      const t=j/rows
      const theta=a+.064*t+.035*sin(15*a)*t+.034*cos(12*a-5*t)
      const ramp=Math.min(1,Math.pow(t*1.15,.75))
      const crest=ridge(theta+.035*sin(4*a+2*t))
      const y=j===rows?-3:-2.5+ramp*crest+(rand()-.5)*(t<.8?1.9:1.46)
      const r=foot+(far?26:20)*t+1.34*(rand()-.5)+1.28*cos(23*a+5*t)
      positions.push(cos(a)*r,y,sin(a)*r)
      color.copy(moss).lerp(granite,Math.max(0,Math.min(1,y/23+.32*sin(64*a+6*t))))
        .lerp(shade,.25+.22*cos(37*a+7*t)).multiplyScalar(.73+.48*rand())
      if(y<.32)color.multiplyScalar(.61)
      colors.push(color.r,color.g,color.b)
      if(j<rows){
        const p=i*(rows+1)+j,q=((i+1)%count)*(rows+1)+j
        index.push(p,q,p+1,p+1,q,q+1)
      }
    }
  }
  const shape=new T.BufferGeometry()
  shape.setAttribute('position',new T.Float32BufferAttribute(positions,3))
  shape.setAttribute('color',new T.Float32BufferAttribute(colors,3))
  shape.setIndex(index)
  shape.computeVertexNormals()
  shape.userData.rock=true
  return shape
}

// Wind-cut stone. Recompute normals after deforming the indexed silhouette.
function rock(phase,low){
  const g=new T.SphereGeometry(.5,low?8:12,low?5:7)
  const p=g.attributes.position
  for(let i=0;i<p.count;i++) {
    const x=p.getX(i),y=p.getY(i),z=p.getZ(i)
    const chips=.12*cos(z*17+4*x+phase)+.11*sin(24*y+4*z)+.077*sin(22*x+16*y+phase)
    const scale=1+chips-.23*y
    p.setXYZ(i,x*scale-.23*y,y*.9+Math.min(.09,x*.31)+chips*.24,z*scale+.16*y)
  }
  g.computeVertexNormals()
  g.userData.rock=true
  return g
}

function lighthouse(batch,sign,low,stones,rand) {
  const x=sign*14,z=-sign*65
  const disk=(y,w,h,color)=>batch.add(deck,color,x,y,z,w,h,w)
  const beam=(a,b,w,color)=>batch.beam(a,b,w,color)
  const point=(angle,r,y)=>V(x+r*cos(angle),y,z+r*sin(angle))
  const arc=(r,h,d,n,color)=>{
    for(let i=0;i<n;i++)beam(point(tau*i/n,r,h),point(tau*(i+1)/n,r,h),d,color)
  }
  batch.add(stones[1],0x646457,x,.13,z,23,11.9,19)
  const count=low?32:58
  for(let i=0;i<count;i++) {
    const a=tau*i/count,r=5+7*rand()
    const dist=1-r/16,w=2+rand()*6
    const color=[0x545a55,0x5a625b,0x515653,0x696456,0x777367,0x717368][i%6]
    batch.add(stones[i%stones.length],color,x+r*cos(a),-.75+dist*1.65,z+r*sin(a),w,dist*9.4+rand()*2,w*.79,
      new T.Quaternion().setFromAxisAngle(up,a))
  }
  disk(4.1,7.1,2.6,0x797974)
  disk(5.45,7.26,.33,0x8e8e82)
  const radius=h=>2.51-(h-5.5)*.061
  const blue=0x20577a
  const bands=sign>0?[[6.3,10.9,ivory],[10.9,13.68,red],[13.68,17.62,ivory]]:
    [[6.3,9.16,ivory],[9.16,10.94,blue],[10.94,13.09,ivory],[13.09,14.87,blue],[14.87,17.62,ivory]]
  for(const [a,b,c] of [[5.5,6.3,0x78776a],...bands]){
    const g=new T.CylinderGeometry(radius(b),radius(a),b-a,26)
    batch.add(g,c,x,(a+b)*.5,z,1,1,1)
    disk(a,2*radius(a)+.068,.064,c)
  }
  for(let i=0;i<6;i++){
    const h=7.5+i*1.79,a=i*.97+sign*1.17
    const win=point(a,radius(h),h)
    batch.box(win.x,win.y,win.z,.17,.89,.45,iron,-a)
    batch.box(win.x,h-.44,win.z,.23,.09,.62,ivory,-a)
  }
  batch.box(x,6.71,z+2.424*sign,1.05,2.08,.15,steel)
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
  disk(19.94,2.89,2.01,0xffdc91)
  for(let i=0;i<10;i++){
    const a=tau*i/10
    beam(point(a,1.45,18.88),point(a,1.45,20.96),.091,iron)
  }
  disk(20.98,3.56,.23,steel)
  batch.add(new T.CylinderGeometry(.36,1.76,1.33,24),sign>0?red:blue,x,21.69,z,1,1,1)
  disk(22.55,.58,.47,steel)
  disk(23.37,.099,1.57,iron)
  arc(3.42,6.48,.056,18,iron)
  for(let i=0;i<18;i++)beam(point(tau*i/18,3.42,5.57),point(tau*i/18,3.42,6.48),.048,iron)
}

export function headlands(batch,low,rand) {
  for(const far of [true,false])batch.add(range(far,low,rand),0xffffff,0,0,0,1,1,1)
  const stones=[0,.89,3.7,5.96].map(a=>rock(a,low))
  for(const sign of [1,-1])lighthouse(batch,sign,low,stones,rand)
}

// One reusable launch beside each pier. Shape the hull through measured
// transverse stations, including the rising sheer and a dark rub rail.
export function launch(batch,noise) {
  const paint=0xbe481b,trim=0xf49527,glass=0x294455,gunwale=0x17252a
  const box=(...args)=>batch.box(...args)
  const tube=(x,y,z,d,h,c)=>batch.add(strut,c,x,y,z,d,h,d)
  const rail=(a,b,d,c=ivory)=>batch.beam(V(...a),V(...b),d,c)
  const sections=[[-5.12,1.49,0],[-3.4,1.73,.03],[.2,1.82,.08],[2.5,1.61,.23],
    [3.74,1.27,.37],[4.8,.63,.52],[5.67,.06,.66]]
  const surface=(points,c)=>{
    const quad=new T.BufferGeometry()
    quad.setAttribute('position',new T.Float32BufferAttribute(points.flat(),3))
    quad.setIndex([0,1,2,2,1,3])
    quad.computeVertexNormals()
    batch.add(quad,c,0,0,0,1,1,1)
  }
  const top=([x,,lift])=>1.31+lift
  const sidePoint=(s,side,offset,ratio)=>[s[0],top(s)+offset,s[1]*side*ratio]
  const edges=[[-2,.61,0x372821],[-1.06,.91,0x34484c],[-.44,.993,trim],[-.32,1,gunwale],[-.1,1,steel],[0,.976]]
  for(let j=1;j<sections.length;j++){
    const a=sections[j-1],b=sections[j]
    surface([a,b].flatMap(s=>[sidePoint(s,-1,0,.976),sidePoint(s,1,0,.976)]),0x686c63)
    for(const side of [-1,1]) {
      for(let k=1;k<edges.length;k++){
        const [y0,d0,c]=edges[k-1],[y1,d1]=edges[k]
        const [u,v]=side>0?[a,b]:[b,a]
        surface([sidePoint(u,side,y0,d0),sidePoint(v,side,y0,d0),
          sidePoint(u,side,y1,d1),sidePoint(v,side,y1,d1)],c)
      }
      const p=(s,h)=>sidePoint(s,side,h,.914)
      rail(p(a,0),p(a,.74),.046,steel)
      rail(p(a,.74),p(b,.74),.05)
      rail(p(a,.38),p(b,.38),.034,steel)
      if(j===1 || j===4) {
        tube(a[0]+.16,top(a)-.29,(a[1]+.095)*side,.27,.84,gunwale)
        tube(a[0]+.16,top(a)+.06,(a[1]+.095)*side,.19,.21,steel)
      }
    }
  }
  box(-5.1,.72,0,.13,1.12,2.93,steel)
  box(-.26,1.77,0,5.17,1.13,2.57,paint)
  box(-.23,2.19,0,5.22,.11,2.59,trim)
  box(-.26,2.75,0,4.52,1.1,2.35,glass)
  box(-.21,3.36,0,5.28,.19,2.7,ivory)
  box(-.2,3.52,0,4.6,.15,2.32,paint)
  for(const s of [-1,1]){
    box(-.27,1.94,1.293*s,4.91,.126,.023,ivory)
    box(-.24,2.77,1.18*s,4.6,1.11,.052,steel)
    for(let i=0;i<4;i++) {
      const x=-1.95+i*1.127
      box(x,2.764,1.21*s,1.027,.89,.029,0x3f6374)
      box(x,2.69,1.227*s,1.03,.69,.014,0x223e4b)
    }
    for(const x of [-2.55,2.03]){
      box(x,2.74,1.14*s,.18,1.09,.17,trim)
      rail([x,2.25,1.18*s],[x+.31*Math.sign(x),3.31,1.18*s],.092,trim)
    }
    box(-.37,3.68,.88*s,.44,.19,.26,steel)
    box(-.37,3.78,.88*s,.281,.122,.23,s<0?0x2d9561:0xbd4434)
    box(-3.28,1.57,.84*s,.71,.47,.7,steel)
    box(-3.28,1.86,.84*s,.74,.13,.73,ivory)
    box(-5.19,1.12,.71*s,.72,.68,.61,gunwale)
    box(-5.16,1.47,.71*s,.74,.098,.64,steel)
    const ring=new T.TorusGeometry(.348,.081,7,24)
    batch.add(ring,0xe35a22,-2.59,2.139,1.385*s,1,1,1)
    for(const sign of [1,-1]){
      box(-2.59+.35*sign,2.14,1.385*s,.17,.158,.18,ivory)
      box(-2.59,2.14+.35*sign,1.385*s,.157,.17,.18,ivory)
    }
    tube(3.82,1.99,.6*s,.13,.52,steel)
    tube(3.82,2.25,.6*s,.198,.07,ivory)
    rail([-.76,3.6,s*.66],[-1.34,4.89,s*.31],.084,steel)
    rail([-1.34,4.78,s*.31],[-1.46,5.39,s*.16],.052)
  }
  box(2.018,2.73,0,.128,1.09,.1,trim)
  tube(-.34,3.88,0,.32,.63,steel)
  box(-.34,4.19,0,1.47,.17,.29,ivory)
  box(-1.38,4.9,0,.231,.097,1.33,ivory)
  tube(-1.44,5.43,0,.095,1.11,steel)
  tube(-1.44,5.99,0,.185,.25,0xcb6934)
  tube(-1.74,4.21,.76,.034,1.84,gunwale)
  tube(-1.78,4.05,-.76,.032,1.63,steel)
  return batch.mesh(shoreMaterial(noise))
}

// Rock and harbor steel share one indexed draw and the sky's noise map.
// Folded strata, stony outcrops and tidal staining are in world units.
export function shoreMaterial(noise) {
  const mat=new T.MeshLambertMaterial({fog:false})
  mat.userData.coast=true
  mat.onBeforeCompile=shader=>{
    const vars='varying vec3 coastWorld; varying float shore;\n'
    shader.vertexShader=vars+'attribute float stone;\n'+shader.vertexShader.replace(
      '#include <begin_vertex>','#include <begin_vertex>\ncoastWorld=position; shore=stone;')
    shader.uniforms.bedrock={value:noise}
    shader.uniforms.seaFog={value:new T.Color(0xa9bec4)}
    shader.fragmentShader=vars+`
        uniform sampler2D bedrock;
        uniform vec3 seaFog;
        float grain(vec2 p){return texture2D(bedrock,p/256.).r;}
      `+shader.fragmentShader.replace('#include <color_fragment>',`
        #include <color_fragment>
        vec3 c=coastWorld;
        vec2 q=vec2(c.x*.732+c.z*.861,c.y+.154*c.x-.167*c.z);
        q.x+=.56*sin(c.z*.54+c.x*.15+c.y*.11)+.19*grain(c.yz*.97);
        q.y+=.97*grain(c.xz*.77)+.66*grain(c.xy*.98)+.25*grain(c.zy*2.23);
        float chips=grain(q*10.4);
        float stains=grain(q*vec2(4.35,.78));
        if(shore>.5) {
          float beds=grain(q*vec2(.72,.39))*.43+grain(q*vec2(1.73,3.8))*.33
            +.16*grain(q*vec2(.95,11.14))+.08*chips;
          float vein=smoothstep(.57,.77,beds+.12*(stains-.5));
          float splits=smoothstep(.15,.43,stains*.71+.29*chips);
          float moss=smoothstep(.36,.65,grain(c.xz*.49)+.12*stains-.067*c.y);
          diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.054,.096,.059),moss*.83);
          diffuseColor.rgb*=.39+beds*.47+chips*.41+stains*.18;
          diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.26,.24,.20),vein*.62);
          diffuseColor.rgb*=.46+.61*splits;
          diffuseColor.rgb*=.37+.63*smoothstep(-.47,.33,c.y-.38*stains);
          float spray=1.-smoothstep(.0,.24,abs(c.y+.57+.17*chips));
          diffuseColor.rgb+=vec3(.067,.082,.083)*spray;
        } else {
          if(diffuseColor.b>diffuseColor.r*1.98 && diffuseColor.g>diffuseColor.r*1.62) {
            float glass=grain(c.xy*vec2(1.7,.8))*.65+grain(c.zy*vec2(2.,.6))*.35;
            float shine=.3+smoothstep(.15,.81,glass)+smoothstep(.5,1.,abs(normalize(vViewPosition).z));
            diffuseColor.rgb*=shine;
          }
          float stain=smoothstep(.41,.84,.4*stains+.35*chips+.25*grain(q*.99));
          diffuseColor.rgb*=.79+.31*chips+.18*stains;
          diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.085,.046,.029),stain*.32);
        }
      `).replace('#include <colorspace_fragment>',`
        // Apply haze in linear light on both the canvas and the cached surface.
        float mist=smoothstep(23.,123.,length(vViewPosition));
        float bank=1.-smoothstep(-3.,18.,coastWorld.y);
        float haze=(mist*.61+.079*bank)*(.14+.86*shore);
        float distanceFog=smoothstep(19.,140.,vViewPosition.z);
        gl_FragColor.rgb=mix(gl_FragColor.rgb,seaFog,1.-(1.-haze)*(1.-distanceFog));
        #include <colorspace_fragment>
      `)
  }
  return mat
}
