import * as T from 'three'

// A second camera below the surface. The wider frustum leaves a border
// for wave distortion even on a narrow viewport. Restoring the exact
// cube face matters when Three is capturing the weapon's environment.
export function reflection(surface,bound,border,mips=false){
  const probe=new T.Scene(),camera=new T.PerspectiveCamera()
  const target=new T.WebGLRenderTarget(1,1,{
    colorSpace:T.SRGBColorSpace,generateMipmaps:mips,
    minFilter:mips?T.LinearMipmapLinearFilter:T.LinearFilter
  })
  const view=new T.Matrix4(),size=new T.Vector2(),at=new T.Vector3()
  function render(renderer,eye){
    renderer.getDrawingBufferSize(size)
    const scale=Math.min(1,bound/Math.max(size.x,size.y))
    target.setSize(Math.max(1,Math.round(scale*size.x)),Math.max(1,Math.round(scale*size.y)))
    camera.position.setFromMatrixPosition(eye.matrixWorld)
    camera.position.y=surface*2-camera.position.y
    camera.up.setFromMatrixColumn(eye.matrixWorld,1)
    camera.up.y*=-1
    eye.getWorldDirection(at)
    at.y*=-1
    camera.lookAt(at.add(camera.position))
    camera.updateMatrixWorld()
    camera.projectionMatrix.copy(eye.projectionMatrix)
    camera.projectionMatrix.elements[0]*=border
    camera.projectionMatrix.elements[5]*=border
    camera.projectionMatrixInverse.copy(camera.projectionMatrix).invert()
    view.multiplyMatrices(camera.projectionMatrix,camera.matrixWorldInverse)
    const old=renderer.getRenderTarget()
    const face=renderer.getActiveCubeFace(),mip=renderer.getActiveMipmapLevel()
    try{
      renderer.setRenderTarget(target)
      renderer.clear()
      renderer.render(probe,camera)
    }finally{
      renderer.setRenderTarget(old,face,mip)
    }
  }
  return {
    probe,view,texture:target.texture,render,
    dispose(){target.dispose();probe.clear()}
  }
}
