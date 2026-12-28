import * as T from 'three'

// Only on software adapters. Reuse both color and depth of stationary opaque
// harbor geometry. No actors, doors, beacons, effects or weapon in this pass.
// Moving the camera, zooming and resizing invalidate the saved projection.
export function backdrop(renderer,level,scene,camera) {
  const layer=1
  level.separateBackdrop(layer)
  const target=new T.WebGLRenderTarget(1,1,{
    colorSpace:T.SRGBColorSpace,
    depthTexture:new T.DepthTexture(1,1),
    minFilter:T.NearestFilter,magFilter:T.NearestFilter
  })
  const quad=new T.Mesh(new T.PlaneGeometry(2,2),new T.ShaderMaterial({
    uniforms:{plate:{value:target.texture},depth:{value:target.depthTexture}},
    vertexShader:'void main(){gl_Position=vec4(position.xy,0.,1.);}',
    fragmentShader:`
      uniform sampler2D plate, depth;
      void main(){
        ivec2 p=ivec2(gl_FragCoord.xy);
        gl_FragDepth=texelFetch(depth,p,0).r;
        gl_FragColor=texelFetch(plate,p,0);
        #include <colorspace_fragment>
      }
    `
  }))
  quad.frustumCulled=false
  const previous=new T.Matrix4(),current=new T.Matrix4()
  let reusable=false
  const size=new T.Vector2()
  return {
    render(){
      camera.updateMatrixWorld()
      current.multiplyMatrices(camera.projectionMatrix,camera.matrixWorldInverse)
      renderer.getDrawingBufferSize(size)
      if(!current.equals(previous) || (reusable && (target.width!==size.x || target.height!==size.y))){
        previous.copy(current)
        reusable=false
        camera.layers.enable(layer)
        renderer.render(scene,camera)
        camera.layers.disable(layer)
        return
      }
      if(!reusable){
        reusable=true
        target.setSize(size.x,size.y)
        camera.layers.set(layer)
        renderer.setRenderTarget(target)
        renderer.render(scene,camera)
        renderer.setRenderTarget(null)
        camera.layers.set(0)
      }
      renderer.render(quad,camera)
      renderer.autoClear=false
      renderer.render(scene,camera)
      renderer.autoClear=true
    },
    dispose(){
      target.dispose()
      quad.geometry.dispose()
      quad.material.dispose()
    }
  }
}

// The full-window HUD can be larger than the scene by an order of
// magnitude on a high-DPI software compositor. Draw the same edge falloff
// in the scene buffer, after the glass and smoke, before the crisp HUD.
// CSS gradients interpolate premultiplied colours in display space.
export function edgeShade(renderer,camera){
  const mesh=new T.Mesh(new T.PlaneGeometry(2,2),new T.ShaderMaterial({
    transparent:true,premultipliedAlpha:true,depthTest:false,depthWrite:false,
    vertexShader:`
      varying vec2 at;
      void main(){
        at=uv;
        gl_Position=vec4(position.xy,0.,1.);
      }
    `,
    fragmentShader:`
      varying vec2 at;
      void main(){
        float d=length(at/vec2(.5,.54)-1.)*.70710678;
        float corner=clamp((d-.54)/.46,0.,1.)*56./255.;
        float top=max((at.y-.88)/.12,0.)*68./255.;
        float foot=max(1.-at.y/.15,0.)*85./255.;
        vec4 rim=vec4(6.,18.,30.,255.)*corner;
        vec4 band=vec4(9.,21.,28.,255.)*top+vec4(8.,21.,27.,255.)*foot;
        gl_FragColor=(rim+(1.-corner)*band)/255.;
      }
    `
  }))
  mesh.frustumCulled=false
  return {
    draw(){
      const clear=renderer.autoClear
      renderer.autoClear=false
      try{renderer.render(mesh,camera)}finally{renderer.autoClear=clear}
    },
    dispose(){
      mesh.geometry.dispose()
      mesh.material.dispose()
    }
  }
}
