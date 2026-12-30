import * as T from 'three'
import { shape } from './prop.js'

// Two rigid additions to the patrol rig. Dimensions are local metres.
// Keep the face, arms, backpack, grip, sight and all their pivots intact.
const rubber=0x1c2428, steel=0x76807b, shell=0xe9a011, tape=0xffdf8f
const olive=0x495049, webbing=0x393e36

function helmet(box,add,segments){
  // A turned hard cover follows the crown of Head, clear of the goggles.
  // Raised lips and a dark rubber welt break up the edge in profile.
  const ring=(profile,color,finish=2)=>{
    const points=profile.map(([r,h])=>new T.Vector2(r,h))
    const geo=new T.LatheGeometry(points,segments)
    geo.scale(1,1,1.075)
    add(geo,color,0,0,0,0,finish)
  }
  ring([[.104,.028],[.119,.028],[.125,.033],[.126,.039],[.115,.041]],rubber)
  ring([[.125,.038],[.126,.046],[.12,.067],[.109,.087],[.101,.102],[.077,.123],[.05,.135],[.024,.143],[0,.144]],shell,3)
  ring([[.123,.063],[.118,.073]],tape,1)
  // Wide central receiver on the existing helmet bridge, not a gun optic.
  box(0,.074,-.133,.084,.049,.036,rubber,-.025,2)
  box(0,.076,-.152,.074,.031,.008,olive,0,4)
  box(0,.063,-.157,.057,.006,.004,shell,0,1)
  for(const x of [-1,1]){
    box(x*.031,.076,-.157,.005,.022,.005,steel,0,4)
    box(x*.14,-.02,.006,.011,.056,.043,rubber,0,2)
    box(x*.146,-.018,.006,.005,.047,.037,shell,0,3)
    box(x*.14,-.017,-.017,.015,.045,.009,shell,0,3)
    box(x*.149,-.018,.006,.002,.012,.038,0xe2dfc0,0,1)
  }
  if(segments>12){
    for(let i=-2;i<=2;i++)box(i*.009,.079,-.157,.004,.016,.004,rubber,-.18,2)
    for(const side of [-1,1]){
      const lead=new T.CatmullRomCurve3([
        [.035,.085,-.14],[.078,.097,-.091],[.122,.068,-.04],[.134,.033,0],[.14,0,.01]
      ].map(([x,y,z])=>new T.Vector3(side*x,y,z)))
      add(new T.TubeGeometry(lead,12,.004,6,false),rubber,0,0,0,0,2)
    }
  }
}

function radio(box,add,segments){
  // The stock pack already has a whip on the left. The right-hand relay
  // rides under two retention straps, with a broad, raked blade above it.
  box(.122,.449,.198,.122,.205,.117,webbing,0,1)
  box(.123,.504,.197,.114,.185,.11,olive,0,3)
  box(.123,.582,.197,.114,.029,.109,rubber,0,2)
  for(const y of [.401,.519]){
    box(.122,y,.2,.128,.029,.125,0x706c50,0,1)
    box(.118,y,.264,.045,.035,.009,steel,0,4)
    box(.118,y,.27,.03,.019,.006,webbing,0,1)
  }
  // Badge, dial recess and ribbed cable guide on the exposed outer face.
  box(.183,.46,.189,.01,.079,.075,rubber,0,2)
  box(.184,.541,.198,.009,.019,.072,olive,0,3)
  box(.19,.541,.198,.004,.009,.044,shell,0,1)
  box(.122,.555,.254,.087,.021,.006,rubber,0,2)
  box(.112,.555,.258,.048,.012,.003,tape,0,1)
  const dial=(x,y,r,h,color,kind=2)=>
    add(new T.CylinderGeometry(r,r,h,segments>12?12:6),color,x,y,.202,0,kind)
  dial(.098,.603,.017,.025,steel,4)
  dial(.098,.615,.014,.012,rubber)
  dial(.154,.607,.023,.036,steel,4)
  dial(.154,.634,.019,.039,rubber)
  const blade=(offset,h,w,d,color,finish=2)=>{
    const tilt=-.395
    const panel=new T.BoxGeometry(w,h,d).rotateY(-.39)
    add(panel,color,.154-offset*Math.sin(tilt),.64+offset*Math.cos(tilt),.202,tilt,finish)
  }
  blade(.157,.314,.044,.018,rubber)
  blade(.154,.266,.045,.02,olive,3)
  blade(.257,.089,.05,.024,shell,3)
  blade(.273,.018,.051,.025,tape,1)
  if(segments>12){
    for(let i=0;i<4;i++)dial(.154,.624+i*.008,.02,.004,0x353939)
    for(let i=0;i<5;i++)box(.19,.441+i*.009,.189,.008,.005,.06,olive,0,2)
    for(let i=0;i<3;i++)box(.151,.554+i*.005,.258,.015,.002,.002,steel,0,3)
    blade(.131,.188,.013,.02,rubber)
    const cord=new T.CatmullRomCurve3([
      [.119,.588,.183],[.115,.616,.169],[.088,.588,.147],[.089,.511,.107],[.12,.459,.08]
    ].map(p=>new T.Vector3(...p)))
    add(new T.TubeGeometry(cord,16,.006,6,false),rubber,0,0,0,0,2)
  }
}

// The studio worker indexes the parts once at creation. Register them
// before it copies the buffers. The game shares one pair per detail tier.
export function signalKit(parts,tier='rig'){
  const segments={rig:32,field:20,far:12}[tier]
  if(!parts.SignalCrest){
    for(const [name,build] of [['SignalCrest',helmet],['SignalRadio',radio]]){
      const geo=shape((box,add)=>build(box,add,segments))
      geo.name=name
      geo.computeBoundingSphere()
      parts[name]=geo
    }
  }
  return parts
}
