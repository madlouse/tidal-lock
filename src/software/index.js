import * as T from 'three'
import { PORT_EYE } from '../kit/surface.js'
import { rasterBuffers } from './buffers.js'

// Keep the native WebGL path for a GPU. With only a software adapter,
// rasterize the opaque meshes locally. WebGL still receives color and
// depth for every pixel before it draws the actual effects and glass.
export async function softwareLayer(renderer,scene,camera){
  const {wasm,table,alloc,attributes}=await rasterBuffers(refresh)
  let data,uniforms
  const N=768
  const colorMap=new T.DataTexture(null,1,1)
  const depthMap=new T.DataTexture(null,1,1,T.RedFormat,T.FloatType)
  function refresh(){
    data=wasm.memory.buffer
    uniforms=table(0,64,Float32Array)
    colorMap.image.data=table(1,4*N*N,Uint8Array)
    depthMap.image.data=table(2,N*N,Float32Array)
    colorMap.needsUpdate=depthMap.needsUpdate=true
  }
  refresh()
  const geometry=new T.PlaneGeometry(2,2)
  function surface(color,depth){
    const pane=new T.Mesh(geometry,new T.ShaderMaterial({
      uniforms:{pixels:{value:color},inverseZ:{value:depth},projection:{value:new T.Vector2()}},
      vertexShader:'void main(){gl_Position=vec4(position.xy,0.,1.);}',
      fragmentShader:`
        uniform sampler2D pixels,inverseZ;
        uniform vec2 projection;
        void main(){
          ivec2 p=ivec2(gl_FragCoord.xy);
          float r=texelFetch(inverseZ,p,0).r;
          gl_FragDepth=r>0.?dot(projection,vec2(1.,r)):1.;
          gl_FragColor=texelFetch(pixels,p,0);
        }
      `
    }))
    pane.frustumCulled=false
    return pane
  }
  const quad=surface(colorMap,depthMap)
  const paint=new WeakMap()
  function texture(map){
    if(!map)return 0
    if(paint.has(map))return paint.get(map)
    const n=map.image.width
    if(map.image.height!==n || !(n>1 && n<=2048))throw Error('Incompatible paint texture')
    const ptr=alloc(Math.ceil(4*n*n*4/3))
    const surface=typeof OffscreenCanvas==='function'?new OffscreenCanvas(n,n):document.createElement('canvas')
    surface.width=surface.height=n
    const ctx=surface.getContext('2d',{willReadFrequently:true})
    let offset=ptr
    for(let size=n;size>=2;size>>=1){
      ctx.clearRect(0,0,size,size)
      ctx.drawImage(map.image,0,0,size,size)
      new Uint8Array(data,offset,size*size*4).set(ctx.getImageData(0,0,size,size).data)
      offset+=size*size*4
    }
    paint.set(map,ptr)
    return ptr
  }
  const types={enamel:1,metal:2,coast:3,road:4,player:6,sentry:7,raider:8,marksman:9,held:10}
  const groups=Array.from({length:11},()=>[])
  const fixed=Array.from({length:6},()=>[])
  const previous=new T.Matrix4()
  const stationary=new T.Vector3(),lastLook=new T.Vector3()
  const look=new T.Vector3()
  let lens
  const skip=[],frustum=new T.Frustum(),view=new T.Matrix4(),size=new T.Vector2()
  let kit=null,sky=false
  function collect(o){
    if(!o.isMesh || !o.material.visible)return
    const mat=o.material,m=mat.userData
    if(m.skyNoise){
      if(!sky){
        table(5,65536,Uint8Array).set(m.skyNoise.image.data)
        const canvas=typeof OffscreenCanvas==='function'?new OffscreenCanvas(2048,576):document.createElement('canvas')
        canvas.width=2048;canvas.height=576
        const ctx=canvas.getContext('2d')
        ctx.drawImage(mat.uniforms.overcast.value.image,0,0,2048,576)
        table(8,2048*576*4,Uint8Array).set(ctx.getImageData(0,0,2048,576).data)
      }
      sky=true
      skip.push(o)
      return
    }
    const id=types[m.software || (m.coast?'coast':'')]
    if(!id || o.name==='Mooring lines' || m.pilot)return
    skip.push(o)
    if(o.frustumCulled && !o.userData.fixed && !frustum.intersectsObject(o))return
    if(!kit && m.kit){
      kit=m.kit
      table(6,4*65536,Uint8Array).set(kit.map.image.data)
    }
    if(o.userData.fixed)fixed[id].push(o)
    else groups[id].push(o)
  }
  function draw(id,list=groups[id],keep=false,startAt=0,end=list.length){
    for(let i=startAt;i<end;i++){
      const o=list[i]
      const mat=o.material
      const {ptr,index,v,count}=attributes(o.geometry)
      const tex=texture(mat.map)
      o.matrixWorld.toArray(uniforms,32)
      mat.color.toArray(uniforms,48)
      if(id===10){
        uniforms[51]=mat.userData.focus.value
        mat.userData.pupil.value.toArray(uniforms,52)
        uniforms[55]=mat.userData.sunShade?.value||0
      }
      // Shared equipment can expose just the lit part of a display.
      // Keep its full, immutable index buffer resident between draws.
      const range=o.geometry.drawRange
      const start=range.start,n=Math.min(range.count,count-start)
      if(n>0)wasm.draw(id,ptr,v,index+start*4,n,tex,mat.map?.image.width||0)
    }
    if(!keep)list.length=0
  }
  // Preserve the normal draw order and group contiguous meshes by
  // guard. A scope or nearby figure can outgrow the scratch tile.
  const center=new T.Vector3()
  function guard(mesh){
    while(mesh && mesh.name!=='Guard')mesh=mesh.parent
    return mesh
  }
  function drawFigures(id,w,h){
    const list=groups[id]
    if(!list.length)return
    const fy=h*.5*camera.projectionMatrix.elements[5]
    const fx=w*.5*camera.projectionMatrix.elements[0]
    const inverse=camera.matrixWorldInverse
    for(let i=0;i<list.length;){
      const root=guard(list[i])
      let end=i+1
      while(end<list.length && guard(list[end])===root)end++
      let tiled=false
      if(root && -center.setFromMatrixPosition(root.matrixWorld).applyMatrix4(inverse).z>fy*.034){
        let l=w,r=0,b=h,t=0,front=Infinity
        for(let j=i;j<end;j++){
          const mesh=list[j]
          if(!mesh.geometry.boundingSphere)mesh.geometry.computeBoundingSphere()
          const ball=mesh.geometry.boundingSphere
          center.copy(ball.center).applyMatrix4(mesh.matrixWorld).applyMatrix4(inverse)
          const radius=ball.radius*mesh.matrixWorld.getMaxScaleOnAxis()
          const z=-center.z
          if(z<=radius+camera.near){front=0;break}
          front=Math.min(front,z-radius)
          const x=w*.5+fx*center.x/z,y=h*.5+fy*center.y/z
          const dx=fx*radius*(1+Math.abs(center.x/z))/(z-radius)
          const dy=fy*radius*(1+Math.abs(center.y/z))/(z-radius)
          l=Math.min(x-dx,l);r=Math.max(x+dx,r)
          b=Math.min(y-dy,b);t=Math.max(y+dy,t)
        }
        l=Math.max(0,Math.floor(l));r=Math.min(w,Math.ceil(r))
        b=Math.max(0,Math.floor(b));t=Math.min(h,Math.ceil(t))
        if(front>camera.near){
          if(wasm.behindCover(l,b,r-l,t-b,front)){
            i=end
            continue
          }
          tiled=wasm.beginFigure(l,b,r-l,t-b)
        }
      }
      draw(id,list,true,i,end)
      if(tiled)wasm.endFigure()
      i=end
    }
    list.length=0
  }
  // Reflect the same, empty port as the hardware path into the visors.
  // Rasterize just its fixed elements, before any characters are added.
  scene.updateMatrixWorld()
  scene.fog.color.toArray(uniforms,24)
  scene.traverseVisible(collect)
  const booth=new T.CubeCamera(.15,360)
  booth.position.set(...PORT_EYE)
  booth.updateMatrixWorld()
  booth.coordinateSystem=T.WebGLCoordinateSystem
  booth.updateCoordinateSystem()
  const faces=[]
  for(const [i,eye] of booth.children.entries()){
    eye.matrixWorld.toArray(uniforms)
    const m=eye.projectionMatrix.elements
    uniforms[16]=m[0];uniforms[17]=m[5]
    uniforms[18]=eye.near;uniforms[19]=eye.far
    scene.fog.color.toArray(uniforms,24)
    wasm.begin(64,64)
    for(let j=1;j<=4;j++)draw(j,fixed[j],true)
    wasm.background()
    const cube=table(7,6*64*64*4,Uint8Array),srgb=table(4,256,Float32Array)
    for(let k=0;k<16384;k++)cube[i*16384+k]=Math.round(255*srgb[colorMap.image.data[k]])
    faces.push(new T.DataTexture(cube.slice(i*16384,(i+1)*16384),64,64))
  }
  for(const list of [...groups,...fixed])list.length=0
  skip.length=0
  // Preserve the probe on a mid-session fallback, independently of
  // the growable scratch memory. The actor materials own this texture.
  const textureCube=new T.CubeTexture(faces)
  textureCube.needsUpdate=true
  // Shade the static shore with the same mesh and light as the player
  // sees. The launch, lines and sky still draw over this depth buffer.
  function shore(mesh){
    const len=256*256
    const at=alloc(8*len)
    const color=new T.DataTexture(null,1,1)
    color.colorSpace=T.SRGBColorSpace
    const depth=new T.DataTexture(null,1,1,T.RedFormat,T.FloatType)
    const panel=surface(color,depth)
    panel.renderOrder=-10
    const last=new T.Matrix4(),clip=new T.Matrix4()
    const {ptr,index,v,count}=attributes(mesh.geometry)
    panel.onBeforeRender=(gpu,scene,eye)=>{
      const {width:w,height:h}=gpu.getRenderTarget()
      clip.multiplyMatrices(eye.projectionMatrix,eye.matrixWorldInverse)
      const resize=w!==color.image.width || h!==color.image.height
      // A heap growth detaches both views, even for a stationary eye.
      const detached=color.image.data?.buffer!==data
      if(!resize && !detached && last.equals(clip))return
      if(resize)for(const tex of [color,depth]){
        tex.dispose()
        tex.image.width=w
        tex.image.height=h
      }
      eye.matrixWorld.toArray(uniforms)
      const m=eye.projectionMatrix.elements
      uniforms[16]=m[0];uniforms[17]=m[5]
      uniforms[18]=eye.near;uniforms[19]=eye.far
      mesh.matrixWorld.toArray(uniforms,32)
      mesh.material.color.toArray(uniforms,48)
      wasm.reflectCoast(w,h,at,at+len*4,ptr,v,index,count)
      if(resize || detached){
        color.image.data=new Uint8Array(data,at,w*h*4)
        depth.image.data=new Float32Array(data,at+len*4,w*h)
      }
      color.needsUpdate=depth.needsUpdate=true
      panel.material.uniforms.projection.value.set((1-m[10])*.5,m[14]*.5)
      last.copy(clip)
    }
    return {panel,dispose(){
      color.dispose()
      depth.dispose()
      panel.material.dispose()
    }}
  }
  function composite(){
    renderer.autoClear=true
    renderer.render(quad,camera)
    renderer.autoClear=false
    renderer.render(scene,camera)
  }
  return {
    shore,
    probe:{texture:textureCube,dispose:()=>textureCube.dispose()},
    render(prime){
      scene.updateMatrixWorld()
      camera.updateMatrixWorld()
      frustum.setFromProjectionMatrix(view.multiplyMatrices(camera.projectionMatrix,camera.matrixWorldInverse))
      scene.traverseVisible(collect)
      renderer.getDrawingBufferSize(size)
      const w=size.x,h=size.y
      const resize=w!==colorMap.image.width || h!==colorMap.image.height
      const repeat=!resize && view.equals(previous)
      // A burst can move the view every frame without moving the eye.
      // Once the zoom settles, keep a fresh static projection for small
      // rotations, even while the weapon is still returning to centre.
      look.setFromMatrixColumn(camera.matrixWorld,2)
      const hold=repeat || (!resize && lens===camera.fov && stationary.equals(camera.position) &&
        lastLook.distanceToSquared(look)<.0004)
      lens=camera.fov
      stationary.copy(camera.position)
      lastLook.copy(look)
      if(!repeat)previous.copy(view)
      if(resize){
        for(const map of [colorMap,depthMap]){
          map.dispose()
          map.image.width=w;map.image.height=h
        }
      }
      camera.matrixWorld.toArray(uniforms)
      const m=camera.projectionMatrix.elements
      uniforms[16]=m[0];uniforms[17]=m[5]
      uniforms[18]=camera.near;uniforms[19]=camera.far
      if(kit?.flash)kit.flash.toArray(uniforms,20)
      scene.fog.color.toArray(uniforms,24)
      wasm.begin(w,h)
      if(wasm.restoreDock(repeat)){
        for(const list of fixed)list.length=0
      }else{
        if(hold)wasm.expand()
        for(let i=1;i<=5;i++)draw(i,fixed[i])
        if(hold)wasm.storeDock()
      }
      for(let i=1;i<=6;i++)draw(i)
      for(let i=7;i<=9;i++)drawFigures(i,w,h)
      wasm.skyline()
      draw(10)
      wasm.resolveDock()
      wasm.edges()
      quad.material.uniforms.projection.value.set((1-m[10])*.5,m[14]*.5)
      colorMap.needsUpdate=depthMap.needsUpdate=true
      // The two presentation passes share the same opaque colour and depth,
      // so warming WebGL never advances the dock cache or the simulation.
      for(const o of skip)o.layers.disable(0)
      try{
        if(prime){
          const release=prime()
          try{composite()}finally{release()}
        }
        composite()
      }finally{
        for(const o of skip)o.layers.enable(0)
        skip.length=0
        renderer.autoClear=true
      }
    },
    dispose(){
      colorMap.dispose()
      depthMap.dispose()
      quad.material.dispose()
      quad.geometry.dispose()
    }
  }
}
