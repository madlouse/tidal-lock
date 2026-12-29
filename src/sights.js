// Side elevations, traced from the original three meshes. The butt, sight,
// magazine and brake read at 55 CSS px, with ports at the larger sizes.
const outline={
  ar: [
    // Stock, comb and action
    'M6 37 7 15 10 13H27L30 15H35L38 12H49V10H53V2L55 1H61L62 3V10H70L71 12H114L115 10H119V12H124V16H131V14H134V13H156L159 14L160 16V20L159 22H131V20H124V24H80V27H79L77 31C78 38 81 47 86 53L87 55L73 60L70 53L65 33H59L56 30H54L53 32L47 49L39 46L44 28H38L35 25H32L27 23L16 27L15 34L11 37Z',
    'M16 18V24L26 20V18ZM55 27L58 31H64V27ZM56 4V9H59V4Z',
    'M83 16V18H96V16ZM99 16V18H104V16ZM107 16V18H112V16ZM115 16V18H120V16Z'
  ],
  smg: [
    'M22 40 24 17 26 16H51L54 13H62L66 10V5H64V2H70V9L75 11V15H114V17H119L121 19H125L127 17H142L144 20V25L142 27H124V25H120L118 29H93V31H88V60H75V35H60L55 51L46 48L52 31L28 35L27 40Z',
    'M31 21V30L52 26V21ZM61 29V32H73V29ZM96 21V24H100V21ZM103 21V24H107V21ZM110 21V24H114V21Z'
  ],
  sr: [
    'M2 44V23H6V21H22V24H29V21H45V19H31L27 20H21L19 18V12L21 10H30L32 12H39V8H45V12H53L63 8H73V21H63L58 19H54V22H99L105 24H122V25H138V23H164L166 24V30L164 31H138V29H126L125 32H108V30H102L100 32H67V46H53V37H47L44 36L41 49L33 51L38 34L26 35L22 39L7 44Z',
    'M11 28L12 37L23 31V28ZM45 32L46 35H51V32ZM72 26V28H77V26ZM80 26V28H85V26ZM88 26V28H93V26Z'
  ]
}
export function silhouette(id){
  return '<svg aria-hidden="true" class="gunIcon" viewBox="0 0 168 62"><path d="'+outline[id].join('')+'" fill="currentColor" fill-rule="evenodd" stroke="none"/></svg>'
}

// A hit belongs to a physical contact on an earlier shot, not to the next
// ray through the reticle. Use the last presented frame (including a worker
// frame) so a recoil impulse, sidestep or falling target cannot move the mark
// onto a different character. No target positions or IDs are tracked.
export function impactPosition(frame,point,width,height){
  const m=frame?.clip
  if(!m || !point)return
  const {x,y,z}=point
  const at=i=>m[i]*x+m[i+4]*y+m[i+8]*z+m[i+12]
  const w=at(3)
  if(!(w>0 && Math.abs(at(2))<=w))return
  const dx=at(0)/w,dy=at(1)/w
  if(Math.abs(dx)>=1 || Math.abs(dy)>=1)return
  if(frame.scoped && Math.hypot(dx*width,dy*height)>.91*Math.min(width,height))return
  return {x:dx,y:dy}
}

// A confirmed hit can lift the reticle onto the skyline one tick before
// the bolt blocks the view. Retain only the last *visible* reading for
// that same subject, never acquire an identity from the shot itself.
export function scopeReading(index){
  let previous,locked,until=0
  return (t,frame,events,subject,untilReturn=0)=>{
    if(!frame?.scoped){
      previous=locked=null
      return
    }
    // A busy worker can leave the last sighted frame up well beyond the
    // simulated kick. Keep the confirmed reading on that glass only. A
    // new aiming cycle must never inherit an old name or distance.
    if(t>=until)locked=null
    for(const e of events)if(e.type==='shot' && e.who===index){
      const match=e.weapon==='sr' && e.target!=null && e.target===previous?.subject?.id
      locked=match && t>=previous.at && t-previous.at<.15?previous:null
      until=t+Math.max(.14,untilReturn)
    }
    previous={subject,distance:frame.distance,at:t}
    return locked||previous
  }
}

// The glass is a screen-space sight only after the real camera has narrowed
// its field of view. The rendered world, collisions and glint remain live.
export function scopeGlass(canvas,prepare=false){
  const ctx=canvas.getContext('2d')
  let last=''
  function paint(eager=false){
    const dpr=Math.min(devicePixelRatio,2)
    const w=Math.round(innerWidth*dpr),h=Math.round(innerHeight*dpr)
    if(eager && w*h>4000000)return
    const stamp=w+'.'+h
    if(last===stamp)return
    last=stamp
    canvas.width=w
    canvas.height=h
    const r=Math.min(w,h)*.475
    const c=ctx
    c.translate(w/2,h/2)
    c.scale(r/400,r/400)
    const max=Math.ceil(Math.hypot(w,h)*204/r)
    const glass=c.createRadialGradient(0,0,90,0,0,424)
    for(const [stop,color] of [[0,'#071c2600'],[.61,'#18454c0a'],[.79,'#092d3a29'],
      [.864,'#07172963'],[.906,'#080e14bc'],[.926,'#060913f5'],[.942,'#17191b'],
      [.948,'#423d30'],[.952,'#070d12'],[.972,'#20262c'],[.99,'#090c0f'],[1,'#020506fa']])
      glass.addColorStop(stop,color)
    c.fillStyle=glass
    c.fillRect(-max,-max,2*max,2*max)
    const line=(x,y,u,v,size=1.4,color='#0e1519')=>{
      c.beginPath()
      c.moveTo(x,y)
      c.lineTo(u,v)
      c.strokeStyle=color
      c.lineWidth=size
      c.stroke()
    }
    const ring=(radius,start,end,size,color)=>{
      c.beginPath()
      c.arc(0,0,radius,start,end)
      c.strokeStyle=color
      c.lineWidth=size
      c.stroke()
    }
    // Broken brass index and a reflection on the upper-left bevel.
    ring(399,3.17,4.63,2.7,'#988360')
    ring(404,3.29,4.12,1.65,'#b8bdac')
    ring(394,.07,1.37,1.7,'#85735a')
    for(let i=0;i<144;i++){
      c.rotate(Math.PI/72)
      line(406,0,i%6?409:414,0,i%6?1.1:1.8,i%6?'#22272a':'#444849')
    }
    for(const s of [-1,1]){
      line(s*13,0,s*210,0,1.45)
      line(s*210,0,s*383,0,5.6)
      line(0,s*13,0,s*259,1.55)
      line(0,s*259,0,s*384,4)
      for(let j=1;j<=8;j++){
        const x=s*j*24
        const unit=j%2?4:8
        line(x,-unit,x,unit,1.65)
        line(-unit,x,unit,x,1.65)
      }
      line(s*3,-12,s*9,-4,2.3,'#131820')
      line(s*3,-12,s*9,-4,1.5,'#f0633c')
    }
    c.font='600 13px monospace'
    c.fillStyle='#101820'
    for(let j=1;j<=4;j++){
      const y=j*48
      line(-14-4*j,y,14+4*j,y)
      c.fillText(String(2*j),23+4*j,y+4)
    }
    // Below ~500 CSS pixels a hairline smaller than one pixel can
    // disappear against the tape. Keep the angular gaps and hash marks.
    const px=400*dpr/r
    // A complete heavy ring can obscure a distant helmet on a short
    // screen. Open four sectors between the hairs and keep a dark keyline.
    const fine=px>1.5
    const gap=fine?.206:0
    for(const [weight,ink] of [[Math.max(2.3,(fine?1.52:1.77)*px),'#101820'],
      [Math.max(1.25,(fine?.676:.91)*px),'#ff773d']]){
      for(let q=0;q<4;q++)ring(12,q*Math.PI/2+gap,(q+1)*Math.PI/2-gap,weight,ink)
    }
    ring(2,0,2*Math.PI,Math.max(3.5,3.35*px-4),'#18110c')
    ring(1,0,2*Math.PI,Math.max(2.4,1.93*px-2),'#ff6332')
  }
  // Avoid rasterising the full glass on the first magnified frame.
  // Limit eager work to a single RGBA bitmap under 16 MiB. Larger
  // windows still paint the sight on demand at their usual density.
  if(prepare)paint(true)
  return frame=>{
    const hidden=!frame?.scoped
    if(!hidden)paint()
    if(canvas.hidden!==hidden)canvas.hidden=hidden
  }
}

// An approaching shot only counts as a near miss if its actual segment
// passes the listener before it hits something. Exclude self and real hits.
export function missedBy(e,p,lift=0) {
  if(e.who===p.id || e.target===p.id || !Number.isFinite(e.fromX))return Infinity
  const ax=p.x-e.fromX,az=p.z-e.fromZ,dx=e.x-e.fromX,dz=e.z-e.fromZ
  const t=(ax*dx+az*dz)/(dx*dx+dz*dz)
  if(!(t>0 && t<1))return Infinity
  const start=e.fromY??1.55
  return Math.hypot(ax-t*dx,az-t*dz,start+(e.y-start)*t-(1.30+lift))
}

// The cross is a receipt for one shot. Keep its lifetime shorter than the
// rifle cycle. A later miss can only leave a fading damage number behind.
export function hitResponse(age,missed) {
  if(age<0 || age>=.36)return null
  const pulse=missed?0:Math.max(0,Math.min(1,(.098-age)/.056))
  const held=Math.min(1,(.36-age)/.19)
  const opacity=missed?Math.min(.58,Math.max(0,(.285-age)/.245)):held
  if(!opacity)return null
  return {pulse,opacity,lift:12*(1-(1-age/.36)**2)}
}
