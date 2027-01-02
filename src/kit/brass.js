import * as T from 'three'
import { coatMaterial, film } from '../coat.js'

// A fired case is small in the world but can cross a large part of the
// view at the instant the action opens. Colour and occlusion follow the
// turned profile, including the lip, dark inner well and struck centre.
function caseMesh(tall,neck){
  const radius=neck?3.24:4.62
  const rings=[
    [0,-11.48,0x625340],[.66,-11.73,0x988663],[1,-11.98,0xfbe1a2],
    [1.87,-11.98,0xd6c8ae],[2.06,-11.85,0x645043],[2.26,-12,0xa97837],
    [4.71,-12,0xd7a959],[5.08,-11.81,0xf6d598],[5.08,-11.14,0xd6ab63],
    [4.94,-11.01,0xfada96],[4.2,-10.99,0x624330],[4.2,-10.27,0x785331],
    [4.91,-9.69,0xcf974d],[4.98,-9.38,0xf4c87d],[4.95,-8.7,0xd1a15a],
    [4.8,1.45,0xc39a57],
    ...(neck?[[4.72,5.52,0xb48549],[4.64,5.83,0xdfb071],[3.36,7.3,0xd5b47c],
      [radius,7.66,0x775c40]]:[[4.66,7.02,0xbf9252]]),
    [radius,11.67,0x9a794e],[radius-.07,11.98,0xf2c57f],
    [radius-.42,11.98,0xfbe2a3],[radius-.49,11.72,0x664429],
    [radius-.51,10.52,0x382817],[radius-.56,6.19,0x100d0a],[0,5.92,0x0d0a08]
  ]
  const geo=new T.LatheGeometry(rings.map(([x,y])=>new T.Vector2(.001*x,.001*y*tall)),20)
  const paint=[],color=new T.Color(),uv=geo.attributes.uv
  for(let i=0;i<=20;i++)for(const [x,y,tint] of rings){
    const shine=1+.082*Math.sin(3*i*Math.PI/5+y)+.059*Math.cos(i*Math.PI/2+x)
    color.setHex(tint).multiplyScalar(shine)
    const grey=.22*color.r+.69*color.g+.09*color.b
    color.r+=.153*(grey-color.r)
    color.b+=.18*(grey-color.b)
    const v=y < -11.5 ? .008+.185*x/5 : .217+.75*(y+11.5)/23.5
    uv.setY(paint.length/3,Math.min(.997,v))
    paint.push(color.r,color.g,color.b)
  }
  geo.setAttribute('color',new T.Float32BufferAttribute(paint,3))
  return geo
}

// One seamless, mipmapped finish for the three props. A mark of three
// shallow cuts repeats around the head. The streaks follow the drawn wall.
function burnish(){
  const n=128,bytes=new Uint8Array(n*n*4)
  let seed=3117
  const rnd=()=>{
    seed=(Math.imul(seed,1664525)+1013904223)>>>0
    return seed/4294967296
  }
  const marks=new Float32Array(n)
  for(let i=0;i<n;i++)marks[i]=rnd()
  for(let x=0;x<n;x++)for(let y=0;y<n;y++){
    const a=2*Math.PI*x/n
    let coat=.86+.058*Math.cos(6*a+y*.034)+.053*Math.sin(11*a+1.9*marks[(x+3)%n]+y*.12)
        +.175*(rnd()-.5)+.14*(marks[x]-.5)
    if(y<27){
      const gap=(x+.17*y)%32
      if(y>15 && y<22 && gap<11 && gap%4<2)coat*=gap%4<1 ? .28 : .64
      if(y===23 || y===11)coat*=.52
    }
    const at=(y*n+x)*4
    bytes[at]=Math.min(255,coat*255)
    bytes[at+1]=Math.min(255,coat*(coat*.28+.72)*255)
    bytes[at+2]=Math.min(255,coat*248)
    bytes[at+3]=255
  }
  const map=new T.DataTexture(bytes,n,n)
  map.wrapS=T.RepeatWrapping
  map.magFilter=T.LinearFilter
  map.minFilter=T.LinearMipmapLinearFilter
  map.generateMipmaps=true
  map.needsUpdate=true
  return map
}

export function spentCases(finish){
  const shapes={ar:caseMesh(1.15,true),sr:caseMesh(1.64,true),smg:caseMesh(.79,false)}
  const material=new T.MeshStandardMaterial({map:burnish(),vertexColors:true,roughness:.31,metalness:.64})
  if(finish){
    // Curved walls of cartridge brass reflect the same dock as the slide.
    // Their own turned profile carries the bore and the head-stamp occlusion.
    coatMaterial(material,finish)
    material.metalness=.88
    material.roughness=.383
    material.onBeforeCompile=s=>{
      s.fragmentShader=s.fragmentShader.replace('#include <opaque_fragment>',film+'\n#include <opaque_fragment>')
    }
    return {shapes,material}
  }
  // Two broad bands of sky and pavement. Keep the centre of the
  // cavity dark and roll off the tiny, fast-moving solar highlights.
  material.onBeforeCompile=shader=>{
    shader.fragmentShader=shader.fragmentShader.replace('#include <opaque_fragment>',`
      vec3 r=inverseTransformDirection(reflect(-normalize(vViewPosition),normal),viewMatrix);
      float sky=smoothstep(-.02,.24,r.y);
      vec3 ambient=mix(vec3(.105,.082,.056),vec3(.61,.75,.81),sky);
      outgoingLight+=diffuseColor.rgb*ambient*.73;
      float sheen=exp(-45.*(r.y-.52)*(r.y-.52));
      outgoingLight+=diffuseColor.rgb*sheen*.36;
      outgoingLight/=1.+.53*max(0.,max(max(outgoingLight.r,outgoingLight.g),outgoingLight.b)-.74);
      #include <opaque_fragment>
    `)
  }
  return {shapes,material}
}
