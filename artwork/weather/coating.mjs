// One periodic sheet of powder coat, abraded to its primer and then to
// the aluminium beneath. Work in texel units before the surface is wrapped.
import { gzipSync } from 'node:zlib'
import { readFile,writeFile } from 'node:fs/promises'
import assert from 'node:assert/strict'
import { volume,bloom } from './scatter.mjs'

const n=256,at=(x,y)=>(x&255)+((y&255)<<8)
let seed=78231
const rand=()=>(seed=(Math.imul(seed,1664525)+1013904223)>>>0)/4294967296
const clamp=x=>Math.min(1,Math.max(0,x))
const smooth=x=>clamp(x)**2*(3-2*clamp(x))
const noise=Float32Array.from({length:n*n},rand)
function mottling(x,y,pitch){
  const u=x/pitch,v=y/pitch,a=Math.floor(u),b=Math.floor(v)
  const dx=smooth(u-a),dy=smooth(v-b)
  const row=j=>(1-dx)*noise[at(a*pitch,j*pitch)]+dx*noise[at((a+1)*pitch,j*pitch)]
  return row(b)*(1-dy)+row(b+1)*dy
}

// A dragged load cuts a few parallel furrows. Their depths taper at
// both ends. Shallow scores abrade the paint without uncovering metal.
const cut=new Float32Array(n*n)
for(let i=0;i<67;i++){
  const x=rand()*n,y=rand()*n,theta=i%3?rand()*.43-.24:rand()*Math.PI
  const c=Math.cos(theta),s=Math.sin(theta),length=3+rand()**3*45
  const count=1+Math.floor(rand()**2*5)
  for(let k=0;k<count;k++){
    const depth=.24+.89*rand(),offset=k*(1.8+rand()*3)
    const width=.42+rand()**3*1.37
    for(let j=0;j<length*3;j++){
      const t=j/(length*3),w=offset+.41*Math.sin(t*5)+.27*rand()
      const u=x+c*t*length-s*w,v=y+s*t*length+c*w
      const pressure=smooth(6*Math.min(t,1-t))*depth
      for(let b=Math.floor(v)-1;b<=v+2;b++)for(let a=Math.floor(u)-1;a<=u+2;a++){
        const f=at(a,b),coverage=clamp(width+.47-Math.hypot(a-u,b-v))
        cut[f]=Math.max(cut[f],coverage*pressure*(.8+.35*noise[f]))
      }
    }
  }
}

const height=new Float32Array(n*n),orm=new Uint8ClampedArray(4*n*n)
for(let y=0;y<n;y++)for(let x=0;x<n;x++){
  const i=at(x,y),grain=noise[i]
  const orangePeel=.54*mottling(x,y,4)+.36*mottling(x,y,2)+.10*grain
  const rubbing=.49*mottling(x,y,32)+.3*mottling(y,x,16)+.21*orangePeel
  const dust=smooth((.55*mottling(y,x,64)+.32*mottling(x,y,8)+.13*grain-.47)*4)
  const pit=smooth((.46*grain+.54*orangePeel-.76)*8)
  const wear=clamp(cut[i]+pit*.47),alloy=smooth((wear-.47)*2.7)
  height[i]=.135*orangePeel+.038*grain+.055*dust+.08*rubbing-.39*wear
  orm[4*i+1]=255*(.57+.23*dust+.1*orangePeel-.25*rubbing-.14*alloy+.12*wear)
  orm[4*i+2]=255*alloy
  // Linear albedo of the coating before tinting. Exposed metal has
  // its own reflectance. The primer is darker than both.
  orm[4*i+3]=255*(.78+.14*rubbing-.17*dust+.07*(grain-.5)-.53*wear*(1-alloy))
}

const slopes=new Uint8ClampedArray(n*n*2)
for(let y=0;y<n;y++)for(let x=0;x<n;x++){
  const i=at(x,y),h=height[i]
  const a=.5*(height[at(x-1,y)]-height[at(x+1,y)])
  const b=.5*(height[at(x,y-1)]-height[at(x,y+1)])
  const len=Math.hypot(1,a,b)
  slopes[i*2]=127.5*(1+a/len)
  slopes[i*2+1]=127.5*(1+b/len)
  let horizon=0
  for(const [u,v] of [[1,0],[-1,0],[0,1],[0,-1],[1,1],[-1,-1],[1,-1],[-1,1]]){
    let tangent=0
    for(let r=1;r<=8;r*=2)tangent=Math.max(tangent,(height[at(x+r*u,y+r*v)]-h)/r)
    horizon+=tangent/Math.hypot(u,v,tangent)
  }
  orm[i*4]=255*(1-horizon/8)
}

// BC5 stores a separate endpoint pair and 3-bit interpolation index
// per normal component. Retain the averaged slopes all the way to 1x1.
function normals(data,side){
  const stride=Math.ceil(side/4)
  const bytes=Buffer.alloc(stride*stride*16)
  let at=0
  for(let y=0;y<side;y+=4)for(let x=0;x<side;x+=4)for(let c=0;c<2;c++){
    const v=Array.from({length:16},(_,i)=>data[2*((y+(i>>2))%side*side+(x+i%4)%side)+c])
    const hi=Math.max(...v),lo=Math.min(...v)
    bytes[at++]=hi
    bytes[at++]=lo
    for(let k=0;k<16;k+=8){
      let word=0
      for(let i=0;i<8;i++){
        const rank=Math.round(7*(hi-v[k+i])/(hi-lo||1))
        word|=(rank===0?0:rank===7?1:rank+1)<<(i*3)
      }
      bytes.writeUIntLE(word,at,3)
      at+=3
    }
  }
  if(side===1)return [bytes]
  const next=new Uint8ClampedArray(data.length/4)
  for(let i=0;i<next.length;i++){
    const j=Math.floor(i/side)*side*4+2*(i%side)-(i&1)
    next[i]=(data[j]+data[j+2]+data[j+2*side]+data[j+2*side+2])/4
  }
  return [bytes,...normals(next,side/2)]
}

const [source,bank,out]=process.argv.slice(2)
const light=await readFile(source)
assert.equal(light.byteLength,336*256*4)
const raw=await readFile(bank)
const glow=bloom(new Float32Array(raw.buffer,raw.byteOffset,raw.byteLength/4))
const pack=Buffer.concat([Buffer.from('QUAYv001'),light,Buffer.from(orm),...normals(slopes,n),glow,volume()])
const archive=gzipSync(pack,{level:9})
await writeFile(out,archive,{flag:'wx'})
console.log('PBR',pack.byteLength,'bytes, gzip',archive.byteLength)
