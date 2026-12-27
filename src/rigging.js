import * as T from 'three'

// A quarter-pixel wire disappears between pixel centres on a moving
// camera. Expand its world-space centre line by one filter tap, then
// integrate only the projected diameter. Both sides still meet the
// physical pin and the depth test still hides the cable behind the mast.
export function rigging(){
  const ends=[],mates=[],sides=[],tones=[],index=[]
  const tint=new T.Color()
  function add(start,end,width,color){
    const base=sides.length
    tint.setHex(color)
    for(const s of [1,-1]){
      const a=s===1?start:end,b=s===1?end:start
      for(const edge of [-1,1]){
        ends.push(a.x,a.y,a.z)
        mates.push(b.x,b.y,b.z)
        sides.push(s*edge*width)
        tones.push(tint.r,tint.g,tint.b)
      }
    }
    index.push(base,base+1,base+2,base+1,base+3,base+2)
  }
  function build(){
    const geo=new T.BufferGeometry()
    for(const [name,points] of [['position',ends],['other',mates],['color',tones],['diameter',sides]])
      geo.setAttribute(name,new T.Float32BufferAttribute(points,name==='diameter'?1:3))
    geo.setIndex(index)
    const size=new T.Vector2(),viewport=new T.Vector4()
    const mat=new T.ShaderMaterial({
      vertexColors:true,transparent:true,depthWrite:false,side:T.DoubleSide,
      uniforms:{halfViewport:{value:size}},
      vertexShader:`
        attribute vec3 other;
        attribute float diameter;
        uniform vec2 halfViewport;
        varying vec2 profile;
        varying vec3 tone;
        void main(){
          vec4 a=modelViewMatrix*vec4(position,1.),b=modelViewMatrix*vec4(other,1.);
          if(a.z>-.04 && b.z>-.04){
            gl_Position=vec4(0.,0.,2.,1.);
            profile=vec2(0.);tone=vec3(0.);
            return;
          }
          if(a.z>-.04)a=mix(a,b,(a.z+.04)/(a.z-b.z));
          vec4 clip=projectionMatrix*a,to=projectionMatrix*b;
          vec2 axis=(to.xy*clip.w-clip.xy*to.w)*halfViewport;
          vec2 normal=vec2(-axis.y,axis.x)/max(.0001,length(axis));
          float radius=halfViewport.y*projectionMatrix[1][1]*.5*abs(diameter)/clip.w;
          float edge=(radius+1.)*sign(diameter);
          profile=vec2(edge,radius)*clip.w;
          clip.xy+=normal*edge*clip.w/halfViewport;
          gl_Position=clip;
          // Keep the same linear haze and warm forward scattering as
          // the solid steel of the quayside.
          vec3 world=(modelMatrix*vec4(position,1.)).xyz;
          vec3 ray=world-cameraPosition;
          vec3 sun=normalize(vec3(-37.,21.,-53.));
          float alignment=max(0.,dot(normalize(ray),sun));
          float salt=1.-smoothstep(.2,18.,world.y);
          float path=max(0.,length(ray)-12.)*(1.+.17*salt);
          float transmission=exp(-path*.0076);
          float rim=length(cross(normalize(position-other),sun));
          vec3 paint=color*(vec3(.43,.55,.62)+vec3(.47,.27,.13)*rim);
          vec3 fog=mix(vec3(.117,.191,.225),vec3(.676,.414,.199),pow(alignment,7.)*.79);
          tone=mix(fog,paint,.98*transmission+.02);
          tone+=vec3(.68,.29,.11)*pow(alignment,45.)*(1.-transmission)*.73;
        }
      `,
      fragmentShader:`
        varying vec2 profile;
        varying vec3 tone;
        void main(){
          // Centre distance and radius interpolate in screen pixels,
          // including a line seen end-on in the reflected camera.
          vec2 p=profile*gl_FragCoord.w;
          float cover=min(1.,2.*p.y)*clamp(.5+max(.5,p.y)-abs(p.x),0.,1.);
          gl_FragColor=vec4(tone,cover);
          #include <colorspace_fragment>
        }
      `
    })
    mat.forceSinglePass=true
    // The water mirror, probe faces and canvas share this one material.
    mat.onBeforeRender=renderer=>{
      renderer.getCurrentViewport(viewport)
      size.set(.5*viewport.z,.5*viewport.w)
    }
    const result=new T.Mesh(geo,mat)
    result.name='Gantry lines'
    result.renderOrder=-2
    return result
  }
  return {add,build}
}
