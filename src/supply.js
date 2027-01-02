// Atlas coordinates are assigned to faces of the physical hit boxes.
// In particular, the foam and the fasteners rotate with their lid.
const top=[6,6,760,535],base=[6,554,760,466],lining=[6,1030,760,495]
const shell=[783,5,740,110],front=[783,126,740,348],end=[783,485,719,287]
const guard=[783,787,189,331],rail=[785,1138,146,385],ticket=[990,792,509,96]
const grip=[993,903,506,130],side=[994,1045,498,119]
const latch=[991,1174,196,271],boot=[1211,1172,155,340],rib=[1394,1181,121,303]

// The same swatches identify the painted panels, zinc latch hardware,
// rubber skids and foam, including faces without a printed atlas patch.
export function caseFinish(tone,y){
  switch(tone){
    case 0x91958c:case 0x777b76:case 0xe3b879:case 0x697170:return 1
    case 0x283035:case 0x192226:case 0x222a30:case 0x151a1e:return 2
    case 0x384043:case 0x0d1114:case 0x192124:return 3
    // The grey steel frame carries a padded lining on its underside.
    // Its exterior and the ribs above it still use the iron finish.
    case 0x273944:return y<0?4:0
    case 0xfff89a:case 0xc6bda8:case 0x86643a:case 0xba8443:case 0xdca960:return 5
    default:return 0
  }
}

export function caseUV(tone,x,y,z){
  switch(tone){
    case 0xffae16:return y>0&&top
    case 0x0d1114:return y>0&&base
    case 0x273944:return y<0?lining:y>0?rib:!x&&side
    case 0xff870a:return z&&shell
    case 0x35434a:return z&&front
    case 0xe57821:return x&&end
    case 0xe3b879:return z&&guard
    case 0x283035:return y>0&&rail
    case 0xfff89a:return z&&ticket
    case 0xc6bda8:return z&&grip
    case 0x28363a:return z&&latch
    case 0x192226:return x&&boot
  }
}

export function caseAtlas(c,n,rand) {
  c.scale(n/1536,n/1536)
  const carbon='#20272a',bright='#ede6d2',warm='#e0aa5e',deep='#0e141a'
  function draw([x,y,w,h],f) {
    c.save()
    c.translate(x,y)
    c.beginPath();c.rect(0,0,w,h);c.clip()
    f(w,h)
    c.restore()
  }
  const rect=(x,y,w,h,color,r=0)=>{
    c.fillStyle=color
    c.beginPath()
    if(c.roundRect)c.roundRect(x,y,w,h,r)
    else c.rect(x,y,w,h)
    c.fill()
  }
  function text(s,x,y,size,width,color=bright){
    c.fillStyle=color;c.font='900 '+size+'px monospace';c.fillText(s,x,y,width)
  }
  function pin(x,y,r=8){
    for(const [fill,rad] of [[deep,1.25],['#909085',.94],[carbon,.46]]){
      c.beginPath();c.arc(x,y,r*rad,0,Math.PI*2)
      c.fillStyle=fill;c.fill()
    }
  }
  function bolts(w,h,r=8,edge=23) {
    for(const x of [edge,w-edge])for(const y of [edge,h-edge])pin(x,y,r)
  }
  function rim(w,h,dx=21){
    for(const [d,color] of [[dx-6,'#fff1ce56'],[dx,'#17140e9c']]){
      c.strokeStyle=color;c.lineWidth=4
      c.beginPath()
      if(c.roundRect)c.roundRect(d,d,w-d*2,h-d*2,14)
      else c.rect(d,d,w-d*2,h-d*2)
      c.stroke()
    }
  }
  function foam(x,y,w,h) {
    rect(x-2,y-2,w+4,h+4,'#868579',14)
    rect(x,y,w,h,'#080c0f',12)
    rect(x+5,y+14,w-10,h-19,'#1a2124',10)
    rect(x+8,y+22,w-16,h-31,'#303a3d',9)
  }
  draw(top,(w,h)=>{
    rim(w,h);bolts(w,h,10,44)
    rect(84,41,284,36,carbon,5)
    text('T / L   •   SUPPLY',98,67,25,254)
    text('WATERPROOF  /  4B',485,60,19,180,carbon)
    for(const x of [46,w-89])for(let i=0;i<7;i++){
      rect(x,191+i*22,43,13,'#6c3f2080',3)
      rect(x,191+i*22,43,3,'#fff5d286')
    }
    text('TL – 47',97,473,36,211,carbon)
    rect(w-227,438,131,47,'#ebe4cc',3)
    for(let j=0;j<32;j++)rect(w-219+j*3.5,443,1+rand()*2,28,deep)
    text('D1200–481',w-200,482,11,83,deep)
  })
  draw(base,(w,h)=>{
    rect(0,0,w,h,'#343b3e');rim(w,h,14)
    rect(24,23,w-48,h-46,'#5c6061',8)
    foam(47,42,391,217)
    for(let i=0;i<3;i++)foam(47+135*i,279,121,143)
    foam(459,45,249,126)
    foam(459,191,249,229)
    for(const x of [63,414,315])rect(x,225,9,28,'#474f50')
    for(let j=0;j<47000;j++)rect(rand()*w,rand()*h,2,2,j%2?'#ffffff28':'#00000029')
  })
  draw(lining,(w,h)=>{
    rect(0,0,w,h,'#1d252b');rim(w,h,15)
    rect(24,24,w-48,h-48,'#3a4045',17)
    for(let i=0;i<18;i++)for(let j=0;j<11;j++){
      const x=47+i*39,y=47+j*40
      const g=c.createRadialGradient(x-5,y-7,3,x,y,21)
      g.addColorStop(0,'#62686b');g.addColorStop(.63,'#444b50');g.addColorStop(1,'#313639')
      c.fillStyle=g;c.beginPath();c.arc(x,y,21,0,Math.PI*2);c.fill()
    }
    for(let j=0;j<27000;j++)rect(rand()*w,rand()*h,2,2,j%2?'#ffffff18':'#0000002d')
    for(const x of [127,600]){
      rect(x-4,0,41,h,'#10141988')
      rect(x,0,33,h,carbon)
      for(const e of [4,26])for(let i=2;i<h;i+=8)rect(x+e,i,2,5,'#aba381')
      rect(x-4,211,41,32,'#0e151a',4)
      rect(x+1,221,31,8,'#8c8a74')
    }
    rect(256,54,243,64,deep,6)
    text('T / L   •   SUPPLY',273,82,19,207)
    text('KEEP SEAL CLEAR',273,102,14,200,warm)
  })
  draw(shell,(w,h)=>{
    rim(w,h,9)
    for(const x of [47,216,w-47,w-216])for(const y of [24,h-24])pin(x,y,5)
    for(const x of [241,447])for(let j=0;j<4;j++)rect(x+j*13,37,7,36,carbon)
  })
  draw(front,(w,h)=>{
    for(let j=0;j<10;j++){
      const x=22+j*72
      rect(x,103,51,128,'#0a151970',6)
      rect(x+5,110,44,118,'#384147',5)
    }
    rect(0,42,w,7,'#0a1014')
    rect(0,49,w,2,'#c2b6a6')
    rect(292,196,154,35,'#131619',5)
    text('LIFT HERE',327,219,14,132)
  })
  draw(end,(w,h)=>{
    rim(w,h,14);bolts(w,h,12,41)
    rect(88,62,w-176,h-124,deep,13)
    rect(112,87,w-224,h-174,'#485255',9)
    rect(116,92,w-232,54,carbon,6)
    for(let j=0;j<17;j++)rect(146+26*j,149,9,42,deep,3)
    for(const x of [100,w-100])pin(x,h/2)
  })
  draw(ticket,(w,h)=>{
    rect(0,0,w,h,'#262a2a',16)
    rect(11,11,w-22,h-22,'#e7dac2',6)
    text('KIT   /   47',28,66,50,317,deep)
    for(let i=0;i<29;i++)rect(355+i*4,21,1+rand()*2.5,51,deep)
  })
  draw(grip,(w,h)=>{
    rect(0,0,w,h,deep)
    rect(11,16,w-22,h-32,'#161d20',30)
    rect(70,24,w-140,h-48,'#878575',15)
    rect(101,19,w-202,h-39,carbon,13)
    for(let j=0;j<19;j++)rect(113+j*15,21,5,83,'#586266',4)
    pin(39,62,14);pin(467,62,14)
  })
  draw(guard,(w,h)=>{rim(w,h,11);bolts(w,h,13,34)})
  draw(side,(w,h)=>{
    for(let i=0;i<4;i++)rect(i*119+39,50,71,13,'#192327',3)
    bolts(w,h,7,19)
  })
  for(const patch of [rail,boot,rib])draw(patch,(w,h)=>{
    rect(9,24,w-18,h-48,deep,11)
    rect(13,30,w-26,h-59,carbon,11)
    for(let j=0;j<9;j++)rect(19,62+j*(h-136)/8,w-38,13,'#485051',4)
    if(patch!==rib)for(const x of [20,w-20])for(const y of [14,h-14])pin(x,y,6)
  })
  draw(latch,(w,h)=>{
    rect(8,7,w-16,h-14,deep,19)
    rect(16,21,w-32,h-44,'#424748',10)
    for(const x of [39,w-39])pin(x,51,14)
    rect(32,101,w-64,72,'#171e24',9)
    rect(52,140,w-104,16,'#e06329',5)
    for(let i=0;i<3;i++)rect(53,201+i*11,w-106,5,'#acaba0')
  })
  for(let i=0;i<4700;i++)c.clearRect(rand()*1536,rand()*1536,rand()*2,rand()*5)
}
