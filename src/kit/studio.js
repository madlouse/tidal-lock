import * as T from 'three'
import { createLevel } from '../level.js'
import { operator, component } from './pose.js'
import { fabricMap, capturePort, finishMaterial } from './surface.js'
import { radialMap } from './effects.js'

const {sin,cos}=Math
const {clamp,lerp,smoothstep:smooth}=T.MathUtils

// Render the port once, then sample its sky, steel and reflected light through
// the same probe as the visor. Keep the distant dock out of focus.
function backdrop(probe) {
  const material=new T.ShaderMaterial({
    uniforms:{pier:{value:probe.texture},heading:{value:0}},
    depthWrite:false,depthTest:false,
    vertexShader:`
      varying vec2 tex;
      void main(){
        tex=uv;
        gl_Position=vec4(position.xy,1.,1.);
      }
    `,
    fragmentShader:`
      varying vec2 tex;
      uniform samplerCube pier;
      uniform float heading;
      void main(){
        vec2 p=tex-.5;
        vec3 ray=normalize(vec3(p.x*1.41,p.y*.89+.15,-1.));
        float h=.24+heading*.13;
        ray.xz=mat2(cos(h),sin(h),-sin(h),cos(h))*ray.xz;
        vec3 port=textureLod(pier,ray,2.8).rgb;
        float halo=pow(max(0.,1.-length((p-vec2(.025,.11))*vec2(1.45,.96))),2.);
        float vignette=1.-smoothstep(.18,.8,length(p*vec2(1.35,1.)));
        vec3 bg=mix(port,vec3(dot(port,vec3(.2,.6,.2))),.7)*vec3(.07,.13,.153);
        bg=(bg+vec3(.012,.024,.03)+halo*vec3(.115,.18,.195))*(.18+.82*vignette);
        bg+=vec3(.28,.099,.025)*pow(max(0.,1.-distance(p,vec2(.37,.1))),8.);
        gl_FragColor=vec4(bg,1.);
        #include <colorspace_fragment>
      }
    `
  })
  const mesh=new T.Mesh(new T.PlaneGeometry(2,2),material)
  mesh.frustumCulled=false
  mesh.renderOrder=-5
  return mesh
}

export function studio(renderer,parts,low=false) {
  const scene=new T.Scene()
  const port=createLevel(scene,true)
  port.update(0,new Set(),0)
  const probe=capturePort(renderer,scene,low)
  port.dispose()
  const camera=new T.PerspectiveCamera(32,1,.018,70)
  renderer.toneMapping=T.ACESFilmicToneMapping
  renderer.toneMappingExposure=1.18
  const sky=backdrop(probe)
  const map=fabricMap(),contact=radialMap()
  const human=finishMaterial(map,{human:true,probe})
  const watch=finishMaterial(map,{probe})
  const characters=[operator(parts,human,true),operator(parts,watch,false)]
  const rifle=new T.Group()
  const [,mag,slide]=['Carbine','Magazine','Slide'].map(name=>component(parts,human,rifle,name))
  const roots=[...characters.map(f=>f.root),rifle]
  const ambient=new T.HemisphereLight(0xd4edff,0x9c7e63,1.14)
  const key=new T.DirectionalLight(0xd5edff,3.75)
  key.position.set(-2.75,4.82,-2.14)
  const edge=new T.DirectionalLight(0xffb266,5.7)
  edge.position.set(1.6,1.2,1.07)
  const fill=new T.DirectionalLight(0xb8e3f7,.99)
  fill.position.set(2,1,-4)
  const shade=new T.Mesh(new T.PlaneGeometry(1.23,1.14),new T.MeshBasicMaterial({
    color:0x010304,map:contact,transparent:true,depthWrite:false,opacity:.83,
  }))
  shade.rotation.x=-Math.PI*.5
  scene.add(sky,...roots,shade,ambient,key,edge,fill)
  if(!low) {
    renderer.shadowMap.enabled=true
    renderer.shadowMap.type=T.PCFShadowMap
    key.castShadow=true
    key.shadow.mapSize.set(1024,1024)
    Object.assign(key.shadow.camera,{left:-1.25,right:1.25,top:1.25,bottom:-1.25,near:.5,far:12})
    key.shadow.camera.updateProjectionMatrix()
    key.shadow.normalBias=.0023
    key.shadow.bias=-.00008
    scene.add(key.target)
    for(const root of roots)root.traverse(node=>{if(node.isMesh)node.castShadow=true})
  }
  const actor={id:0,x:0,z:0,hp:100,pitch:0,yaw:0,intent:'patrol',target:null}
  let selected=0, yaw=-1.02, pitch=.045, zoom=1, aim=false, reload=0
  const select=i=>{
    selected=i
    actor.id=i?2:0
    yaw=i===2?-1.32:i?-.54:-1.02
    pitch=i===2?.174:.045
    zoom=1
    aim=false
    reload=0
  }
  const rotate=(x,y)=>{
    yaw+=x
    pitch=clamp(pitch+y,-.47,.74)
  }
  const magnify=step=>{zoom=clamp(zoom*step,.45,1.82)}
  function draw(t,dt,aspect) {
    const gun=selected===2
    roots.forEach((o,i)=>{o.visible=i===selected})
    const r=reload?1-reload/1.6:0
    const pull=smooth(r,.18,.4)-smooth(r,.53,.76)
    if(gun){
      mag.position.set(-.033*pull,-.142*pull,-.04*pull)
      slide.position.z=(smooth(r,.73,.8)-smooth(r,.83,.9))*.056
    }else{
      actor.ads=aim
      actor.intent=aim?'hold':'patrol'
      actor.target=aim?0:null
      actor.reload=reload
      characters[selected].update(dt,t,actor)
    }
    reload=Math.max(0,reload-dt)
    shade.visible=!gun
    const framing=smooth(zoom,.45,1)
    // Reframe the entire kit on portrait screens. Leave the boots and muzzle
    // clear of the caption and controls until the user chooses to zoom in.
    const narrow=1-smooth(aspect,.54,1)
    const focus=lerp(framing,smooth(zoom,.89,1.58),narrow)
    const y=gun?-.119-.052*pull:lerp(.936,1.395,focus)+.212*Math.max(0,zoom-1)
    const z=gun?-.13:-.092*framing-.084*narrow
    key.target.position.y=y
    const radius=(gun?1.21:1.94)/zoom*Math.max(1,(gun?1.66:.88+.37*narrow)/aspect)
    const radiusXZ=radius*cos(pitch)
    camera.aspect=aspect
    camera.position.set(sin(yaw)*radiusXZ,y+radius*sin(pitch),z-cos(yaw)*radiusXZ)
    camera.lookAt(0,y,z)
    camera.updateProjectionMatrix()
    sky.material.uniforms.heading.value=yaw
    renderer.render(scene,camera)
  }
  function dispose() {
    for(const geo of Object.values(parts))geo.dispose()
    for(const obj of [sky,shade]) {
      obj.geometry.dispose()
      obj.material.dispose()
    }
    for(const r of [map,contact,probe,human,watch,key.shadow])r.dispose()
    scene.clear()
  }
  return {select,rotate,magnify,draw,dispose,
    aim(value){aim=value},reload(){reload=1.6},reset(){select(selected)}}
}
