import * as T from 'three'
import StudioWorker from './studio-worker.js?worker&inline'

// Use the same six linear faces as the background. The mirror lookup in
// the software layer is 64×64, a third of the studio capture on each axis.
function reduceProbe(probe,output){
  let at=0
  for(const face of probe.texture.image){
    const pixels=face.image.data
    for(let y=0;y<192;y+=3)for(let x=0;x<192;x+=3){
      for(let c=0;c<3;c++){
        let total=0
        for(let j=0;j<3;j++){
          const p=((y+j)*192+x)*4+c
          total+=pixels[p]+pixels[p+4]+pixels[p+8]
        }
        output[at++]=Math.round(total/9)
      }
      output[at++]=255
    }
  }
}

export function prepareStudio(parts,probe){
  const u=new Float32Array(96)
  u.fill(1,48,51)
  const geometries=Object.values(parts)
  const keys=new Map(geometries.map((mesh,i)=>[mesh,i]))
  const sources=geometries.map(geo=>({
    arrays:Object.entries(geo.attributes).map(([name,a])=>[name,a.array,a.itemSize,a.normalized]),
    index:geo.index.array
  }))
  const port=new Uint8Array(6*64*64*4)
  reduceProbe(probe,port)
  const worker=new StudioWorker()
  let init=true,reply,failed=false
  function fail(){
    failed=true
    reply?.(null)
  }
  worker.onerror=e=>{e.preventDefault();fail()}
  worker.onmessageerror=fail
  worker.onmessage=({data})=>reply?.(data.error?null:data)
  const tex=new T.DataTexture(null,1,1)
  tex.minFilter=tex.magFilter=T.LinearFilter
  const quad=new T.Mesh(new T.PlaneGeometry(2,2),new T.ShaderMaterial({
    uniforms:{pixels:{value:tex}},
    vertexShader:`
      varying vec2 at;
      void main(){
        at=uv;
        gl_Position=vec4(position.xy,0.,1.);
      }
    `,
    fragmentShader:`
      varying vec2 at;
      uniform sampler2D pixels;
      void main(){gl_FragColor=texture2D(pixels,at);}
    `,
    transparent:true,premultipliedAlpha:true,depthTest:false,depthWrite:false
  }))
  quad.frustumCulled=false
  quad.renderOrder=20
  const direction=new T.Vector3(),target=new T.Vector3()
  const rgb=(i,c,k)=>{u[i]=c.r*k;u[i+1]=c.g*k;u[i+2]=c.b*k}
  function lamp(i,l){
    direction.setFromMatrixPosition(l.matrixWorld)
    target.setFromMatrixPosition(l.target.matrixWorld)
    direction.sub(target).normalize().toArray(u,i)
    rgb(i+3,l.color,l.intensity)
  }
  async function paint(renderer,scene,camera,root,selected,map,ambient,key,edge,fill,pass){
    if(failed)throw Error('Studio worker unavailable')
    const {width,height}=renderer.domElement
    const gun=selected===2 || selected>=5
    // Portrait and landscape can have a long edge but few visible pixels.
    // Cap work by area while turning. Refine up to twice the canvas size.
    const budget=pass==='motion'?(gun?492000:247000):590000
    const scale=Math.min(1920/Math.max(width,height),
      pass==='still'?2:Math.min(1,Math.sqrt(budget/(width*height))))
    const w=Math.max(1,Math.round(width*scale)),h=Math.max(1,Math.round(height*scale))
    scene.updateMatrixWorld()
    camera.updateMatrixWorld()
    camera.matrixWorld.toArray(u)
    const m=camera.projectionMatrix.elements
    u[16]=m[0];u[17]=m[5];u[18]=camera.near;u[19]=camera.far
    u[28]=m[8];u[29]=m[9];u[30]=renderer.toneMappingExposure
    rgb(64,ambient.groundColor,ambient.intensity)
    rgb(67,ambient.color,ambient.intensity)
    lamp(70,key)
    lamp(76,edge)
    lamp(82,fill)
    const pose=[]
    root.traverseVisible(o=>{
      if(o.isMesh)pose.push([keys.get(o.geometry),o.matrixWorld.elements])
    })
    const frame={width:w,height:h,uniforms:u,kind:[6,7,6,8,9,6,6][selected],pose}
    if(init){
      Object.assign(frame,{parts:sources,probe:port,fabric:map.image.data})
      init=false
    }
    const timer=setTimeout(fail,15000)
    let pixels
    try{
      pixels=await new Promise(resolve=>{
        reply=resolve
        worker.postMessage(frame)
      })
    }finally{
      clearTimeout(timer)
      reply=null
    }
    if(!pixels)throw Error('Studio paint failed')
    if(tex.image.width!==w || tex.image.height!==h)tex.dispose()
    tex.image={data:pixels,width:w,height:h}
    tex.needsUpdate=true
  }
  function dispose(){
    fail()
    worker.terminate()
    tex.dispose()
    quad.material.dispose()
    quad.geometry.dispose()
  }
  return {quad,paint,dispose}
}
