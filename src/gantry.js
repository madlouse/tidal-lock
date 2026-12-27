import { structure } from './quayside.js'

const {PI}=Math
const steel=0x32464c,black=0x19262b,alloy=0x808985,concrete=0x656762
const oxide=0x7d3923,straw=0xd99328,ivory=0xd1cec0,frost=0x95a29b
const glass=0x1c4257,warm=0xffcc80,rope=0x283132

// Rail-mounted ship-to-shore crane. The moving gantry and trolley
// have been parked for the storm. Points are local to the long boom.
export function gantry(batch,x,z,yaw,paint,low,west,lines){
  const {box,post,place,beam,rod,point}=structure(batch,x,z,yaw,low)
  const thin=(a,b,d,color=steel)=>{
    if(d<.12)lines.add(point(...a),point(...b),d*1.12,color)
    else beam(a,b,d,color,7)
  }
  const pane=(x,y,z,w,h,d)=>box(x,y,z,w,h,d,glass,14)
  const plate=(x,y,z,w,h,d,color=paint)=>box(x,y,z,w,h,d,color,8)
  const lamp=(x,y,z,w,h,d,color=warm)=>box(x,y,z,w,h,d,color,4)
  const girder=(a,b,w,color=paint)=>beam(a,b,w,color,8)
  const tyre=(x,y,z,w,depth,color=black)=>place(rod,x,y,z,w,depth,w,color,5,0,0,PI/2)
  const drum=(x,y,z,w,length,color)=>place(rod,x,y,z,w,length,w,color,7,PI/2)
  function rail(x1,z1,x2,z2,h,tone=straw){
    const n=Math.ceil(Math.hypot(x2-x1,z2-z1)/(low?4:2.59))
    thin([x1,h+.978,z1],[x2,h+.978,z2],.066,tone)
    if(!low)thin([x1,h+.54,z1],[x2,h+.54,z2],.04,steel)
    for(let m=0;m<=n;m++){
      const u=x1+(x2-x1)*m/n,v=z1+(z2-z1)*m/n
      thin([u,h-.085,v],[u,h+.982,v],.054,tone)
    }
  }
  // Expansion joints, longitudinal rails, tidal piers, lifting eyes.
  const length=12.35,extent=6.74
  box(0,-.468,0,length*2,1.094,extent*2,concrete,9)
  for(let j=-3;j<=3;j++){
    const X=j*3.5
    box(X,-.21,0,3.473,.624,13.71,j%2?0x70716c:0x61605c,9)
    for(const s of [-1,1]){
      post(X,-1.27,s*6.39,.864,2.38,0x383a35,9)
      box(X,-.495,s*6.89,3.479,.114,.124,black)
      box(X,.015,s*6.888,3.449,.128,.089,steel)
      box(X,.116,s*6.594,3.463,.022,.177,j%2?0xe2ab46:0xc8963c)
      if(j%2){
        box(X,-.565,s*6.961,.562,1.404,.271,black,5)
        box(X,-.643,s*7.096,.368,1.172,.1,0x111c20,5)
      }else if(!low){
        box(X,-.128,s*6.893,.677,.336,.087,alloy)
        lamp(X,-.123,s*6.946,.402,.144,.045)
      }
    }
  }
  for(const s of [-1,1]){
    box(s*12.244,-.23,0,.364,.681,13.717,0x5c625f,9)
    box(s*12.39,.052,0,.14,.184,13.626,steel)
    box(s*11.94,.117,0,.173,.026,13.212,straw)
    for(let i=-2;i<=2;i++){
      const Z=i*2.62
      post(s*12.029,-1.49,Z,.92,2.47,0x40413b,9)
      box(s*12.478,-.481,Z,.134,.549,.591,black,5)
      box(s*12.5,-.15,Z,.161,.108,.63,alloy)
    }
    for(let i=-5;i<=5;i+=2)box(s*.1,.109,i,.16,.016,1.21,ivory)
    box(s*8.55,.119,0,.723,.066,13.25,black)
    box(s*8.55,.158,0,.205,.118,13.37,oxide)
    box(s*8.55,.222,0,.139,.038,13.37,alloy)
    for(let k=-1;k<=1;k+=2){
      const X=s*8.55,Z=k*4.13
      // Equalizing bogies with exposed flanges and hubcaps.
      plate(X,1.646,Z,1.245,.487,3.545)
      plate(X,1.212,Z,1.018,.689,3.013,oxide)
      plate(X,1.887,Z,1.558,.191,2.754)
      // Dark contact on the rail foot under the bogie, with catches
      // straddling the polished head. All components stay in the batch.
      box(X,.164,Z,.674,.025,3.367,0x181d1f,9)
      for(const f of [-1,1]){
        for(const dz of [-1.629,0,1.629]){
          box(X+.163*f,.181,Z+dz,.119,.053,.106,oxide,8)
          if(!low)post(X+.199*f,.206,Z+dz,.052,.046,alloy,7)
        }
      }
      for(const j of [-1.22,-.402,.402,1.22]){
        box(X,.241,Z+j,.139,.004,.266,0x191c19,9)
        tyre(X,.657,Z+j,.819,.817)
        for(const f of [-1,1]){
          tyre(X+f*.396,.657,Z+j,.907,.081,steel)
          tyre(X+f*.459,.657,Z+j,.448,.089,0x534738)
          if(!low){
            tyre(X+f*.503,.657,Z+j,.294,.047,0x302c22)
            tyre(X+f*.532,.657,Z+j,.176,.052,alloy)
            tyre(X+f*.563,.657,Z+j,.091,.023,steel)
          }
        }
      }
      for(const f of [-1,1]){
        plate(X+f*.621,1.253,Z,.128,.329,3.489)
        plate(X+f*.628,1.437,Z,.17,.058,3.48,straw)
        plate(X+f*.456,.948,k*5.819,.23,.677,.237,steel)
      }
      plate(X,1.143,k*5.939,1.578,.852,.201,straw)
      for(let h=-2;h<=2;h++)
        thin([X+h*.308-.121,.763,k*6.052],[X+h*.308+.121,1.551,k*6.052],.149,black)
      lamp(X,1.654,k*5.963,.857,.128,.119)
      plate(X+1.009*s,1.834,Z,.898,.186,3.93,steel)
      rail(X+1.407*s,Z-1.838,X+1.407*s,Z+1.838,1.913)
    }
    plate(s*8.55,1.481,0,.824,.947,6.3)
    plate(s*8.55,2.041,0,1.519,.16,8.032,steel)
    plate(s*8.55,2.212,0,.982,.264,8.389)
    rail(s*9.235,-2.224,s*9.235,2.224,2.118)
    // A service bridge joins the isolated working pier to the main quay.
    if(s>0){
      const X=west?-.588:1.71
      const span=west?5.62:4.4
      plate(X,.012,extent+span/2,1.813,.173,span,steel)
      for(const a of [-.81,.81])rail(X+a,extent,X+a,extent+span,.105)
    }
  }

  const front=5.324
  for(const side of [-1,1]){
    const base=side*4.13,top=side*2.34
    // Inclined backstay and lifting post meet the deck at different loads.
    for(const k of [-1,1]){
      const lower=k*8.55,upper=k<0?-1.31:front
      const start=[lower,2.031,base],end=[upper,19.742,top]
      const breadth=k<0?1.18:1.26
      girder(start,end,breadth)
      for(const t of [.028,.283,.651,.923]){
        const section=j=>start.map((p,i)=>p+(end[i]-p)*(t+j))
        girder(section(-.004),section(.004),breadth+.108,k<0?oxide:paint)
      }
      if(!low){
        for(const d of [-.37,.37]){
          const a=[lower+d,2.08,base+side*.554],b=[upper+d,19.79,top+side*.565]
          thin(a,b,.081,k<0?oxide:alloy)
        }
      }
      girder([lower,2.36,base],[(lower+upper)*.5,10.64,0],.486)
      if(side>0)girder([lower,2.36,base],[lower,2.36,-base],.462)
    }
    plate(.163,7.623,side*3.53,14.475,.819,.654)
    plate(.163,8.092,side*3.53,14.865,.123,1.069,steel)
    rail(-6.917,side*3.959,7.513,side*3.959,8.166,alloy)
    girder([-6.32,7.486,side*3.55],[3.93,19.49,top],.498)
    girder([7.53,7.97,side*3.54],[-.148,14.72,side*2.822],.341)
    // Machinery catwalk and twin runways over the ship's hold.
    plate(7.09,19.084,top,49.84,.97,.812)
    plate(7.09,19.681,top,50.084,.284,1.062)
    plate(7.09,18.523,top,49.758,.192,1.024,oxide)
    plate(7.09,18.389,top,49.66,.091,.564,black)
    rail(-17.78,top+side*.434,30.23,top+side*.434,19.795,alloy)
    for(let m=-17;m<=29;m+=2.8){
      plate(m,19.11,top+side*.424,.101,1.063,.096,oxide)
      plate(m,18.867,0,.293,.607,4.35)
      if(m>7.1 && !low)thin([m,18.94,top],[m+2.8,18.94,-top],.107)
    }
    for(const end of [-17.025,28.471,31.472]){
      plate(end,19.092,top,1.113,1.021,.856,ivory)
      lamp(end,18.404,top+side*.378,.532,.186,.283)
    }
    // Mast and stays. Long stays are paired but not parallel to the
    // two middle stays. Every cable ends on a real padeye.
    girder([front,19.421,top],[front,34.56,side*1.531],.871)
    girder([-1.46,19.641,top],[front,28,side*1.87],.622)
    girder([-10.175,20.139,top],[front,30.999,side*1.57],.378)
    for(const x of [-16.19,-12.7,17.73,29.947]){
      const end=x>0?front+.203:front-.203
      const s=x>0?.96:.84
      const wire=(j,h)=>thin([end,34.456+j*h,side*1.58+j*.211],[x+j*.315,19.698,top+j*.193],s*.085,rope)
      wire(1,.22)
      wire(-1,.22)
      plate(x,20.011,top,1.28,.621,.466,steel)
    }
    // Hanging festoon loops carry power below the backreach.
    // Anchor each end on the track, with the broadest sag in the middle.
    const intervals=low?6:10
    for(let j=0;j<7;j++){
      const base=-15.69+j*3.067
      const droop=1.45+.41*Math.cos(j*1.23)
      const catenary=t=>[base+3.067*t,
        18.46-droop*(Math.cosh(1.41)-Math.cosh((2*t-1)*1.41))/(Math.cosh(1.41)-1),top]
      for(let k=0;k<intervals;k++)thin(catenary(k/intervals),catenary((k+1)/intervals),.061,rope)
      plate(base,18.346,top,.247,.23,.36,steel)
    }
  }

  plate(front,34.707,0,2.088,1.187,4.279)
  plate(front,35.363,0,2.21,.17,4.705,steel)
  post(front,36.116,.56,.223,1.464,steel)
  post(front,37.16,.56,.059,.935,ivory)
  for(const s of [-1,1]){
    thin([front,20,s*2.36],[front,29,-s*1.54],.245,oxide)
    rail(front-1,s*2.244,front+1,s*2.244,35.441)

    drum(front,34.938,s*2.126,.766,.408,oxide)
    drum(front,34.938,s*2.315,.329,.175,black)
    lamp(front,36.132,s*2.239,.191,.222,.188,0xff4420)
  }

  // A zig-zag stair rises through the braced frame. Open treads
  // and landing guards break up the silhouette against the sky.
  for(const s of [-1,1]){
    girder([-8.614,2.012,.717*s],[-3.526,5.604,.859*s],.226)
    girder([-6.064,.17,.63*s],[-8.636,1.98,.63*s],.198,steel)
    thin([-6.064,1.248,.656*s],[-8.636,3.05,.656*s],.059,straw)
    for(let j=0;j<=3;j++)thin([-6.064-j*.858,.21+j*.602,.656*s],
      [-6.064-j*.858,1.255+j*.602,.656*s],.058,straw)
  }
  for(let i=0;i<9;i++)plate(-6.105-i*.285,.284+i*.213,0,.345,.091,1.218,alloy)
  for(let j=0;j<5;j++){
    const floor=2.1+j*3.539
    const k=j%2===0?1:-1,u=k>0?-8.665:-4.191
    const v=k>0?-4.191:-8.665
    const h=floor+3.539
    plate(u,floor-.053,0,1.69,.185,1.908,steel)
    for(const s of [-1,1]){
      girder([u,floor-.19,.63*s],[v,h-.19,.63*s],.279,steel)
      thin([u,floor+1.04,.714*s],[v,h+1.04,.714*s],.062,straw)
      for(let d=0;d<=3;d++)thin([u+(v-u)*d/3,floor+d*1.18-.05,.714*s],
        [u+(v-u)*d/3,floor+d*1.18+1.053,.714*s],.049,straw)
    }
    if(!low)for(let i=1;i<=16;i++)
      plate(u+(v-u)*i/16,floor+i*.221,0,.294,.073,1.312,alloy)
    else thin([u,floor,0],[v,h,0],.185,alloy)
  }
  for(const x of [-9.324,-3.535]){
    for(const s of [-1,1])plate(x,x<-6?10.73:12.48,s*.859,.209,x<-6?17.58:14.08,.209)
    plate(x,18.91,0,.4,.426,4.647)
  }
  // Ventilated power unit above the backreach.
  plate(-11.58,19.733,0,8.446,.447,6.316,steel)
  plate(-11.54,21.408,0,7.101,3.117,4.775,ivory)
  plate(-11.54,22.88,0,7.326,.264,5.12)
  plate(-12.435,23.481,.738,2,.966,1.46,steel)
  post(-11.075,23.564,-1.59,.38,1.222,steel)
  plate(-10.203,23.48,-1.292,.093,1.154,.093,steel)
  for(const side of [-1,1]){
    const face=side*2.408
    pane(-9.473,21.528,face,2.56,1.117,.064)
    for(let i=0;i<4;i++)plate(-10.721+i*.855,21.499,face*1.014,.058,1.205,.1,ivory)
    for(let i=0;i<3;i++){
      plate(-14.27+i*1.201,21.369,face,1.068,1.937,.088,steel)
      if(!low)for(let j=0;j<7;j++)
        plate(-14.27+i*1.201,20.573+j*.227,face+side*.068,1.057,.081,.081,frost)
    }
    rail(-15.555,side*3.067,-7.626,side*3.067,19.932)
    lamp(-8.576,22.396,face+side*.11,.845,.076,.194)
  }

  const travel=west?18.89:z>0?16.78:25.38
  const drop=west?11.845:z>0?11.635:10.23
  // Trolley wheels and glazed suspended cabin.
  plate(travel,17.901,0,5.352,1.029,5.344,steel)
  plate(travel,17.541,0,5.609,.287,5.536)
  plate(travel-1.035,17.274,2.334,3.394,.197,3.963,steel)
  const cx=travel-1.236
  plate(cx,15.752,2.752,2.114,2.956,2.415,ivory)
  pane(cx,15.796,2.752,2.149,1.887,2.479)
  plate(cx,16.891,2.752,2.357,.139,2.812,steel)
  plate(cx,14.777,2.752,2.266,.202,2.571,oxide)
  if(!low){
    for(const side of [-1,1]){
      const y=2.752+1.256*side
      plate(cx,15.272,y,2.129,.055,.072,black)
      plate(cx+1.094*side,15.272,2.752,.073,.055,2.451,black)
      // Rain wipers and a recessed row of ventilation louvres.
      thin([cx+.68,14.863,y],[cx+.27,15.515,y],.031,black)
      thin([cx+.374,15.278,y],[cx+.174,15.855,y],.039,black)
      for(let i=0;i<4;i++)plate(cx-.678,14.437+.066*i,y,.507,.029,.071,steel)
      plate(cx+1.012*side,14.347,4.049,.204,.167,.216,black)
      lamp(cx+1.012*side,14.365,4.132,.124,.127,.094,side>0?0xff7c25:0xffbd63)
    }
  }
  for(let j=-1;j<=1;j++){
    plate(cx+j,15.696,3.987,.077,2.091,.104,ivory)
    plate(cx+1.062,15.696,2.745+j*1.16,.108,2.091,.067,ivory)
  }
  plate(cx,14.258,2.752,2.369,.24,2.701,steel)
  plate(cx,14.107,3.427,1.45,.149,.49,black)
  lamp(cx,14.022,3.427,1.239,.089,.348)
  for(const j of [-1,0,1])plate(cx+j*.417,13.977,3.427,.031,.044,.416,steel)
  if(!low){
    for(const j of [-1,1]){
      plate(cx,14.114,2.244+j*.531,1.943,.096,.125,black)
      plate(cx+j*.807,14.097,2.244,.144,.129,1.276,steel)
    }
    for(let i=0;i<8;i++)plate(cx-.638+i*.183,14.085,2.244,.047,.066,.983,steel)
  }
  const span=west?5.958:3.033
  // Telescoping frame, outer shoes, twin drums and anti-sway ropes.
  plate(travel,drop+.125,0,span*2+.285,.443,1.27,oxide)
  plate(travel,drop+.221,0,4.941,.77,1.566,straw)
  for(const k of [-1,1]){
    plate(travel,drop-.159,.693*k,4.989,.134,.186,black)
    plate(travel,drop-.23,.693*k,5.026,.066,.217,straw)
    plate(travel+k*2.157,drop-.21,0,.41,.163,1.37,black)
    plate(travel+k*2.157,drop-.314,0,.294,.094,.887,steel)
    if(!low)for(let i=-5;i<=5;i++)
      post(travel+.302*i,drop-.201,k*.352,.077,.108,black)
  }
  plate(travel,drop+.727,0,2.851,.381,1.258,steel)
  plate(travel,drop+.973,0,2.473,.117,1.079,straw)
  for(const k of [-1,1]){
    const X=travel+k*span
    plate(X,drop+.142,0,.498,.729,2.65,straw)
    plate(travel+k*(span-.96),drop+.108,0,1.898,.624,1.416,straw)
    for(const a of [-1,1]){
      const hoist=travel+k*1.96
      const lift=travel+k*2.015
      const Z=a*.95
      drum(hoist,17.362,a*1.617,.785,.295,black)
      drum(hoist,17.353,a*1.75,.534,.148,oxide)
      drum(lift,drop+.946,Z,.875,.344,black)
      drum(lift,drop+.947,a*1.12,.575,.152,straw)
      plate(lift,drop+.46,Z,.986,.622,.368,straw)
      thin([hoist-.267,17.356,a*1.621],[lift-.38,drop+1.012,Z],.07,rope)
      thin([hoist+.259,17.356,a*1.621],[lift+.38,drop+1.012,Z],.07,rope)
      thin([travel+.421*k,17.535,a*2.22],[X,drop+.492,a*.994],.042,rope)
      plate(X,drop-.311,a*1.146,.251,.498,.225,black)
      girder([X,drop+.13,a*1.219],[X+.113*k,drop-.548,a*1.564],.283,straw)
      lamp(X+.117*k,drop+.253,a*1.327,.198,.122,.069)
    }
    plate(travel,drop+.183,k*.825,1.551,.314,.094,0x2a322c)
    for(let j=-2;j<=2;j++)thin([travel+j*.246-.069,drop+.036,k*.88],
      [travel+j*.246+.069,drop+.336,k*.88],.091,ivory)
  }
}
