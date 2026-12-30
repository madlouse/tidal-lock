import { BLOCKS, CACHES, EXITS, EXIT_RADIUS, BOUNDS as limit } from './map.js'
import { sealAt } from './manifest.js'

function circle(c,x,z,r){
  c.beginPath()
  c.arc(x,z,r,0,Math.PI*2)
}

function polygon(c,x,z,shape){
  c.beginPath()
  for(const [u,v] of shape)c.lineTo(x+u,z+v)
  c.closePath()
}

const cache=[[0,-2.1],[2.1,0],[0,2.1],[-2.1,0]]
const contact=[[0,-3],[2.8,2.3],[-2.8,2.3]]
const here=[[0,-4.7],[3.6,3.5],[0,2.2],[-3.6,3.5]]

// The shore and crate positions are static until a pickup. Paint that
// plan only once per pickup, never allocating a texture for every frame.
export function chart(canvas,index){
  const harbour=document.createElement('canvas')
  const w=canvas.width,k=w/(limit*2+6)
  harbour.width=harbour.height=w
  const base=harbour.getContext('2d')
  const c=canvas.getContext('2d')
  const origin=EXITS[index]
  let old
  base.setTransform(k,0,0,k,w/2,w/2)
  function survey(opened){
    old=opened.join('.')
    base.fillStyle='#091921'
    base.fillRect(-limit-3,-limit-3,2*limit+6,2*limit+6)
    base.fillStyle='#20373e'
    base.fillRect(-limit,-limit,2*limit,2*limit)
    // The centre lane, wet apron and fixed quayside edge marks.
    base.fillStyle='#112830'
    base.fillRect(-4,-limit,8,2*limit)
    for(const s of [-1,1]){
      base.fillStyle='#9aa89170'
      for(let i=4-limit;i<limit-2;i+=7)base.fillRect((limit-1.3)*s,i,.7*s,3)
      base.fillStyle='#718681a0'
      base.fillRect(s*3.6,-limit,.38,2*limit)
    }
    for(let i=-limit;i<=limit;i+=limit/3){
      base.fillStyle=i?'#b3d8e62b':'#d0edfe44'
      base.fillRect(i,-limit,.46,2*limit)
      base.fillRect(-limit,i,2*limit,.46)
    }
    for(const {x,z,w,d,h,type} of BLOCKS){
      const l=x-w/2,t=z-d/2
      base.fillStyle='#0c212a'
      base.fillRect(l+.6,t+.88,w,d)
      base.fillStyle=type==='wall'?'#b6bdb1':h>5?'#92a6a6':'#5c747d'
      base.fillRect(l,t,w,d)
      base.fillStyle='#d7e4d86b'
      base.fillRect(l,t,w,.56)
    }
    base.lineWidth=1
    base.strokeStyle='#171d1b'
    base.fillStyle='#ffb452'
    CACHES.forEach(({x,z},i)=>{
      if(opened.includes(i))return
      if(sealAt(i)){
        base.save()
        base.fillStyle='#c587ff'
        base.strokeStyle='#321240'
        polygon(base,x,z,cache.map(([u,v])=>[u*1.7,v*1.7]))
        base.stroke()
        base.fill()
        base.fillStyle='#270a39'
        circle(base,x,z,1.2)
        base.fill()
        base.restore()
        return
      }
      polygon(base,x,z,cache)
      base.stroke()
      base.fill()
    })
    const {x,z}=origin
    base.lineWidth=1.25
    base.strokeStyle='#78ffd1'
    base.fillStyle='#0d765e'
    circle(base,x,z,EXIT_RADIUS+.4)
    base.fill()
    base.stroke()
    base.fillStyle='#b3ffde'
    polygon(base,x,z,cache)
    base.fill()
  }
  // Use a local gradient in the rotated player frame.
  c.setTransform(k,0,0,k,w/2,w/2)
  const view=c.createLinearGradient(0,-22,0,0)
  view.addColorStop(0,'#adedff0d')
  view.addColorStop(1,'#acfdff97')
  return (state,p,yaw,bearing)=>{
    if(state.opened.join('.')!==old)survey(state.opened)
    c.resetTransform()
    c.drawImage(harbour,0,0)
    c.setTransform(k,0,0,k,w/2,w/2)
    if(bearing){
      c.save()
      c.strokeStyle=bearing.id==null?'#8dffce':'#edd4ff'
      c.lineWidth=1.16
      c.setLineDash([1.95,1.04])
      c.beginPath()
      c.moveTo(p.x,p.z)
      for(const point of bearing.route)c.lineTo(point.x,point.z)
      c.stroke()
      c.setLineDash([])
      if(bearing.id!=null){
        const {x,z}=CACHES[bearing.id]
        circle(c,x,z,4.8)
        c.stroke()
      }
      c.restore()
    }
    c.save()
    c.translate(p.x,p.z)
    c.rotate(yaw)
    c.beginPath()
    c.moveTo(0,0)
    c.arc(0,0,22,-2.27,-.87)
    c.closePath()
    c.fillStyle=view
    c.fill()
    c.restore()
    // A pursuing guard behind a wall loses sight immediately. Do not
    // expose anyone's search route or remember a stale red marker.
    c.fillStyle='#ff6342'
    c.strokeStyle='#281111'
    c.lineWidth=1.45
    for(const b of state.bots){
      if(!b.hp || b.target!==index)continue
      polygon(c,b.x,b.z,contact)
      c.stroke()
      c.fill()
    }
    c.translate(p.x,p.z)
    c.rotate(yaw)
    c.strokeStyle='#0c2234'
    c.fillStyle='#fff'
    polygon(c,0,0,here)
    c.stroke()
    c.fill()
  }
}
