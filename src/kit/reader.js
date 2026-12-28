import * as T from 'three'
import { shape } from './prop.js'

const {smoothstep:smooth}=T.MathUtils

// The access key shares the rail grip, with its exposed display pitched
// toward the operator. All dimensions are relative to the centre of the palm.
function housing(box,add){
  const rim=0x232c2c,grip=0x232628,lock=0x6a7065,ochre=0xc4802e
  const cylinder=(r,h,z,finish=2,color=grip)=>
    add(new T.CylinderGeometry(r,r,h,12).rotateX(-Math.PI/2),color,0,0,z,0,finish)
  cylinder(.0214,.113,-.002)
  for(let i=-5;i<=5;i++)cylinder(.0228,.004,i*.01)
  cylinder(.022,.007,.059,4,lock)
  cylinder(.020,.008,.064)
  cylinder(.016,.004,.069,4,rim)
  box(0,-.002,-.076,.043,.031,.043,grip,0,2)
  box(0,0,-.103,.065,.036,.077,grip,0,2)
  box(0,.009,-.103,.069,.019,.079,lock,0,3)
  box(0,.017,-.103,.066,.009,.074,rim,0,3)
  box(0,.021,-.105,.055,.004,.047,0x0b1b1e,0,3)
  box(0,.023,-.105,.052,.0012,.044,0x0d2227,0,2)
  box(0,.003,-.144,.05,.018,.01,rim,0,2)
  box(0,.002,-.149,.043,.012,.002,0x874425,0,4)
  for(const x of [-1,1]){
    for(const z of [-.138,-.072]){
      box(.029*x,.004,z,.014,.035,.019,grip,0,2)
      add(new T.CylinderGeometry(.003,.003,.004,8),lock,.029*x,.021,z,0,4)
      box(.029*x,.023,z,.0038,.0006,.0007,grip,.24,2)
    }
    for(let z=0;z<7;z++)box(x*.0345,.014,-.087-.006*z,.0023,.015,.003,rim,0,2)
    box(.029*x,.022,-.104,.0018,.001,.041,ochre,0,3)
    for(const z of [-.097,-.106,-.115])box(x*.035,.002,z,.0036,.01,.006,ochre,0,3)
    box(x*.018,.022,-.073,.013,.002,.005,lock,0,2)
  }
  // Status panel. Etched aerial, bars, and six unread contact slots.
  const line=(x,z,w,h,c,mode=10)=>box(x,.0239,z,w,.0005,h,c,0,mode)
  const mint=0x8bc9bd,dim=0x366064,orange=0xf6923d
  line(-.012,-.108,.003,.011,mint)
  line(-.012,-.114,.014,.0016,mint)
  for(let i=0;i<3;i++)line(-.012,-.117-.003*i,.017-.004*i,.001,dim)
  for(let i=0;i<4;i++)line(.004+i*.005,-.107-i*.002,.0032,.004+i*.004,i<3?mint:dim)
  for(let i=0;i<6;i++)line(-.018+i*.007,-.091,.005,.006,dim,2)
  line(0,-.099,.042,.0008,dim)
  for(let i=0;i<6;i++)line(.002+i*.0034,-.12,i%3?.001:.002,.003,orange)
  box(0,.022,-.073,.014,.002,.004,ochre,0,3)
}

const chase=(v,to,slew)=>v+T.MathUtils.clamp(to-v,-slew,slew)

// Let the support hand lower before it returns to the rail. Releasing
// the search control during the sweep keeps the current angle. The next
// press has its own timer, even if it arrives before the hand settles.
export function searchMotion(){
  const motion={time:0,pass:0}
  let release=0
  return (progress,dt,cut=false)=>{
    let {time,pass}=motion
    if(cut)time=pass=release=0
    else if(progress){
      // On a new press, match the current wrist height on the inbound
      // curve. The two sweeps have different start times and slopes.
      if(progress<time && time>.5){
        if(time>.819)time=(1-time)*.193/.192
        else time=.366-.189*T.MathUtils.clamp((time-.655)/.164,0,1)
      }
      // Catch up after a camera cut or a slow room update. At higher
      // display rates follow the 60 Hz clock without anticipating it.
      if(progress-time>.075){
        time=progress
        pass=smooth(time,.305,.701)
      }else{
        time=chase(time,progress,dt)
        pass=chase(pass,smooth(time,.305,.701),3.8*dt)
      }
      release=0
    }else if(time){
      if(!release)release=time<.366?-1:1
      time=release<0?Math.max(0,time-dt):Math.max(.655,time)+dt
      if(time>=1 || !time)time=pass=release=0
    }
    motion.time=time
    motion.pass=pass
    return motion
  }
}

export function reader(mount,material,poseHand){
  const key=new T.Mesh(shape(housing),material)
  key.name='Access key'
  key.visible=false
  // Stow the unused unit below the eye. Three's geometric raycaster
  // traverses invisible children even when nothing is submitted.
  key.position.y=-1
  mount.add(key)
  const fill=new T.Mesh(shape(box=>{
    for(let i=0;i<6;i++)box(-.018+i*.007,.0246,-.091,.0049,.0008,.0057,0xffad55,0,10)
  }),material)
  fill.name='Access status'
  key.add(fill)
  const left={wrist:new T.Vector3(),hand:new T.Quaternion(),collect:true}
  const zero=new T.Vector3(),pose=new T.Euler(0,0,0,'YXZ')
  const v=new T.Vector3(),q=new T.Quaternion()
  function seat(weapon,t,amount,stream,progress){
    // Measure from the actual glove after blending the two cameras.
    // The case of the reader retracts into the palm as the hand leaves.
    const ready=smooth(amount,.61,.995)
    const pull=(smooth(t,.215,.349)-smooth(t,.675,.791))*ready
    const compact=1-stream*(1-pull)
    key.visible=t>.16 && t<.84 && amount>.61 && compact>.02
    if(!key.visible){key.position.y=-1;return}
    key.quaternion.copy(weapon.root.quaternion).multiply(weapon.grip.quaternion)
    key.scale.z=compact
    key.position.set(.064,.054,-.076).applyQuaternion(key.quaternion).add(weapon.wrists[0])
    fill.geometry.setDrawRange(0,36*Math.floor(6*smooth(progress,.208,.662)))
  }
  function update(weapon,{time:t,pass},weight,turn,flinch,other,bridge,frame,scale,progress){
    key.visible=false
    if(!weight){key.position.y=-1;return}
    const present=smooth(t,.177,.366)-smooth(t,.655,.819)
    left.wrist.set(-.283+.084*present+.035*pass,-.556+.305*present-.02*flinch,-.35-.127*present)
    left.hand.setFromEuler(pose.set(1+.18*present-.083*pass,.32-.29*pass-.022*turn,-.12-.27*pass))
    if(other && bridge){
      v.copy(other.wrist).applyMatrix4(frame)
      left.wrist.multiplyScalar(.32).lerp(v,bridge).divideScalar(scale)
      left.hand.slerp(q.setFromRotationMatrix(frame).multiply(other.hand),bridge)
    }
    weapon.releaseGrip(zero,weight,left)
    seat(weapon,t,weight,bridge,progress)
  }
  return {key,seat,update,poseHand}
}
