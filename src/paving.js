import { BOUNDS } from './map.js'
import * as T from 'three'

// Two metres of brushed concrete. Colour variation and relief share
// the same aggregate, pits and trowel grooves. At a distance the filtered
// slopes approach zero, so individual grains do not turn into sparkles.
export function aggregate(){
  const n=512
  let seed=0x51b2
  const rng=()=>((seed=Math.imul(seed,1664525)+1013904223>>>0)/4294967296)
  const height=new Float32Array(n*n),pixels=new Uint8ClampedArray(n*n*4)
  const index=(x,y)=>(x&511)+(y&511)*n
  for(let y=0;y<n;y++){
    let brush=rng()-.5
    for(let x=0;x<n;x++){
      const k=index(x,y)
      brush=brush*.94+(rng()-.5)*.083
      height[k]=(rng()-.48)*.52+brush
      pixels[k*4]=126+(rng()-.5)*72+brush*47
      pixels[k*4+3]=rng()*255
    }
  }
  for(let i=0;i<35800;i++){
    const x=rng()*n,y=rng()*n
    const r=.44+3.2*rng()**3,ry=.47+.6*rng()
    const stone=rng()<.79
    const value=stone?.35+rng()*.34:-.86
    const color=stone?88+rng()*131:52
    for(let b=Math.floor(y-r*ry);b<y+r*ry;b++)for(let a=Math.floor(x-r);a<x+r;a++){
      const range=((a-x)**2+(b-y)**2/(ry*ry))/(r*r)
      const k=index(a,b)
      if(range>.89+(pixels[4*k+3]-100)*.0027)continue
      height[k]=height[k]*.33+value*(1-range*.45)
      pixels[k*4]=color+(rng()-.5)*26
    }
  }
  for(let y=0;y<n;y++)for(let x=0;x<n;x++){
    const k=index(x,y)*4
    pixels[k+1]=128+103*(height[index(x-1,y)]-height[index(x+1,y)])
    pixels[k+2]=128+103*(height[index(x,y-1)]-height[index(x,y+1)])
  }
  const tex=new T.DataTexture(new Uint8Array(pixels.buffer),n,n)
  tex.wrapS=tex.wrapT=T.RepeatWrapping
  tex.generateMipmaps=true
  tex.magFilter=T.LinearFilter
  tex.minFilter=T.LinearMipmapLinearFilter
  tex.needsUpdate=true
  return tex
}

// The heavy traffic follows the apron or sweeps through one of the
// intersections. Give each tyre a contact band and separate tread lines.
export function traffic(c,rand) {
  const path=(x1,z1,x2,z2,x3,z3,side,w)=>{
    c.beginPath()
    c.moveTo(x1+side,z1)
    c.quadraticCurveTo(x2+side,z2+w,x3,z3+w)
    c.stroke()
  }
  c.save()
  c.strokeStyle='#272421'
  for(let s=0;s<2;s++){
    c.rotate(s*Math.PI)
    for(let i=0;i<12;i++){
      const drift=rand()*1.36-.43
      const turn=i&1?1:-1,z=32.95+rand()*1.7
      for(const side of [-1,1]){
        for(let j=0;j<5;j++){
          const u=side*1.22+(j-2)*.057
          c.lineWidth=j===0?.29:.042
          c.globalAlpha=j===0?.041:.017+rand()*.061
          path(drift,-1+rand()*20,drift,z,turn*(9+rand()*2),z,u,-u*turn)
        }
      }
    }
    for(let i=0;i<8;i++){
      c.beginPath()
      c.lineWidth=rand()*.16+.049
      c.globalAlpha=.1+rand()*.065
      c.arc(8.3,18.1,8.8+rand()*.64,-Math.PI*1.047,-Math.PI*.786)
      c.stroke()
    }
  }
  c.restore()
}

// Hairline cracks start at saw cuts. Junctions widen and darken around
// the branches. The mask is unique across the full working surface.
export function fractures(c,rand){
  c.save()
  const split=(x,z,a,n,branch)=>{
    const points=[[x,z]]
    for(let j=0;j<n;j++){
      a+=rand()*.91-.455
      const dt=.045+.159*rand()
      x+=dt*Math.sin(a)
      z+=dt*Math.cos(a)
      points.push([x+.037*rand(),z+.043*rand()])
      if(branch&&rand()>.91)split(x,z,a+Math.sign(rand()-.5)*.75,Math.floor(4+rand()*6),false)
    }
    c.beginPath()
    for(const [x,z] of points)c.lineTo(x,z)
    c.lineWidth=branch?.056:.043
    c.strokeStyle='#322f2b26'
    c.stroke()
    c.lineWidth=branch?.018:.01
    c.strokeStyle='#151618a4'
    c.stroke()
  }
  for(let j=0;j<261;j++){
    const x=6*Math.round(rand()*13-6.5)
    split(x,(2*rand()-1)*BOUNDS,(rand()<.5?-1:1)*(rand()+.8),5+rand()*19,true)
  }
  c.restore()
}
