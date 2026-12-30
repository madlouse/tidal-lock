import * as T from 'three'

// The atlas is a layer of paint on the steel. Its transparent pixels expose
// the enamel underneath, so weathering, shadows and folded edges continue
// across the stencils. Each panel shares one of three original liveries.
const lines=['TQYU','KXVU','VJCU'], paper='#f6f1d9', ink='#192329'
const size=2048
const brand=i=>[12,12+i*384,1296,364]
// Two columns above the rating plates. Leave an eight-pixel gutter.
const rows=20
export const serial=i=>[1330+Math.floor(i/rows)*350,9+(i%rows)*57,338,49]
const weight=[10,1160,484,432],plate=[535,1160,332,510],warning=[894,1160,264,129]
const volts=[1176,1160,168,158],rating=[1375,1160,190,69],short=[1375,1253,190,69]
const height=[1582,1160,132,170],smallWeight=[10,1602,484,432]
const arrows=[1368,1382,318,170], danger=[1368,1580,600,228]
// ISO 6346 check digit. Owner codes, certification data and the
// non-operational port markings in this story are fictitious.
export function markings(i) {
  const line=(Math.floor(i/2)+i*2)%3
  const owner=lines[line], id=String(103704+(i*237673+46127)%896291)
  const sum=Array.from(owner+id,(c,j)=>{
    const n=c.charCodeAt(0)-55
    return (j<4?n+Math.floor((n-1)/10):Number(c))*(1<<j)
  }).reduce((a,b)=>a+b)
  return {line,owner,id,check:sum%11%10}
}

export function freightAtlas(c,n,rng) {
  c.scale(n/size,n/size)
  const rect=(x,y,w,h,fill)=>{c.fillStyle=fill;c.fillRect(x,y,w,h)}
  const poly=(fill,...p)=>{
    c.fillStyle=fill;c.beginPath();c.moveTo(p[0],p[1])
    for(let i=2;i<p.length;i+=2)c.lineTo(p[i],p[i+1])
    c.fill()
  }
  const text=(s,x,y,h,len,col=paper,style='bold',family='monospace')=>{
    c.fillStyle=col;c.font=style+' '+h+'px '+family
    c.fillText(s,x,y,len)
  }
  for(let i=0;i<2*rows;i++){
    const [x,y]=serial(i),{owner,id,check}=markings(i)
    text(owner,x+4,y+39,46,100)
    text(id,x+125,y+39,46,154)
    text(check,x+294,y+39,45,28)
    c.strokeStyle=paper;c.lineWidth=3;c.strokeRect(x+288,y+2,40,45)
  }
  for(let i=0;i<3;i++){
    const [x,y]=brand(i)
    c.save()
    c.translate(x,y+56);c.scale(1,.65)
    if(i===0){
      for(let k=0;k<3;k++){
        const a=68+k*56
        poly(paper,42,a+78,119,a+32,197,a+53,305,a,305,a+39,201,a+92,122,a+71,42,a+117)
      }
      text('TIDAL',355,268,282,914,paper,'900 italic','sans-serif')
    }else if(i===1){
      poly('#fcbc52',59,258,145,99,205,99,120,258)
      poly('#fcbc52',140,258,223,99,291,99,234,188,290,258,216,258,205,228,193,258)
      text('K O R A',335,261,219,900,paper,'800','sans-serif')
    }else{
      text('V A N E',67,235,207,955,paper,'bold italic','sans-serif')
      poly('#fbad36',65,251,1161,251,1135,270,40,270)
      for(let j=0;j<3;j++)poly(paper,1057+j*53,232,1136+j*53,95,1174+j*53,95,1095+j*53,232)
    }
    c.restore()
  }
  // Paint fails in patches where a sling scraped the stencil. Broken,
  // tapering strokes survive a point-blank view without square punch-outs.
  c.save()
  c.globalCompositeOperation='destination-out'
  c.fillStyle='#000'
  for(let pass=0;pass<2;pass++){
    c.globalAlpha=pass?.93:.43
    for(let group=0;group<12;group++){
      c.beginPath()
      for(let i=0;i<26;i++){
        const u=10+rng()*1240,v=104+(group%3)*384+rng()*139
        const drift=(rng()-.5)*.33
        const reach=2+31*rng()**3
        for(let j=0;j<4;j++){
          const t=reach*rng()
          const x=u+t,y=v+t*drift+(rng()-.5)*5
          const w=(1.4+reach*.47)*(.24+rng()**2),h=.32+3.2*rng()**2
          c.moveTo(x,y)
          c.lineTo(x+w*.23,y-h*.55)
          c.lineTo(x+w*.6,y+w*drift*.6-h*.37)
          c.lineTo(x+w,y+w*drift)
          c.lineTo(x+w*.48,y+w*drift*.48+h*.64)
          c.lineTo(x+w*.38,y+w*drift*.38+h*.32)
          c.lineTo(x-w*.07,y+h*.58)
          c.closePath()
        }
      }
      c.fill()
    }
  }
  c.restore()
  for(let i=0;i<1000;i++)c.clearRect(1320+rng()*726,rng()*1152,rng()*4,rng()*2)
  for(const [x,y] of [weight,smallWeight]){
    const full=y===weight[1]
    for(const [i,row] of ['MAX. GROSS   32 500 KG','             71 650 LB',
      'TARE          3 900 KG','              8 600 LB','NET          28 600 KG',
      '             63 050 LB',full?'CU. CAP.      76.4 M3':'CU. CAP.      57.3 M3',
      full?'              2698 FT3':'              2024 FT3'].entries())
      text(row,x+7,y+41+i*52,39,459)
  }
  rect(...plate,'#d1cabe')
  for(let j=0;j<510;j++)rect(536,1160+j,330,1,'rgba(63,56,47,'+rng()*.15+')')
  for(const y of [1172,1266,1584,1654])rect(552,y,295,3,ink)
  for(const x of [552,844])rect(x,1172,3,484,ink)
  text('APPROVED FOR TRANSPORT',579,1209,21,239,ink)
  text('UNDER CUSTOMS SEAL',600,1233,20,201,ink)
  text('CSC • SAFETY APPROVAL',564,1294,23,270,ink)
  for(const [i,row] of ['TL / STATION 08  –  NORTH QUAY','DATE OF MANUFACTURE   04 / 24',
    'FRAME ID         4771-0328-70','MAX GROSS WEIGHT     32 500 KG','STACKING LOAD       216 000 KG',
    'RACKING TEST FORCE   15 240 KG','TRANSVERSE RACKING   15 240 KG','END WALL STRENGTH        0.4 P',
    'SIDE WALL STRENGTH       0.6 P','FIRST EXAMINATION      04 / 29'].entries()){
    text(row,560,1322+i*27,16,274,ink)
    rect(552,1329+i*27,295,1,ink)
  }
  for(let j=0;j<90;j++)rect(575+j*2.7,1596,rng()*2.35,44,ink)
  for(const x of [541,859])for(const y of [1167,1268,1663])rect(x,y,5,5,ink)
  const yellow='#ffcc35'
  rect(...warning,yellow);rect(898,1164,256,120,ink);rect(904,1170,244,108,yellow)
  text('CAUTION',932,1211,41,211,ink)
  text('9\'6" HIGH',919,1264,44,225,ink)
  poly(ink,1260,1161,1341,1315,1178,1315)
  poly(yellow,1260,1175,1329,1308,1189,1308)
  poly(ink,1268,1203,1233,1252,1255,1249,1244,1295,1281,1239,1256,1243)
  text('45G1',1384,1218,70,174)
  text('35G1',1384,1311,70,174)
  rect(...height,yellow);rect(1587,1166,122,158,ink);rect(1594,1172,108,146,yellow)
  text('2.9m',1597,1225,42,99,ink)
  text("9'6"+'"',1597,1300,44,99,ink)
  for(let i=0;i<2;i++){
    const x=1377+i*161
    poly(paper,x,1464,x+68,1394,x+136,1464,x+100,1464,x+100,1528,x+38,1528,x+38,1464)
  }
  rect(...danger,ink)
  for(let x=1369;x<1920;x+=150)poly('#ffb338',x,1808,x+75,1580,x+150,1580,x+75,1808)
}

const up=new T.Vector3(0,1,0),spin=new T.Quaternion(),pitch=new T.Quaternion().setFromAxisAngle(new T.Vector3(0,0,1),Math.PI/2)
const unit=new T.PlaneGeometry(), rod=new T.CylinderGeometry(.5,.5,1,8,1,true)
const gasket=0x1d2224, zinc=0xaaa894, lead=0x414443
const profileCache=new Map()

// A press-formed sheet viewed from its outside (+Z). Trapezoidal ribs
// share positions at the folds but have different normals. Trim the
// lettering to this same surface instead of placing cards over its peaks.
function press(count) {
  if(profileCache.has(count))return profileCache.get(count)
  const g=new T.BufferGeometry(),p=[],u=[],color=[],idx=[]
  const cross=[[0,0,.74],[.205,0,.68],[.342,1,1],[.658,1,1],[.795,0,.68],[1,0,.74]]
  for(let i=0;i<count;i++)for(let j=1;j<cross.length;j++){
    const k=p.length/3
    for(const [t,d,light] of [cross[j-1],cross[j]]){
      const x=(i+t)/count
      for(const y of [0,1]){
        p.push(x-.5,y-.5,d)
        u.push(x,y)
        color.push(light,light,light)
      }
    }
    idx.push(k,k+2,k+1,k+1,k+2,k+3)
  }
  g.setAttribute('position',new T.Float32BufferAttribute(p,3))
  g.setAttribute('uv',new T.Float32BufferAttribute(u,2))
  g.setAttribute('color',new T.Float32BufferAttribute(color,3))
  g.setIndex(idx)
  g.computeVertexNormals()
  profileCache.set(count,g)
  return g
}

function casting() {
  const g=new T.BufferGeometry(),p=[],color=[],idx=[]
  for(let i=0;i<16;i++){
    const a=i*Math.PI/8,x=Math.cos(a),y=Math.sin(a),r=.5/Math.max(Math.abs(x),Math.abs(y))
    const j=i*4,k=(j+4)%64
    p.push(x*r,y*r,0,x*.27,y*.207,0,x*.222,y*.16,-.18,x*.222,y*.16,-1)
    for(const v of [.62,1.53,.3,.022])color.push(v,v,v)
    for(let t=0;t<3;t++)idx.push(j+t,k+t,j+t+1,k+t,k+t+1,j+t+1)
  }
  g.setIndex(idx)
  g.setAttribute('position',new T.Float32BufferAttribute(p,3))
  g.setAttribute('color',new T.Float32BufferAttribute(color,3))
  g.computeVertexNormals()
  return g
}
const slot=casting()

// Cut decal rectangles into the pressed face itself. Leaving even a
// millimetre between coplanar cards near the 0.025 m camera can lose
// the depth test at the far end of a lane.
function doorLeaf(s,code,letter,capacity,marked) {
  const p=[],uv=[],c=[],idx=[]
  const geometry=new T.BufferGeometry()
  const mid=s*.652
  function quad(a,b,d,e,paint,occlusion=1){
    const j=p.length/3
    for(const [k,[x,y,z]] of [a,b,d,e].entries()){
      p.push(x,y,z)
      if(paint)uv.push((paint[0]+(k===1||k===2?paint[2]:0))/size,
        1-(paint[1]+(k<2?paint[3]:0))/size)
      else uv.push(-1,-1)
      const light=occlusion*(z<-.09?.63:1)
      c.push(light,light,light)
    }
    idx.push(j,j+1,j+2,j,j+2,j+3)
  }
  function flat(left,bottom,right,top,paint,z=-.082){
    if(left<right&&bottom<top)quad([left,bottom,z],[right,bottom,z],[right,top,z],[left,top,z],paint)
  }
  function panel(l,b,r,t,stickers){
    if(!stickers.length)return flat(l,b,r,t)
    const [[x,y,w,h,region],...others]=stickers
    const l1=x-w/2,r1=x+w/2,b1=y-h/2,t1=y+h/2
    // Multiple stamps occupy different rows or columns.
    if(others.length&&others[0][0]-others[0][2]/2>=r1){
      flat(l,b,l1,t)
      flat(l1,b,r1,b1)
      flat(l1,t1,r1,t)
      panel(r1,b,r,t,others)
    }else{
      flat(l,b1,l1,t1)
      flat(r1,b1,r,t1)
      flat(l,t1,r,t)
      panel(l,b,r,b1,others)
    }
    flat(l1,b1,r1,t1,region)
  }
  for(let i=0;i<4;i++){
    const cy=.5625+i*.653
    const ink=s>0?[[],[[mid,1.271,.567,.386,capacity]],[[.85,1.874,.17,.208,height]],
      [[mid,2.646,.896,.13,letter],[.413,2.407,.34,.127,code]]]:
      [marked?[[-.451,.58,.25,.144,arrows]]:[],[],[],
        [[-.895,2.492,.196,.19,volts],[-.444,2.53,.37,.184,warning]]]
    const x1=mid-.601,x2=mid+.601,y1=cy-.252,y2=cy+.252
    panel(x1,y1,x2,y2,ink[i])
    const lip=(u,v,d)=>[[mid-u,cy-v,d],[mid+u,cy-v,d],[mid+u,cy+v,d],[mid-u,cy+v,d]]
    const edge=lip(.601,.252,-.082),outer=lip(.625,.292,-.12)
    for(let j=0;j<4;j++){
      const k=(j+1)%4
      quad(outer[j],outer[k],edge[k],edge[j],null,j===0?.75:.97)
    }
  }
  geometry.setAttribute('position',new T.Float32BufferAttribute(p,3))
  geometry.setAttribute('uv',new T.Float32BufferAttribute(uv,2))
  geometry.setAttribute('color',new T.Float32BufferAttribute(c,3))
  geometry.setIndex(idx)
  geometry.computeVertexNormals()
  geometry.userData.pressed=true
  return geometry
}

const stud=new T.CylinderGeometry(.43,.5,1,6).rotateX(Math.PI/2)

export function shade(enamel,tier,i){
  const base=tier?[0xd09c52,0x2f6a84,0x913b2a,0xcac3aa][i%4]:enamel
  const tint=new T.Color(base).lerp(new T.Color(0x475f67),.08+(i*43%11)*.009).multiplyScalar(.8+(i*7%9)*.028)
  const grey=.2126*tint.r+.7152*tint.g+.0722*tint.b
  return tint.lerp(new T.Color(grey,grey,grey),.048)
}

export function freight(batch,block,tier,i,low) {
  const {x,z,w,d}=block, span=Math.max(w,d),top=tier*3.05
  const color=shade(block.color,tier,i)
  const deep=color.clone().multiplyScalar(.419), rib=color.clone().multiplyScalar(.81)
  const door=(z>=0?0:Math.PI)+(w>d?Math.PI/2:0)
  const letter=serial(i),livery=brand(markings(i).line),code=span<10?short:rating
  const corner=i%3===1?new T.Color(0x75503c):rib.clone().multiplyScalar(.867)
  // All dimensions stay inside the server's box. Recesses in corrugations
  // and castings are cosmetic, just like the vanes of the ventilators.
  for(let f=0;f<4;f++){
    const side=f%2, a=door+Math.PI/2*f, cs=Math.round(Math.cos(a)),sn=Math.round(Math.sin(a))
    const half=side?span/2:1.5, depth=side?1.5:span/2
    const finish=(col,decal)=>({
      kind:col===zinc||col===lead?2:col===gasket||col===0x171b1b?-1:
        col===corner?3:col===rib||col===deep?1:0,
      side,decal
    })
    const box=(u,v,b,w,h,d,col)=>batch.box(x+sn*(depth-b)+cs*u,top+v,z+cs*(depth-b)-sn*u,w,h,d,col,a,finish(col))
    const part=(shape,u,v,b,w,h,d,col,stencil=0,rotate=false)=>{
      spin.setFromAxisAngle(up,a)
      if(rotate)spin.multiply(pitch)
      batch.add(shape,col,x+sn*(depth-b)+cs*u,top+v,z+cs*(depth-b)-sn*u,w,h,d,spin,finish(col,stencil))
    }
    const stamp=(u,v,b,w,h,tone,stencil)=>part(unit,u,v,b,w,h,1,tone,stencil)
    // Frame and corner fittings. The dark plug stops light leaking out
    // through the side of the adjacent casting at a grazing angle.
    box(0,.105,.089,2*half-.34,.209,.158,deep)
    box(0,2.965,.078,2*half-.339,.168,.13,rib)
    if(!low){
      box(0,.196,.018,2*half-.344,.019,.032,rib)
      box(0,2.893,.024,2*half-.344,.017,.037,color)
    }
    for(const end of [-1,1]){
      const x=end*(half-.099)
      box(x,1.525,.08,.197,2.658,.131,rib)
      for(const y of [.099,2.951]){
        box(x,y,.13,.193,.193,.139,0x171b1b)
        if(low){
          box(x,y,.032,.198,.198,.061,corner)
          stamp(x,y,.002,.097,.069,gasket,0)
        }else part(slot,x,y,0,.198,.198,.063,corner)
      }
    }
    if(side||f===2){
      const count=side?(span===12?38:28):9
      const p=(half*2-.38)/count
      const h=2.696,center=1.545, inset=.088, rise=.056
      const steel=span===12?16:14
      const panel=(i,n,mid,height,mark=0)=>part(press(n),-half+.19+p*(i+n*.5),mid,inset,p*n,height,rise,color,mark)
      if(side){
        const l=[3,7,5,2][i%4]
        if(i%8===5)panel(0,count-6,center,h)
        else{
          panel(0,l,center,h)
          panel(l,steel,center,h,livery)
          panel(l+steel,count-6-steel-l,center,h)
        }
        if(!low){
          for(const v of [-1,1]){
            const end=(half-.19-.5*p)*v
            box(end,2.622,.024,.086,.204,.029,deep)
            for(let j=0;j<5;j++)box(end,2.552+j*.034,.01,.07,.012,.017,rib)
          }
        }
      }else panel(0,count-6,center,h)
      // Both flanks and the fixed end carry the same six-digit number.
      for(const [y,len,mark] of [[1.321,2.248,0],[2.562,.234,letter],[2.796,.234,0]])
        panel(count-6,5,y,len,mark)
      panel(count-1,1,center,h)
      continue
    }
    // One working double door, one fixed end. Rubber seal behind the
    // perimeter, four vertical locking bars, bolted keepers and cam levers.
    box(0,1.534,.159,2.645,2.747,.039,gasket)
    for(const s of [-1,1]){
      const mid=s*.652
      box(mid,1.548,.133,1.26,2.653,.036,deep)
      const leaf=doorLeaf(s,code,letter,span<10?smallWeight:weight,i%3!==1)
      part(leaf,0,0,0,1,1,1,color)
      for(let n=0;n<4;n++){
        const y=.5625+n*.653
        box(s*1.274,y,.069,.133,.095,.059,lead)
        if(!low){
          box(s*1.271,y,.031,.122,.073,.04,rib)
          part(rod,s*1.314,y,.027,.052,.164,.052,zinc)
          part(stud,s*1.242,y,.01,.034,.034,.019,zinc)
        }
      }
      if(!low){
        box(s*.035,1.552,.09,.027,2.68,.052,rib)
        box(s*1.275,1.552,.09,.037,2.68,.052,rib)
      }
      for(const b of [.143,1.14]){
        const u=b*s
        if(low)box(u,1.533,.052,.042,2.706,.047,zinc)
        else part(rod,u,1.535,.054,.04,2.848,.04,zinc)
        for(const y of low?[.286,1.17,2.779]:[.204,.872,1.549,2.2,2.882]){
          box(u,y,.058,.096,.078,.098,lead)
          if(!low)box(u,y,.017,.053,.059,.032,zinc)
        }
        const lever=b<.2?s:-s
        box(u+lever*.19,.981,.031,.395,.035,.023,zinc)
        box(u+lever*.315,.981,.041,.069,.12,.074,lead)
        if(!low){
          box(u,.981,.038,.072,.087,.066,lead)
          part(stud,u,.981,.006,.033,.033,.012,zinc)
          part(rod,u+lever*.253,.981,.028,.041,.265,.042,zinc,0,true)
          part(stud,u+lever*.315,.957,.021,.031,.031,.041,zinc)
        }
      }
    }
    box(-.844,.568,.078,.288,.438,.022,lead)
    stamp(-.844,.568,.059,.282,.43,rib,plate)
    if(!low)box(.47,.91,.021,.026,.124,.031,0xd85220)
  }
  // The roof is also visible from the raised third-person camera.
  batch.box(x,top+2.95,z,3-.195,.121,span-.195,deep,door)
}

// Modular precast barricade. Keep the narrow bevel inside the footprint,
// including caps on the two end units, so no sight lines open at the seams.
export function barricade(batch,{x,z,w,d,h,color},low){
  const yaw=w>d?0:Math.PI/2,cs=w>d?1:0,sn=1-cs
  const angle=spin.setFromAxisAngle(up,yaw).clone()
  const side=sn,depth=Math.min(w,d)*.5
  const count=3,width=Math.max(w,d)/count
  // Keep the warning strip at waist height. With a scoped view down
  // the lane the first chevron used to meet the far guard's visor.
  const bank=[[0,0],[.241,0],[.292,.016],[.458,.044],[h-.93,.044],[h-.682,.044],
    [h-.041,.044],[h,.084]]
  const p=[],uv=[],idx=[],colors=[]
  const vert=(v,u,b,tone)=>{p.push(...v);uv.push(u,b);colors.push(tone,tone,tone)}
  const edge=width/2
  const ring=(s,i,t)=>{
    const [y,b]=bank[i]
    return [s*t*edge,y,s*(depth-b)]
  }
  for(const s of [-1,1]){
    for(let i=0;i<bank.length-1;i++){
      const j=p.length/3
      for(const [k,r] of [[-1,0],[1,0],[1,1],[-1,1]]){
        const mark=i===4
        vert(ring(s,i+r,k),mark?(danger[0]+(k>0?danger[2]:0))/size:-1,
          mark?1-(danger[1]+(r?0:danger[3]))/size:-1,[.59,.7,1.04,.97,.95,.92,1.05][i])
      }
      idx.push(j,j+1,j+2,j,j+2,j+3)
    }
    const cross=bank.map((_,i)=>ring(s,i,1)).concat(bank.map((_,i)=>ring(-s,i,-1)).reverse())
    for(const [i,v] of cross.entries()){
      const j=p.length/3
      for(const k of [[s*edge,.85,0],v,cross[(i+1)%cross.length]])vert(k,-1,-1,.82)
      idx.push(j,j+2,j+1)
    }
  }
  const j=p.length/3
  for(const s of [1,-1])for(const k of [-1,1])vert(ring(s,7,k),-1,-1,.95)
  idx.push(j,j+1,j+2,j,j+2,j+3)
  const g=new T.BufferGeometry()
  g.setAttribute('position',new T.Float32BufferAttribute(p,3))
  g.setAttribute('uv',new T.Float32BufferAttribute(uv,2))
  g.setAttribute('color',new T.Float32BufferAttribute(colors,3))
  g.setIndex(idx)
  g.computeVertexNormals()
  g.userData.skin=true
  const box=(u,v,b,w,h,d,col,kind)=>batch.box(x+sn*b+cs*u,v,z+cs*b-sn*u,w,h,d,col,yaw,{kind,side})
  for(let i=-1;i<=1;i++){
    const at=i*width
    batch.add(g,color,x+cs*at,0,z-sn*at,.996,1,1,angle,{kind:4,side})
    for(const s of [-1,1]){
      const end=at+s*(edge-.229)
      if(i===0)box(s*edge,.884,0,.04,1.767,depth*2-.13,gasket,-1)
      if(i!==s)continue
      for(const face of [-1,1]){
        const b=face*(depth-.044)
        box(end,1.319,b,.23,.105,.041,lead,2)
        box(end,1.322,b+.021*face,.179,.063,.014,face===1?0xd14b22:0xcdad82,0)
      }
    }
    if(!low)for(const edge of [-1,1])for(const face of [-1,1]){
      const u=at+.61*edge,axis=face===1?angle:spin.setFromAxisAngle(up,yaw+Math.PI)
      for(const v of [.629,1.305]){
        const b=(depth-.047)*face
        batch.add(stud,lead,x+sn*b+cs*u,v,z+cs*b-sn*u,.055,.055,.023,axis,{kind:2,side})
      }
    }
  }
}
