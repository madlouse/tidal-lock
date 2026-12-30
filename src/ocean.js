import { BOUNDS } from './map.js'
import * as T from 'three'
import { reflection } from './reflection.js'
import { skySample } from './weather.js'
import { visibleTriangles } from './static-faces.js'

// Periodic, wind-biased wave spectrum. Store height and its two analytic
// derivatives together, so mip filtering damps sub-pixel ripples at range.
function windField(){
  const n=256,phase=new Float32Array(n),slope=new Float32Array(n)
  const data=new Float32Array(n*n*4),pixels=new Uint8Array(data.length)
  const tau=2*Math.PI
  let seed=1747
  const random=()=>((seed=Math.imul(seed,1664525)+1013904223>>>0)/4294967296)
  for(let i=0;i<46;i++){
    const bearing=1.24+(random()-.5)*1.76
    const k=(1.2+random())*2**(i*.092)
    const a=Math.round(k*Math.cos(bearing)),b=Math.round(k*Math.sin(bearing))
    const phi=tau*random(),amplitude=1/Math.hypot(a,b)**1.31
    for(let j=0;j<n;j++){
      phase[j]=amplitude*Math.sin(phi+j*tau/n)
      slope[j]=amplitude*Math.cos(phi+j*tau/n)
    }
    for(let z=0,p=0;z<n;z++)for(let x=0;x<n;x++,p+=4){
      const j=(z*b+x*a)&255
      data[p]+=a*slope[j]
      data[p+1]+=b*slope[j]
      data[p+2]+=phase[j]
      data[p+3]+=slope[j]
    }
  }
  for(let i=0;i<pixels.length;i++){
    const range=[29,18,64,63][i&3]
    pixels[i]=T.MathUtils.clamp(Math.round(128+data[i]*range),0,255)
  }
  const t=new T.DataTexture(pixels,n,n)
  t.wrapS=t.wrapT=T.RepeatWrapping
  t.magFilter=T.LinearFilter
  t.minFilter=T.LinearMipmapLinearFilter
  t.generateMipmaps=true
  t.needsUpdate=true
  return t
}

const surface=-1.05

// Keep the pier out of the water mesh. At street level the ocean then
// costs very little even before the opaque deck has written its depth.
function rim(){
  const g=new T.BufferGeometry()
  const p=[],ids=[]
  for(const s of [1,-1]){
    for(const [a,b,c,d] of [[-187,-BOUNDS,187,-187],[-187,BOUNDS,-BOUNDS,-BOUNDS]]){
      const i=p.length/3
      p.push(a*s,0,b*s,c*s,0,b*s,a*s,0,d*s,c*s,0,d*s)
      ids.push(i,i+1,i+2,i+2,i+1,i+3)
    }
  }
  g.setAttribute('position',new T.Float32BufferAttribute(p,3))
  g.setIndex(ids)
  return g
}

const vertex=`
  varying vec3 p;
  varying vec4 screen;
  uniform mat4 reflectedView;
  void main(){
    p=(modelMatrix*vec4(position,1.)).xyz;
    screen=reflectedView*vec4(p,1.);
    gl_Position=projectionMatrix*viewMatrix*vec4(p,1.);
  }
`
const fragment=`
  varying vec3 p;
  varying vec4 screen;
  uniform sampler2D waves;
  uniform sampler2D reflection;
  uniform float seconds;
  uniform float weight;
  ${skySample}

  void main(){
    vec2 v=p.xz;
    vec3 toEye=cameraPosition-p;
    float dist=length(toEye);
    vec3 V=toEye/dist;
    float time=seconds;
    vec4 a=texture2D(waves,v*vec2(.072,.127)-time*vec2(.018,.081))-.502;
    vec4 b=texture2D(waves,mat2(.74,.67,-.67,.74)*v*.31-time*vec2(.034,.14))-.502;
    vec4 c=texture2D(waves,v*vec2(.52,.79)+time*vec2(-.031,.23))-.502;
    vec4 d=texture2D(waves,(v*vec2(1.36,1.9)+b.xy*.11)-time*vec2(.03,.31))-.502;
    vec2 slope=a.xy*vec2(.20,.35)+mat2(.74,-.67,.67,.74)*b.xy*.29+c.xy*.24+d.xy*.19;
    slope*=1.-.71*smoothstep(15.,74.,dist);
    vec3 N=normalize(vec3(slope.x,1.,slope.y));
    vec3 R=reflect(-V,N);
    float view=smoothstep(0.,1.,max(.0,dot(V,N)));
    vec3 sky=skyColor(normalize(vec3(R.x,max(R.y,.055),R.z)));

    vec3 distortion=mat3(viewMatrix)*vec3(slope.x,0.,slope.y);
    vec2 uv=screen.xy*.5/max(.001,screen.w)+.5;
    vec2 warp=vec2(distortion.x*.065,distortion.z*.47+a.w*.029);
    uv+=warp*(.66+.65*smoothstep(5.,23.,dist));
    float edge=min(min(uv.x,1.-uv.x),min(uv.y,1.-uv.y));
    float seen=weight*smoothstep(.0,.06,edge)*step(.0,screen.w);
    vec3 reflected=texture2D(reflection,uv).rgb;
    reflected=mix(sky*.74,reflected,seen);
    float fresnel=.028+.84*pow(1.-max(0.,dot(V,N)),4.63);

    float chop=a.z+.73*b.z+.51*c.z+.22*d.z;
    float trough=smoothstep(-.53,.72,chop);
    vec3 deep=mix(vec3(.003,.019,.028),vec3(.026,.111,.115),trough);
    deep*=.74+.31*a.w+.27*b.w;
    vec3 color=mix(deep,reflected,fresnel);
    vec3 key=normalize(vec3(-37.,21.,-53.));
    float shine=max(dot(R,key),0.);
    float spec=.32*pow(shine,100.)+2.63*pow(shine,610.);
    color+=vec3(1.,.75,.434)*spec*(.33+.44*trough)*(1.-view);

    // Object-space contact darkening and a broken foam line at the
    // launch. The surrounding chop continues independently of the hull.
    vec2 local=v*sign(-v.y)+vec2(4.03,${(BOUNDS+7.6).toFixed(1)});
    vec2 boat=mat2(.951,-.31,.31,.951)*local;
    float keel=length(boat/vec2(5.43,1.84));
    float hull=smoothstep(.75,1.51,keel+a.z*.19);
    float shadow=.25+.75*hull;
    // The tied boat only displaces the short chop. Thin glancing
    // filaments are broken up by neighbouring eddies and small bubbles.
    float scallop=keel+.087*a.z+.107*b.z+.086*c.z+.043*d.z;
    float edgeWave=abs(scallop-.98);
    float bubbles=smoothstep(-.062,.48,b.w+.67*c.z+.92*d.w-.13*c.y);
    float froth=(1.-smoothstep(.005,.188,edgeWave))*bubbles;
    float crest=smoothstep(.51,.89,slope.y+.48*c.w+.73*d.z)*smoothstep(.4,.78,trough);
    // Separate sparse foam at the hull from wind-driven highlights.
    // A fine secondary ripple avoids milky flat shapes near the eye.
    float cap=texture2D(waves,v*vec2(3.41,4.92)+a.xy*.39+time*vec2(.31,-.51)).w-.502;
    float fringe=clamp(.57+1.38*cap+.89*d.z,.02,1.);
    float foam=froth*(.067+.32*trough+.188*d.y)*fringe+crest*.227;
    color=mix(color*shadow,vec3(.37,.47,.51),clamp(foam,0.,.328));
    float mist=1.-exp(-.008*max(0.,dist-18.));
    color=mix(color,vec3(.13,.217,.251)+vec3(.41,.189,.067)*pow(shine,6.),mist);
    gl_FragColor=vec4(color,1.);
    #include <colorspace_fragment>
  }
`

// A mirrored camera sees only the harbor, the sky and the two moving
// launches. No actors, HUD markers, shells or duplicate light shadows.
// One small target serves the whole inlet at both ends of the map.
export function ocean(bank,low){
  const waves=windField()
  const mirror=reflection(surface,low?256:512,.83),{probe}=mirror
  const uniforms={
    overcast:{value:bank},hasBank:{value:!!bank.image},
    seconds:{value:0},waves:{value:waves},reflectedView:{value:mirror.view},
    reflection:{value:mirror.texture},weight:{value:0}
  }
  const mat=new T.ShaderMaterial({uniforms,vertexShader:vertex,fragmentShader:fragment})
  const mesh=new T.Mesh(rim(),mat)
  mesh.position.y=surface
  mesh.renderOrder=4
  mesh.name='Inlet'
  const sources=[]
  let coast=null,plate=null
  const at=new T.Vector3()
  function reflect(renderer,camera){
    for(const [source,copy] of sources)copy.matrix.copy(source.matrixWorld)
    mirror.render(renderer,camera)
  }
  function restore(){
    if(!plate)return
    probe.remove(plate.panel)
    plate.dispose()
    plate=null
    coast.visible=true
  }
  mesh.onBeforeRender=(renderer,_,camera)=>{
    const gain=uniforms.weight
    gain.value=0
    if(!sources.length || camera.parent?.isCubeCamera || !camera.isPerspectiveCamera)return
    const x=camera.matrixWorld.elements[12],z=camera.matrixWorld.elements[14]
    if(Math.max(Math.abs(x),Math.abs(z))<25)return
    camera.getWorldDirection(at)
    const side=(p,d)=>T.MathUtils.smoothstep(Math.abs(p),25,34)*
      T.MathUtils.smoothstep(d*Math.sign(p),-.52,-.08)
    gain.value=Math.max(side(x,at.x),side(z,at.z))
    if(gain.value>0)reflect(renderer,camera)
  }
  return {
    mesh,restore,
    connect(objects,lights,filtered=null){
      for(const o of objects){
        const copy=new T.Mesh(o.geometry,o.material)
        if(o===filtered){
          // The WebGL fallback rewrites the main camera indices. Keep
          // a separate, full winding for the eye below the waterline.
          coast=copy
          const g=new T.BufferGeometry()
          for(const [name,attr] of Object.entries(o.geometry.attributes))g.setAttribute(name,attr)
          g.setIndex(o.geometry.index.clone())
          copy.geometry=g
          if(low){
            const submit=visibleTriangles(copy)
            copy.onBeforeRender=(_,__,eye)=>submit(eye)
          }
        }
        copy.frustumCulled=o.frustumCulled
        copy.matrixAutoUpdate=false
        probe.add(copy)
        sources.push([o,copy])
      }
      for(const light of lights){
        const copy=light.clone()
        copy.castShadow=false
        probe.add(copy)
      }
    },
    // The usual spawn faces inland. Prepare both the launch and the
    // headland now, before the first sprint to either extraction point.
    prepare(renderer,raster){
      if(coast && raster){
        plate=raster()
        probe.add(plate.panel)
        coast.visible=false
      }
      const eye=new T.PerspectiveCamera(70,16/9,.025,480)
      eye.position.set(0,1.6,-28)
      eye.updateMatrixWorld()
      reflect(renderer,eye)
    },
    update(time){uniforms.seconds.value=time},
    dispose(){
      restore()
      coast?.geometry.dispose()
      mirror.dispose()
      waves.dispose()
      sources.length=0
    }
  }
}
