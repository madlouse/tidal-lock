import { BOUNDS } from './map.js'
import * as T from 'three'

const {PI,sin,cos}=Math
const up=new T.Vector3(0,1,0)
const steel=0x273b42, dark=0x19292e,rubber=0x121c21,zinc=0x87928d
const faded=0xa49469, amber=0xe5a02f,oxide=0xb43b21,ivory=0xd9d5b9
const angles=[0,PI,-PI*.5,PI*.5]
const radius=BOUNDS+.36, stop=radius*2/30
const bollards=[-11.54,3.55]

// Pillars, ladders and booms are batched with the rest of the shore.
// X follows the edge of the platform, Z points inland, and Y is up.
export function structure(batch,x,z,yaw,low){
  const c=cos(yaw),s=sin(yaw),spin=new T.Quaternion(),delta=new T.Vector3()
  const tube=new T.CylinderGeometry(.5,.5,1,low?5:9,1,true)
  const rod=new T.CylinderGeometry(.5,.5,1,low?6:10)
  const square=new T.BoxGeometry()
  function point(a,b,d){
    return new T.Vector3(x+c*a+s*d,b,z-s*a+c*d)
  }
  function place(geo,X,Y,Z,w,h,d,color,coat=7,pitch=0,turn=0,roll=0){
    const p=point(X,Y,Z)
    spin.setFromEuler(new T.Euler(pitch,turn+yaw,roll,'YXZ'))
    batch.add(geo,color,p.x,Y,p.z,w,h,d,spin,coat)
  }
  function box(a,b,d,w,h,length,color,coat=8){
    const p=point(a,b,d)
    batch.box(p.x,p.y,p.z,w,h,length,color,yaw,coat)
  }
  function beam(a,b,w,color,coat=7,shape=square,depth=w){
    const A=point(...a),B=point(...b)
    delta.subVectors(B,A)
    const length=delta.length()
    spin.setFromUnitVectors(up,delta.normalize())
    batch.add(shape,color,(A.x+B.x)*.5,(A.y+B.y)*.5,(A.z+B.z)*.5,w,length,depth,spin,coat)
  }
  const pipe=(a,b,d,color,coat=7)=>beam(a,b,d,color,coat,tube)
  const post=(x,y,z,d,h,color,coat=7)=>place(rod,x,y,z,d,h,d,color,coat)
  return {point,place,box,beam,pipe,post,tube,rod,square}
}

// Keep the entire extension outside the traversable footprint.
// A dark reveal under the coping separates it from the tidal wall.
export function quay(batch,low){
  const ring=new T.TorusGeometry(.32,.079,low?5:9,low?20:32)
  const tape=new T.TorusGeometry(.32,.081,low?5:9,5,.452)
  const rope=new T.TorusGeometry(.436,.012,4,26)
  for(const [side,yaw] of angles.entries()){
    batch.nextSection()
    const {box,post,pipe,place}=structure(batch,-sin(yaw)*radius,-cos(yaw)*radius,yaw,low)
    const half=side<2?BOUNDS+.72:BOUNDS
    box(0,-1.1,0,2*half,2,.687,0x505651,9)
    box(0,-.176,-.327,2*half,.107,.063,steel)
    for(let j=0;j<30;j++){
      const x=-half+(j+.5)*half/15
      box(x,-.056,0,half/15-.009,.127,.72,j%3?0x767873:0x898882,9)
      if(j%3!==1){
        box(x,-.485,-.352,.4,.975,.184,rubber,5)
        box(x,-.463,-.432,.212,.944,.153,dark,5)
        box(x,-.21,-.418,.455,.087,.058,zinc)
      }
    }
    // Expansion joints and an angle along the top hide the change
    // from asphalt to the slightly proud, precast edging.
    box(0,.008,.351,2*half,.013,.017,steel)
    for(let j=0;j<30;j++){
      const a=(j-15)*stop,b=a+stop
      const road=side<2?j===6:j===15
      const nearGate=side<2?(j===10||j===16):(j===5||j===22)
      const x=(a+b)*.5
      box(a,.029,.122,.205,.04,.195,dark)
      if(!low){
        box(a,.057,.122,.168,.02,.168,zinc,7)
        for(const k of [-1,1])for(const l of [-1,1])
          post(a+k*.07,.074,.122+l*.07,.027,.019,steel)
      }
      pipe([a,.043,.122],[a,1.012,.122],.077,steel)
      post(a,.126,.122,.105,.164,0x353932,8)
      post(a,.547,.122,.089,.102,zinc)
      post(a,.995,.122,.093,.069,steel)
      if(road){
        const mid=(a+b)/2
        for(const k of [-1,1]){
          const hinge=mid+(stop*.5-.065)*k,tip=mid+.038*k
          pipe([hinge,.301,.122],[hinge,1.03,.122],.083,dark)
          pipe([tip,.301,.122],[tip,1.03,.122],.073,steel)
          pipe([hinge,.328,.122],[tip,.99,.122],.042,steel)
          for(const y of [.316,.976]){
            pipe([hinge,y,.122],[tip,y,.122],.068,amber,8)
            post(hinge,y,.122,.098,.114,zinc)
            post(tip,y,.122,.091,.109,steel)
            box(hinge-.3*k,y,.156,.249,.052,.019,ivory,8)
          }
        }
        box(mid,.74,.122,.261,.137,.105,dark)
        box(mid,.715,.199,.117,.21,.064,amber)
        continue
      }
      for(const height of [.548,1.004]){
        const top=height>.7
        const color=nearGate?zinc:top?amber:steel
        pipe([a,height,.122],[b,height,.122],top?.065:.047,color,nearGate?7:8)
        if(!low){
          for(const end of [-1,1]){
            pipe([x+end*(stop/2-.123),height,.122],[x+end*(stop/2-.043),height,.122],
              top?.076:.054,top?dark:zinc)
          }
        }
      }
      if(!nearGate){
        box(x,.11,.125,stop-.06,.102,.027,0x3a443f)
        if(j%3===2)box(x,.11,.143,.265,.061,.011,ivory,7)
      }else{
        // Ladder lives on the seaward face. Its handholds curve back
        // in towards the two fence posts above the maintenance access.
        const u=side<2?bollards[j===10?0:1]:x
        const t=side<2?u+Math.sign(u)*.99:u+.76
        for(const k of [-1,1]){
          const y=t+.273*k
          pipe([y,-1.74,-.579],[y,.305,-.579],.061,amber,8)
          pipe([y,.305,-.579],[y,.42,-.46],.061,amber,8)
          pipe([y,.42,-.46],[y,.42,-.235],.061,amber,8)
          pipe([y,.42,-.235],[y,.09,-.183],.061,amber,8)
          post(y,.059,-.183,.094,.114,steel)
          pipe([y,-.595,-.576],[y,-.595,-.33],.066,steel)
        }
        for(let y=-.057;y>-1.5;y-=.311)pipe([t-.27,y,-.58],[t+.27,y,-.58],.039,zinc)
        if(side<2){
          box(u,.054,-.194,.793,.094,.317,oxide,8)
          for(const k of [-1,1]){
            const q=u+k*.192
            post(q,.116,-.203,.247,.069,0x923419,8)
            post(q,.237,-.203,.18,.226,oxide,8)
            post(q,.329,-.203,.239,.067,oxide,8)
            if((u>0?-1:1)===k){
              const wrap=new T.TorusGeometry(.101,.023,low?4:7,low?10:18)
              place(wrap,q,.231,-.203,1,1,1,0x95866a,7,PI*.5)
              place(wrap,q,.278,-.203,1,1,1,0xa19775,7,PI*.5)
            }
            if(!low)for(const l of [-1,1])post(u+k*.336,.11,l*.109-.194,.04,.043,steel)
          }
        }
      }
    }
    // Buoy cradles in front of the stanchions. Four painted strips sit
    // on the curved float. The thin outer grab line returns to each.
    for(const j of side<2?[-5,3]:[-9,8]){
      const x=stop*j
      box(x,.648,.198,.096,.737,.081,steel)
      box(x,.657,.208,.707,.117,.07,steel)
      place(ring,x,.642,.319,1,1,1,0xe44b16,8)
      if(!low)place(rope,x,.642,.319,1,1,1,faded,7)
      for(let n=0;n<4;n++){
        const angle=n*PI*.5+.78
        place(tape,x,.642,.319,1,1,1,ivory,7,0,0,angle-.226)
        if(!low)pipe([x+.384*cos(angle),.642+.384*sin(angle),.319],
          [x+.441*cos(angle),.642+.441*sin(angle),.319],.026,ivory)
      }
      for(const s of [-1,1])box(x+s*.235,.38,.312,.049,.13,.207,steel)
    }
    if(side>=2)for(const x of [-28.35,28.35]){
      // Work lights, access rungs, crown and conduit.
      post(x,.285,-.063,.465,.55,steel)
      post(x,5.92,-.063,.201,11.52,steel)
      post(x,11.67,-.063,.345,.177,zinc)
      box(x,11.714,-.063,3.01,.186,.235,dark)
      for(const s of [-1,1]){
        pipe([x,10.77,-.06],[x+1.15*s,11.78,-.06],.085,steel)
        for(const h of [11.93,12.54]){
          box(x+.732*s,h,-.063,1.364,.55,.46,steel)
          box(x+.732*s,h,.17,1.293,.511,.102,zinc)
          box(x+.732*s,h,.23,1.241,.453,.038,ivory,4)
          for(const i of [-1,0,1])box(x+.732*s+.293*i,h,.254,.02,.46,.013,dark)
        }
      }
    }
  }
}

// Four hawsers. One end follows the actual cleat and fairlead on the
// moving hull. The other end lies under a fixed post cap on the quay.
// Reuse the same indexed strips and scratch vectors every frame.
export function mooring(boats,material,low){
  const n=low?8:16,sides=low?5:8
  const rings=n+2,count=4*rings*sides
  const g=new T.BufferGeometry()
  const attr=(name,size)=>{
    const a=new T.BufferAttribute(new Float32Array(count*size),size)
    g.setAttribute(name,a)
    return a
  }
  const points=attr('position',3),normals=attr('normal',3)
  const colors=attr('color',3),finish=attr('stone',1)
  points.setUsage(T.DynamicDrawUsage)
  normals.setUsage(T.DynamicDrawUsage)
  const indices=[],c=new T.Color(0xa99777)
  for(let j=0;j<4;j++)for(let i=0;i<rings;i++){
    const base=(j*rings+i)*sides
    for(let k=0;k<sides;k++){
      const a=base+k,b=base+(k+1)%sides
      const t=(i%2===k%2?1.15:.79)*(i<1||i===rings-1?.57:1)
      colors.setXYZ(a,c.r*t,c.g*t,c.b*t)
      finish.setX(a,7)
      if(i<rings-1)indices.push(a,b,a+sides,b,b+sides,a+sides)
    }
  }
  g.setIndex(indices)
  const mesh=new T.Mesh(g,material)
  mesh.name='Mooring lines'
  const anchor=new T.Vector3(),cleat=new T.Vector3(),lead=new T.Vector3()
  const centre=new T.Vector3(),tangent=new T.Vector3(),radial=new T.Vector3()
  const u=new T.Vector3(),v=new T.Vector3()
  function update(){
    for(let j=0;j<4;j++){
      const b=boats[j>>1],sign=j>=2?-1:1
      b.updateMatrix()
      const bow=j%2
      cleat.set(bow?3.36:-4.46,bow?1.728:1.447,.902).applyMatrix4(b.matrix)
      lead.set(bow?4.10:-4.876,bow?1.916:1.457,bow?1.19:1.426).applyMatrix4(b.matrix)
      anchor.set((bollards[bow]+(bow?-.192:.192))*sign,.243,(-radius-.203)*sign)
      const sag=(bow?.69:1.05)-(lead.y-(bow?.866:.407))*.61
      for(let i=0;i<rings;i++){
        const x=(i-1)/n
        if(!i){
          centre.copy(cleat)
          tangent.subVectors(lead,cleat)
        }else{
          centre.lerpVectors(lead,anchor,x)
          centre.y-=x*(1-x)*sag
          tangent.subVectors(anchor,lead)
          tangent.y-=(1-2*x)*sag
        }
        u.crossVectors(tangent,up).normalize()
        v.crossVectors(tangent,u).normalize()
        for(let k=0;k<sides;k++){
          const phi=2*PI*k/sides,idx=(j*rings+i)*sides+k
          radial.copy(u).multiplyScalar(cos(phi)).addScaledVector(v,sin(phi))
          normals.setXYZ(idx,radial.x,radial.y,radial.z)
          radial.multiplyScalar(.023).add(centre)
          points.setXYZ(idx,radial.x,radial.y,radial.z)
        }
      }
    }
    points.needsUpdate=normals.needsUpdate=true
  }
  update()
  g.computeBoundingSphere()
  g.boundingSphere.radius+=1
  return {mesh,update}
}
