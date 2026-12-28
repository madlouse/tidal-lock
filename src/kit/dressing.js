import { shape } from './prop.js'
import * as T from 'three'

const {smoothstep:smooth,clamp}=T.MathUtils
const {PI}=Math
const hand=()=>({wrist:new T.Vector3(),hand:new T.Quaternion(),collect:true})

function tape(box,add) {
  const roll=(r,h,tint,z)=>{
    const cloth=new T.CylinderGeometry(r,r,h,26,1)
    add(cloth.rotateX(-PI/2),tint,0,0,z)
  }
  const bone=0xbfbb96,edge=0x9e9577,soft=0xb0b09a,ink=0x223331,flame=0xb65b29
  roll(.021,.117,bone,0)
  roll(.0205,.119,soft,0)
  roll(.018,.120,edge,0)
  roll(.017,.1205,bone,0)
  roll(.011,.121,soft,0)
  roll(.007,.122,ink,0)
  for(const z of [-.055,-.052,.045,.048,.052,.055])roll(.0213,.0013,edge,z)
  for(const z of [-.038,.035])roll(.022,.021,ink,z)
  for(const z of [-.045,.042])roll(.0224,.0029,flame,z)
  box(0,.0214,-.038,.023,.002,.023,ink)
  box(0,.0226,-.038,.015,.0009,.005,bone)
  box(0,.0226,-.038,.005,.001,.015,bone)
  box(.021,.005,-.038,.006,.022,.017,flame,.36)
  box(.036,.023,-.038,.042,.004,.017,flame,.32)
  box(.055,.029,-.038,.008,.005,.019,edge,.32)
}

// Single-point sling, woven webbing with a folded keeper, edge stitching
// and a sliding buckle. Its -Y axis runs from the vest to the stock.
function tether(box){
  box(0,-.5,0,.032,1,.006,0x3f443b)
  for(const s of [-1,1]){
    box(s*.013,-.5,0,.002,1,.0064,0x706348)
    box(s*.018,-.62,0,.005,.142,.012,0x343739)
  }
  for(const y of [-.55,-.62,-.69])box(0,y,0,.039,.025,.014,0x393b3d)
  box(0,-.804,0,.033,.067,.01,0x685841)
  box(0,-.927,0,.026,.124,.011,0x292b2d)
}

export function dressing(mount,material,hip) {
  let sling
  if(hip){
    sling=new T.Mesh(shape(tether),material)
    sling.name='Sling'
    mount.add(sling)
  }
  const kit=new T.Mesh(shape(tape),material)
  mount.add(kit)
  kit.name='Dressing'
  kit.visible=false
  const tongue=new T.BoxGeometry(1,1,1,20,1,6)
  const {position,uv}=tongue.attributes,colors=[],dye=new T.Color()
  for(let i=0;i<position.count;i++){
    const x=position.getX(i),z=position.getZ(i)
    const shade=x>.334||x<-.475?.54:Math.abs(z)>.4?.64:1
    dye.setHex(x>.39?0x6b4831:0xb65b29).multiplyScalar(shade*(.92+.08*Math.sin(x*130)))
    colors.push(dye.r,dye.g,dye.b)
    uv.setXY(i,.03125,.5)
    position.setY(i,position.getY(i)-.66*(1-4*x*x)+.1*Math.cos(z*9))
  }
  tongue.setAttribute('color',new T.Float32BufferAttribute(colors,3))
  const seal=new T.Mesh(tongue,material)
  seal.name='Pull tab'
  kit.add(seal)
  const left=hand(),right=hand()
  right.peel=true
  const zero=new T.Vector3(),v=new T.Vector3(),angle=new T.Euler(0,0,0,'YXZ')
  const shift=new T.Vector3(),turn=new T.Quaternion()
  function update(weapon,elapsed,amount,flinch,other,weight=0,frame,scale){
    const t=clamp(elapsed,0,2)
    // Finish unwrapping below the camera. Keep a level wrist when
    // consecutive kits are used with no raise of the rifle between them.
    const hold=(smooth(t,.16,.61)-smooth(t,1.215,1.625))*amount
    kit.visible=hold>0 && amount>.99
    // The belt is visible to other players. Draw the roll out along
    // the palm instead of materialising the whole cylinder at once.
    const full=Math.max(.001,smooth(t,.245,.405)-smooth(t,1.483,1.625))
    right.sling=hip?1:weight
    kit.scale.z=1-right.sling*(1-full)
    if(!amount)return
    const pull=smooth(t,.79,1.19)-smooth(t,1.77,1.99)
    const grip=smooth(t,.23,.74)-smooth(t,1.54,1.94)
    if(hip){
      const lift=smooth(t,.12,.54)-smooth(t,1.48,1.75)
      left.wrist.set(-.197+.016*hold-.022*pull,.124+.242*lift-.016*pull,-.449-.066*hold)
      left.wrist.add(hip)
    }else left.wrist.set(-.247+.016*hold-.022*pull,-.477+.219*hold-.016*pull,-.366-.066*hold)
    left.wrist.y-=.021*flinch
    left.hand.setFromEuler(angle.set(1.17-.21*pull*hold,-.28-.22*grip*hold,-.27+.24*pull*hold))
    // Interpolate the support wrist in the same space and with the
    // same depth correction as the rifle. Solve the pinch after that
    // interpolation so the tab cannot slip away during a camera change.
    if(other && weight){
      shift.copy(other.left.wrist).applyMatrix4(frame)
      turn.setFromRotationMatrix(frame)
      left.wrist.multiplyScalar(.32).lerp(shift,weight).divideScalar(scale)
      left.hand.slerp(turn.multiply(other.left.hand),weight)
    }
    weapon.releaseGrip(zero,amount,left)
    kit.position.set(.06,.044,-.09).applyQuaternion(left.hand).add(left.wrist)
    kit.quaternion.copy(left.hand)
    // Thumb and index follow the end of the tab while the other hand
    // counters the tension. Move the wrist about the pinch, not the palm.
    const peel=.078*pull
    seal.position.set(.055+peel*.5,.029+peel*.13,-.038)
    seal.scale.set(peel+.018,.0035,.016)
    seal.rotation.z=.25
    right.hand.setFromEuler(angle.set(.24+.14*pull,.32+.09*pull,-.04-.17*pull))
    if(other && weight)right.hand.slerp(turn.setFromRotationMatrix(frame).multiply(other.right.hand),weight)
    v.set(.068+peel,.029+peel*.26,-.038).applyQuaternion(left.hand).add(kit.position)
    right.wrist.set(.053,-.033,.094).applyQuaternion(right.hand).add(v)
    weapon.pinch(smooth(grip,.84,1)*amount,pull*hold)
    weapon.releaseGrip(zero,grip*amount,right,1)
  }
  return {update,kit,sling,left,right}
}
