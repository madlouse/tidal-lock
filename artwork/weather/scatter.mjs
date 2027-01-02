import { portShade } from '../../src/kit/shadow.js'
import { BOUNDS } from '../../src/map.js'

// Samples of direct solar visibility in the first eight metres of air.
// portShade intersects the actual cover boxes, including both outer lanes.
export function volume(){
  const size=128,layers=16
  const field=Buffer.alloc(size*size*layers)
  for(let k=0;k<layers;k++)for(let j=0;j<size;j++)for(let i=0;i<size;i++){
    const x=BOUNDS*((2*i+1)/size-1),z=BOUNDS*((2*j+1)/size-1)
    const shade=portShade(x,(k+.5)*8/layers,z)
    field[(k*size+j)*size+i]=Math.round(255*(1-shade))
  }
  return field
}

// The bank and sun are stationary. Convolve extracted highlights in the
// source panorama once. The depth-tested sky keeps the halo off the sights.
export function bloom(rgb){
  const w=512,h=144
  if(rgb.length!==w*h*3)throw Error('Expected an uncompressed, linear sky')
  const light=new Float32Array(w*h)
  for(let i=0;i<light.length;i++){
    const y=rgb[3*i]*.2126+rgb[3*i+1]*.7152+rgb[3*i+2]*.0722
    light[i]=Math.max(0,y-.91)
  }
  function blur(sigma){
    const r=Math.ceil(3*sigma)
    const kernel=Array.from({length:2*r+1},(_,i)=>Math.exp(-.5*((i-r)/sigma)**2))
    const sum=kernel.reduce((s,x)=>s+x)
    const horizontal=new Float32Array(w*h),result=new Float32Array(w*h)
    for(let i=0;i<light.length;i++){
      if(!light[i])continue
      const row=i-i%w
      for(let k=-r;k<=r;k++)horizontal[row+((i+k)&(w-1))]+=light[i]*kernel[k+r]/sum
    }
    for(let i=0;i<horizontal.length;i++){
      if(!horizontal[i])continue
      for(let k=-r;k<=r;k++){
        const p=i+k*w
        if(p>=0&&p<result.length)result[p]+=horizontal[i]*kernel[k+r]/sum
      }
    }
    return result
  }
  const local=blur(2.4),broad=blur(9.3)
  return Buffer.from(local.map((v,i)=>Math.min(255,Math.round(255*(.41*v+.59*broad[i])))))
}
