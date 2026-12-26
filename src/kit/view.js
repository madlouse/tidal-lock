import * as T from 'three'
import { handWeapon, component, orient } from './pose.js'

const {sin,cos,PI}=Math
const {smoothstep:smooth,damp}=T.MathUtils

function collimator(root,camera) {
  const glass=new T.Mesh(new T.CircleGeometry(.0223,8,PI/8),new T.MeshBasicMaterial({
    color:0x65c8ca,transparent:true,opacity:.071,depthWrite:false,fog:false
  }))
  root.add(glass)
  const dot=new T.Mesh(new T.CircleGeometry(.000335,20),new T.MeshBasicMaterial({
    color:0xff4322,transparent:true,depthTest:false,depthWrite:false,fog:false
  }))
  const rim=new T.Mesh(new T.RingGeometry(.00032,.00045,20),new T.MeshBasicMaterial({
    color:0x410900,transparent:true,depthTest:false,depthWrite:false,fog:false
  }))
  const core=new T.Mesh(new T.RingGeometry(.000001,.000154,20),new T.MeshBasicMaterial({
    color:0xffd381,transparent:true,depthTest:false,depthWrite:false,fog:false
  }))
  dot.renderOrder=10
  rim.renderOrder=11
  core.renderOrder=12
  dot.add(rim,core)
  dot.position.z=-.084
  camera.add(dot)
  return dot
}

export function viewWeapon(camera,parts,material) {
  const mount=new T.Group()
  // Real perspective within the collision envelope of the local camera.
  mount.scale.setScalar(.32)
  camera.add(mount)
  const weapon=handWeapon(parts,material,mount)
  const gun=weapon.root
  const arms=['ForeL','ForeR'].map(name=>component(parts,material,mount,name))
  const dot=collimator(gun,camera)
  const elbow=new T.Vector3()
  let kick=0, stride=0, pace=0, sprint=0, kickTime=.3
  function update(dt,t,p,ads,shot) {
    if(shot)kickTime=0
    kick=Math.exp(-kickTime*23)
    kickTime+=dt
    pace=damp(pace,p.moving?1:0,14,dt)
    sprint=damp(sprint,p.sprint?1:0,10,dt)
    stride+=dt*(9+6*sprint)
    const r=p.reload?1-p.reload/1.6:0
    const reload=smooth(r,0,.19)-smooth(r,.77,1)
    const heal=p.heal?Math.min(1,p.heal*4,(2-p.heal)*4):0
    const lower=Math.max(heal,sin((p.search||0)*PI))
    const zoom=ads*(1-reload)*(1-lower)
    const loose=1-zoom
    const bob=loose*(sin(2*t)*.0024+pace*.007*sin(stride*2))
    const side=Math.min(1,camera.aspect*.93)
    const recoil=kick*(1-zoom*.71)
    gun.position.set(
      loose*(.139*side+.012*pace*cos(stride))+reload*.032,
      loose*(-.104-.034*sprint)+bob-lower*.208+reload*.024,
      -.216-loose*.096+recoil*.037-reload*.094
    )
    gun.rotation.set(
      loose*.111+recoil*.072-lower*.38-reload*.184-sprint*.157,
      loose*.175*side+reload*.12+sprint*.201,
      -loose*.07-reload*1.05+bob*1.23+sprint*.14,'YXZ'
    )
    if(material.userData.focus)
      material.userData.focus.value=smooth(zoom,.26,.59)*(1-smooth(zoom,.892,.985))
    dot.visible=zoom>.9
    weapon.update(r,kick)
    for(let i=0;i<2;i++) {
      const wrist=weapon.wrists[i]
      elbow.set(i?.345:-.278,-.44,.015).sub(wrist).setLength(.28).add(wrist)
      orient(arms[i],elbow,wrist,.28)
    }
  }
  return {mount,muzzle:weapon.muzzle,weapon,dot,update}
}
