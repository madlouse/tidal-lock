import * as T from 'three'

// A folded container side lies between two parallel planes. Only its
// uninterrupted centre counts. Trim, handles, corner holes, door gaps
// and the seam between two tiers must not hide an actor.
export function cargoCover(blocks){
  const sides=[]
  for(const {x,z,w,d,type} of blocks){
    if(type!=='container')continue
    for(const axis of ['x','z'])for(const sign of [1,-1]){
      const across=axis==='x'?'z':'x'
      const mid=axis==='x'?z:x
      const half=(axis==='x'?d:w)*.5-.245
      const front=(axis==='x'?x:z)-sign*(axis==='x'?w:d)*.5
      sides.push({axis,across,sign,front,min:mid-half,max:mid+half})
    }
  }
  const eye=new T.Vector3(),active=[]
  function prepare(camera){
    active.length=0
    if(!camera.isPerspectiveCamera || camera.isArrayCamera || camera.near>.25)return
    eye.setFromMatrixPosition(camera.matrixWorld)
    for(const s of sides){
      const depth=s.sign*(s.front-eye[s.axis])
      if(depth<.4)continue
      // Intersect the cones through the front and back of the sheet.
      // The sightline must stay inside the rectangle throughout its depth.
      const near=1/depth,far=1/(depth+.20)
      const u=eye[s.across]
      const left=s.min-u,right=s.max-u,bottom=.226-eye.y,top=2.854-eye.y
      s.z=depth+.26
      s.l=Math.max(left*near,left*far)
      s.r=Math.min(right*near,right*far)
      s.b=Math.max(bottom*near,bottom*far)
      s.t=Math.min(top*near,top*far)
      if(s.l>=s.r || s.b>=s.t)continue
      s.nl=Math.sqrt(1+s.l*s.l)
      s.nr=Math.sqrt(1+s.r*s.r)
      s.nb=Math.sqrt(1+s.b*s.b)
      s.nt=Math.sqrt(1+s.t*s.t)
      active.push(s)
    }
  }
  // The projected shadow is bounded by a swept ball. Both endpoints
  // have to fit behind the *same* face, because the cone is convex.
  function inside(s,p,r){
    const z=(p[s.axis]-eye[s.axis])*s.sign
    if(z<s.z+r)return false
    const x=p[s.across]-eye[s.across],y=p.y-eye.y
    return x-s.l*z>r*s.nl && s.r*z-x>r*s.nr && y-s.b*z>r*s.nb && s.t*z-y>r*s.nt
  }
  function hides(p,r,end){
    for(const s of active)if(inside(s,p,r) && (!end || inside(s,end,r)))return true
    return false
  }
  return {prepare,hides}
}

// The reflection proxy traverses visible joints. Mask camera layers
// temporarily, leaving every joint, pose, light and silhouette intact.
// Keep a hidden body part if its shadow might land in sight.
export function screenActors(scene,blocks,sun){
  const cover=cargoCover(blocks)
  const before=scene.onBeforeRender,after=scene.onAfterRender
  const flagged=[]
  let actors=[]
  const sphere=new T.Sphere()
  function restore(){
    for(const mesh of flagged)mesh.layers.mask=1
    flagged.length=0
  }
  function check(mesh){
    if(!mesh.isMesh || !mesh.castShadow || mesh.layers.mask!==1 ||
       mesh.isSkinnedMesh || mesh.isInstancedMesh || mesh.boundingSphere!==undefined || !mesh.frustumCulled)return
    const g=mesh.geometry
    if(!g.boundingSphere)g.computeBoundingSphere()
    sphere.copy(g.boundingSphere).applyMatrix4(mesh.matrixWorld)
    if(!cover.hides(sphere.center,sphere.radius+.04))return
    if(sun && sun.shadow.getFrustum().intersectsObject(mesh))return
    mesh.layers.mask=0
    flagged.push(mesh)
  }
  scene.onBeforeRender=function(renderer,world,eye,target){
    restore()
    before.call(this,renderer,world,eye,target)
    if(target || !eye.isPerspectiveCamera || eye.isArrayCamera || !actors?.length)return
    cover.prepare(eye)
    for(const unit of actors)unit?.root.traverseVisible(check)
  }
  scene.onAfterRender=function(renderer,world,eye){
    restore()
    after.call(this,renderer,world,eye)
  }
  return {actors(list){actors=list},dispose(){
    restore()
    scene.onBeforeRender=before
    scene.onAfterRender=after
  }}
}
