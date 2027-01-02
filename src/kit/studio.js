import * as T from 'three'
import { models } from './catalog.js'
import { createLevel } from '../level.js'
import { operator, component } from './pose.js'
import { fabricMap, capturePort, finishMaterial } from './surface.js'
import { weapon, WEAPON_BY_ROLE } from '../weapons.js'
import { radialMap } from './effects.js'

const {sin,cos}=Math
const {clamp,lerp,smoothstep:smooth}=T.MathUtils

// Render the port once, then sample its sky, steel and reflected light through
// the same probe as the visor. Keep the distant dock out of focus.
function backdrop(probe) {
  const material=new T.ShaderMaterial({
    uniforms:{pier:{value:probe.texture},heading:{value:0},aspect:{value:1},blur:{value:probe.width<128?.65:1.64}},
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
      uniform float heading,aspect,blur;
      void main(){
        vec2 p=tex-.5;
        vec3 ray=normalize(vec3(p.x*.89*aspect,p.y*.89+.24,-1.));
        float h=-.34+.061*sin(heading);
        ray.xz=mat2(cos(h),sin(h),-sin(h),cos(h))*ray.xz;
        vec3 port=textureLod(pier,ray,blur).rgb;
        float vignette=1.-smoothstep(.18,.8,length(p*vec2(1.35,1.)));
        float high=smoothstep(.3,.73,tex.y);
        float key=pow(max(0.,1.-distance(p,vec2(-.065,.25))),1.68);
        float side=pow(max(0.,1.-distance(p,vec2(.398,.126))),4.7);
        float luma=dot(port,vec3(.216,.688,.096));
        vec3 light=vec3(.139,.257,.31)*mix(vec3(luma),port,.57)*mix(.55,1.56,high);
        vec3 bg=vec3(.004,.011,.015)+light+vec3(.061,.137,.15)*key+vec3(.345,.144,.048)*side;
        gl_FragColor=vec4(bg*(.29+.71*vignette),1.);
        #include <colorspace_fragment>
      }
    `
  })
  const mesh=new T.Mesh(new T.PlaneGeometry(2,2),material)
  mesh.frustumCulled=false
  mesh.renderOrder=-5
  return mesh
}

// Used by the authoring tool and as a fallback if the cube is unavailable.
export function createStudioProbe(renderer,low,skyImage) {
  const scene=new T.Scene()
  const port=createLevel(scene,true,false,skyImage)
  try{
    port.update(0,new Set(),0)
    return capturePort(renderer,scene,low)
  }finally{port.dispose()}
}

export function studio(renderer,parts,low=false,initial='ar',light={}) {
  const scene=new T.Scene()
  const probe=light.probe||createStudioProbe(renderer,low,light.sky)
  const camera=new T.PerspectiveCamera(32,1,.018,70)
  renderer.toneMapping=T.ACESFilmicToneMapping
  const sky=backdrop(probe)
  const map=fabricMap(),contact=radialMap()
  const rig={probe,finish:light.finish,studio:true}
  const human=finishMaterial(map,{...rig,human:true})
  const watch=finishMaterial(map,rig)
  const raider=finishMaterial(map,{...rig,role:'raider'})
  const marksman=finishMaterial(map,{...rig,role:'marksman'})
  const cloth={sentry:watch,raider,marksman,signal:watch}
  const characters=models.map(({role,gun})=>gun?null:operator(parts,role?cloth[role]:human,!role))
  const rifle=new T.Group()
  const [body,mag,slide]=['Carbine','Magazine','Slide'].map(name=>component(parts,human,rifle,name))
  const roots=[rifle,...characters.filter(Boolean).map(f=>f.root)]
  const ambient=new T.HemisphereLight(0xd4edff,0x9c7e63)
  const key=new T.DirectionalLight(0xd5edff)
  const edge=new T.DirectionalLight(0xffb266,7.1)
  const fill=new T.DirectionalLight(0xb8e3f7)
  // A low rim separates the radio and helmet from the gantry. A bare
  // receiver gets a wider key so that the engraved side stays readable.
  function lightRig(gun,side){
    ambient.intensity=gun?1.04:.91
    renderer.toneMappingExposure=gun?1.132:1.025
    key.intensity=gun?3.72:3.23
    fill.intensity=light.finish?(gun?.82:.52):(gun?.98:.695)
    key.position.set((gun?2.87:2.09)*side,gun?4.82:4.4,gun?-1.07:.648)
    edge.position.set(-.48*side,.984,1.43)
    fill.position.set(-2*side,1,-4)
  }
  const shade=new T.Mesh(new T.PlaneGeometry(1.23,1.14),new T.MeshBasicMaterial({
    color:0x010304,map:contact,transparent:true,depthWrite:false,opacity:.83,
  }))
  shade.rotation.x=-Math.PI*.5
  scene.add(sky,...roots,shade,ambient,key,edge,fill)
  let painter=light.painter,revision=0
  if(painter)scene.add(painter.quad)
  if(!low && !painter) {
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
  let selected=0, yaw, pitch, zoom, aim=false, reload=0
  const select=i=>{
    revision++
    selected=i
    const model=models[i],{role,gun}=model
    actor.id=role?2:0
    actor.role=role
    actor.weapon=gun||WEAPON_BY_ROLE[role]||initial
    if(gun){
      const name=weapon(gun).model
      body.geometry=parts[name]
      slide.geometry=parts[gun==='ar'?'Slide':name+'Action']
      mag.geometry=parts[gun==='ar'?'Magazine':name+'Mag']
    }
    yaw=gun?-1.39:model.yaw
    pitch=gun?.165:model.pitch??-.104
    lightRig(gun,Math.sign(yaw))
    zoom=1
    aim=false
    reload=0
    if(!gun){
      // The software viewer can paint a single still. Settle an old aim
      // even if the tab is revisited before the previous action ends.
      Object.assign(actor,{ads:false,target:null,intent:'patrol',reload:0})
      characters[i].update(2,0,actor)
    }
  }
  select(0)
  const rotate=(x,y)=>{
    yaw+=x
    pitch=clamp(pitch+y,-.47,.74)
  }
  const magnify=step=>{zoom=clamp(zoom*step,.45,1.82)}
  // The title and both control strips occupy different heights after
  // rotation or a font change. Centre on the actual uncovered rectangle.
  let room=.79,shift=.025
  function fit(top,bottom) {
    revision++
    room=clamp(1-top-bottom,.22,1)
    shift=(bottom-top)*.5
  }
  function draw(t,dt,aspect,pass='still') {
    const {gun}=models[selected],long=actor.weapon==='sr'
    const root=gun?rifle:characters[selected].root
    for(const o of roots)o.visible=o===root
    const r=reload?1-reload/weapon(actor.weapon).reload:0
    const pull=smooth(r,.18,.4)-smooth(r,.53,.76)
    if(gun){
      mag.position.set(-.033*pull,-.142*pull,-.04*pull)
      slide.position.z=(smooth(r,.73,.8)-smooth(r,.83,.9))*(long?.085:gun==='smg'?.035:.056)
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
    const narrow=1-smooth(aspect,.87,1.13)
    const focus=lerp(framing,smooth(zoom,.89,1.58),narrow)
    const relay=actor.role==='signal',patrol=actor.role==='sentry'||relay
    const rest=relay?1.424:patrol?1.397:selected||long?1.364:1.411
    const y=gun?(gun==='smg'?-.133:-.119)-.052*pull:lerp(.871,rest,focus)+.212*Math.max(0,zoom-1)
    const shoulder=relay?.249:patrol?.337:actor.weapon==='smg'?.209:long?.454:.315
    const centre=lerp(shoulder,.083,smooth(zoom,1,1.6))
    const z=gun?(long?-.25:gun==='smg'?-.042:-.13):-centre*framing-.054*narrow
    key.target.position.y=y
    const size=gun?(long?1.42:gun==='smg'?1.02:1.21):long?2.24:2
    const spread=long?1.54:patrol?1.57:actor.weapon==='smg'?1.32:1.41
    // At low ready the long muzzle swings below the elbow. Reserve that
    // space as well as the extra width of the raised rifle.
    const halfBody=Math.max(size,(long?1.945:relay?1.995:1.64)/room,size*spread/aspect)
    const fullBody=Math.max(3.34/room+.67,(long?3.04:2.62)/aspect)
    const radius=(gun?size*Math.max(1,1.66/aspect,.58/room):lerp(halfBody,fullBody,narrow))/zoom
    const radiusXZ=radius*cos(pitch)
    camera.setViewOffset(aspect,1,0,shift,aspect,1)
    camera.position.set(sin(yaw)*radiusXZ,y+radius*sin(pitch),z-cos(yaw)*radiusXZ)
    camera.lookAt(0,y,z)
    sky.material.uniforms.aspect.value=aspect
    sky.material.uniforms.heading.value=yaw
    if(painter)return paintFrame(root,pass,revision)
    renderer.render(scene,camera)
    return true
  }
  async function paintFrame(root,pass,version){
    try{
      await painter.paint(renderer,scene,camera,root,models[selected],map,ambient,key,edge,fill,pass)
      root.visible=false
    }catch{
      if(!painter)return false
      // Keep the original scene available on worker or WASM failure.
      scene.remove(painter.quad)
      painter.dispose()
      painter=null
    }
    // A tab change or orientation change invalidates the pending picture.
    if(version!==revision)return false
    renderer.render(scene,camera)
    return true
  }
  function dispose() {
    revision++
    for(const geo of Object.values(parts))geo.dispose()
    for(const obj of [sky,shade]) {
      obj.geometry.dispose()
      obj.material.dispose()
    }
    for(const r of [map,contact,probe,human,watch,raider,marksman,key.shadow])r.dispose()
    light.finish?.dispose()
    painter?.dispose()
    painter=null
    scene.clear()
  }
  return {select,rotate,magnify,fit,draw,dispose,
    get weaponId(){return models[selected].gun},
    get progressive(){return !!painter},
    aim(value){aim=value},reload(){reload=weapon(actor.weapon).reload;return reload},reset(){select(selected)}}
}
