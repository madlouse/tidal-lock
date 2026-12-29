import {createElement,Box,Warehouse,Crosshair,ChartNoAxesColumn,Hexagon,Volume2,VolumeX,CircleHelp,Settings,UserRound,UsersRound,ChevronsRight,MapPin,ChevronRight,X,Backpack,Timer,Plus,Pause,Cross,Focus,Target,RotateCw,PackageOpen,View,ArrowLeftRight,SlidersHorizontal} from 'lucide'
export const $=id=>document.getElementById(id)
export const touchControls=()=>matchMedia('(pointer:coarse)').matches||navigator.maxTouchPoints>0
const icons={Box,Warehouse,Crosshair,ChartNoAxesColumn,Hexagon,Volume2,VolumeX,CircleHelp,Settings,UserRound,UsersRound,ChevronsRight,MapPin,ChevronRight,X,Backpack,Timer,Plus,Pause,Cross,Focus,Target,RotateCw,PackageOpen,View,ArrowLeftRight,SlidersHorizontal}
export function icon(name) {
  const el=createElement(icons[name])
  el.setAttribute('aria-hidden','true')
  return el.outerHTML
}
export function roomStatus(){
  return '<span class="roomStatus">'+icon('Timer')+'<b id="roomTime" aria-label="剩余时间"></b>'+
    '<span id="roomVitals">'+icon('Cross')+'<b id="roomHealth" aria-label="生命值"></b></span></span>'
}
export function touchGuide(trial=false) {
  const keys=[['Target','按住开火'],['Focus','点按瞄准'],['RotateCw','换弹'],
    ['View','切换视角'],['ArrowLeftRight','越肩换边']]
  if(!trial)keys.push(['PackageOpen','长按搜索'],['Cross','治疗'],['Backpack','背包'])
  return '<div class="touchGuide">'+
    '<p>左侧摇杆推满冲刺，右侧滑动转向。拖动开火键跟枪，点弹量区换枪。</p>'+
    '<div class="gestures">'+keys.map(([symbol,text])=>'<span data-mark="'+symbol+'">'+icon(symbol)+text+'</span>').join('')+'</div></div>'
}
export function decorate(){
  document.querySelectorAll('i[data-icon]').forEach(el=>el.outerHTML=icon(el.dataset.icon))
}
// A swipe or a second finger can suppress the browser's compatibility
// click. Dispatch exactly one click on release, so a change of dialog
// cannot transfer the tap to a newly displayed confirmation button.
// Delegate to the stable parent. Pause, reports and results replace their
// buttons every time, including after the game's controls are disposed.
export function buttonTaps(root,scrollable,signal){
  const held=new Map()
  const clear=()=>held.clear()
  const listen=(target,name,fn,passive=true)=>target.addEventListener(name,fn,{signal,passive})
  const target=e=>e.target.closest('button:not([data-input])')
  const moved=(finger,start)=>Math.hypot(finger.clientX-start.x,finger.clientY-start.y)>12
  listen(root,'touchstart',e=>{
    const el=target(e)
    if(!el || el.disabled)return
    if(!scrollable && e.cancelable)e.preventDefault()
    const {identifier,clientX:x,clientY:y}=e.changedTouches[0]
    if(!held.has(el))held.set(el,{identifier,x,y,scrolled:false})
  },false)
  // Keep native scrolling. Leaving and then returning to the same button
  // must not resume a fight or accept a destructive action.
  if(scrollable)listen(root,'touchmove',e=>{
    const start=held.get(target(e))
    if(!start)return
    for(const finger of e.changedTouches){
      if(finger.identifier===start.identifier && moved(finger,start))start.scrolled=true
    }
  })
  listen(root,'touchend',e=>{
    const el=target(e)
    if(!el)return
    if(e.cancelable)e.preventDefault()
    const start=held.get(el)
    if(!start)return
    for(const finger of e.changedTouches){
      if(finger.identifier!==start.identifier)continue
      held.delete(el)
      if(scrollable && (start.scrolled||moved(finger,start)))return
      if(el.contains(document.elementFromPoint(finger.clientX,finger.clientY)))el.click()
    }
  },false)
  listen(root,'touchcancel',e=>held.delete(target(e)))
  listen(window,'blur',clear)
  listen(document,'visibilitychange',clear)
  listen(matchMedia('(orientation:portrait)'),'change',clear)
  return clear
}
let dismiss
const dialog=$('modal')
const clearSheet=buttonTaps(dialog,true)
for(const panel of document.querySelectorAll('#localLab,#readDialog')){
  panel.addEventListener('close',buttonTaps(panel,true))
}
export function hide(){
  clearSheet()
  dismiss=null
  dialog.close()
}
export function show(title,body,onClose=hide){
  clearSheet()
  dismiss=onClose
  $('sheet').innerHTML='<h2 id="modalTitle">'+title+(onClose?'<button id="close" aria-label="关闭">'+icon('X')+'</button>':'')+'</h2>'+body
  if(onClose)$('close').onclick=onClose
  if(!dialog.open)dialog.showModal()
  dialog.scrollTop=0
}
dialog.oncancel=e=>{e.preventDefault();dismiss?.()}
dialog.onclick=e=>{if(e.target===dialog)dismiss?.()}
export function stat(label,value){return '<span class="muted">'+label+'<b>'+value+'</b></span>'}
export function action(id,name,secondary=false){return '<button class="'+(secondary?'secondary':'cta')+'" id="'+id+'">'+name+'</button>'}
let notice
export function toast(msg){
  clearTimeout(notice)
  const box=$('toast')
  box.hidden=false
  box.textContent=msg
  const timer=notice=setTimeout(()=>box.hidden=true,3200)
  // A newer notification may have replaced this one before dismissal.
  return ()=>{
    if(notice!==timer)return
    clearTimeout(timer)
    notice=undefined
    box.hidden=true
    box.textContent=''
  }
}
export function chart(){
  const c=$('chart').getContext('2d')
  c.fillStyle='#172e35'
  c.fillRect(0,0,560,208)
  c.save()
  c.translate(382,105)
  c.rotate(-.48)
  c.fillStyle='#31474a'
  c.strokeStyle='#8ab3b8a1'
  const land=new Path2D('M-400 300 V-270 H95 V-90 H12 V-75 H138 V-23 H26 V0 H110 V90 H60 V100 H173 V160 H46 V300Z')
  c.fill(land)
  c.stroke(land)
  c.clip(land)
  for(let j=-3;j<4;j++)for(let i=-7;i<3;i++){
    const x=i*53, y=j*54
    c.strokeStyle='#a4c2c466'
    c.strokeRect(x,y,53,54)
    for(let k=0;k<4;k++){
      c.fillStyle=(i+j+k)%3?'#7d99994a':'#b1c8c67a'
      c.fillRect(x+6+(k%2)*21,y+6+Math.floor(k/2)*19,14,13)
    }
  }
  c.restore()
  for(let i=0;i<560;i+=35){
    c.fillStyle='#b2d4e021'
    c.fillRect(i,0,1,208)
    c.fillRect(0,i,560,1)
  }
  c.translate(380,102)
  for(const r of [68,41,10]){
    c.beginPath();c.arc(0,0,r,0,Math.PI*2)
    c.fillStyle=r===10?'#ffa236':'#fb902829'
    c.fill();c.strokeStyle='#ffa242';c.lineWidth=2;c.stroke()
  }
  for(let i=0;i<4;i++){c.fillStyle='#ff9a39';c.fillRect(-2,20,4,14);c.rotate(Math.PI/2)}
}
