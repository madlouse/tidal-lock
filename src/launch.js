import * as T from 'three'

// One harbor launch, deployed in the two directions without duplicating
// geometry or materials. X points to the bow, Y=0 is the waterline.
// Dimensions are in metres. Stations determine flare and freeboard, so
// rails, rub strakes, fenders and sheer rise together.
export function buildLaunch(batch,material,low){
  const {cos,sin,PI}=Math
  const rubber=0x141d20,coal=0x192932,alloy=0x98a5a2,white=0xded8bf
  const oxide=0x993716,orange=0xd94918,strip=0xff8938
  const glass=0x102836,line=0x98785a
  const block=new T.BoxGeometry()
  const steel=0x283940
  const shaft=new T.CylinderGeometry(.5,.5,1,low?6:10)
  const upright=new T.Vector3(0,1,0),dir=new T.Vector3(),spin=new T.Quaternion()
  function pipe(a,b,d,color=alloy,finish=7) {
    dir.set(b[0]-a[0],b[1]-a[1],b[2]-a[2])
    const length=dir.length()
    spin.setFromUnitVectors(upright,dir.normalize())
    batch.add(shaft,color,(a[0]+b[0])*.5,(a[1]+b[1])*.5,(a[2]+b[2])*.5,d,length,d,spin,finish)
  }
  const rod=(x,y,z,d,h,c,id)=>pipe([x,y,z],[x,y+h,z],d,c,id)
  const box=(x,y,z,w,h,d,c,id=6)=>batch.box(x,y,z,w,h,d,c,0,id)
  const hoop=(shape,x,y,z,color,yaw=0,pitch=0,lean=0,finish=7)=>{
    spin.setFromEuler(new T.Euler(pitch,yaw,lean,'YXZ'))
    batch.add(shape,color,x,y,z,1,1,1,spin,finish)
  }
  function surface(points,c,finish=6){
    const quad=new T.BufferGeometry()
    quad.setAttribute('position',new T.Float32BufferAttribute(points.flat(),3))
    quad.setIndex([0,1,2,2,1,3])
    quad.computeVertexNormals()
    batch.add(quad,c,0,0,0,1,1,1,null,finish)
  }
  const sections=[[-5.22,1.42,.02],[-4.27,1.62,.01],[-3.1,1.74,0],
    [-1.67,1.795,.018],[0,1.82,.07],[1.6,1.76,.134],[2.85,1.58,.245],
    [3.75,1.30,.394],[4.7,.79,.54],[5.35,.36,.637],[5.7,.07,.663]]
  const top=([,,lift])=>1.29+lift
  const point=(s,side,offset,scale=1)=>[s[0],top(s)+offset,s[1]*side*scale]
  const belts=[[-2.45,.55,0x582719],[-1.27,.91,oxide],[-.87,.958,0xc33b13],[-.44,.997,0xd14d1b],
    [-.39,1.006,white],[-.34,1.009,coal],[-.148,1.004,oxide],[-.041,.987,strip],[0,.968]]
  for(let j=1;j<sections.length;j++){
    const a=sections[j-1],b=sections[j]
    surface([a,b].flatMap(s=>[point(s,-1,0,.968),point(s,1,0,.968)]),0x414744)
    for(const side of [-1,1]){
      const [u,v]=side>0?[a,b]:[b,a]
      for(let k=1;k<belts.length;k++){
        const [y,w,c]=belts[k-1],[z,d]=belts[k]
        surface([point(u,side,y,w),point(v,side,y,w),point(u,side,z,d),point(v,side,z,d)],c)
      }
      pipe(point(a,side,-.23,1.015),point(b,side,-.23,1.015),.186,rubber,5)
      if(!low){
        pipe(point(a,side,-.435,1.005),point(b,side,-.435,1.005),.025,alloy)
        pipe(point(a,side,-.862,.96),point(b,side,-.862,.96),.017,oxide)
      }
      const rail=(q,h)=>point(q,side,h,.933)
      pipe(rail(a,-.014),rail(a,.695),.043,orange)
      pipe(rail(a,.70),rail(b,.70),.048,orange)
      pipe(rail(a,.342),rail(b,.342),.029,coal)
      if(!low){
        pipe(rail(a,-.01),rail(a,.108),.092,coal)
        pipe(rail(a,.648),rail(a,.728),.066,alloy)
        pipe(rail(a,.032),rail(b,.032),.049,orange)
      }
    }
  }
  pipe([5.676,.14,0],[5.676,1.79,0],.237,rubber,5)
  box(-5.195,.442,0,.103,1.712,2.84,oxide)
  box(-5.231,1.056,0,.113,.183,2.88,rubber)
  // Rounded, outward-raked wheelhouse. The reveal around each pane has
  // three actual depths. The forward and aft window posts meet the roof.
  function sill(y,rear,nose,w,cut){
    return [[rear+cut,y,-w],[nose-cut,y,-w],[nose,y,-w+cut],[nose,y,w-cut],
      [nose-cut,y,w],[rear+cut,y,w],[rear,y,w-cut],[rear,y,-w+cut]]
  }
  function ring(a,b,c,id){
    for(let j=0;j<a.length;j++){
      const k=(j+1)%a.length
      surface([a[j],b[j],a[k],b[k]],c,id)
    }
  }
  const base=sill(1.26,-2.92,2.32,1.305,.235)
  const seam=sill(2.12,-2.84,2.24,1.272,.223)
  const ledge=sill(2.23,-2.835,2.232,1.269,.22)
  const bottom=sill(2.265,-2.674,1.931,1.145,.24)
  const sillTop=sill(3.238,-2.785,2.183,1.233,.246)
  const canopy=sill(3.265,-2.926,2.353,1.324,.24)
  const hat=sill(3.404,-2.9,2.351,1.32,.24)
  const roof=sill(3.50,-2.79,2.24,1.23,.20)
  ring(base,seam,orange,10)
  ring(seam,ledge,strip)
  ring(ledge,bottom,oxide)
  ring(bottom,sillTop,glass,2)
  ring(sillTop,canopy,rubber)
  ring(canopy,hat,orange)
  ring(hat,roof,strip)
  box(-.275,3.447,0,4.97,.108,2.44,white)
  for(let j=0;j<8;j++){
    const k=(j+1)%8
    pipe(bottom[j],bottom[k],.085,coal)
    pipe(sillTop[j],sillTop[k],.076,rubber)
    pipe(bottom[j],sillTop[j],.107,orange)
    pipe(hat[j],hat[k],.041,white)
    const div=j===0 || j===4?4:j===2 || j===6?3:1
    for(let i=1;i<div;i++){
      const at=p=>p[j].map((x,l)=>x+(p[k][l]-x)*i/div)
      pipe(at(bottom),at(sillTop),.097,orange)
    }
  }
  for(const side of [-1,1]){
    const bz=1.308*side
    box(-.286,2.015,bz,4.54,.049,.02,white)
    box(-.29,1.477,bz,4.59,.102,.022,oxide)
    // Cabin door and hinges. Raised steps continue to the roof handhold.
    box(-2.032,1.799,bz,.787,.959,.052,rubber)
    box(-2.032,1.808,bz+side*.026,.744,.935,.043,orange)
    box(-2.27,1.98,bz+side*.066,.178,.04,.048,alloy)
    for(const y of [1.472,2.114])box(-1.64,y,bz+side*.038,.066,.14,.034,alloy)
    for(const x of [.84,1.31]){
      const a=[x,1.32,side*1.373]
      pipe(a,[x,3.372,side*1.373],.034)
      pipe([x,3.372,side*1.373],[x,3.528,side*1.01],.034)
    }
    for(let i=0;i<6;i++)pipe([.84,1.529+.318*i,side*1.373],[1.31,1.529+.318*i,side*1.373],.032)
    // The diagonal wipers and the aft engine vents break the reflection.
    if(!low)for(let i=0;i<4;i++){
      const x=-2.23+i*1.057
      pipe([x,2.29,side*1.207],[x+.55,2.85,side*1.281],.021,rubber,5)
      pipe([x+.55,2.54,side*1.248],[x+.56,3.085,side*1.294],.027,rubber,5)
    }
    box(-1.35,1.804,bz,.413,.34,.048,coal)
    for(let i=0;i<5;i++)box(-1.35,1.682+i*.063,bz+side*.03,.403,.022,.03,orange)
    box(-.35,3.575,.984*side,.41,.19,.35,coal)
    rod(-.35,3.652,.976*side,.162,.124,side<0?0x12ac60:0xef3014,3)
    rod(-.35,3.775,.976*side,.188,.026,coal)
    // Lifebuoy with bands and an outside grab line.
    const z=1.397*side
    hoop(new T.TorusGeometry(.314,.073,low?5:9,24),-2.755,2.052,z,0xed4c14)
    if(!low)hoop(new T.TorusGeometry(.415,.011,4,24),-2.755,2.052,z,line)
    for(const s of [-1,1]){
      box(-2.755+.312*s,2.052,z,.159,.14,.16,white)
      box(-2.755,2.052+.312*s,z,.14,.159,.16,white)
    }
    // Tied recycled tyres. Raised tread follows the major circle.
    // A worn shoulder, shallow tread and the raised bead around each
    // opening give different highlights. Bake the grime around the bore.
    const face=low?
      [[.209,.076,.46],[.227,.107,.93],[.362,.127,1.22],[.448,.104,1.09],[.474,.073,.83]]:
      [[.209,.076,.44],[.219,.1,1],[.243,.109,1.3],[.25,.098,.61],[.264,.107,.89],
        [.308,.121,.99],[.334,.125,1.33],[.343,.12,.7],[.374,.124,1.11],[.41,.12,1.25],
        [.445,.103,1.36],[.466,.088,1.09],[.473,.067,.81]]
    const profile=[...face.map(([r,z,t])=>[r,-z,t]),...face.slice().reverse(),[.209,-.076,.44]]
    const tyre=new T.LatheGeometry(profile.map(([r,z])=>new T.Vector2(r,z)),low?18:32)
    tyre.rotateX(Math.PI/2)
    const tone=[]
    for(let i=0;i<tyre.attributes.position.count;i++){
      const a=profile[i%profile.length][2]
      tone.push(a,a,a)
    }
    tyre.setAttribute('color',new T.Float32BufferAttribute(tone,3))
    // Different lengths of lashing, sizes and bearing. The two ropes
    // meet the rail separately and belly out under their own weight.
    const tyres=[
      [1,-.19,.145,.96,-.078],[2,.087,.035,1.047,.054],
      [3,-.064,.03,.912,-.135],[5,.095,-.052,1.08,-.052],
      [7,-.105,-.371,.966,-.164]
    ]
    for(const [j,tilt,yaw,size,hang] of tyres){
      const s=sections[j]
      const [x,y]=point(s,side,-.355+hang+side*.021*sin(j*3.72))
      const z=side*(s[1]+.204*size)
      const bearing=-yaw*side
      const pitch=-(.117+.04*cos(j))*side
      spin.setFromEuler(new T.Euler(pitch,bearing,tilt,'YXZ'))
      const axle=spin.clone()
      const attach=(u,v,d)=>new T.Vector3(u,v,d*side).applyQuaternion(axle)
        .multiplyScalar(size).add(new T.Vector3(x,y,z)).toArray()
      batch.add(tyre,0x2c3435,x,y,z,size,size,size,axle,5)
      for(const a of [-.23,.23]){
        const knot=attach(a*.65,.415,.097)
        const direction=Math.sign(a),other=sections[j+direction]
        const anchor=point(s,side,.342,.933)
        const end=point(other,side,.342,.933)
        const tied=anchor.map((u,i)=>u+.225/Math.abs(other[0]-x)*(end[i]-u))
        const twine=j===5?0x645949:0xa18a66
        if(low)pipe(attach(a*.56,.263,.119),tied,.046,twine)
        else{
          const mid=knot.map((u,i)=>(u+tied[i])*.5)
          mid[0]+=.008*direction
          mid[1]-=.018+.014*(1.+sin(j+side+a))
          mid[2]+=.044*side
          pipe(knot,mid,.038,twine)
          pipe(mid,tied,.038,twine)
          // Continue around the bead. Finish with a second strand
          // along the inboard side and a short knot above the tread.
          const loop=[knot,attach(a*.47,.32,.137),attach(a*.29,.205,.106),
            attach(a*.26,.18,.055),attach(a*.26,.18,-.065),attach(a*.44,.326,-.125),tied]
          for(let i=1;i<loop.length;i++)pipe(loop[i-1],loop[i],.033,twine)
          pipe(attach(a*.64,.4,.106),attach(a*.66,.465,.084),.069,0x786249)
        }
        pipe([tied[0],tied[1]-.036,tied[2]],[tied[0],tied[1]+.041,tied[2]],.058,line)
      }
      if(low)continue
      for(let a=0;a<32;a++){
        const rad=a*PI/16
        const p=attach(.475*cos(rad),.475*sin(rad),0)
        spin.setFromEuler(new T.Euler(0,.175*side,rad,'ZXY')).premultiply(axle)
        batch.add(block,0x2c3436,...p,size*.022,size*.068,size*.161,spin,5)
      }
    }
    // Twin stern drives, cleats and exhaust.
    box(-5.25,.82,.71*side,.58,.864,.56,coal,5)
    box(-5.27,1.247,.71*side,.524,.09,.501,alloy)
    box(-3.645,1.51,.99*side,.907,.49,.8,coal)
    box(-3.645,1.787,.99*side,.956,.077,.847,white)
    for(const x of [-4.46,3.36]){
      rod(x,x>0?1.58:1.302,.87*side,.101,.215,coal)
      pipe([x-.159,x>0?1.79:1.5,.87*side],[x+.159,x>0?1.79:1.5,.87*side],.076,coal)
    }
    // Guide the mooring lines between stanchions, clear of the
    // outboard edge of the inflated tyres as the hull pitches.
    for(const [x,y,z] of [[4.1,1.916,1.19],[-4.876,1.457,1.426]]){
      const a=side*z
      box(x,y-.112,a,.31,.135,.223,coal,5)
      box(x,y-.04,a,.274,.029,.202,alloy,7)
      for(const k of [-1,1]){
        rod(x+k*.109,y-.042,a,.046,.109,alloy)
        rod(x+k*.109,y+.05,a,.068,.026,steel)
      }
    }
    pipe([-.77,3.461,.72*side],[-1.33,4.98,.29*side],.084,orange)
    pipe([-1.33,4.98,.29*side],[-1.46,5.442,.18*side],.055,white)
    pipe([-1.4,3.52,.89*side],[-1.46,5.442,.18*side],.039,coal)
    rod(-1.855,3.48,.83*side,.112,.139,coal)
    pipe([-1.855,3.57,.83*side],[-2.13,5.25,.81*side],.033,coal)
    pipe([-2.13,5.25,.81*side],[-2.31,6.478,.8*side],.017,alloy)
  }
  // Mast, navigation repeater, direction finder, radar, spotlight.
  box(-1.39,4.967,0,.232,.092,1.34,white)
  pipe([-1.46,5.435,-.192],[-1.46,5.435,.192],.102,white)
  rod(-1.443,5.406,0,.088,.85,steel)
  rod(-1.443,6.239,0,.178,.147,white,4)
  rod(-1.443,6.38,0,.182,.038,coal)
  rod(-1.443,6.407,0,.101,.14,coal)
  rod(-1.443,6.209,0,.197,.031,coal)
  rod(-1.438,5.817,0,.327,.223,orange)
  pipe([-1.443,5.547,-.626],[-1.443,5.547,.612],.051,alloy)
  rod(-.29,3.49,0,.312,.41,coal)
  rod(-.29,3.855,0,.69,.317,white)
  box(-.285,4.23,0,1.48,.169,.31,white)
  box(-.27,4.23,0,1.5,.056,.325,coal)
  rod(1.65,3.501,0,.177,.302,steel)
  pipe([1.415,3.786,0],[1.98,3.786,0],.444,white)
  pipe([1.98,3.786,0],[2.045,3.786,0],.431,coal)
  pipe([2.045,3.786,0],[2.05,3.786,0],.338,0xffd788,4)
  return batch.mesh(material)
}


// A weathered marking baked on transparent film, mapped into the paint
// of each sloping panel by its real local coordinates.
export function pilotMark(){
  // One atlas for both shorelines. Padding prevents bleed into the
  // smaller stencils when the wheelhouse is seen across the water.
  const c=typeof OffscreenCanvas==='function'?new OffscreenCanvas(768,384):document.createElement('canvas')
  c.width=768
  c.height=384
  const ctx=c.getContext('2d')
  let seed=174
  const draw=()=>((seed=Math.imul(seed,1664525)+1013904223>>>0)/4294967296)
  for(const [index,number] of ['07','12'].entries()){
    ctx.setTransform(1,0,0,1,0,16+192*index)
    ctx.fillStyle='#eadfbe'
    ctx.font='900 154px sans-serif'
    ctx.textAlign='center'
    ctx.fillText('PILOT',318,139,564)
    ctx.strokeStyle='#d7c39e'
    ctx.lineWidth=4
    ctx.strokeRect(615,31,116,97)
    ctx.font='bold 70px monospace'
    ctx.fillText(number,673,104)
    ctx.fillStyle='#1f2b31'
    ctx.fillRect(615,121,116,16)
    for(let n=0;n<1798;n++)ctx.clearRect(draw()*768,draw()*160,draw()*4.12,draw()*2.2)
    ctx.clearRect(316,0,2,160)
  }
  const decal=new T.CanvasTexture(c)
  decal.colorSpace=T.SRGBColorSpace
  return decal
}
